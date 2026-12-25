// Unmounted QA-only flow. No UI, hosted endpoint or release activation implied.
import {Platform} from 'react-native';
import {appleAccountLinkingEnabled,requestNativeAppleDeletionIdentity} from './apple-signin';
import {supabase,supabasePublicEndpoint,supabasePublicKey,edgeFunctionRegionHeaders} from './supabase';
declare const process:{env:Record<string,string|undefined>};
const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const enabled=()=>Platform.OS==='ios'&&appleAccountLinkingEnabled&&process.env.EXPO_PUBLIC_APPLE_DELETION_QA_ENABLED==='true'&&
 process.env.EXPO_PUBLIC_RELEASE_CHANNEL==='staging'&&supabasePublicEndpoint===STAGING&&!!supabasePublicKey;
type Owner={accountId:string;sessionId:string};
type Credential={owner:Owner;token:string};
export type AppleDeletionCaptureResult=
 |{status:'captured'|'cancelled'}
 |{status:'reconcile';challengeId:string}
 |{status:'unavailable'};
const same=(a:Owner,b:Owner)=>a.accountId===b.accountId&&a.sessionId===b.sessionId;
function client(){if(!enabled()||!supabase)throw Error('APPLE_DELETION_QA_DISABLED');return supabase;}
async function credential(accountId:string):Promise<Credential>{
 const c=client(),{data,error}=await c.auth.getSession(),session=data.session;
 if(error||!session||session.user.id!==accountId||session.user.is_anonymous!==false)throw Error('APPLE_DELETION_SESSION_CHANGED');
 const {data:verified,error:verifyError}=await c.auth.getClaims(session.access_token),claims=verified?.claims;
 if(verifyError||!claims||claims.sub!==accountId||!UUID.test(accountId)||typeof claims.session_id!=='string'||!UUID.test(claims.session_id)||
  claims.iss!==STAGING+'/auth/v1'||claims.aud!=='authenticated'||claims.role!=='authenticated'||
  typeof claims.exp!=='number'||claims.exp*1000<=Date.now())throw Error('APPLE_DELETION_SESSION_CHANGED');
 return {owner:{accountId,sessionId:claims.session_id},token:session.access_token};
}
async function invoke(owner:Owner,body:Record<string,unknown>){
 const before=await credential(owner.accountId);
 if(!same(owner,before.owner))throw Error('APPLE_DELETION_SESSION_CHANGED');
 // Explicit bearer for the original session. Never send accountId, sessionId,
 // subject or provider credentials to an arbitrary URL or a redirected route.
 const response=await fetch(STAGING+'/functions/v1/apple-erasure-capture',{
  method:'POST',headers:{...edgeFunctionRegionHeaders,'content-type':'application/json',apikey:supabasePublicKey!,authorization:'Bearer '+before.token},
  body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000),
 });
 const after=await credential(owner.accountId);
 if(!same(owner,after.owner))throw Error('APPLE_DELETION_SESSION_CHANGED');
 if(!response.ok&&response.status!==409)throw Error('APPLE_DELETION_RESPONSE_UNAVAILABLE');
 const value:unknown=await response.json();
 if(!object(value)||typeof value.status!=='string')throw Error('APPLE_DELETION_RESPONSE_UNAVAILABLE');
 return value;
}
let active=false;
/** Challenges live at most five minutes. Only the time passed on this device is measured:
 * the server enforces its own expiry, and a wrong device clock must not block a deletion. */
const challengeStale=(issuedAt:number)=>Date.now()-issuedAt>=300_000;

/** Called only after an operator-reviewed, fenced deletion job exists.
 * Does not submit an erasure request, create an account, sign in, or delete.
 * A lost capture response is reconciled by receipt only, never automatic
 * retransmission of the Apple authorization code. No local persistence.
 */
export async function captureAppleDeletionAuthorization(accountId:string):Promise<AppleDeletionCaptureResult>{
 if(!enabled()||active)return {status:'unavailable'};
 active=true;
 try{
  const {owner}=await credential(accountId),issuedAt=Date.now(),challenge=await invoke(owner,{action:'issue'});
  const challengeId=challenge.challengeId,nonce=challenge.rawNonce,expiry=Date.parse(typeof challenge.expiresAt==='string'?challenge.expiresAt:'');
  if(challenge.status!=='challenge'||typeof challengeId!=='string'||!UUID.test(challengeId)||
   typeof nonce!=='string'||!/^[a-f0-9]{64}$/.test(nonce)||!Number.isFinite(expiry))return {status:'unavailable'};
  const before=await credential(accountId);
  if(!same(owner,before.owner))return {status:'unavailable'};
  const identity=await requestNativeAppleDeletionIdentity(nonce);
  const after=await credential(accountId);
  if(!same(owner,after.owner))return {status:'unavailable'};
  if(!identity)return {status:'cancelled'};
  if(challengeStale(issuedAt))return {status:'unavailable'};
  try{
   const result=await invoke(owner,{action:'capture',challengeId,identityToken:identity.identityToken,authorizationCode:identity.authorizationCode});
   if(result.status==='captured')return {status:'captured'};
  }catch{/* Outcome uncertain: read receipt, not the code again. */}
  try{
   const readback=await invoke(owner,{action:'receipt',challengeId});
   if(readback.status==='captured')return {status:'captured'};
  }catch{/* Keep review required. */}
  return {status:'reconcile',challengeId};
 }catch{return {status:'unavailable'};}
 finally{active=false;}
}

/** Operator-issued, pre-fence reauthentication. Does not create an erasure
 * request, start a job or send the unused native authorization code.
 * The existing typed confirmation is required again for this deliberate step.
 */
export async function verifyAppleDeletionApproval(accountId:string,confirmation:string):Promise<'approved'|'cancelled'|'reconcile'|'unavailable'>{
 if(!enabled()||active||confirmation!=='DELETE ACCOUNT')return 'unavailable';
 active=true;
 try{
  const {owner}=await credential(accountId),issuedAt=Date.now(),challenge=await invoke(owner,{action:'approval_challenge',confirmation});
  const challengeId=challenge.challengeId,nonce=challenge.rawNonce,expiry=Date.parse(typeof challenge.expiresAt==='string'?challenge.expiresAt:'');
  if(challenge.status!=='challenge'||typeof challengeId!=='string'||!UUID.test(challengeId)||
   typeof nonce!=='string'||!/^[a-f0-9]{64}$/.test(nonce)||!Number.isFinite(expiry))return 'unavailable';
  if(!same(owner,(await credential(accountId)).owner))return 'unavailable';
  const identity=await requestNativeAppleDeletionIdentity(nonce);
  if(!same(owner,(await credential(accountId)).owner)||challengeStale(issuedAt))return 'unavailable';
  if(!identity)return 'cancelled';
  try{
   const result=await invoke(owner,{action:'approve',confirmation,challengeId,identityToken:identity.identityToken});
   return result.status==='approved'?'approved':'reconcile';
  }catch{return 'reconcile';}
 }catch{return 'unavailable';}
 finally{active=false;}
}
