// Unmounted worker adapter. The caller supplies an already claimed lease from
// the private erasure worker. No scheduler, public endpoint or Auth deletion.
import {createAppleErasureRevocationStage} from './apple-erasure-revocation-stage.mjs';
import {createAppleErasurePostgresStore} from './apple-erasure-postgres-store.mjs';
import {revokeAppleDeletionGrant} from './apple-deletion-grant.mjs';
const staging='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=x=>typeof x==='string'&&UUID.test(x);
function validLease(l){
 return uuid(l?.accountId)&&uuid(l?.requestId)&&uuid(l?.token)&&Number.isSafeInteger(l.revision)&&l.revision>=0&&l.step==='revoke_provider'&&
 l.operationKey===l.accountId.toLowerCase()+':'+l.requestId.toLowerCase()+':revoke_provider';
}
export function createAppleErasureWorkerStage({config,store,stage}){
 if(typeof stage?.execute!=='function'||!['readAck','commitProviderProof','readProviderProof'].every(k=>typeof store?.[k]==='function'))throw Error('APPLE_ERASURE_WORKER_CONFIGURATION');
 return async claimed=>{
  if(config?.enabled!==true||config?.supabaseUrl!==staging||config?.clientId!=='com.elroybenjamins.veldryn'||!validLease(claimed))return {status:'blocked'};
  const lease={accountId:claimed.accountId,requestId:claimed.requestId,revision:claimed.revision,leaseToken:claimed.token,operationKey:claimed.operationKey};
  const verified=async receipt=>await store.readProviderProof(lease,receipt)===true;
  try{
   const ack=await store.readAck(lease);
   // Independent journal readback is permitted even if the successful prior
   // commit already advanced the job and the old lease is no longer live.
   if(ack?.durable===true&&ack.disposition==='revoked'&&ack.accountId===lease.accountId&&ack.requestId===lease.requestId&&
    ack.operationKey===lease.operationKey&&uuid(ack.receiptId)&&await verified(ack.receiptId))return {status:'advanced'};
   const result=await stage.execute(lease);
   if(result?.status!=='acknowledged')return {status:['blocked','reconcile','authorization_required'].includes(result?.status)?result.status:'blocked'};
   if(result.operationKey!==lease.operationKey||!uuid(result.receiptId))return {status:'reconcile'};
   try{await store.commitProviderProof(lease,result.receiptId);}catch{/* COMMIT may have succeeded. Read evidence, not provider again. */}
   return {status:await verified(result.receiptId)?'advanced':'reconcile'};
  }catch{return {status:'reconcile'};}
 };
}
export function createStagingAppleErasureWorker({config,pool,getIdentityInventory,verifyWriteCoverage,resolveKey,fetcher=fetch,now=Date.now}){
 const store=createAppleErasurePostgresStore({pool,getIdentityInventory,verifyWriteCoverage});
 const stage=createAppleErasureRevocationStage({store,resolveKey,revoke:(subject,grant)=>revokeAppleDeletionGrant(config,subject,grant,fetcher),now});
 return createAppleErasureWorkerStage({config,store,stage});
}
