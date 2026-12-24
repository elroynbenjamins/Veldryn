// GENERATED COPY of backend/apple-signed-data/notification-supporter-settlement.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only, Sandbox ONLY. Trusted verified Apple subscription snapshot ->
// source-aware Supporter ledger + notification receipt in ONE PostgreSQL COMMIT.
// No public handler, credentials, migration or native purchase activation.
import {reconcileAppleSupporter} from '../apple-supporter-lifecycle.mjs';
import {appleDeploymentKnown} from '../apple-deployment.mjs';
import {isAppleSupporterProduct} from '../apple-commerce-policy.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TX=/^[0-9]{1,32}$/;
const HEX=/^[0-9a-f]{64}$/;
const uuid=value=>typeof value==='string'&&UUID.test(value);
const txid=value=>typeof value==='string'&&TX.test(value);
const fail=()=>{throw Error('APPLE_SUPPORTER_SETTLEMENT_UNAVAILABLE')};
const SQL='select private.apple_notification_commit_supporter_candidate($1::uuid,$2::bigint,$3::uuid,$4::text,$5::text,$6::text,$7::bigint,$8::bigint,$9::bigint,$10::bigint,$11::bigint,$12::integer,$13::bigint,$14::boolean,$15::boolean,$16::bigint,$17::text) as receipt';
function check(task,owner,snapshot,now,config){
 if(!uuid(task?.notificationId)||!uuid(task?.leaseToken)||
  !Number.isSafeInteger(task.revision)||task.revision<=0||
  !uuid(task.accountId)||!txid(task.transactionId)||
  !txid(task.originalTransactionId)||task.action!=='reconcile_subscription'||
  owner?.accountId!==task.accountId||owner.verifiedServerSide!==true||
  owner.linkedAccount!==true||owner.anonymous!==false||owner.writeFenced!==false||
  !uuid(owner.expectedAppAccountToken)||
  snapshot?.kind!=='verified_provider_snapshot'||
  snapshot.notificationId!==task.notificationId||
  snapshot.accountId!==task.accountId||
  snapshot.originalTransactionId!==task.originalTransactionId||
  snapshot.eventTransactionId!==task.transactionId||
  !isAppleSupporterProduct(snapshot.productId)||snapshot.canonicalId!=='supporter_monthly'||
  snapshot.currentTransaction?.productId!==snapshot.productId||
  snapshot.currentTransaction?.canonicalId!=='supporter_monthly'||
  !HEX.test(snapshot.evidenceDigest??'')||
  !Number.isSafeInteger(now)||now<=0)fail();
 let normalized;
 try{
  // Exactly the interactive Supporter policy (signed transaction + signed
  // renewal + Apple current status) is reused WITHOUT a device session.
  // Request sequence 1 is validation-only; PostgreSQL allocates the real
  // monotonic sequence in the same transaction as the persisted snapshot.
  normalized=reconcileAppleSupporter(null,{
   transaction:snapshot.currentTransaction,renewal:snapshot.renewal,
   status:snapshot.status,requestSequence:1,observedAt:snapshot.observedAt
  },{
   enabled:true,supabaseUrl:config.supabaseUrl,accountId:task.accountId,
   appAccountToken:owner.expectedAppAccountToken.toLowerCase(),
   originalTransactionId:task.originalTransactionId,now
  }).snapshot;
 }catch{fail()}
 if(!txid(normalized.transactionId))fail();
 return [
  task.notificationId,task.revision,task.leaseToken,
  task.transactionId,normalized.transactionId,task.originalTransactionId,
  normalized.purchaseDate,normalized.transactionSignedDate,
  normalized.expiresDate,normalized.revocationDate,
  normalized.renewalSignedDate,normalized.status,
  normalized.gracePeriodExpiresDate,
  snapshot.renewal.isInBillingRetryPeriod===true,
  normalized.autoRenew,normalized.observedAt,snapshot.evidenceDigest
 ];
}
export function createAppleNotificationSupporterSettlement({config,pool,probe,now=Date.now}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.workerReleased!==true||config.writerIdentityVerified!==true||config.providerVerified!==true||
  config.verifierReady!==true||config.supporterConfirmed!==true||
  config.subscriptionSettlementVerified!==true||
  typeof pool?.connect!=='function'||typeof probe?.inspect!=='function'||
  typeof now!=='function')
  throw Error('APPLE_SUPPORTER_SETTLEMENT_DISABLED');
 return async(task,owner)=>{
  if(task?.action!=='reconcile_subscription')fail();
  let snapshot;
  try{snapshot=await probe.inspect(task,owner)}catch{fail()}
  const args=check(task,owner,snapshot,now(),config);
  let client,began=false,committing=false,discard=false;
  try{
   client=await pool.connect();
   await client.query('BEGIN');began=true;
   // A separate pool object alone does not establish a restricted principal.
   const identity=await client.query('select current_user::text as role_name, session_user::text as login_name');
   if(identity?.rows?.length!==1||
    identity.rows[0]?.role_name!=='veldryn_apple_supporter_writer_candidate'||
    identity.rows[0]?.login_name!=='veldryn_apple_supporter_writer_login')fail();
   await client.query("SET LOCAL statement_timeout = '10s'");
   await client.query("SET LOCAL lock_timeout = '3s'");
   const response=await client.query(SQL,args);
   if(!Array.isArray(response?.rows)||response.rows.length!==1)fail();
   const receipt=response.rows[0]?.receipt;
   if(!uuid(receipt?.receiptId)||
    receipt.accountId!==task.accountId||
    receipt.notificationId!==task.notificationId||
    Number(receipt.revision)!==task.revision||
    receipt.transactionId!==task.transactionId||
    receipt.currentTransactionId!==snapshot.currentTransaction.transactionId||
    receipt.originalTransactionId!==task.originalTransactionId||
    receipt.productId!=='Supporter'||
    !['delivered','not_entitled'].includes(receipt.disposition))fail();
   committing=true;
   const commit=await client.query('COMMIT');
   if(commit?.command!=='COMMIT')fail();
   began=false;
   // Proof is created ONLY after a successful durable COMMIT. The task
   // finisher separately checks its exact lease/receipt in private SQL.
   return {kind:'durably_committed',providerEvidenceVerified:true,
    ledgerCommitVerified:true,notificationId:task.notificationId,
    accountId:task.accountId,transactionId:task.transactionId,
    originalTransactionId:task.originalTransactionId,
    receiptId:receipt.receiptId};
  }catch{
   discard=true;
   if(client&&began&&!committing){try{await client.query('ROLLBACK')}catch{/* discard */}}
   fail();
  }finally{if(client){try{client.release(discard)}catch{/* best effort cleanup */}}}
 };
}
