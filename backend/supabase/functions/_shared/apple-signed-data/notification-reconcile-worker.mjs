// GENERATED COPY of backend/apple-signed-data/notification-reconcile-worker.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only single-pass Apple notification reconciliation orchestrator.
// Not scheduled/deployed; no production grants or direct client access.
// Trusted reconcileCurrentState MUST independently fetch Apple's current
// signed transaction/subscription status and atomically settle into the
// existing account-bound ledger with a durable receipt, never inferred from
// the historical notification text.
import {appleDeploymentKnown} from '../apple-deployment.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
function validOwner(owner,task){
 return owner?.accountId===task.accountId&&
  owner.linkedAccount===true&&owner.anonymous===false&&
  owner.writeFenced===false&&owner.verifiedServerSide===true;
}
function matchesReceipt(proof,task){
 return proof?.kind==='durably_committed'&&
  proof.providerEvidenceVerified===true&&proof.ledgerCommitVerified===true&&
  validUuid(proof.receiptId)&&
  proof.notificationId===task.notificationId&&proof.accountId===task.accountId&&
  proof.originalTransactionId===task.originalTransactionId&&
  proof.transactionId===task.transactionId;
}
export function createAppleNotificationReconciliationWorker({config,tasks,verifyAccount,reconcileCurrentState}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||config.workerReleased!==true||
   typeof tasks?.claimNext!=='function'||typeof tasks?.finish!=='function'||
   typeof verifyAccount!=='function'||typeof reconcileCurrentState!=='function')
  throw Error('APPLE_NOTIFICATION_WORKER_DISABLED');
 return Object.freeze({
  async runOnce(){
   const task=await tasks.claimNext();
   if(task===null)return {status:'idle'};
   // A mismatch, expired identity or writer-fenced account is never settled.
   let owner;
   try{owner=await verifyAccount(task.accountId,task)}catch{/* treat as unresolved, not purchased */ }
   if(!validOwner(owner,task)){
    try{await tasks.finish(task,{decision:'review',error:'owner_mismatch'})}
    catch{throw Error('APPLE_NOTIFICATION_WORKER_UNCERTAIN')}
    return {status:'review'};
   }
   let evidence;
   try{evidence=await reconcileCurrentState(task,owner)}
   catch{/* a provider or database exception could have committed an effect */ }
   let instruction;
   if(matchesReceipt(evidence,task)){
    instruction={decision:'done',receiptId:evidence.receiptId};
   }else if(evidence?.kind==='verified_no_effect'&&evidence.noEffectVerified===true&&
    ['provider_unavailable','database_unavailable'].includes(evidence.error)){
    // This requires a trusted independent proof of NO external effect.
    // Unknown COMMIT, timeout after dispatch and cancellation never qualify.
    instruction={decision:'retry',verifiedNoEffect:true,error:evidence.error};
   }else{
    instruction={decision:'review',error:'unprocessable_event'};
   }
   try{
    const state=await tasks.finish(task,instruction);
    return {status:state==='done'?'done':state==='ready'?'retry':'review'};
   }catch{
    // Do not redispatch: the lease will expire into manual reconciliation.
    throw Error('APPLE_NOTIFICATION_WORKER_UNCERTAIN');
   }
  }
 });
}
