// Unmounted pre-fence reauthentication adapter. No job creation or deletion.
import {verifyAppleErasureApproval} from './apple-deletion-grant.mjs';
const staging='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
const safe=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[\x00-\x20\x7f]/.test(x);
export function createAppleErasureApprovalStage({config,consumeChallenge,recordApproval,fetcher=fetch,now=Date.now}){
 if(typeof consumeChallenge!=='function'||typeof recordApproval!=='function')throw Error('APPLE_APPROVAL_CONFIGURATION');
 return async (session,input)=>{
  if(config?.enabled!==true||config?.supabaseUrl!==staging||config?.clientId!=='com.elroybenjamins.veldryn')return {status:'unavailable'};
  if(!uuid(session?.accountId)||!uuid(session?.sessionId)||!Number.isSafeInteger(session.expiresAtMs)||session.expiresAtMs<=now()||
   !uuid(input?.challengeId)||!safe(input?.identityToken,16384))return {status:'denied'};
  try{
   const q=await consumeChallenge({accountId:session.accountId,sessionId:session.sessionId,challengeId:input.challengeId});
   if(q?.consumed!==true||q.accountId!==session.accountId||q.sessionId!==session.sessionId||q.challengeId!==input.challengeId||
    !uuid(q.requestId)||!safe(q.subject,512)||!/^[a-f0-9]{64}$/.test(q.rawNonce??''))return {status:'denied'};
   await verifyAppleErasureApproval(config,{expectedSubject:q.subject,rawNonce:q.rawNonce,identityToken:input.identityToken},fetcher);
   if(session.expiresAtMs<=now())return {status:'denied'};
   // Record only a fresh approval, never start erasure. No client proof flags.
   const recorded=await recordApproval({accountId:q.accountId,sessionId:q.sessionId,requestId:q.requestId,challengeId:q.challengeId,subject:q.subject});
   return {status:recorded===true?'approved':'reconcile'};
  }catch{return {status:'reconcile'};}
 };
}
export function createAppleErasureApprovalStore({pool}){
 if(typeof pool?.query!=='function')throw Error('APPLE_APPROVAL_CONFIGURATION');
 const read=async(sql,args,key)=>{
  const result=await pool.query(sql,args);
  if(!Array.isArray(result?.rows)||result.rows.length!==1||!Object.hasOwn(result.rows[0],key))throw Error('APPLE_APPROVAL_UNAVAILABLE');
  return result.rows[0][key];
 };
 return Object.freeze({
  async readChallenge(q){
   if(!uuid(q?.accountId)||!uuid(q?.sessionId))throw Error('APPLE_APPROVAL_UNAVAILABLE');
   return read('select private.apple_erasure_read_approval_challenge_candidate($1::uuid,$2::uuid) as challenge',[q.accountId,q.sessionId],'challenge');
  },
  async consumeChallenge(q){
   if(!uuid(q?.accountId)||!uuid(q?.sessionId)||!uuid(q?.challengeId))throw Error('APPLE_APPROVAL_UNAVAILABLE');
   return read('select private.apple_erasure_consume_approval_candidate($1::uuid,$2::uuid,$3::uuid) as challenge',[q.accountId,q.sessionId,q.challengeId],'challenge');
  },
  async recordApproval(q){
   if(!uuid(q?.accountId)||!uuid(q?.sessionId)||!uuid(q?.requestId)||!uuid(q?.challengeId)||!safe(q?.subject,512))throw Error('APPLE_APPROVAL_UNAVAILABLE');
   return await read('select private.apple_erasure_record_approval_candidate($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::text) as recorded',[q.accountId,q.sessionId,q.requestId,q.challengeId,q.subject],'recorded')===true;
  }
 });
}
