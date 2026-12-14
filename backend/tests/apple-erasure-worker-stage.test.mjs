import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleErasureWorkerStage} from '../supabase/functions/_shared/apple-erasure-worker-stage.mjs';
const a='00000000-0000-4000-8000-000000000001',r='00000000-0000-4000-8000-000000000002',t='00000000-0000-4000-8000-000000000003',receipt='00000000-0000-4000-8000-000000000004';
const operationKey=a+':'+r+':revoke_provider';
const claimed={accountId:a,requestId:r,token:t,step:'revoke_provider',operationKey,revision:7};
const config={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',clientId:'com.elroybenjamins.veldryn'};
const lease={accountId:a,requestId:r,leaseToken:t,revision:7,operationKey};
const ack={durable:true,disposition:'revoked',accountId:a,requestId:r,operationKey,receiptId:receipt};
function fixture(overrides={}){
 const calls=[],state={ack:null,committed:false,loseCommit:false,refuseCommit:false,result:{status:'acknowledged',operationKey,receiptId:receipt}};
 const store={readAck:async l=>{assert.deepEqual(l,lease);calls.push('ack');return state.ack;},
  readProviderProof:async(l,id)=>{assert.deepEqual(l,lease);assert.equal(id,receipt);calls.push('read');return state.committed;},
  commitProviderProof:async(l,id)=>{assert.deepEqual(l,lease);assert.equal(id,receipt);calls.push('commit');
   if(state.refuseCommit)throw Error('rejected');
   state.committed=true;if(state.loseCommit)throw Error('lost response');}};
 const stage={execute:async l=>{assert.deepEqual(l,lease);calls.push('revoke');state.ack=ack;return state.result;}};
 return {calls,state,run:createAppleErasureWorkerStage({config,store,stage,...overrides})};
}
test('only an independently committed provider journal advances the worker',async()=>{
 const f=fixture();assert.deepEqual(await f.run(claimed),{status:'advanced'});
 assert.deepEqual(f.calls,['ack','revoke','commit','read']);
 assert.deepEqual(await f.run(claimed),{status:'advanced'});
 assert.deepEqual(f.calls,['ack','revoke','commit','read','ack','read']);
});
test('lost commit response is recovered via receipt; rejected commit stays in reconciliation',async()=>{
 const lost=fixture();lost.state.loseCommit=true;assert.deepEqual(await lost.run(claimed),{status:'advanced'});
 const rejected=fixture();rejected.state.refuseCommit=true;assert.deepEqual(await rejected.run(claimed),{status:'reconcile'});
});
test('no proof on missing grant, wrong step, mismatched receipt or production',async()=>{
 for(const status of ['blocked','authorization_required','reconcile']){
  const f=fixture();f.state.result={status};assert.deepEqual(await f.run(claimed),{status});assert.ok(!f.calls.includes('commit'));
 }
 const malformed=fixture();malformed.state.result={status:'acknowledged',operationKey:'forged',receiptId:receipt};
 assert.deepEqual(await malformed.run(claimed),{status:'reconcile'});assert.ok(!malformed.calls.includes('commit'));
 const f=fixture();assert.deepEqual(await f.run({...claimed,step:'delete_auth'}),{status:'blocked'});assert.deepEqual(f.calls,[]);
 const prod=fixture({config:{...config,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'}});
 assert.deepEqual(await prod.run(claimed),{status:'blocked'});assert.deepEqual(prod.calls,[]);
});
