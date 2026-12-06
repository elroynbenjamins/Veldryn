// GENERATED COPY of backend/apple-signed-data/notification-executor-preflight.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only NON-ENTITLEMENT preflight using a separate NOLOGIN principal.
// A successful preflight establishes only a currently leased, unfenced
// notification at the time checked. It does NOT verify Apple's signature,
// mint a receipt, replace the writer's mandatory gate recheck or grant perks.
// Not mounted/hosted and never exposed to mobile or Supabase Data API.
import {appleDeploymentKnown} from '../apple-deployment.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const fail=()=>{throw Error('APPLE_NOTIFICATION_PREFLIGHT_UNAVAILABLE')};
const SQL='select private.apple_notification_executor_preflight_candidate($1::uuid,$2::bigint,$3::uuid,$4::text) as preflight';
export function createAppleNotificationExecutionPreflight({config,pool}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.preflightVerified!==true||config.workerReleased!==true||
  typeof pool?.connect!=='function')
  throw Error('APPLE_NOTIFICATION_PREFLIGHT_DISABLED');
 return async task=>{
  if(!validUuid(task?.notificationId)||!validUuid(task?.accountId)||
   !validUuid(task?.leaseToken)||
   !Number.isSafeInteger(task?.revision)||task.revision<=0||
   !['reconcile_transaction','reconcile_subscription'].includes(task?.action))
   fail();
  let conn,began=false,committing=false,discard=false;
  try{
   conn=await pool.connect();
   await conn.query('BEGIN');began=true;
   // Do not mistake a second Pool OBJECT for a second security principal.
   // The host must provide a dedicated restricted login whose current role
   // has been explicitly set to the NOLOGIN preflight group.
   const identity=await conn.query('select current_user::text as role_name, session_user::text as login_name');
   if(identity?.rows?.length!==1||
    identity.rows[0]?.role_name!=='veldryn_apple_notification_preflight_candidate'||
    identity.rows[0]?.login_name!=='veldryn_apple_notification_preflight_login')
    fail();
   await conn.query("SET LOCAL statement_timeout = '5s'");
   await conn.query("SET LOCAL lock_timeout = '2s'");
   const response=await conn.query(SQL,[
    task.notificationId,task.revision,task.leaseToken,task.action
   ]);
   if(!Array.isArray(response?.rows)||response.rows.length!==1)fail();
   const result=response.rows[0]?.preflight;
   if(result?.accountId!==task.accountId||
    result?.notificationId!==task.notificationId||
    result?.action!==task.action||
    Number(result?.revision)!==task.revision)fail();
   committing=true;
   const commit=await conn.query('COMMIT');
   if(commit?.command!=='COMMIT')fail();
   began=false;
   // This is a gate/lease snapshot, NOT cryptographic proof or a ledger ack.
   return Object.freeze({kind:'claim_preflight_only',
    notificationId:task.notificationId,accountId:task.accountId,
    revision:task.revision,action:task.action});
  }catch{
   discard=true;
   if(conn&&began&&!committing){try{await conn.query('ROLLBACK')}catch{/* discard */}}
   fail();
  }finally{if(conn){try{conn.release(discard)}catch{/* best effort cleanup */}}}
 };
}
