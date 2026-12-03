import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleSandboxNotificationRuntime} from './notification-runtime.mjs';
const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const accountId='00000000-0000-4000-8000-000000000001';
const token='00000000-0000-4000-8000-000000000003';
const now=1800000000000;
function fixture(){
 const calls=[];
 const state={dbError:false,known:true,commit:'COMMIT',notification:'DID_RENEW'};
 const config={enabled:true,supabaseUrl:stage,ingressReleased:true,verifierReady:true,inboxReady:true,ingressIdentityVerified:true,readerIdentityVerified:true};
 const db={connect:async()=>({query:async(sql,args)=>{
  if(sql.includes('current_user::text'))return {rows:[{role_name:'veldryn_apple_notification_reader_candidate',login_name:'veldryn_apple_notification_reader_login'}]};
  if(sql==='COMMIT')return {command:'COMMIT'};
  if(!sql.includes('private.apple_notification_owner_'))return {command:sql};
  calls.push(['ownerLookup',args]);
  if(state.dbError)throw Error('SECRET_POSTGRES_ERR');
  return {rows:state.known?[{account_id:accountId,app_account_token:token,
   fenced:false,is_anonymous:false}]:[]};
 },release(){}})};
 const pool={connect:async()=>({query:async(sql,args)=>{
  calls.push([sql,args]);
  if(sql.includes('current_user::text'))return {rows:[{role_name:'veldryn_apple_notification_ingress_candidate',login_name:'veldryn_apple_notification_ingress_login'}]};
  if(sql==='COMMIT')return {command:state.commit};
  if(sql.includes('apple_accept_notification_candidate'))return {rows:[{outcome:'inserted'}]};
  return {command:sql};
 },release:discard=>calls.push(['release',discard])})};
 const verifier={
  notification:async()=>{calls.push(['verifyOuter']);return {version:'2.0',
   notificationUUID:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
   notificationType:state.notification,signedDate:now-100,
   data:state.notification==='TEST'?undefined:{
    environment:'Sandbox',bundleId:'com.elroybenjamins.veldryn',
    signedTransactionInfo:'signed.inner.jws',signedRenewalInfo:'signed.renewal.jws'}}},
  notificationTransaction:async(_signed,lookup)=>{calls.push(['verifyInner']);
   const binding=await lookup(token);
   return binding?{accountId:binding.accountId,transaction:{
    store:'apple',environment:'Sandbox',productId:'Supporter',
    canonicalId:'supporter_monthly',transactionId:'1234',originalTransactionId:'1233',
    appAccountToken:token,signedDate:now-100}}:null},
  renewal:async()=>({environment:'Sandbox',productId:'Supporter',
   originalTransactionId:'1233',signedDate:now-90,appAccountToken:token})
 };
 const handler=()=>createAppleSandboxNotificationRuntime({config,db,pool,verifier,now:()=>now});
 const request=()=>new Request('https://example.invalid/apple-notifications',{method:'POST',
  headers:{'content-type':'application/json'},body:JSON.stringify({signedPayload:'a.b.c'})});
 return {calls,state,config,db,pool,verifier,handler,request};
}
test('real composed ports verify outer/inner JWS, resolve server binding and commit before HTTP 200',async()=>{
 const x=fixture();const response=await x.handler().handle(x.request());
 assert.equal(response.status,200);
 const steps=x.calls.map(c=>c[0]);
 assert.ok(steps.indexOf('verifyOuter')<steps.indexOf('verifyInner'));
 assert.ok(steps.indexOf('verifyInner')<steps.indexOf('ownerLookup'));
 assert.ok(steps.indexOf('ownerLookup')<steps.indexOf('COMMIT'));
 assert.equal(x.calls.filter(c=>c[0]==='ownerLookup')[0][1][0],token);
 const inserted=x.calls.find(c=>String(c[0]).includes('apple_accept_notification_candidate'));
 assert.equal(inserted[1][4],'reconcile_subscription');assert.equal(inserted[1][5],accountId);
});
test('unresolved signed owner is review-only; no entitlement write',async()=>{
 const x=fixture();x.state.known=false;
 const response=await x.handler().handle(x.request());
 assert.equal(response.status,200);
 const inserted=x.calls.find(c=>String(c[0]).includes('apple_accept_notification_candidate'));
 assert.equal(inserted[1][4],'review');assert.equal(inserted[1][5],null);
});
test('missing private DB identity or uncertain COMMIT cannot acknowledge',async()=>{
 const x=fixture();x.state.dbError=true;
 let response=await x.handler().handle(x.request());
 assert.equal(response.status,503);
 assert.ok(!(await response.text()).includes('SECRET'));
 x.state.dbError=false;x.state.commit='ROLLBACK';x.calls.length=0;
 response=await x.handler().handle(x.request());
 assert.equal(response.status,503);
 assert.deepEqual(x.calls.at(-1),['release',true]);
});
test('unverified release flags or incomplete trusted verifier refuse runtime construction',()=>{
 const x=fixture();
 for(const patch of [{ingressReleased:false},{verifierReady:false},{inboxReady:false},{ingressIdentityVerified:false},{readerIdentityVerified:false},{enabled:false}]){
  assert.throws(()=>createAppleSandboxNotificationRuntime({config:{...x.config,...patch},
   db:x.db,pool:x.pool,verifier:x.verifier}),/DISABLED/);
 }
 assert.throws(()=>createAppleSandboxNotificationRuntime({config:x.config,
  db:x.db,pool:x.pool,verifier:{notification:()=>{}}}),/DISABLED/);
});
