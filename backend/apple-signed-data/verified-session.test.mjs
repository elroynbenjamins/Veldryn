import test from 'node:test';
import assert from 'node:assert/strict';
import {createVerifiedAppleBillingSession,createAppleSandboxBillingAccountAdapters} from './verified-session.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const accountId='00000000-0000-4000-8000-000000000001';
const sessionId='00000000-0000-4000-8000-000000000002';
const now=1800000000000;
const claims={iss:stage+'/auth/v1',aud:'authenticated',role:'authenticated',
 sub:accountId,session_id:sessionId,exp:1800003600,iat:1799999900,is_anonymous:false};
const user={id:accountId,is_anonymous:false,email_confirmed_at:'2026-12-01T10:00:00Z',
 identities:[{provider:'email'}]};
function fixture(){
 const state={claims:{...claims},user:{...user},claimsError:null,userError:null,calls:[]};
 const auth={
  getClaims:async accessToken=>{state.calls.push(['getClaims',accessToken]);return {data:{claims:state.claims},error:state.claimsError}},
  getUser:async accessToken=>{state.calls.push(['getUser',accessToken]);return {data:{user:state.user},error:state.userError}}
 };
 const create=()=>createVerifiedAppleBillingSession({config:{enabled:true,supabaseUrl:stage},auth,now:()=>now});
 return {state,auth,create};
}
test('cryptographically verified linked Auth identity yields bounded live session',async()=>{
 const f=fixture(),verify=f.create();
 assert.deepEqual(await verify('header.payload.signature'),
  {accountId,sessionId,expiresAtMs:1800003600000,signatureVerified:true,recoveryVerified:true,isAnonymous:false});
 assert.deepEqual(f.state.calls,[['getClaims','header.payload.signature'],['getUser','header.payload.signature']]);
});
test('unsigned, expired, wrong issuer, audience, session or anonymous JWT never contacts getUser',async()=>{
 const f=fixture(),verify=f.create();
 for(const patch of [{iss:'https://example.invalid/auth/v1'},{aud:'anon'},{role:'anon'},
  {exp:1799999999},{iat:1800002000},{session_id:'not-uuid'},{sub:'not-uuid'},{is_anonymous:true}]){
  f.state.claims={...claims,...patch};f.state.calls=[];
  assert.equal(await verify('header.payload.signature'),null);
  assert.equal(f.state.calls.filter(x=>x[0]==='getUser').length,0);
 }
 f.state.claims={...claims};f.state.calls=[];
 assert.equal(await verify('malformed token'),null);assert.equal(f.state.calls.length,0);
});
test('Auth server rejection and mismatched account do not authorize billing',async()=>{
 const f=fixture(),verify=f.create();
 f.state.claimsError={message:'invalid token'};
 assert.equal(await verify('header.payload.signature'),null);
 f.state.claimsError=null;f.state.userError={message:'stale session'};
 assert.equal(await verify('header.payload.signature'),null);
 f.state.userError=null;f.state.user={...user,id:sessionId};
 assert.equal(await verify('header.payload.signature'),null);
 f.state.user={...user,is_anonymous:true};
 assert.equal(await verify('header.payload.signature'),null);
});
test('server-owned linked Apple or Google identity works without a confirmed email',async()=>{
 const f=fixture(),verify=f.create();
 f.state.user={...user,email_confirmed_at:null,identities:[{provider:'apple'}]};
 assert.equal((await verify('header.payload.signature'))?.recoveryVerified,true);
 f.state.user={...user,email_confirmed_at:null,identities:[{provider:'google'}]};
 assert.equal((await verify('header.payload.signature'))?.recoveryVerified,true);
});
test('unverified email, no identity and user_metadata hints cannot fake account recovery',async()=>{
 const f=fixture(),verify=f.create();
 for(const identities of [[],[{provider:'email'}],[{provider:'unknown'}]]){
  f.state.user={...user,email_confirmed_at:null,identities,
   user_metadata:{provider:'apple',email_verified:true}};
  assert.equal(await verify('header.payload.signature'),null);
 }
});
test('fail closed when wrong project, SDK methods or disabled config are used',()=>{
 const f=fixture(),args={auth:f.auth,now:()=>now};
 assert.throws(()=>createVerifiedAppleBillingSession({...args,config:{enabled:true,supabaseUrl:'https://example.invalid'}}),/DISABLED/);
 assert.throws(()=>createVerifiedAppleBillingSession({...args,config:{enabled:false,supabaseUrl:stage}}),/DISABLED/);
 assert.throws(()=>createVerifiedAppleBillingSession({...args,auth:{},config:{enabled:true,supabaseUrl:stage}}),/DISABLED/);
});

test('verified Auth composes with the private account-context reader, without client-owned IDs',async()=>{
 const f=fixture(),calls=[];
 const db={connect:async()=>({query:async(sql,args)=>{
  if(sql.includes('current_user::text'))return {rows:[{role_name:'veldryn_apple_context_candidate',login_name:'veldryn_apple_context_login'}]};
  if(sql==='COMMIT')return {command:'COMMIT'};
  if(!sql.includes('private.apple_current_context_candidate'))return {command:sql};
  calls.push({sql,args});
  return {rows:[{app_account_token:'00000000-0000-4000-8000-000000000003',vip:false,vip_plus:true,supporter:false}]};
 },release(){}})};
 const ctx=createAppleSandboxBillingAccountAdapters({
  config:{enabled:true,supabaseUrl:stage,contextIdentityVerified:true,checkoutReleased:false,restoreReleased:false},
  auth:f.auth,db,now:()=>now
 });
 const owner=await ctx.sessions.resolve('header.payload.signature');
 assert.equal(owner.accountId,accountId);
 assert.equal(owner.sessionId,sessionId);
 assert.equal(owner.expectedAppAccountToken,'00000000-0000-4000-8000-000000000003');
 const status=await ctx.readContext(owner,'vipplus');
 assert.equal(status.vipPlus,true);assert.equal(status.checkoutAvailable,false);
 assert.equal(status.restoreAvailable,false);
 assert.deepEqual(calls.map(x=>x.args),[[accountId,sessionId],[accountId,sessionId]]);
});
