import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleBillingAccountPort} from './account-context.mjs';
import {handleAppleBilling} from './billing-handler.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const accountId='00000000-0000-4000-8000-000000000001';
const sessionId='00000000-0000-4000-8000-000000000002';
const appAccountToken='00000000-0000-4000-8000-000000000003';
const now=1800000000000;
const identity={accountId,sessionId,expiresAtMs:now+3600000,signatureVerified:true,recoveryVerified:true,isAnonymous:false};
const row={app_account_token:appAccountToken,vip:true,vip_plus:false,supporter:true};
const config={enabled:true,supabaseUrl:stage,supporterConfirmed:true,contextIdentityVerified:true,
 providerVerified:true,ledgerVerified:true,notificationWorkerReady:true,
 checkoutReleased:true,restoreReleased:true,subscriptionSettlementVerified:true};
function fixture(){
 const state={row:{...row},identity:{...identity},config:{...config},calls:[],throws:false};
 const db={connect:async()=>({query:async(sql,args)=>{
  if(sql.includes('current_user::text'))return {rows:state.dbIdentity??[{role_name:'veldryn_apple_context_candidate',login_name:'veldryn_apple_context_login'}]};
  if(sql==='COMMIT')return {command:state.commit??'COMMIT'};
  if(!sql.includes('private.apple_current_context_candidate'))return {command:sql};
  state.calls.push({sql,args});if(state.throws)throw Error('private');
  return {rows:[state.row]};
 },release(){}})};
 const port=(c=state.config)=>createAppleBillingAccountPort({
  config:c,db,verifySession:async credential=>{assert.equal(credential,'verified.jwt.token');return state.identity},
  now:()=>now});
 return {state,port};
}
test('verified live linked session provisions stable server-owned token with parameterized SQL',async()=>{
 const f=fixture(),p=f.port();
 const owner=await p.sessions.resolve('verified.jwt.token');
 assert.deepEqual(owner,{accountId,sessionId,expectedAppAccountToken:appAccountToken,
  live:true,writeFenced:false,recoverable:true});
 const again=await p.sessions.resolve('verified.jwt.token');
 assert.deepEqual(owner,again);
 assert.deepEqual(f.state.calls.map(x=>x.args),[[accountId,sessionId],[accountId,sessionId]]);
 assert.ok(f.state.calls.every(x=>x.sql.includes('private.apple_current_context_candidate($1::uuid,$2::uuid)')));
 const context=await p.readContext(owner,'Supporter');
 for(const plan of ['SupporterQuarterly','SupporterSemiAnnual'])assert.deepEqual(await p.readContext(owner,plan),context);
 assert.deepEqual(context,{vip:true,vipPlus:false,supporter:true,
  checkoutAvailable:true,restoreAvailable:true,supporterAvailable:true});
});
test('unsigned, anonymous, expired, unrecoverable and malformed claims fail before database access',async()=>{
 const f=fixture();
 for(const patch of [{signatureVerified:false},{recoveryVerified:false},{isAnonymous:true},
  {expiresAtMs:now},{expiresAtMs:NaN},{accountId:'other'},{sessionId:'bad'}]){
  f.state.identity={...identity,...patch};
  assert.equal(await f.port().sessions.resolve('verified.jwt.token'),null);
 }
 assert.equal(await f.port().sessions.resolve('bad token'),null);
 assert.equal(f.state.calls.length,0);
});
test('SQL failure or malformed context fails closed without leaking server errors',async()=>{
 const f=fixture();f.state.throws=true;
 assert.equal(await f.port().sessions.resolve('verified.jwt.token'),null);
 f.state.throws=false;f.state.row={...row,app_account_token:'wrong'};
 assert.equal(await f.port().sessions.resolve('verified.jwt.token'),null);
 f.state.row={...row,vip:1};
 assert.equal(await f.port().sessions.resolve('verified.jwt.token'),null);
});
test('checkout and restore require separate signed server deployment gates',async()=>{
 const f=fixture(),p=f.port();
 const owner=await p.sessions.resolve('verified.jwt.token');
 for(const field of ['providerVerified','ledgerVerified','notificationWorkerReady']){
  const denied=f.port({...config,[field]:false});
  const result=await denied.readContext(owner);
  assert.equal(result.checkoutAvailable,false);
  assert.equal(result.restoreAvailable,false);
  assert.equal(result.supporterAvailable,false);
 }
 let v=await f.port({...config,checkoutReleased:false}).readContext(owner);
 assert.equal(v.checkoutAvailable,false);assert.equal(v.restoreAvailable,true);
 v=await f.port({...config,restoreReleased:false}).readContext(owner);
 assert.equal(v.checkoutAvailable,true);assert.equal(v.restoreAvailable,false);
 v=await f.port({...config,subscriptionSettlementVerified:false}).readContext(owner);
 assert.equal(v.supporterAvailable,false);
 v=await f.port({...config,supporterConfirmed:false}).readContext(owner);
 assert.equal(v.supporterAvailable,false);
});
test('changed owner token, wrong stage or unsupported SKU never unlocks billing',async()=>{
 const f=fixture(),p=f.port(),owner=await p.sessions.resolve('verified.jwt.token');
 await assert.rejects(p.readContext({...owner,expectedAppAccountToken:sessionId}),/APPLE_SESSION_REQUIRED/);
 await assert.rejects(p.readContext(owner,'supporter'),/APPLE_SESSION_REQUIRED/);
 assert.throws(()=>f.port({...config,supabaseUrl:'https://example.invalid'}),/APPLE_CONTEXT_DISABLED/);
 assert.throws(()=>f.port({...config,enabled:false}),/APPLE_CONTEXT_DISABLED/);
});
test('existing billing handler context uses the verified account-bound port without accepting client account selectors',async()=>{
 const f=fixture(),p=f.port();
 const req=body=>new Request('https://example.invalid/apple-billing',{method:'POST',
  headers:{authorization:'Bearer verified.jwt.token'},body:JSON.stringify(body)});
 const deps={config:{...config},...p};
 const good=await handleAppleBilling(req({action:'context',productId:'Supporter'}),deps);
 assert.equal(good.status,200);
 const data=await good.json();
 assert.equal(data.accountId,accountId);assert.equal(data.sessionId,sessionId);
 assert.equal(data.appAccountToken,appAccountToken);assert.equal(data.supporterAvailable,true);
 const bad=await handleAppleBilling(req({action:'context',accountId}),deps);
 assert.equal(bad.status,400);
 f.state.identity={...identity,sessionId:'00000000-0000-4000-8000-000000000099'};
 const switched=await handleAppleBilling(req({action:'context'}),deps);
 assert.equal(switched.status,200,'new session is validated separately and must not reuse stale token');
});

test('wrong context role and ambiguous commit fail closed',async()=>{
 const f=fixture();
 for(const dbIdentity of [[],[{role_name:'postgres',login_name:'postgres'}],
  [{role_name:'veldryn_apple_context_candidate',login_name:'postgres'}],
  [{role_name:'veldryn_apple_interactive_permanent_candidate',login_name:'veldryn_apple_interactive_permanent_login'}]]){
  f.state.dbIdentity=dbIdentity;
  assert.equal(await f.port().sessions.resolve('verified.jwt.token'),null);
 }
 assert.equal(f.state.calls.length,0);
 f.state.dbIdentity=undefined;f.state.commit='ROLLBACK';
 assert.equal(await f.port().sessions.resolve('verified.jwt.token'),null);
 assert.throws(()=>f.port({...config,contextIdentityVerified:false}),/APPLE_CONTEXT_DISABLED/);
});
