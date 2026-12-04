import test from 'node:test';
import assert from 'node:assert/strict';
import {createApplePurchaseBridge} from '../src/online/apple-purchase-bridge.ts';
const accountId='00000000-0000-4000-8000-000000000001',sessionId='00000000-0000-4000-8000-000000000002',appAccountToken='00000000-0000-4000-8000-000000000003';
const owner={accountId,sessionId};
const purchase={store:'apple',platform:'ios',id:'123',productId:'vip',purchaseState:'purchased',purchaseToken:'a.b.c',appAccountToken};
function setup(){
 const calls=[];
 const d={enabled:()=>true,owner:async()=>owner,
 prepare:async()=>({...owner,appAccountToken,checkoutAvailable:true,restoreAvailable:true,vip:false,vipPlus:false}),
 settle:async(o,jws)=>{calls.push(['settle',o,jws]);return {accountId,transactionId:'123',productId:'vip',durablyCommitted:true,disposition:'delivered',mayFinish:true}},
 request:async(sku,token)=>{calls.push(['request',sku,token])},available:async()=>[purchase],
 finish:async p=>{calls.push(['finish',p.id])}};
 return {d,calls};
}
test('disabled and not-ready subscription never dispatch native purchase',async()=>{
 const {d,calls}=setup();d.enabled=()=>false;
 await assert.rejects(createApplePurchaseBridge(d).buy('vip'),/DISABLED/);
 d.enabled=()=>true;await assert.rejects(createApplePurchaseBridge(d).buy('Supporter'),/UNAVAILABLE/);
 assert.equal(calls.length,0);
});
test('checkout uses server token and never grants or finishes on request ack',async()=>{
 const {d,calls}=setup();await createApplePurchaseBridge(d).buy('vipplus');
 assert.deepEqual(calls,[['request','vipplus',appAccountToken]]);
});
test('only committed matching receipt permits finish',async()=>{
 const {d,calls}=setup();const b=createApplePurchaseBridge(d);
 assert.equal(await b.onPurchase(purchase),'delivered');
 assert.deepEqual(calls,[['settle',owner,'a.b.c'],['finish','123']]);
 for(const patch of [{durablyCommitted:false},{mayFinish:false},{transactionId:'999'},{accountId:sessionId},{productId:'vipplus'},{disposition:'review'}]){
  calls.length=0;d.settle=async()=>({accountId,transactionId:'123',productId:'vip',durablyCommitted:true,disposition:'delivered',mayFinish:true,...patch});
  assert.equal(await b.onPurchase(purchase),'unresolved');assert.equal(calls.length,0);
 }
});
test('pending, Android, tokenless and wrong-account purchases never settle',async()=>{
 const {d,calls}=setup();const b=createApplePurchaseBridge(d);
 assert.equal(await b.onPurchase({...purchase,purchaseState:'pending'}),'pending');
 assert.equal(await b.onPurchase({...purchase,store:'google',platform:'android'}),'ignored');
 assert.equal(await b.onPurchase({...purchase,appAccountToken:null}),'unresolved');
 assert.equal(await b.onPurchase({...purchase,appAccountToken:sessionId}),'unresolved');
 assert.equal(calls.length,0);
});
test('account or session change after committed response prevents finish',async()=>{
 const {d,calls}=setup();d.settle=async()=>{d.owner=async()=>({...owner,sessionId:appAccountToken});return {accountId,transactionId:'123',productId:'vip',durablyCommitted:true,disposition:'delivered',mayFinish:true}};
 assert.equal(await createApplePurchaseBridge(d).onPurchase(purchase),'account_changed');assert.equal(calls.length,0);
});
test('duplicate callbacks cannot settle concurrently',async()=>{
 const {d,calls}=setup();let release,entered;
 const started=new Promise(resolve=>entered=resolve);
 d.settle=async()=>{entered();await new Promise(resolve=>release=resolve);return {accountId,transactionId:'123',productId:'vip',durablyCommitted:true,disposition:'delivered',mayFinish:true}};
 const b=createApplePurchaseBridge(d);const first=b.onPurchase(purchase);await started;
 assert.equal(await b.onPurchase(purchase),'unresolved');release();assert.equal(await first,'delivered');
 assert.deepEqual(calls,[['finish','123']]);
});
test('restore partial and empty results never clear entitlements',async()=>{
 const {d,calls}=setup();d.available=async()=>[purchase,purchase,{...purchase,id:'456',appAccountToken:null}];
 const b=createApplePurchaseBridge(d);assert.deepEqual(await b.restore(),{results:['delivered','unresolved'],complete:false});
 assert.equal(calls.filter(c=>c[0]==='finish').length,1);
 d.available=async()=>[];assert.deepEqual(await b.restore(),{results:[],complete:true});
});
test('owned tier blocks checkout and finish errors remain recoverable',async()=>{
 const {d,calls}=setup();const prepare=d.prepare;d.prepare=async()=>({...await prepare(),vipPlus:true});
 const b=createApplePurchaseBridge(d);await assert.rejects(b.buy('vip'),/ALREADY_OWNED/);
 d.finish=async()=>{throw Error('native_failure')};assert.equal(await b.onPurchase(purchase),'unresolved');assert.ok(!calls.some(c=>c[0]==='request'));
});

test('Supporter uses same durable finish path after explicit server confirmation',async()=>{
 const {d,calls}=setup();const prepare=d.prepare;
 d.prepare=async()=>({...await prepare(),supporterAvailable:true,supporter:false});
 const b=createApplePurchaseBridge(d);
 await b.buy('Supporter');assert.deepEqual(calls,[['request','Supporter',appAccountToken]]);
 d.settle=async()=>({accountId,transactionId:'123',productId:'Supporter',durablyCommitted:true,disposition:'delivered',mayFinish:true});
 assert.equal(await b.onPurchase({...purchase,productId:'Supporter'}),'delivered');
 d.prepare=async()=>({...await prepare(),supporterAvailable:true,supporter:true});
 await assert.rejects(b.buy('Supporter'),/ALREADY_OWNED/);
 d.prepare=async()=>({...await prepare(),supporterAvailable:false,supporter:true});
 assert.equal(await b.onPurchase({...purchase,productId:'Supporter'}),'unresolved');
});

test('Apple product IDs are case-sensitive; lowercase supporter never dispatches',async()=>{
 const {d,calls}=setup();const prepare=d.prepare;d.prepare=async()=>({...await prepare(),supporterAvailable:true,supporter:false});
 const b=createApplePurchaseBridge(d);await assert.rejects(b.buy('supporter'),/UNAVAILABLE/);
 assert.equal(await b.onPurchase({...purchase,productId:'supporter'}),'ignored');assert.equal(calls.length,0);
});

test('explicit restore synchronizes before enumeration, passive recovery does not prompt',async()=>{
 const {d,calls}=setup();d.sync=async()=>{calls.push(['sync'])};
 const available=d.available;d.available=async()=>{calls.push(['available']);return available()};
 const b=createApplePurchaseBridge(d);await b.restore(false);
 assert.ok(!calls.some(c=>c[0]==='sync'));calls.length=0;
 await b.restore(true);assert.deepEqual(calls.slice(0,2),[['sync'],['available']]);
});
test('session switch while synchronizing never enumerates or finishes',async()=>{
 const {d,calls}=setup();d.sync=async()=>{d.owner=async()=>({...owner,sessionId:appAccountToken})};
 d.available=async()=>{calls.push(['available']);return [purchase]};
 await assert.rejects(createApplePurchaseBridge(d).restore(true),/ACCOUNT_CHANGED/);assert.equal(calls.length,0);
});
