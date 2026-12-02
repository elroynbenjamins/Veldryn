import assert from 'node:assert/strict';
import {PassiveTreeRepositoryV2} from '../apps/mobile/src/core/passive-tree-repository-v2.ts';
let pending=null,revision=0,serial=0,timeout=true;
const receipts=new Map(),calls=[];
const tree=()=>({characterId:'C',classId:'IRONWARDEN',version:'V',revision,pointsAvailable:9-revision,nodes:[],edges:[]});
const storage={read:async()=>pending,write:async v=>{pending=v;}};
const transport={read:async()=>({ok:true,tree:tree()}),send:async cmd=>{
 calls.push(cmd.requestId);
 if(!receipts.has(cmd.requestId)){
  if(cmd.expectedRevision!==revision)return {ok:false,error:'stale_revision',definitive:true};
  receipts.set(cmd.requestId,++revision);
 }
 if(timeout){timeout=false;throw Error('response lost');}
 return {ok:true,receiptRevision:receipts.get(cmd.requestId),tree:tree()};
}};
const make=()=>new PassiveTreeRepositoryV2('A','C','IRONWARDEN','V',transport,storage,()=> 'req-'+(++serial));
const command={characterId:'C',policyVersion:'V',expectedRevision:0,operation:{kind:'allocate',nodeId:'IRONWARDEN:defense:1'}};
const first=make();
await first.refresh();
await assert.rejects(first.execute(command),/response lost/);
assert.equal(revision,1);assert.equal(pending.command.requestId,'req-1');
const restored=make();
assert.equal((await restored.refresh()).revision,1);
assert.deepEqual(calls,['req-1','req-1']);assert.equal(pending,null);
await assert.rejects(restored.execute(command),/stale_revision/);
const second={...command,expectedRevision:1};
const race=await Promise.allSettled([restored.execute(second),restored.execute(second)]);
assert.equal(race.filter(x=>x.status==='fulfilled').length,1);assert.equal(revision,2);
assert.equal(serial,2);
pending={accountId:'OTHER',command:{...command,requestId:'foreign'}};
await assert.rejects(restored.refresh(),/pending_scope_mismatch/);
assert.equal(pending.command.requestId,'foreign');pending=null;
const bad=new PassiveTreeRepositoryV2('A','C','IRONWARDEN','V',{read:transport.read,send:async()=>({ok:true,receiptRevision:99,tree:tree()})},storage,()=> 'bad');
await bad.refresh();
await assert.rejects(bad.execute({...command,expectedRevision:2}),/receipt_mismatch/);
assert.equal(pending.command.requestId,'bad');pending=null;
const reject=new PassiveTreeRepositoryV2('A','C','IRONWARDEN','V',{read:transport.read,send:async()=>({ok:false,error:'encounter_active',definitive:true})},storage,()=> 'reject');
await reject.refresh();await assert.rejects(reject.execute({...command,expectedRevision:2}),/encounter_active/);
assert.equal(pending,null);
console.log('PASS: durable exact-ID recovery, serialized commands, scope and receipt validation.');
