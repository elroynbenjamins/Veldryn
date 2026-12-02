import test from 'node:test';
import assert from 'node:assert/strict';
import {handleAppleNotificationHttp} from './notification-http.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const now=1800000000000;
const id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const signed='signed.outer.payload';
function setup(){
 const calls=[];
 const state={persist:'inserted',rejectVerify:false,rejectPersist:false,now};
 const deps={
  config:{enabled:true,supabaseUrl:stage,ingressReleased:true,verifierReady:true,inboxReady:true},
  now:()=>state.now,
  verifier:{
   notification:async token=>{
    calls.push(['verified',token]);
    if(state.rejectVerify)throw Error('SECRET_INVALID_SIGNED_DATA');
    return {version:'2.0',notificationUUID:id,notificationType:'TEST',signedDate:now-1};
   }
  },
  lookupBinding:async()=>{throw Error('should not resolve on TEST')},
  inbox:{persist:async p=>{
   calls.push(['inbox',p]);
   if(state.rejectPersist)throw Error('SECRET_UNCOMMITTED_DATA');
   return state.persist;
  }}
 };
 const request=(body={signedPayload:signed},options={})=>new Request('https://example.invalid/apple-notifications',{
  method:options.method??'POST',
  headers:{'content-type':options.contentType??'application/json',...options.headers},
  ...(options.method==='GET'?{}:{body:options.raw??JSON.stringify(body)})
 });
 return {calls,state,deps,request};
}
test('signed TEST notification reaches inbox and sends HTTP 200 only after durable acceptance',async()=>{
 const x=setup();
 const response=await handleAppleNotificationHttp(x.request(),x.deps);
 assert.equal(response.status,200);
 assert.equal((await response.json()).accepted,true);
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(x.calls.map(c=>c[0]),['verified','inbox']);
 assert.equal(x.calls[1][1].action,'test');
 assert.equal(x.calls[1][1].notificationId,id);
 assert.equal('signedPayload' in x.calls[1][1],false);
});
test('a committed duplicate may be acknowledged without granting or expanding data',async()=>{
 const x=setup();x.state.persist='duplicate';
 assert.equal((await handleAppleNotificationHttp(x.request(),x.deps)).status,200);
 assert.equal(x.calls.filter(c=>c[0]==='inbox').length,1);
});
test('unverified signature and unconfirmed database commit receive retryable 503',async()=>{
 const x=setup();x.state.rejectVerify=true;
 let response=await handleAppleNotificationHttp(x.request(),x.deps);
 assert.equal(response.status,503);assert.equal(x.calls.filter(c=>c[0]==='inbox').length,0);
 assert.ok(!(await response.text()).includes('SECRET'));
 x.state.rejectVerify=false;x.state.rejectPersist=true;
 response=await handleAppleNotificationHttp(x.request(),x.deps);
 assert.equal(response.status,503);assert.ok(!(await response.text()).includes('SECRET'));
 x.state.rejectPersist=false;x.state.persist='invalid';
 response=await handleAppleNotificationHttp(x.request(),x.deps);
 assert.equal(response.status,503);
});
test('production or unapproved notification ingress cannot contact verifier or inbox',async()=>{
 const x=setup();
 for(const patch of [{enabled:false},{supabaseUrl:'https://example.invalid'},
  {ingressReleased:false},{verifierReady:false},{inboxReady:false}]){
  const res=await handleAppleNotificationHttp(x.request(),{...x.deps,config:{...x.deps.config,...patch}});
  assert.equal(res.status,503);
 }
 assert.equal(x.calls.length,0);
});
test('method, media type, exact request body and JWS grammar are enforced before verification',async()=>{
 const x=setup();
 assert.equal((await handleAppleNotificationHttp(x.request(null,{method:'GET'}),x.deps)).status,405);
 assert.equal((await handleAppleNotificationHttp(x.request({}, {contentType:'text/plain'}),x.deps)).status,415);
 for(const body of [{signedPayload:'bad'},{signedPayload:''},
  {signedPayload:signed,accountId:id},{signedTransaction:signed},[],
  {signedPayload:123},{signedPayload:'a.b.c',environment:'Production'}]){
  assert.equal((await handleAppleNotificationHttp(x.request(body),x.deps)).status,400);
 }
 assert.equal((await handleAppleNotificationHttp(x.request(null,{raw:'not-json'}),x.deps)).status,400);
 assert.equal(x.calls.length,0);
});
test('body read limit rejects forged length and oversized chunk streams without invoking verifier',async()=>{
 const x=setup();
 const large=x.request(null,{raw:'x'.repeat(70001)});
 assert.equal((await handleAppleNotificationHttp(large,x.deps)).status,413);
 const fake=x.request(null,{raw:'{}',headers:{'content-length':'70001'}});
 assert.equal((await handleAppleNotificationHttp(fake,x.deps)).status,413);
 const missing=x.request(null,{raw:''});
 assert.equal((await handleAppleNotificationHttp(missing,x.deps)).status,400);
 assert.equal(x.calls.length,0);
});
