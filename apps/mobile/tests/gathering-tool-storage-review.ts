import assert from 'node:assert/strict';
import {reviewToolReserveSwap,type ToolSwapRequest,type ToolStoragePort,type ToolStorageTransaction,type ToolStorageSnapshot,type ToolSwapReceipt} from '../../../backend/online/gathering-tool-storage-review';
import type {CraftedGatheringTool} from '../src/core/gathering-tool-rolls';
const tool=(key:string):CraftedGatheringTool=>({id:'gtool:c1:'+key,itemId:'COPPER_PICKAXE',ownerCharacterId:'c1',sourceReceiptKey:key,createdAtMs:1000,rarity:'uncommon',quality:50,bonus:{stat:'speed',basisPoints:200}});
const a=tool('a'),b=tool('b'),box=()=>({stacks:[],capacity:40});
function initial():ToolStorageSnapshot{return {accountId:'account',revision:7,ownedCharacterIds:['c1'],state:{version:11,account:{craftedGatheringToolInstances:[a,b]},character:{id:'c1',equippedToolIds:{mining:a.itemId},equippedToolIdsByTier:{mining:{1:a.itemId}},equippedToolInstanceIdsByTier:{mining:{1:a.id}},savedToolIdsByTier:{mining:{1:b.itemId}},savedToolInstanceIdsByTier:{mining:{1:b.id}}},inventory:box(),bank:box(),overflow:box(),activity:null}};}
const request:ToolSwapRequest={accountId:'account',characterId:'c1',requestId:'swap-1',expectedRevision:7,skill:'mining',tier:1,activeInstanceId:a.id,reserveInstanceId:b.id};
function store(snapshot=initial()){
 let current=structuredClone(snapshot),receipts=new Map<string,ToolSwapReceipt>(),tail=Promise.resolve();
 let locked=false,failCas=false,corrupt=false,writes=0;
 const port:ToolStoragePort={async transact<T>(accountId:string,fn:(tx:ToolStorageTransaction)=>Promise<T>){
  assert.equal(accountId,current.accountId);let release!:()=>void;const previous=tail;tail=new Promise<void>(r=>{release=r});await previous;
  let staged=structuredClone(current),pending=new Map(receipts),changed=false;
  try{
   const value=await fn({read:async()=>structuredClone(staged),readReceipt:async key=>structuredClone(pending.get(key)??null),
    verifyIdleAndUnreserved:async()=>!locked,
    compareAndSwap:async(rev,next,receipt)=>{
     if(failCas||staged.revision!==rev||pending.has(receipt.requestId))return false;
     staged=structuredClone(next);pending.set(receipt.requestId,structuredClone(receipt));changed=true;
     if(corrupt)staged.revision++;
     return true;
    }});
   current=staged;receipts=pending;if(changed)writes++;return value;
  }finally{release();}
 }};
 return {port,read:()=>structuredClone(current),writes:()=>writes,lock:()=>{locked=true},rejectCas:()=>{failCas=true},corrupt:()=>{corrupt=true}};
}
async function run(){
 const x=store();await assert.rejects(reviewToolReserveSwap(request,x.port),/disabled/);
 const [first,retry]=await Promise.all([reviewToolReserveSwap(request,x.port,true),reviewToolReserveSwap(request,x.port,true)]);
 assert.deepEqual(first,retry);assert.equal(x.writes(),1);assert.equal(x.read().revision,8);
 assert.equal(first.canCommit,false);assert.equal(first.rewardGranted,false);
 const state=x.read().state as any;assert.equal(state.character.equippedToolInstanceIdsByTier.mining[1],b.id);assert.equal(state.character.savedToolInstanceIdsByTier.mining[1],a.id);assert.deepEqual(state.account.craftedGatheringToolInstances,[a,b]);
 await assert.rejects(reviewToolReserveSwap({...request,requestId:'stale'},x.port,true),/stale_revision/);
 await assert.rejects(reviewToolReserveSwap({...request,reserveInstanceId:'gtool:c1:other'},x.port,true),/receipt_conflict/);
 const back={...request,requestId:'swap-2',expectedRevision:8,activeInstanceId:b.id,reserveInstanceId:a.id};
 await reviewToolReserveSwap(back,x.port,true);assert.equal(x.writes(),2);
 assert.deepEqual(await reviewToolReserveSwap(request,x.port,true),first);assert.equal(x.writes(),2);
 for(const [setup,error] of [[(s:ReturnType<typeof store>)=>s.lock(),/reservation_conflict/],[(s:ReturnType<typeof store>)=>s.rejectCas(),/cas_rejected/],[(s:ReturnType<typeof store>)=>s.corrupt(),/commit_readback/]] as const){
  const s=store();setup(s);const before=s.read();await assert.rejects(reviewToolReserveSwap(request,s.port,true),error);assert.deepEqual(s.read(),before);assert.equal(s.writes(),0);
 }
 const busy=initial();(busy.state as any).activity={kind:'gathering'};await assert.rejects(reviewToolReserveSwap(request,store(busy).port,true),/requires_idle_character/);
 await assert.rejects(reviewToolReserveSwap({...request,activeInstanceId:b.id,reserveInstanceId:a.id},store().port,true),/slot_mismatch/);
 const y=store();const skipped:ToolStoragePort={async transact<T>():Promise<T>{return first.receipt as unknown as T;}};
 await assert.rejects(reviewToolReserveSwap(request,skipped,true),/invalid_transaction_result/);assert.equal(y.writes(),0);
 const old=process.env.NODE_ENV;try{process.env.NODE_ENV='production';await assert.rejects(reviewToolReserveSwap(request,store().port,true),/disabled/);}finally{if(old===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=old;}
 console.log('PASS: exact active/reserve swap, account CAS, idempotency, concurrent retry, stale and locked rejection, rollback/readback, no reward');
}
void run().catch(error=>{console.error(error);process.exitCode=1;});
