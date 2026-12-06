// GENERATED COPY of backend/apple-signed-data/notification-receipt-recovery.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only orphaned Apple notification receipt recovery.
// Recovery ONLY closes a durable already-committed notification receipt; it
// cannot call Apple, charge, grant entitlements, or replay settlement.
// No public route, background scheduler, migrations or credentials here.
import {appleDeploymentKnown} from '../apple-deployment.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const fail=()=>{throw Error('APPLE_NOTIFICATION_RECOVERY_UNAVAILABLE')};
const SCAN_SQL='select notification_id from private.apple_notification_recovery_scan_candidate($1::uuid)';
const RECOVER_SQL='select private.apple_notification_recover_receipt_candidate($1::uuid) as outcome';
async function committed(pool,sql,args,extract){
 let client,began=false,committing=false,discard=false;
 try{
  client=await pool.connect();
  await client.query('BEGIN');began=true;
  const identity=await client.query('select current_user::text as role_name, session_user::text as login_name');
  if(identity?.rows?.length!==1||
   identity.rows[0]?.role_name!=='veldryn_apple_notification_recovery_candidate'||
   identity.rows[0]?.login_name!=='veldryn_apple_notification_recovery_login')fail();
  await client.query("SET LOCAL statement_timeout = '10s'");
  await client.query("SET LOCAL lock_timeout = '3s'");
  const result=await client.query(sql,args);
  if(!Array.isArray(result?.rows))fail();
  const output=extract(result.rows);
  committing=true;
  const commit=await client.query('COMMIT');
  if(commit?.command!=='COMMIT')fail();
  began=false;
  return output;
 }catch{
  discard=true;
  if(client&&began&&!committing){try{await client.query('ROLLBACK')}catch{/* discard */}}
  fail();
 }finally{if(client){try{client.release(discard)}catch{/* best effort cleanup */}}}
}
export function createAppleNotificationReceiptRecovery({config,pool}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.workerReleased!==true||config.receiptRecoveryVerified!==true||config.recoveryIdentityVerified!==true||
  typeof pool?.connect!=='function')
  throw Error('APPLE_NOTIFICATION_RECOVERY_DISABLED');

 async function recover(notificationId){
  if(!validUuid(notificationId))fail();
  return committed(pool,RECOVER_SQL,[notificationId],rows=>{
   if(rows.length!==1)fail();
   const result=rows[0]?.outcome;
   if(result?.notificationId!==notificationId)fail();
   if(['recovered','already_done'].includes(result.status)){
    if(!validUuid(result.receiptId))fail();
    return {status:result.status,notificationId,receiptId:result.receiptId};
   }
   if(result?.status==='receipt_missing'&&result.receiptId===undefined)
    return {status:'receipt_missing',notificationId};
   fail();
  });
 }
 return Object.freeze({
  recover,
  async runOnce(after=null){
   if(after!==null&&!validUuid(after))fail();
   // The scan is not an entitlement source or a reservation. The recovery
   // SQL independently rechecks ALL account, task and receipt guards under
   // its canonical account gate -> task -> binding locks. Receipts are read-only.
   const candidate=await committed(pool,SCAN_SQL,[after],rows=>{
    if(rows.length===0)return null;
    if(rows.length!==1||!validUuid(rows[0]?.notification_id)||
     (after!==null&&rows[0].notification_id.toLowerCase()<=after.toLowerCase()))fail();
    return rows[0].notification_id;
   });
   if(candidate===null)return {status:'idle'};
   return recover(candidate);
  }
 });
}
