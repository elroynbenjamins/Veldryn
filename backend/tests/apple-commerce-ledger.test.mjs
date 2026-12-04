import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleLedger,recordVerifiedAppleFact,applePermanentBenefits,effectiveMemberships} from '../supabase/functions/_shared/apple-commerce-ledger.mjs';
const a='11111111-2222-4333-8444-555555555555',b='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',token='99999999-2222-4333-8444-555555555555';
const now=1796140801000;
const fact=(extra={})=>({store:'apple',environment:'Sandbox',productId:'vip',canonicalId:'vip',transactionId:'1001',originalTransactionId:'1001',appAccountToken:token,purchaseDate:now-1000,signedDate:now-500,expiresDate:null,revocationDate:null,...extra});
const add=(ledger,f=fact(),owner=a)=>recordVerifiedAppleFact(ledger,owner,f);
test('idempotent receipt, stale replay and durable refund tombstone model',()=>{
 const first=add(createAppleLedger());assert.equal(first.changed,true);
 assert.equal(add(first.ledger).ledger,first.ledger);
 const refund=fact({signedDate:now,revocationDate:now-100});
 const next=add(first.ledger,refund).ledger;
 assert.equal(add(next).changed,false);
 assert.deepEqual(applePermanentBenefits(next,a,now),{vip:false,vipPlus:false});
 assert.throws(()=>add(next,fact({signedDate:now+1})),/revocation_conflict/);
 assert.throws(()=>add(next,{...refund,revocationDate:now-200}),/equal_version_conflict/);
});
test('transaction chain and token cannot move between accounts or products',()=>{
 const {ledger}=add(createAppleLedger());
 assert.throws(()=>add(ledger,fact(),b),/chain_conflict/);
 assert.throws(()=>add(ledger,fact({transactionId:'1002',originalTransactionId:'1002'}),b),/binding_conflict/);
 assert.throws(()=>add(ledger,fact({transactionId:'1002',productId:'vipplus',canonicalId:'vip_plus'})),/chain_conflict/);
 assert.throws(()=>add(ledger,fact({originalTransactionId:'1002'})),/transaction_conflict/);
 assert.throws(()=>add(ledger,fact({environment:'Production'})),/invalid_fact/);
 assert.deepEqual(applePermanentBenefits(ledger,b,now),{vip:false,vipPlus:false});
});
test('VIP and VIP+ are independent; subscription transaction cannot grant Supporter',()=>{
 let {ledger}=add(createAppleLedger(),fact({productId:'vipplus',canonicalId:'vip_plus'}));
 assert.deepEqual(applePermanentBenefits(ledger,a,now),{vip:false,vipPlus:true});
 ledger=add(ledger,fact({productId:'Supporter',canonicalId:'supporter_monthly',transactionId:'1002',originalTransactionId:'1002',expiresDate:now+100000})).ledger;
 assert.deepEqual(applePermanentBenefits(ledger,a,now),{vip:false,vipPlus:true});
});
const source=(x={})=>({vip:false,vipPlus:false,supporter:false,supporterExpiresAt:null,...x});
test('same membership across stores grants only one benefit; independent refund preserves other store or promo',()=>{
 const google=source({vip:true}),apple=source({vip:true}),promo=source({vipPlus:true});
 assert.deepEqual(effectiveMemberships([google,apple,promo],now),{vip:true,vipPlus:true,supporter:false,supporterExpiresAt:null});
 assert.deepEqual(effectiveMemberships([google,source(),promo],now),{vip:true,vipPlus:true,supporter:false,supporterExpiresAt:null});
 assert.deepEqual(effectiveMemberships([source(),apple],now),{vip:true,vipPlus:false,supporter:false,supporterExpiresAt:null});
 assert.deepEqual(effectiveMemberships([promo],now),{vip:true,vipPlus:true,supporter:false,supporterExpiresAt:null});
});
test('Supporter max active expiry, never sums overlapping periods; lifetime grants survive refunds',()=>{
 const google=source({supporter:true,supporterExpiresAt:now+1000}),apple=source({supporter:true,supporterExpiresAt:now+2000}),lifetime=source({supporter:true});
 assert.equal(effectiveMemberships([google,apple],now).supporterExpiresAt,now+2000);
 assert.equal(effectiveMemberships([google,source()],now).supporterExpiresAt,now+1000);
 assert.equal(effectiveMemberships([google,apple],now+2000).supporter,false);
 assert.deepEqual(effectiveMemberships([source(),lifetime],now),{vip:false,vipPlus:false,supporter:true,supporterExpiresAt:null});
 assert.equal(effectiveMemberships([source({supporter:false,supporterExpiresAt:now+5000})],now).supporter,false);
});

test('Apple VIP+ includes effective VIP without inventing a separate VIP receipt',()=>{
 const raw=applePermanentBenefits(add(createAppleLedger(),fact({productId:'vipplus',canonicalId:'vip_plus'})).ledger,a,now);
 assert.deepEqual(raw,{vip:false,vipPlus:true});
 assert.deepEqual(effectiveMemberships([source(raw)],now),{vip:true,vipPlus:true,supporter:false,supporterExpiresAt:null});
});
