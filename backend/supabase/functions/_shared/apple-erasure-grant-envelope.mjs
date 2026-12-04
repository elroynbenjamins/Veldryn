// Server-only candidate. No route, database adapter or key material is included.
// AES-GCM envelope binds the grant to the server-owned job/account/subject.
// Callers MUST load context from a verified deletion job, not a request body.
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KID=/^[A-Za-z0-9_-]{1,64}$/;
const valid=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&!/[\x00-\x20\x7f]/.test(s);
const fail=()=>new Error('APPLE_GRANT_ENVELOPE_INVALID');
function context(c){
 if(!UUID.test(c?.accountId??'')||!UUID.test(c?.requestId??'')||!valid(c?.subject,512))throw fail();
 return [c.accountId.toLowerCase(),c.requestId.toLowerCase(),c.subject];
}
function keyOk(key,usage){
 if(key?.type!=='secret'||key.extractable!==false||key.algorithm?.name!=='AES-GCM'||key.algorithm?.length!==256||!key.usages?.includes(usage))throw fail();
}
function aad(c,kid){return enc.encode(JSON.stringify(['veldryn.apple-erasure-grant',1,kid,...context(c)]))}
function b64(bytes){return btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_')}
function unb64(s,max){
 if(typeof s!=='string'||s.length>max||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw fail();
 const result=Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
 if(b64(result)!==s)throw fail();
 return result;
}
function grantOk(c,g){
 if(g?.subject!==c.subject||!valid(g.token,16384)||!['refresh_token','access_token'].includes(g.tokenType))throw fail();
}
export async function sealAppleErasureGrant(c,g,kid,key){
 try{
  context(c);grantOk(c,g);if(!KID.test(kid??''))throw fail();keyOk(key,'encrypt');
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const data=enc.encode(JSON.stringify({token:g.token,tokenType:g.tokenType}));
  const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:aad(c,kid),tagLength:128},key,data));
  return {version:1,keyId:kid,nonce:b64(nonce),ciphertext:b64(cipher)};
 }catch{throw fail();}
}
export async function openAppleErasureGrant(c,e,resolveKey){
 try{
  context(c);if(e?.version!==1||!KID.test(e.keyId??''))throw fail();
  const nonce=unb64(e.nonce,16),cipher=unb64(e.ciphertext,100000);
  if(nonce.length!==12||cipher.length<17)throw fail();
  const key=await resolveKey(e.keyId);keyOk(key,'decrypt');
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce,additionalData:aad(c,e.keyId),tagLength:128},key,cipher);
  const g={...JSON.parse(dec.decode(plain)),subject:c.subject};grantOk(c,g);
  return {subject:c.subject,token:g.token,tokenType:g.tokenType};
 }catch{throw fail();}
}
// Worker policy only: durable acknowledgment MUST be committed before deleting
// encrypted grant material. An HTTP error or a crash cannot advance the job.
export function appleErasureDisposition(observation){
 switch(observation?.kind){
  case 'revocation_acknowledged':
   if(observation.serverVerified===true&&observation.durableReceipt===true)
    return {action:'advance',providerDisposition:'revoked',providerDispositionVerified:true};
   return {action:'reconcile'};
  case 'not_linked':
   return observation.serverVerified===true&&observation.identityInventoryComplete===true?
    {action:'advance',providerDisposition:'not_linked',providerDispositionVerified:true}:{action:'review'};
  case 'credentials_unavailable':
   // A transient failure, invalid_grant, missing key or timeout is not proof.
   return observation.serverVerified===true&&observation.recoveryExhausted===true&&
    observation.permanentUnavailabilityVerified===true&&observation.manualFallbackApproved===true&&observation.userGuidanceRecorded===true?
    {action:'advance',providerDisposition:'unavailable_documented',providerDispositionVerified:true}:{action:'review'};
  case 'exchange_ambiguous':return {action:'fresh_authorization_or_reconcile'};
  case 'revocation_ambiguous':return {action:'reconcile'};
  case 'provider_unavailable':return {action:'retry'};
  case 'fresh_authorization_required':return {action:'fresh_authorization_or_reconcile'};
  default:return {action:'review'};
 }
}
