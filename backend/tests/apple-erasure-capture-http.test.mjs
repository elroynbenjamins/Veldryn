import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleErasureCaptureHttp,createAppleErasureSessionVerifier} from '../supabase/functions/_shared/apple-erasure-capture-http.mjs';
const a='00000000-0000-4000-8000-000000000001',s='00000000-0000-4000-8000-000000000002',c='00000000-0000-4000-8000-000000000003',r='00000000-0000-4000-8000-000000000004';
const config={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',clientId:'com.elroybenjamins.veldryn'};
const t=Date.UTC(2026,11,14,12),now=()=>t;
const session={accountId:a,sessionId:s,expiresAtMs:t+300000};
const claims={iss:config.supabaseUrl+'/auth/v1',aud:'authenticated',role:'authenticated',is_anonymous:false,sub:a,session_id:s,exp:(t+300000)/1000,iat:t/1000};
const user={id:a,is_anonymous:false,identities:[{provider:'apple'}]};
const auth=(claimsOverride={},userOverride={})=>({getClaims:async()=>({data:{claims:{...claims,...claimsOverride}},error:null}),getUser:async()=>({data:{user:{...user,...userOverride}},error:null})});
function fixture(overrides={}){
 const calls=[],state={attempt:'allowed',receipt:null,result:{status:'captured'}};
 const store={reserveAttempt:async(v,action)=>{calls.push(['rate',v,action]);return state.attempt;},
  issueChallenge:async(v)=>{calls.push(['issue',v]);return {challengeId:c,rawNonce:'a'.repeat(64),expiresAt:new Date(t+300000).toISOString(),subject:'secret'};},
  readCaptureReceipt:async(v)=>{calls.push(['receipt',v]);return state.receipt;}};
 const handler=createAppleErasureCaptureHttp({config,now,verifySession:createAppleErasureSessionVerifier({config,auth:auth(),now}),store,
  capture:async(v,input)=>{calls.push(['capture',v,input]);return state.result;},...overrides});
 return {calls,state,handler};
}
const req=(body,headers={},method='POST')=>new Request('https://example.invalid/apple-erasure',{method,headers:{'content-type':'application/json','authorization':'Bearer test.jwt.value',...headers},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
const payload={action:'capture',challengeId:c,identityToken:'signed.jwt.token',authorizationCode:'synthetic-code'};
test('verified Auth requires correct issuer, live JWT claims, exact user and Apple identity',async()=>{
 const verify=(co,uo)=>createAppleErasureSessionVerifier({config,auth:auth(co,uo),now})('test.jwt.value');
 assert.deepEqual(await verify(),session);
 for(const co of [{iss:'https://wrong.invalid/auth/v1'},{aud:'anon'},{role:'service_role'},{is_anonymous:true},{session_id:'bad'},{exp:t/1000},{iat:t/1000+61}])assert.equal(await verify(co),null);
 for(const uo of [{id:r},{is_anonymous:true},{identities:[]},{identities:[{provider:'google'}]},{identities:[{provider:'apple'},{provider:'apple'}]}])assert.equal(await verify({},uo),null);
});
test('challenge issuance is scoped, rate-guarded and response is minimized',async()=>{
 const f=fixture(),response=await f.handler(req({action:'issue'}));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(await response.json(),{status:'challenge',challengeId:c,rawNonce:'a'.repeat(64),expiresAt:new Date(t+300000).toISOString()});
 assert.deepEqual(f.calls,[['rate',session,'issue'],['issue',session]]);
});
test('reject wrong environment, unsupported method, missing auth, owner spoof and oversized input before provider dispatch',async()=>{
 const disabled=fixture({config:{...config,enabled:false}}),prod=fixture({config:{...config,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'}});
 assert.equal((await disabled.handler(req(payload))).status,404);
 assert.equal((await prod.handler(req(payload))).status,404);
 const f=fixture();
 for(const [request,status] of [[req({}, {},'GET'),405],[req({}, {'content-type':'text/plain'}),415],[req(payload,{authorization:''}),401],
 [req({...payload,accountId:r}),400],[req({...payload,subject:'forged'}),400],[req({...payload,identityToken:'a'.repeat(25000)}),400],[req('{broken'),400]])assert.equal((await f.handler(request)).status,status);
 assert.deepEqual(f.calls,[]);assert.deepEqual(disabled.calls,[]);assert.deepEqual(prod.calls,[]);
});
test('durable rate decision fails closed; only owner-bound capture dispatches',async()=>{
 const f=fixture();f.state.attempt='limited';
 const limited=await f.handler(req(payload));assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'300');
 f.state.attempt='denied';assert.equal((await f.handler(req(payload))).status,403);
 assert.ok(f.calls.every(x=>x[0]==='rate'));
 f.state.attempt='allowed';assert.deepEqual(await (await f.handler(req(payload))).json(),{status:'captured'});
 assert.deepEqual(f.calls.at(-1),['capture',session,{challengeId:c,identityToken:payload.identityToken,authorizationCode:payload.authorizationCode}]);
});
test('lost response readback does not replay provider; only matching receipt counts',async()=>{
 const f=fixture();f.state.receipt={committed:true,accountId:a,challengeId:c,requestId:r,envelope:'private'};
 assert.deepEqual(await (await f.handler(req(payload))).json(),{status:'captured'});
 assert.deepEqual(await (await f.handler(req({action:'receipt',challengeId:c}))).json(),{status:'captured'});
 assert.equal(f.calls.some(x=>x[0]==='capture'),false);
 f.state.receipt={...f.state.receipt,accountId:r};
 assert.deepEqual(await (await f.handler(req({action:'receipt',challengeId:c}))).json(),{status:'not_confirmed'});
 f.state.result={status:'reconcile_or_fresh_authorization'};
 const ambiguous=await f.handler(req(payload));assert.equal(ambiguous.status,409);
 assert.deepEqual(await ambiguous.json(),{status:'reconcile_or_fresh_authorization'});
});
test('expired session and backend failures do not leak credentials or dispatch',async()=>{
 const f=fixture({verifySession:async()=>({...session,expiresAtMs:t})});
 assert.equal((await f.handler(req(payload))).status,401);assert.equal(f.calls.length,0);
 const g=fixture({store:{reserveAttempt:async()=>{throw Error('SECRET');},issueChallenge:async()=>{},readCaptureReceipt:async()=>{}}});
 const response=await g.handler(req(payload));assert.equal(response.status,503);assert.deepEqual(await response.json(),{status:'unavailable'});
});

test('pre-fence approval requires typed confirmation and operator-issued challenge; never dispatches capture',async()=>{
 const calls=[],approval={
  readChallenge:async value=>{calls.push(['read',value]);return {challengeId:c,rawNonce:'a'.repeat(64),expiresAt:new Date(t+300000).toISOString(),subject:'private'};},
  verify:async(value,input)=>{calls.push(['verify',value,input]);return {status:'approved'};}
 };
 const f=fixture({approval});
 assert.equal((await f.handler(req({action:'approval_challenge',confirmation:'wrong'}))).status,400);
 assert.equal((await f.handler(req({action:'approve',confirmation:'DELETE ACCOUNT',challengeId:c,identityToken:'signed.jwt.token',subject:'forged'}))).status,400);
 assert.equal(calls.length,0);
 assert.deepEqual(await (await f.handler(req({action:'approval_challenge',confirmation:'DELETE ACCOUNT'}))).json(),{status:'challenge',challengeId:c,rawNonce:'a'.repeat(64),expiresAt:new Date(t+300000).toISOString()});
 assert.deepEqual(await (await f.handler(req({action:'approve',confirmation:'DELETE ACCOUNT',challengeId:c,identityToken:'signed.jwt.token'}))).json(),{status:'approved'});
 assert.deepEqual(calls,[['read',session],['verify',session,{challengeId:c,identityToken:'signed.jwt.token'}]]);
 assert.equal(f.calls.length,0,'approval must not dispatch the fenced capture path');
 const disabled=fixture();assert.equal((await disabled.handler(req({action:'approval_challenge',confirmation:'DELETE ACCOUNT'}))).status,403);
});
