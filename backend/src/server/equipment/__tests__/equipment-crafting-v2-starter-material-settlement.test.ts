import assert from 'node:assert/strict';
import {
 STARTER_PELT,STARTER_LEATHER,STARTER_LEATHER_PROCESS,isStarterMaterialId,
 settleStarterMaterialPilot,assertStarterMaterialRelease,
 type StarterCompletedSource,type StarterMaterialReceipt,type StarterMaterialStore,
 type StarterMaterialTransaction,type StarterSourceLocator,
} from '../equipment-crafting-v2-starter-material-settlement';

const owner={accountId:'qa-account',characterId:'qa-hero'};
const other={accountId:'other-account',characterId:'other-hero'};
const victory=(id:string):Extract<StarterCompletedSource,{kind:'combat_reward'}>=>({...owner,id,kind:'combat_reward',completed:true,completedAtMs:2000,monsterId:'MOSS_RAT',victory:true});
const processing=(id:string):Extract<StarterCompletedSource,{kind:'processing_claim'}>=>({...owner,id,kind:'processing_claim',completed:true,completedAtMs:23000,startedAtMs:2000,processId:STARTER_LEATHER_PROCESS.id,professionLevelAtStart:1,batches:1});
const key=(x:StarterSourceLocator)=>x.kind+':'+x.id;
const sources=new Map<string,StarterCompletedSource>();
const add=(x:StarterCompletedSource)=>{sources.set(key(x),x);return {kind:x.kind,id:x.id};};
type State={balances:Record<string,Record<string,number>>;receipts:Record<string,StarterMaterialReceipt>};
let state:State={balances:{'qa-hero':{},'other-hero':{}},receipts:{}};
let queue=Promise.resolve(),failAfterDebit=false;
const store:StarterMaterialStore={
 transaction<T>(fn:(tx:StarterMaterialTransaction)=>Promise<T>):Promise<T>{
  const run=queue.then(async()=>{
   const next=structuredClone(state);
   const tx:StarterMaterialTransaction={
    async characterAccountId(characterId){return characterId===owner.characterId?owner.accountId:characterId===other.characterId?other.accountId:null;},
    async activatedAtMs(){return 1000;},
    async completedSource(locator){return sources.get(key(locator))??null;},
    async findReceipt(sourceKey){return next.receipts[sourceKey]??null;},
    async insertReceiptOnce(receipt){if(next.receipts[receipt.sourceKey])return false;next.receipts[receipt.sourceKey]=receipt;return true;},
    async applyMaterialDelta(characterId,debit,credit){
     const wallet=next.balances[characterId];
     if(!wallet||!isStarterMaterialId(credit.id)||debit&&!isStarterMaterialId(debit.id))throw Error('invalid_material');
     if(debit){
      if((wallet[debit.id]??0)<debit.quantity)throw Error('insufficient_material');
      wallet[debit.id]-=debit.quantity;
     }
     if(failAfterDebit)throw Error('injected_write_failure');
     const amount=(wallet[credit.id]??0)+credit.quantity;
     if(!Number.isSafeInteger(amount))throw Error('overflow');
     wallet[credit.id]=amount;
    },
   };
   const value=await fn(tx);state=next;return value;
  });
  queue=run.then(()=>undefined,()=>undefined);
  return run;
 },
};
async function run(){
 assert.throws(assertStarterMaterialRelease,/not_released/);
 assert.equal(isStarterMaterialId('EQ2_FIELDBORN_GUARD_HELMET'),false);
 assert.equal(isStarterMaterialId('EQ2_FAKE_MATERIAL'),false);
 assert.equal(isStarterMaterialId(STARTER_PELT),true);
 assert.equal(isStarterMaterialId(STARTER_LEATHER),true);
 const first=add(victory('first'));
 const second=add(victory('second'));
 const claim=add(processing('leather'));
 const retries=await Promise.all(Array.from({length:16},()=>settleStarterMaterialPilot(store,owner,first)));
 assert.equal(retries.filter(r=>r.status==='applied').length,1);
 assert.equal(state.balances['qa-hero'][STARTER_PELT],1);
 await assert.rejects(()=>settleStarterMaterialPilot(store,other,first),/unverified_source/);
 await assert.rejects(()=>settleStarterMaterialPilot(store,{...owner,accountId:other.accountId},first),/foreign_character/);
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,claim),/insufficient_material/);
 assert.equal(Object.keys(state.receipts).length,1,'Failed debit rolls back receipt');
 await settleStarterMaterialPilot(store,owner,second);
 const before=structuredClone(state);failAfterDebit=true;
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,claim),/injected_write_failure/);
 assert.deepEqual(state,before,'Debit, receipt and credit must roll back together');
 failAfterDebit=false;
 const processed=await Promise.all(Array.from({length:16},()=>settleStarterMaterialPilot(store,owner,claim)));
 assert.equal(processed.filter(r=>r.status==='applied').length,1);
 assert.equal(state.balances['qa-hero'][STARTER_PELT],0);
 assert.equal(state.balances['qa-hero'][STARTER_LEATHER],1);
 assert.equal(Object.keys(state.receipts).length,3);
 assert.deepEqual(state.balances['other-hero'],{});
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,add({...victory('defeat'),victory:false})),/ineligible_combat/);
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,add({...victory('wrong-monster'),monsterId:'FIELD_WISP'})),/ineligible_combat/);
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,add({...victory('old'),completedAtMs:1000})),/unverified_source/);
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,add({...processing('too-early'),completedAtMs:21000})),/ineligible_processing/);
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,add({...processing('bad-level'),professionLevelAtStart:0})),/ineligible_processing/);
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,{kind:'combat_reward',id:'invented'}),/unverified_source/);
 // Changing a persisted source under an existing receipt cannot cause another grant.
 add({...victory('first'),completedAtMs:3000});
 await assert.rejects(()=>settleStarterMaterialPilot(store,owner,first),/receipt_collision/);
 assert.equal(Object.keys(state.receipts).length,3);
 console.log('PASS: isolated starter material ownership, exact IDs, source validation, 16 retries, atomic processing and rollback');
}
void run().catch(error=>{console.error(error);process.exitCode=1;});
