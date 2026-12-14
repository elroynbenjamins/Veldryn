// Unmounted staging candidate. No Deno.serve, credentials or automatic erasure.
// The only public-facing data would be a short-lived challenge or coarse status.
// All ownership comes from verified Auth and the private PostgreSQL job.
import {createAppleErasureApprovalStage,createAppleErasureApprovalStore} from './apple-erasure-approval-stage.mjs';
import {createAppleErasureCaptureStage} from './apple-erasure-capture-stage.mjs';
import {createAppleErasureCaptureStore} from './apple-erasure-postgres-store.mjs';
import {appleErasureScopeEnabled,appleErasureAccountAllowed} from './apple-erasure-scope.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const safe=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[\x00-\x20\x7f]/.test(x);
const enabled=appleErasureScopeEnabled;
const reply=(status,body,extra={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...extra}});
const denied=()=>reply(403,{status:'denied'});
const unavailable=()=>reply(503,{status:'unavailable'});
async function readBody(request){
 const max=24576,declared=request.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max))throw Error('body');
 const reader=request.body?.getReader();
 if(!reader)throw Error('body');
 let count=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   count+=value.byteLength;if(count>max){void reader.cancel().catch(()=>{});throw Error('body');}
   text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
  const data=JSON.parse(text);
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('body');
  return data;
 }finally{reader.releaseLock();}
}
const exact=(value,keys)=>Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
function validBody(body){
 switch(body.action){
  case 'approval_challenge':return exact(body,['action','confirmation'])&&body.confirmation==='DELETE ACCOUNT';
  case 'approve':return exact(body,['action','confirmation','challengeId','identityToken'])&&body.confirmation==='DELETE ACCOUNT'&&uuid(body.challengeId)&&safe(body.identityToken,16384);
  case 'issue':return exact(body,['action']);
  case 'receipt':return exact(body,['action','challengeId'])&&uuid(body.challengeId);
  case 'capture':return exact(body,['action','challengeId','identityToken','authorizationCode'])&&
   uuid(body.challengeId)&&safe(body.identityToken,16384)&&safe(body.authorizationCode,4096);
  default:return false;
 }
}
/** Trusted server SDK only. getClaims verifies the JWT cryptographically.
 * getUser separately confirms account/identity. Private SQL checks the
 * exact live session, consumed approval, fence and revision for every action.
 */
export function createAppleErasureSessionVerifier({config,auth,now=Date.now}){
 if(typeof auth?.getClaims!=='function'||typeof auth?.getUser!=='function')throw Error('APPLE_ERASURE_AUTH_CONFIGURATION');
 return async token=>{
  if(!enabled(config)||typeof token!=='string'||!/^[-A-Za-z0-9_.]{1,16384}$/.test(token))return null;
  try{
   const {data:c,error:ce}=await auth.getClaims(token),claims=c?.claims,t=now();
   if(ce||!claims||!Number.isSafeInteger(t)||claims.iss!==config.supabaseUrl+'/auth/v1'||
    claims.aud!=='authenticated'||claims.role!=='authenticated'||claims.is_anonymous!==false||
    !appleErasureAccountAllowed(config,claims.sub)||!uuid(claims.session_id)||!Number.isSafeInteger(claims.exp)||claims.exp*1000<=t||
    !Number.isSafeInteger(claims.iat)||claims.iat*1000>t+60000)return null;
   const {data:u,error:ue}=await auth.getUser(token),user=u?.user;
   if(ue||user?.id!==claims.sub||user.is_anonymous!==false||
    !Array.isArray(user.identities)||user.identities.filter(i=>i?.provider==='apple').length!==1)return null;
   if(claims.exp*1000<=now())return null;
   return {accountId:claims.sub,sessionId:claims.session_id,expiresAtMs:claims.exp*1000};
  }catch{return null;}
 };
}
/** Pure HTTP boundary; rate reservation MUST be a durable, atomic private DB
 * operation (never a per-instance map). No arbitrary account/subject inputs. */
export function createAppleErasureCaptureHttp({config,verifySession,store,capture,approval,now=Date.now}){
 if(typeof verifySession!=='function'||typeof capture!=='function'||!['reserveAttempt','issueChallenge','readCaptureReceipt'].every(k=>typeof store?.[k]==='function'))
  throw Error('APPLE_ERASURE_HTTP_CONFIGURATION');
 return async request=>{
  if(!enabled(config))return reply(404,{status:'unavailable'});
  if(request.method!=='POST')return reply(405,{status:'denied'},{allow:'POST'});
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply(415,{status:'denied'});
  const header=request.headers.get('authorization')??'',match=/^Bearer ([-A-Za-z0-9_.]{1,16384})$/.exec(header);
  if(!match)return reply(401,{status:'denied'});
  let session;
  try{session=await verifySession(match[1]);}catch{return unavailable();}
  if(!appleErasureAccountAllowed(config,session?.accountId)||!uuid(session?.sessionId)||!Number.isSafeInteger(session?.expiresAtMs)||session.expiresAtMs<=now())return reply(401,{status:'denied'});
  let body;
  try{body=await readBody(request);if(!validBody(body))throw Error('body');}
  catch{return reply(400,{status:'denied'});}
  if(session.expiresAtMs<=now())return reply(401,{status:'denied'});
  try{
   // Approval is before the account fence exists. The operator issues exactly
   // one time-limited challenge; consume is atomic before provider verification.
   // Approval cannot create a deletion job, and uses a separate restricted port.
   if(body.action==='approval_challenge'||body.action==='approve'){
    if(typeof approval?.readChallenge!=='function'||typeof approval?.verify!=='function')return denied();
    if(body.action==='approval_challenge'){
     const c=await approval.readChallenge(session);
     const expiry=Date.parse(c?.expiresAt??''),current=now();
     if(!uuid(c?.challengeId)||! /^[a-f0-9]{64}$/.test(c?.rawNonce??'')||!Number.isFinite(expiry)||expiry<=current||expiry>current+300000)return denied();
     return reply(200,{status:'challenge',challengeId:c.challengeId,rawNonce:c.rawNonce,expiresAt:c.expiresAt});
    }
    const result=await approval.verify(session,{challengeId:body.challengeId,identityToken:body.identityToken});
    if(result?.status==='approved')return reply(200,{status:'approved'});
    return result?.status==='denied'?denied():reply(409,{status:'reconcile'});
   }
   const attempt=await store.reserveAttempt(session,body.action);
   if(attempt==='limited')return reply(429,{status:'limited'},{'retry-after':'300'});
   if(attempt!=='allowed')return denied();
   if(session.expiresAtMs<=now())return reply(401,{status:'denied'});
   if(body.action==='issue'){
    const c=await store.issueChallenge(session);
    const expiry=Date.parse(c?.expiresAt??''),current=now();
    if(!uuid(c?.challengeId)||! /^[a-f0-9]{64}$/.test(c?.rawNonce??'')||!Number.isFinite(expiry)||expiry<=current||expiry>current+300000)return denied();
    return reply(200,{status:'challenge',challengeId:c.challengeId,rawNonce:c.rawNonce,expiresAt:c.expiresAt});
   }
   const readback=async()=>{
    const r=await store.readCaptureReceipt({...session,challengeId:body.challengeId});
    return r?.committed===true&&r.accountId===session.accountId&&r.challengeId===body.challengeId&&uuid(r.requestId);
   };
   if(body.action==='receipt')return reply(200,{status:await readback()?'captured':'not_confirmed'});
   // A lost response must not trigger another Apple exchange.
   if(await readback())return reply(200,{status:'captured'});
   if(session.expiresAtMs<=now())return reply(401,{status:'denied'});
   const result=await capture(session,{challengeId:body.challengeId,identityToken:body.identityToken,authorizationCode:body.authorizationCode});
   if(result?.status==='captured')return reply(200,{status:'captured'});
   if(result?.status==='reconcile_or_fresh_authorization'){
    try{if(await readback())return reply(200,{status:'captured'});}catch{}
    return reply(409,{status:'reconcile_or_fresh_authorization'});
   }
   return result?.status==='denied'?denied():unavailable();
  }catch{return unavailable();}
 };
}
/** Unmounted composition point: supplied trusted SDK, restricted pool and
 * secret-backed non-extractable encryption key provider. Never call with a
 * client-created SDK or a service-role key in the mobile bundle. */
export function createStagingAppleErasureCaptureHandler({config,auth,pool,approvalPool,resolveEncryptionKey,fetcher=fetch,now=Date.now}){
 const store=createAppleErasureCaptureStore({pool});
 const verifySession=createAppleErasureSessionVerifier({config,auth,now});
 const capture=createAppleErasureCaptureStage({config,consumeChallenge:store.consumeChallenge,persistGrant:store.persistGrant,resolveEncryptionKey,fetcher});
 const approvalStore=approvalPool?createAppleErasureApprovalStore({pool:approvalPool}):null;
 const approval=approvalStore?{readChallenge:approvalStore.readChallenge,verify:createAppleErasureApprovalStage({config,...approvalStore,fetcher,now})}:undefined;
 return createAppleErasureCaptureHttp({config,verifySession,store,capture,approval,now});
}
