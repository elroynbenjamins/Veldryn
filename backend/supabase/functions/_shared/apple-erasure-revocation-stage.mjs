// Server-only account erasure candidate. No route, scheduler or database owner.
// These ports MUST use a private durable store with transactionally fenced leases.
// A successful Apple HTTP response is not by itself permission to erase a user.
import {openAppleErasureGrant} from './apple-erasure-grant-envelope.mjs';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=value=>typeof value==='string'&&UUID.test(value);
const subjectOk=value=>typeof value==='string'&&value.length>0&&value.length<=512&&!/[\x00-\x20\x7f]/.test(value);
const result=(status,operationKey)=>({status,operationKey});

function validLease(lease){
 if(!validUuid(lease?.accountId)||!validUuid(lease?.requestId)||!validUuid(lease?.leaseToken)||
    !Number.isSafeInteger(lease?.revision)||lease.revision<0)return false;
 return lease.operationKey===lease.accountId.toLowerCase()+':'+lease.requestId.toLowerCase()+':revoke_provider';
}
function currentJob(job,lease,time){
 return job?.accountId===lease.accountId&&job.requestId===lease.requestId&&
  job.revision===lease.revision&&job.leaseToken===lease.leaseToken&&
  job.state==='leased'&&job.step==='revoke_provider'&&
  typeof job.leaseUntil==='string'&&Number.isFinite(Date.parse(job.leaseUntil))&&
  Date.parse(job.leaseUntil)>time&&
  job.writeFenced===true&&job.sessionsAbsent===true&&job.staleJwtWritesDenied===true&&
  job.identityInventoryVerified===true&&subjectOk(job.appleSubject);
}
function ackMatches(ack,lease,subject){
 return ack?.durable===true&&ack.accountId===lease.accountId&&
  ack.requestId===lease.requestId&&ack.operationKey===lease.operationKey&&
  (subject===undefined||ack.subject===subject)&&subjectOk(ack.subject)&&
  validUuid(ack.receiptId)&&ack.disposition==='revoked';
}

/** The store has to implement:
 * readJob: authoritative row+write-fence+session observations;
 * readGrant: encrypted envelope and server-owned subject, never a client value;
 * reserveRevocation: atomic one-shot, durable operation-key reservation (return
 * {reserved:true,operationKey}), even if the request times out;
 * writeAck: durable Apple revocation acknowledgment under that same reservation;
 * readAck: independent durable committed readback;
 * purgeGrant: idempotent deletion only AFTER the acknowledged receipt.
 * On an ambiguous reserve, timeout or provider result, reconcile manually;
 * never reissue an Apple revocation automatically.
 */
export function createAppleErasureRevocationStage({store,resolveKey,revoke,now=Date.now}){
 if(!store||!['readJob','readGrant','reserveRevocation','writeAck','readAck','purgeGrant'].every(k=>typeof store[k]==='function')||
    typeof resolveKey!=='function'||typeof revoke!=='function'||typeof now!=='function')
  throw Error('ERASURE_STAGE_CONFIGURATION');
 const ready=async lease=>{const job=await store.readJob(lease);return currentJob(job,lease,now())?job:null};
 async function finish(lease,ack,subject){
  if(!ackMatches(ack,lease,subject))return result('reconcile',lease.operationKey);
  try{
   await store.purgeGrant(lease,ack.receiptId);
   if(await store.readGrant(lease)!==null)return result('reconcile',lease.operationKey);
   // Worker MUST independently bind this receipt to its own evidence journal.
   // Do not advance the eight-stage job based on this return value alone.
   return {status:'acknowledged',operationKey:lease.operationKey,receiptId:ack.receiptId};
  }catch{return result('reconcile',lease.operationKey)}
 }
 return Object.freeze({
  async execute(lease){
   if(!validLease(lease))return result('blocked',null);
   try{
    const job=await ready(lease);
    if(!job)return result('blocked',lease.operationKey);
    const previous=await store.readAck(lease);
    if(previous!==null){
     // A committed acknowledgment survives crashes and must NEVER revoke again.
     return finish(lease,previous,job.appleSubject);
    }
    const row=await store.readGrant(lease);
    if(!row||!row.envelope)return result('authorization_required',lease.operationKey);
    if(row.subject!==job.appleSubject)return result('blocked',lease.operationKey);
    let grant;
    try{grant=await openAppleErasureGrant({accountId:lease.accountId,requestId:lease.requestId,subject:row.subject},row.envelope,resolveKey)}
    catch{return result('blocked',lease.operationKey)}
    // Reserve BEFORE external side effects. An uncertain reservation, even one
    // lost before HTTP dispatch, cannot be reused without independent review.
    let reserved;
    try{reserved=await store.reserveRevocation(lease,row.subject)}
    catch{return result('reconcile',lease.operationKey)}
    if(reserved?.reserved!==true||reserved.operationKey!==lease.operationKey)return result('reconcile',lease.operationKey);
    try{const latest=await ready(lease);if(!latest||latest.appleSubject!==job.appleSubject)return result('reconcile',lease.operationKey)}
    catch{return result('reconcile',lease.operationKey)}
    try{
     const provider=await revoke(row.subject,grant);
     if(provider?.revocationAcknowledged!==true)return result('reconcile',lease.operationKey);
    }catch{return result('reconcile',lease.operationKey)}
    try{
     await store.writeAck(lease,{subject:row.subject,operationKey:lease.operationKey,disposition:'revoked'});
     const acknowledged=await store.readAck(lease);
     if(!ackMatches(acknowledged,lease,row.subject))return result('reconcile',lease.operationKey);
     return finish(lease,acknowledged,job.appleSubject);
    }catch{return result('reconcile',lease.operationKey)}
   }catch{return result('blocked',lease.operationKey)}
  }
 });
}
