// REVIEW ONLY. Trusted in-process execution; never expose this as a route.
// Global Auth sign-out is not JWT invalidation. Do not retain a bearer in
// job state, evidence, logs or a retry queue. Store ports must be durable.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const validLease=l=>uuid(l?.accountId)&&uuid(l?.requestId)&&uuid(l?.token)&&Number.isSafeInteger(l.revision)&&l.revision>=0&&l.step==='revoke_sessions'&&l.operationKey===l.accountId+':'+l.requestId+':revoke_sessions';
const bound=(r,l)=>r?.accountId===l.accountId&&r.requestId===l.requestId&&r.revision===l.revision&&r.operationKey===l.operationKey&&r.token===l.token;
const ready=(r,l)=>bound(r,l)&&r.leaseCurrent===true&&r.writeFenced===true&&r.allWriterPathsFenced===true&&r.newSessionsDenied===true&&r.staleJwtWritesDenied===true;
const absent=(r,l)=>ready(r,l)&&r.sessionsAbsent===true&&r.refreshTokensAbsent===true;
/**
 * store.observe: committed, independent session/refresh-token and fence evidence.
 * store.reserveCommitted: one-shot durable reservation for this operation key,
 * across attempts; returns bound receipt, never retry ambiguous effects.
 * store.recordVerified: commit worker advancement, recheck all proofs under
 * the trusted DB gate. No client-supplied evidence booleans are accepted.
 * verifyBearer: trusted verification of SAME JWT, with live session binding.
 * admin: trusted server-only Auth Admin API, no credential in source.
 */
export function createErasureSessionRevoker({store,verifyBearer,admin}){
 if(!store||!['observe','reserveCommitted','recordVerified'].every(k=>typeof store[k]==='function')||typeof verifyBearer!=='function'||typeof admin?.signOut!=='function')throw Error('SESSION_REVOCATION_CONFIGURATION');
 const review=()=>({status:'review_required'});
 return async({lease,bearer}={})=>{
  if(!validLease(lease))return review();
  const l=Object.freeze({...lease});
  try{
   let observed=await store.observe(l);
   if(!ready(observed,l))return review();
   if(!absent(observed,l)){
    if(typeof bearer!=='string'||bearer.length>16384||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(bearer))return {status:'fresh_authorization_required'};
    const identity=await verifyBearer(bearer);
    if(identity?.accountId!==l.accountId||!uuid(identity.sessionId)||identity.live!==true)return review();
    const reservation=await store.reserveCommitted(l,identity.sessionId);
    if(!bound(reservation,l)||reservation.sessionId!==identity.sessionId||!uuid(reservation.reservationId)||reservation.reserved!==true)return review();
    observed=await store.observe(l);
    if(!ready(observed,l))return review();
    if(!absent(observed,l)){
     // Provider acknowledgment/error is not proof; a timeout may have had
     // an effect. Never dispatch again automatically after reservation.
     try{await admin.signOut(bearer,'global');}catch{/* independently observe */}
    }
    observed=await store.observe(l);
   }
   if(!absent(observed,l))return review();
   // Only the durable writer can advance. No provider response, raw JWT,
   // session identifier or credentials are recorded as stage evidence.
   if(await store.recordVerified(l,{serverVerified:true,sessionsRevoked:true,staleJwtWritesDenied:true,operationKey:l.operationKey,revision:l.revision})!==true)return review();
   return {status:'session_absence_recorded'};
  }catch{return review();}
 };
}
