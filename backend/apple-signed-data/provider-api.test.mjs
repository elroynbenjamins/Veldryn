import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleProviderAdapter,createAppleSandboxProvider,createBoundedAppleRead} from './provider-api.mjs';
import {APPLE_BUNDLE_ID} from '../supabase/functions/_shared/apple-commerce-policy.mjs';
const now=1800000000000;
const owner={accountId:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',expectedAppAccountToken:'00000000-0000-4000-8000-000000000003',live:true,writeFenced:false};
const tx={store:'apple',environment:'Sandbox',productId:'Supporter',canonicalId:'supporter_monthly',transactionId:'101',originalTransactionId:'100',appAccountToken:owner.expectedAppAccountToken,purchaseDate:now-1000,signedDate:now,expiresDate:now+1000,revocationDate:null};
const renewal={environment:'Sandbox',originalTransactionId:'100',productId:'Supporter',autoRenewProductId:'Supporter',autoRenewStatus:1,signedDate:now};
const entry={originalTransactionId:'100',status:1,signedTransactionInfo:'a.b.c',signedRenewalInfo:'d.e.f'};
function setup(){
 const calls=[];
 const config={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',supporterConfirmed:true};
 const response={environment:'Sandbox',bundleId:APPLE_BUNDLE_ID,data:[{lastTransactions:[entry]}]};
 const d={config,now:()=>now,client:{getTransactionInfo:async id=>{calls.push(['tx',id]);return {signedTransactionInfo:'a.b.c'}},getAllSubscriptionStatuses:async id=>{calls.push(['statuses',id]);return response}},verifier:{transaction:async(s,o)=>{calls.push(['verify',s,o.accountId]);return tx},renewal:async s=>{calls.push(['renewal',s]);return renewal}},allocateSequence:async b=>{calls.push(['allocate',b]);return 7}};
 return {d,calls,response};
}
test('real SDK factory fails closed on disabled or missing secret configuration',()=>{
 const {d}=setup();assert.throws(()=>createAppleSandboxProvider({...d.config,enabled:false},d),/disabled/);
 assert.throws(()=>createAppleSandboxProvider(d.config,d),/apple_provider_configuration/);
});
test('transaction lookup uses only exact numeric transaction ID and returns JWS',async()=>{
 const {d,calls}=setup(),p=createAppleProviderAdapter(d);
 await assert.rejects(p.getTransactionInfo('bad'),/invalid_transaction_id/);
 assert.equal(await p.getTransactionInfo('101'),'a.b.c');assert.deepEqual(calls,[['tx','101']]);
});
test('durable sequence before provider status, independently verify both nested JWS',async()=>{
 const {d,calls}=setup(),p=createAppleProviderAdapter(d);
 const evidence=await p.getVerifiedSubscriptionEvidence(tx,owner);
 assert.equal(evidence.requestSequence,7);assert.equal(evidence.status,1);assert.equal(evidence.observedAt,now);
 assert.deepEqual(calls.map(x=>x[0]),['allocate','statuses','verify','renewal']);
 assert.equal(calls[0][1].sessionId,owner.sessionId);
});
test('missing, duplicate, wrong-environment or malformed status fails closed',async()=>{
 const {d,response}=setup();const p=createAppleProviderAdapter(d);
 for(const patch of [{environment:'Production'},{bundleId:'wrong'},{data:[]},{data:[{lastTransactions:[entry,entry]}]},{data:[{lastTransactions:[{...entry,status:99}]}]}]){
  d.client.getAllSubscriptionStatuses=async()=>({...response,...patch});
  await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),/provider_response_binding|subscription_chain_ambiguous|subscription_evidence_missing/);
 }
});
test('wrong signed ownership, renewal SKU and provider error never grant',async()=>{
 const {d}=setup();const p=createAppleProviderAdapter(d);
 d.verifier.transaction=async()=>({...tx,appAccountToken:owner.accountId});
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),/transaction_binding/);
 d.verifier.transaction=async()=>tx;d.verifier.renewal=async()=>({...renewal,productId:'supporter'});
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),/renewal_binding/);
 d.client.getAllSubscriptionStatuses=async()=>{throw Error('SECRET_PROVIDER_DETAIL')};
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),{message:'apple_provider_unavailable'});
});
test('no provider request before successful sequence or for fenced owner',async()=>{
 const {d,calls}=setup(),p=createAppleProviderAdapter(d);
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,{...owner,writeFenced:true}),/subscription_binding/);
 d.allocateSequence=async()=>0;
 const unavailable=createAppleProviderAdapter(d);
 await assert.rejects(unavailable.getVerifiedSubscriptionEvidence(tx,owner),/sequence_unavailable/);
 assert.equal(calls.length,0);
});

test('notification API reads current Sandbox subscription chains without requiring a live device session',async()=>{
 const {d,calls,response}=setup();const provider=createAppleProviderAdapter(d);
 await assert.rejects(provider.getAllSubscriptionStatuses('bad'),/invalid_transaction_id/);
 const status=await provider.getAllSubscriptionStatuses('100');
 assert.equal(status,response);assert.deepEqual(calls,[['statuses','100']]);
 assert.equal(status.environment,'Sandbox');assert.equal(status.bundleId,APPLE_BUNDLE_ID);
});
test('notification status response rejects forged environment, bundle or unbounded groups',async()=>{
 for(const patch of [
  {environment:'Production'}, {bundleId:'invalid'}, {data:null},
  {data:[{lastTransactions:null}]},
  {data:Array.from({length:101},()=>({lastTransactions:[]}))}
 ]){
  const {d,response}=setup();
  d.client.getAllSubscriptionStatuses=async()=>({...response,...patch});
  await assert.rejects(createAppleProviderAdapter(d).getAllSubscriptionStatuses('100'),
   /provider_response_binding|provider_response_invalid/);
 }
});

// Deterministic fake deadlines: no actual provider calls or sleeps.
test('bounded provider reads time out without releasing a live SDK slot or retrying',async()=>{
 const timers=new Map();let id=0,calls=0,settle;
 const read=createBoundedAppleRead({timeoutMs:10,maxInFlight:1,schedule:(fn,ms)=>{assert.equal(ms,10);timers.set(++id,fn);return id;},cancel:key=>timers.delete(key)});
 const p=read(()=>{calls++;return new Promise(resolve=>{settle=resolve;});});
 const outcome=assert.rejects(p,{message:'apple_provider_timeout'});
 await Promise.resolve();
 assert.equal(calls,1);
 timers.get(1)();
 await outcome;
 assert.equal(timers.size,0);
 await assert.rejects(read(()=>{calls++;return 'unexpected';}),{message:'apple_provider_busy'});
 assert.equal(calls,1);
 settle('late evidence');
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(await read(()=>{calls++;return 'fresh';}),'fresh');
 assert.equal(calls,2);assert.equal(timers.size,0);
});
test('late SDK rejection is contained and slot becomes available',async()=>{
 const timers=new Map();let id=0,rejectProvider;
 const read=createBoundedAppleRead({maxInFlight:1,schedule:fn=>{timers.set(++id,fn);return id;},cancel:key=>timers.delete(key)});
 const pending=read(()=>new Promise((_,reject)=>{rejectProvider=reject;}));
 const outcome=assert.rejects(pending,{message:'apple_provider_timeout'});
 await Promise.resolve();timers.get(1)();await outcome;
 rejectProvider(Error('SECRET_LATE_PROVIDER_DETAIL'));
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 assert.equal(await read(()=>42),42);
 await assert.rejects(read(()=>{throw Error('SECRET_PROVIDER_DETAIL');}),{message:'apple_provider_unavailable'});
 assert.equal(await read(()=>43),43);
 assert.equal(timers.size,0);
});
test('provider deadline configuration rejects invalid bounds',()=>{
 for(const config of [{timeoutMs:0},{timeoutMs:300001},{maxInFlight:0},{maxInFlight:33},{timeoutMs:NaN}])assert.throws(()=>createBoundedAppleRead(config),/apple_provider_configuration/);
});
test('production asks the App Store per environment and binds each answer to the environment asked',async()=>{
 const {d}=setup();const calls=[];
 const config={...d.config,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co',sandboxOnProduction:true};
 const client=environment=>({
  getTransactionInfo:async id=>{calls.push([environment,'tx',id]);if(environment==='Production'&&id==='2000')throw Error('not found');return {signedTransactionInfo:environment==='Production'?'p.r.d':'s.b.x'}},
  getAllSubscriptionStatuses:async id=>{calls.push([environment,'statuses',id]);return {environment:id==='666'?'Sandbox':environment,bundleId:APPLE_BUNDLE_ID,data:[{lastTransactions:[entry]}]}},
 });
 const clients={Production:client('Production'),Sandbox:client('Sandbox')};
 // A single client cannot serve two environments.
 assert.throws(()=>createAppleProviderAdapter({...d,config}),/apple_provider_configuration/);
 assert.throws(()=>createAppleProviderAdapter({...d,config,clients:{Production:clients.Production}}),/apple_provider_configuration/);
 const p=createAppleProviderAdapter({...d,config,clients});
 // Unknown environment: Production first, Sandbox only when Production has no answer.
 assert.equal(await p.getTransactionInfo('101'),'p.r.d');
 assert.equal(await p.getTransactionInfo('2000'),'s.b.x');
 // A verified environment is asked directly and never substituted.
 assert.equal(await p.getTransactionInfo('101','Sandbox'),'s.b.x');
 await assert.rejects(p.getTransactionInfo('2000','Production'),/apple_provider_unavailable/);
 await assert.rejects(p.getTransactionInfo('101','Xcode'),/provider_environment/);
 assert.deepEqual(calls,[['Production','tx','101'],['Production','tx','2000'],['Sandbox','tx','2000'],['Sandbox','tx','101'],['Production','tx','2000']]);
 assert.equal((await p.getAllSubscriptionStatuses('100','Sandbox')).environment,'Sandbox');
 // An answer labelled with another environment than the one asked is refused.
 await assert.rejects(p.getAllSubscriptionStatuses('666','Production'),/provider_response_binding/);
 // Evidence for a Production subscription comes from the Production client only.
 calls.length=0;
 const production=createAppleProviderAdapter({...d,config,clients,verifier:{transaction:async()=>({...tx,environment:'Production'}),renewal:async()=>({...renewal,environment:'Production'})}});
 const evidence=await production.getVerifiedSubscriptionEvidence({...tx,environment:'Production'},owner);
 assert.equal(evidence.transaction.environment,'Production');assert.deepEqual(calls,[['Production','statuses','100']]);
 // Without the attestation production has no Sandbox client at all.
 const strict=createAppleProviderAdapter({...d,config:{...config,sandboxOnProduction:false},clients});
 await assert.rejects(strict.getTransactionInfo('101','Sandbox'),/provider_environment/);
 await assert.rejects(strict.getVerifiedSubscriptionEvidence(tx,owner),/subscription_binding/);
});
test('multi-month Supporter plans return verified evidence like the monthly plan',async()=>{
 for(const productId of ['SupporterQuarterly','SupporterSemiAnnual']){
  const {d}=setup(),plan={...tx,productId};
  d.verifier={transaction:async()=>plan,renewal:async()=>({...renewal,productId,autoRenewProductId:productId})};
  const evidence=await createAppleProviderAdapter(d).getVerifiedSubscriptionEvidence(plan,owner);
  assert.equal(evidence.transaction.productId,productId);
 }
});
