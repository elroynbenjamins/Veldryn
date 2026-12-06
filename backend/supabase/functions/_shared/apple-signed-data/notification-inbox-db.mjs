// GENERATED COPY of backend/apple-signed-data/notification-inbox-db.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only durable Apple V2 notification inbox adapter.
// No credentials, pool creation, public endpoint or migration is included.
// The supplied owner-only PostgreSQL pool must have EXECUTE on the reviewed
// private function; mobile, anon, authenticated and service_role must not.
import {appleDeploymentKnown} from '../apple-deployment.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA=/^[0-9a-f]{64}$/;
const TIME=Number.isSafeInteger;
const TX=/^[0-9]{1,32}$/;
const TYPE=/^[A-Z_]{1,80}$/;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const validTx=x=>x==null||(typeof x==='string'&&TX.test(x));
const fail=code=>{throw Error(code)};
const actions=new Set(['test','review','reconcile_transaction','reconcile_subscription']);
function argumentsFor(plan){
 if(!validUuid(plan?.notificationId)||typeof plan.digest!=='string'||!SHA.test(plan.digest)||
    !TIME(plan.signedDate)||plan.signedDate<=0||typeof plan.type!=='string'||!TYPE.test(plan.type)||
    !actions.has(plan.action)||!validTx(plan.originalTransactionId)||!validTx(plan.transactionId)||
    (plan.accountId!==undefined&&!validUuid(plan.accountId))||
    (plan.action==='test'&&(plan.type!=='TEST'||plan.accountId!==undefined||
      plan.originalTransactionId!==undefined||plan.transactionId!==undefined))||
    (plan.action.startsWith('reconcile_')&&
      (!validUuid(plan.accountId)||!TX.test(plan.originalTransactionId??'')||!TX.test(plan.transactionId??''))))
  fail('NOTIFICATION_PLAN_INVALID');
 return [plan.notificationId.toLowerCase(),plan.digest,plan.signedDate,plan.type,plan.action,
  plan.accountId?.toLowerCase()??null,plan.originalTransactionId??null,plan.transactionId??null];
}
const SQL='select private.apple_accept_notification_candidate($1::uuid,$2::text,$3::bigint,$4::text,$5::text,$6::uuid,$7::text,$8::text) as outcome';

/** PostgreSQL pool is a server-side least-privilege owner connection.
 * A COMMIT failure is always ambiguous: discard the connection and let
 * Apple's retry reconcile using the unique UUID/digest identity. */
export function createAppleNotificationInbox({config,pool}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||config.ingressIdentityVerified!==true||typeof pool?.connect!=='function')
  fail('NOTIFICATION_INBOX_DISABLED');
 return Object.freeze({
  async persist(plan){
   const args=argumentsFor(plan);
   let connection,opened=false,committing=false,discard=false;
   try{
    connection=await pool.connect();
    await connection.query('BEGIN');opened=true;
    const identity=await connection.query('select current_user::text as role_name, session_user::text as login_name');
    if(identity?.rows?.length!==1||
     identity.rows[0]?.role_name!=='veldryn_apple_notification_ingress_candidate'||
     identity.rows[0]?.login_name!=='veldryn_apple_notification_ingress_login')
     fail('NOTIFICATION_INBOX_UNAVAILABLE');
    await connection.query("SET LOCAL statement_timeout = '10s'");
    await connection.query("SET LOCAL lock_timeout = '3s'");
    const row=await connection.query(SQL,args);
    if(!Array.isArray(row?.rows)||row.rows.length!==1||
       !['inserted','duplicate'].includes(row.rows[0]?.outcome))fail('NOTIFICATION_INBOX_UNCONFIRMED');
    committing=true;
    const commit=await connection.query('COMMIT');
    if(commit?.command!=='COMMIT')fail('NOTIFICATION_COMMIT_UNCONFIRMED');
    opened=false;
    return row.rows[0].outcome;
   }catch{
    discard=true;
    if(connection&&opened&&!committing){try{await connection.query('ROLLBACK')}catch{/* discard */}}
    fail(committing?'NOTIFICATION_COMMIT_UNCONFIRMED':'NOTIFICATION_INBOX_UNAVAILABLE');
   }finally{
    if(connection){try{connection.release(discard)}catch{/* a committed response was already acknowledged */}}
   }
  }
 });
}
