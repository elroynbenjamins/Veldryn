// Review-only server orchestration; not an HTTP endpoint.
// All ports are trusted server adapters. No caller-supplied account or subject.
// consumeChallenge MUST atomically consume a live, unexpired, single-use challenge
// bound to the exact session, account, fenced stage-zero job and Apple subject.
// persistGrant MUST recheck all those bindings and commit once without overwriting.
import {exchangeAppleDeletionGrant} from './apple-deletion-grant.mjs';
import {sealAppleErasureGrant} from './apple-erasure-grant-envelope.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const safe=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[\x00-\x20\x7f]/.test(x);
import {appleErasureScopeEnabled,appleErasureAccountAllowed} from './apple-erasure-scope.mjs';
export function createAppleErasureCaptureStage({config,consumeChallenge,persistGrant,resolveEncryptionKey,fetcher=fetch}){
 if([consumeChallenge,persistGrant,resolveEncryptionKey,fetcher].some(p=>typeof p!=='function'))throw Error('APPLE_CAPTURE_CONFIGURATION');
 return async function capture(verifiedSession,input){
  if(!appleErasureScopeEnabled(config))return {status:'unavailable'};
  // verifiedSession must originate in the host's live verified Auth session,
  // not in parsed request JSON. Challenge storage independently checks it.
  if(!appleErasureAccountAllowed(config,verifiedSession?.accountId)||!uuid(verifiedSession?.sessionId)||
   !uuid(input?.challengeId)||!safe(input?.identityToken,16384)||!safe(input?.authorizationCode,4096))
   return {status:'denied'};
  let challenge,key;
  try{
   key=await resolveEncryptionKey();
   if(!/^[A-Za-z0-9_-]{1,64}$/.test(key?.keyId??'')||key?.key?.type!=='secret'||
    key.key.extractable!==false||key.key.algorithm?.name!=='AES-GCM'||key.key.algorithm?.length!==256||
    !key.key.usages?.includes('encrypt'))return {status:'unavailable'};
   challenge=await consumeChallenge({accountId:verifiedSession.accountId,sessionId:verifiedSession.sessionId,challengeId:input.challengeId});
  }catch{return {status:'unavailable'};}
  if(challenge?.consumed!==true||challenge.challengeId!==input.challengeId||
   challenge.accountId!==verifiedSession.accountId||challenge.sessionId!==verifiedSession.sessionId||
   !uuid(challenge.requestId)||!safe(challenge.subject,512)||!/^[a-f0-9]{64}$/.test(challenge.rawNonce??'')||
   !Number.isSafeInteger(challenge.revision)||challenge.revision<0)return {status:'denied'};
  const context={accountId:challenge.accountId,requestId:challenge.requestId,subject:challenge.subject};
  try{
   const grant=await exchangeAppleDeletionGrant(config,{expectedSubject:context.subject,rawNonce:challenge.rawNonce,
    identityToken:input.identityToken,authorizationCode:input.authorizationCode},fetcher);
   const envelope=await sealAppleErasureGrant(context,grant,key.keyId,key.key);
   const receipt=await persistGrant({...context,sessionId:challenge.sessionId,challengeId:challenge.challengeId,revision:challenge.revision,envelope});
   if(receipt?.committed===true&&receipt.accountId===context.accountId&&receipt.requestId===context.requestId&&
    receipt.challengeId===challenge.challengeId)return {status:'captured'};
  }catch{/* Code might have been consumed. Never blindly retry or expose provider/DB errors. */}
  return {status:'reconcile_or_fresh_authorization'};
 };
}
