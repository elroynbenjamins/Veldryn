// GENERATED COPY of backend/apple-signed-data/notification-permanent-settlement.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only, Sandbox ONLY. Trusted signed Apple snapshot -> private
// permanent-purchase ledger + notification receipt in ONE PostgreSQL COMMIT.
// No public handler, credentials, migrations, client claims or release flag.
// Supporter subscriptions are intentionally NOT implemented by this adapter.
import {appleDeploymentKnown,appleEnvironmentKnown} from '../apple-deployment.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TX=/^[0-9]{1,32}$/;
const HEX=/^[0-9a-f]{64}$/;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const safeMs=x=>Number.isSafeInteger(x)&&x>0;
const fail=()=>{throw Error('APPLE_PERMANENT_SETTLEMENT_UNAVAILABLE')};
const SQL='select private.apple_notification_commit_permanent_candidate($1::uuid,$2::bigint,$3::uuid,$4::text,$5::text,$6::text,$7::bigint,$8::bigint,$9::bigint,$10::text) as receipt';

function validate(task,owner,snapshot){
 if(!validUuid(task?.notificationId)||!validUuid(task?.leaseToken)||
  !Number.isSafeInteger(task.revision)||task.revision<=0||
  !validUuid(task.accountId)||!TX.test(task.transactionId??'')||
  !TX.test(task.originalTransactionId??'')||task.action!=='reconcile_transaction'||
  owner?.accountId!==task.accountId||owner.verifiedServerSide!==true||
  owner.linkedAccount!==true||owner.anonymous!==false||owner.writeFenced!==false||
  !validUuid(owner.expectedAppAccountToken)||snapshot?.kind!=='verified_provider_snapshot'||
  snapshot.notificationId!==task.notificationId||snapshot.accountId!==task.accountId||
  snapshot.eventTransactionId!==task.transactionId||
  snapshot.originalTransactionId!==task.originalTransactionId||
  !HEX.test(snapshot.evidenceDigest??'')||
  snapshot.productId!==snapshot.currentTransaction?.productId||
  !['vip','vipplus'].includes(snapshot.productId)||snapshot.status!==null||
  snapshot.renewal!==null)fail();
 const tx=snapshot.currentTransaction;
 if(tx.store!=='apple'||!appleEnvironmentKnown(tx.environment)||tx.transactionId!==task.transactionId||
  tx.originalTransactionId!==task.originalTransactionId||
  tx.appAccountToken!==owner.expectedAppAccountToken.toLowerCase()||
  tx.canonicalId!==(tx.productId==='vip'?'vip':'vip_plus')||
  tx.expiresDate!==null||!safeMs(tx.purchaseDate)||!safeMs(tx.signedDate)||
  tx.signedDate<tx.purchaseDate||
  (tx.revocationDate!==null&&
   (!safeMs(tx.revocationDate)||tx.revocationDate<tx.purchaseDate||
    tx.revocationDate>tx.signedDate)))fail();
 return [task.notificationId,task.revision,task.leaseToken,
  tx.productId,tx.transactionId,tx.originalTransactionId,
  tx.purchaseDate,tx.signedDate,tx.revocationDate,snapshot.evidenceDigest];
}
export function createAppleNotificationPermanentSettlement({config,pool,probe}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.workerReleased!==true||config.writerIdentityVerified!==true||config.permanentSettlementVerified!==true||
  typeof pool?.connect!=='function'||typeof probe?.inspect!=='function')
  throw Error('APPLE_PERMANENT_SETTLEMENT_DISABLED');
 return async (task,owner)=>{
  if(task?.action!=='reconcile_transaction')fail();
  // Only Apple's SERVER-VERIFIED fresh provider probe may supply the snapshot.
  // The SQL function independently locks the account fence, verifies the
  // leased work identity and commits the Apple ledger + source projection +
  // receipt. Never use signed info from incoming HTTP notification as facts.
  let snapshot;
  try{snapshot=await probe.inspect(task,owner)}catch{fail()}
  const args=validate(task,owner,snapshot);
  let client,began=false,committing=false,discard=false;
  try{
   client=await pool.connect();
   await client.query('BEGIN');began=true;
   // A separate pool object alone does not establish a restricted principal.
   const identity=await client.query('select current_user::text as role_name, session_user::text as login_name');
   if(identity?.rows?.length!==1||
    identity.rows[0]?.role_name!=='veldryn_apple_permanent_writer_candidate'||
    identity.rows[0]?.login_name!=='veldryn_apple_permanent_writer_login')fail();
   await client.query("SET LOCAL statement_timeout = '10s'");
   await client.query("SET LOCAL lock_timeout = '3s'");
   const response=await client.query(SQL,args);
   if(!Array.isArray(response?.rows)||response.rows.length!==1)fail();
   const receipt=response.rows[0]?.receipt;
   if(!validUuid(receipt?.receiptId)||receipt?.accountId!==task.accountId||
    receipt?.notificationId!==task.notificationId||
    Number(receipt?.revision)!==task.revision||
    receipt?.transactionId!==task.transactionId||
    receipt?.originalTransactionId!==task.originalTransactionId||
    receipt?.productId!==snapshot.productId||
    !['delivered','already_delivered','not_entitled'].includes(receipt?.disposition))fail();
   committing=true;
   const result=await client.query('COMMIT');
   if(result?.command!=='COMMIT')fail();
   began=false;
   // Proof is minted ONLY after the same transaction's COMMIT succeeded;
   // a timeout or unknown COMMIT can NEVER return a successful worker proof.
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
