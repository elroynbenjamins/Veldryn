import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileAppleSupporter,appleSupporterProjection} from '../supabase/functions/_shared/apple-supporter-lifecycle.mjs';
import {APPLE_PRODUCTS,isAppleSupporterProduct} from '../supabase/functions/_shared/apple-commerce-policy.mjs';
import {effectiveMemberships} from '../supabase/functions/_shared/apple-commerce-ledger.mjs';
const a='11111111-2222-4333-8444-555555555555',b='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',token='99999999-2222-4333-8444-555555555555';
const now=1796140801000;
const ctx={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',accountId:a,appAccountToken:token,originalTransactionId:'1001',now};
const fact=(extra={},renewal={},outer={})=>({transaction:{store:'apple',environment:'Sandbox',productId:'Supporter',canonicalId:'supporter_monthly',transactionId:'1001',originalTransactionId:'1001',appAccountToken:token,purchaseDate:now-1000,signedDate:now-100,expiresDate:now+1000,revocationDate:null,...extra},renewal:{environment:'Sandbox',originalTransactionId:'1001',productId:'Supporter',autoRenewProductId:'Supporter',autoRenewStatus:1,signedDate:now-100,...renewal},status:1,requestSequence:1,observedAt:now,...outer});
const reconcile=(f,prev=null,c=ctx)=>reconcileAppleSupporter(prev,f,c);
const projection=(s,t=now,owner=a)=>appleSupporterProjection([s],owner,t);
test('active monthly subscription, cancellation retains paid period, expiry exact boundary',()=>{
 const s=reconcile(fact({}, {autoRenewStatus:0})).snapshot;
 assert.equal(s.autoRenew,false);assert.equal(projection(s).supporter,true);
 assert.equal(projection(s,now+1000).supporter,false);
 assert.equal(projection(s,now,b).supporter,false);
});
test('grace until verified deadline, billing retry and expired have no grant',()=>{
 const grace=reconcile(fact({expiresDate:now-1},{gracePeriodExpiresDate:now+500,isInBillingRetryPeriod:true},{status:4})).snapshot;
 assert.equal(projection(grace).supporterExpiresAt,now+500);
 assert.equal(projection(grace,now+500).supporter,false);
 for(const status of [2,3])assert.equal(projection(reconcile(fact({}, {}, {status})).snapshot).supporter,false);
 assert.throws(()=>reconcile(fact({}, {}, {status:4})),/invalid_grace/);
});
test('refund tombstone, replay, renewal, exact owner binding',()=>{
 const s=reconcile(fact()).snapshot;
 const refund=fact({signedDate:now,revocationDate:now-50},{signedDate:now},{status:5,requestSequence:2});
 const revoked=reconcile(refund,s).snapshot;
 assert.equal(projection(revoked).supporter,false);
 assert.equal(reconcile(fact(),revoked).changed,false);
 assert.equal(reconcile(refund,revoked).changed,false);
 assert.throws(()=>reconcile({...refund,status:1},revoked),/inconsistent_revocation/);
 assert.throws(()=>reconcile(fact({signedDate:now},{signedDate:now},{requestSequence:3}),revoked),/revocation_conflict/);
 const renew=fact({transactionId:'1002',purchaseDate:now-10,signedDate:now,expiresDate:now+5000},{signedDate:now},{requestSequence:3});
 assert.equal(projection(reconcile(renew,revoked).snapshot).supporterExpiresAt,now+5000);
 assert.throws(()=>reconcile(fact(),s,{...ctx,accountId:b}),/chain_conflict/);
});
test('reject invalid provider data, wrong account token, wrong environment, stale request/evidence',()=>{
 for(const [f,code] of [[fact({appAccountToken:b}),/transaction_binding/],[fact({}, {originalTransactionId:'1009'}),/renewal_binding/],[fact({}, {environment:'Production'}),/renewal_binding/],[fact({}, {appAccountToken:b}),/renewal_binding/],[fact({}, {}, {status:99}),/unknown_status/],[fact({}, {}, {observedAt:now-300001}),/invalid_context/],[fact({}, {}, {status:5}),/inconsistent_revocation/]])assert.throws(()=>reconcile(f),code);
 assert.throws(()=>reconcile(fact(),null,{...ctx,enabled:false}),/disabled/);
 const s=reconcile(fact()).snapshot;
 assert.throws(()=>reconcile(fact({}, {autoRenewStatus:0}),s),/equal_sequence_conflict/);
 assert.throws(()=>reconcile(fact({signedDate:now-200},{},{requestSequence:2}),s),/stale_provider_evidence/);
});
test('Apple expiry and refund leave Google and promotional Supporter intact',()=>{
 const apple=projection(reconcile(fact({}, {}, {status:2})).snapshot);
 const google={vip:true,vipPlus:false,supporter:true,supporterExpiresAt:now+5000};
 const promo={vip:false,vipPlus:true,supporter:true,supporterExpiresAt:null};
 assert.deepEqual(effectiveMemberships([apple,google,promo],now),{vip:true,vipPlus:true,supporter:true,supporterExpiresAt:null});
});
const plans=['Supporter','SupporterQuarterly','SupporterSemiAnnual'];
test('every plan length grants Supporter until its own expiry',()=>{
 assert.deepEqual(Object.keys(APPLE_PRODUCTS).filter(isAppleSupporterProduct),plans);
 for(const id of ['vip','vipplus','toString',undefined,null])assert.equal(isAppleSupporterProduct(id),false);
 for(const id of plans)assert.equal(projection(reconcile(fact({productId:id},{productId:id,autoRenewProductId:id})).snapshot).supporterExpiresAt,now+1000);
});
test('a scheduled plan change is accepted; mismatched or foreign products are not',()=>{
 assert.equal(reconcile(fact({},{autoRenewProductId:'SupporterSemiAnnual'})).changed,true);
 assert.throws(()=>reconcile(fact({},{productId:'SupporterQuarterly'})),/renewal_binding/);
 assert.throws(()=>reconcile(fact({},{autoRenewProductId:'vip'})),/renewal_binding/);
 assert.throws(()=>reconcile(fact({productId:'vip'})),/transaction_binding/);
});
