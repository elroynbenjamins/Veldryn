// GENERATED COPY of backend/apple-signed-data/notification-owner-lookup.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only owner lookup for verified App Store V2 transaction JWS.
// Used ONLY after the Apple verifier has validated the signed inner JWS.
// Never create an account binding based on an Apple notification.
import {appleDeploymentKnown} from '../apple-deployment.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const SQL='select * from private.apple_notification_owner_by_token_candidate($1::uuid)';
async function read(db,sql,args){
 let client,began=false,committing=false,discard=false;
 try{
  client=await db.connect();
  await client.query('BEGIN');began=true;
  const identity=await client.query('select current_user::text as role_name, session_user::text as login_name');
  if(identity?.rows?.length!==1||
   identity.rows[0]?.role_name!=='veldryn_apple_notification_reader_candidate'||
   identity.rows[0]?.login_name!=='veldryn_apple_notification_reader_login')
   throw Error('WRONG_READER');
  await client.query("SET LOCAL statement_timeout = '5s'");
  await client.query("SET LOCAL lock_timeout = '2s'");
  const result=await client.query(sql,args);
  if(!Array.isArray(result?.rows)||result.rows.length>1)throw Error('INVALID_ROWS');
  committing=true;
  const commit=await client.query('COMMIT');
  if(commit?.command!=='COMMIT')throw Error('UNKNOWN_COMMIT');
  began=false;
  return result;
 }catch{
  discard=true;
  if(client&&began&&!committing){try{await client.query('ROLLBACK')}catch{}}
  throw Error('APPLE_NOTIFICATION_OWNER_UNAVAILABLE');
 }finally{if(client){try{client.release(discard)}catch{}}}
}
export function createAppleNotificationOwnerLookup({config,db}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||config.readerIdentityVerified!==true||typeof db?.connect!=='function')
  throw Error('APPLE_OWNER_LOOKUP_DISABLED');
 return async verifiedAppAccountToken=>{
  if(!validUuid(verifiedAppAccountToken))throw Error('APPLE_NOTIFICATION_TOKEN_INVALID');
  let result;
  try{result=await read(db,SQL,[verifiedAppAccountToken.toLowerCase()])}
  catch{throw Error('APPLE_NOTIFICATION_OWNER_UNAVAILABLE')}
  if(!Array.isArray(result?.rows)||result.rows.length>1)
   throw Error('APPLE_NOTIFICATION_OWNER_UNAVAILABLE');
  if(result.rows.length===0)return null; // unknown signed chain: review, never grant
  const row=result.rows[0];
  if(!validUuid(row?.account_id)||!validUuid(row?.app_account_token)||
   row.app_account_token.toLowerCase()!==verifiedAppAccountToken.toLowerCase())
   throw Error('APPLE_NOTIFICATION_OWNER_UNAVAILABLE');
  if(row.fenced!==false||row.is_anonymous!==false)return null;
  // A concurrent account erasure may fence this row after the read. The
  // downstream settlement transaction MUST lock the live account fence again
  // before making any entitlement write.
  return {accountId:row.account_id.toLowerCase(),
   expectedAppAccountToken:row.app_account_token.toLowerCase()};
 };
}

const ACCOUNT_SQL='select * from private.apple_notification_owner_by_lease_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::text)';

/** Internal notification worker account reader. Resolve account -> immutable
 * Apple token after a trusted claimed task; no live mobile session is
 * available/required for App Store Server Notifications V2.
 * This is a preflight: ledger settlement must lock the writer fence again. */
export function createAppleNotificationAccountReader({config,db}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.readerIdentityVerified!==true||typeof db?.connect!=='function')throw Error('APPLE_OWNER_READER_DISABLED');
 return async (accountId,task)=>{
  if(!validUuid(accountId)||task?.accountId!==accountId||!validUuid(task.notificationId)||!validUuid(task.leaseToken)||
   !Number.isSafeInteger(task.revision)||task.revision<=0||
   !['reconcile_transaction','reconcile_subscription'].includes(task.action))throw Error('APPLE_NOTIFICATION_ACCOUNT_INVALID');
  let result;
  try{result=await read(db,ACCOUNT_SQL,[accountId.toLowerCase(),task.notificationId,task.revision,task.leaseToken,task.action])}
  catch{throw Error('APPLE_NOTIFICATION_OWNER_UNAVAILABLE')}
  if(!Array.isArray(result?.rows)||result.rows.length>1)
   throw Error('APPLE_NOTIFICATION_OWNER_UNAVAILABLE');
  if(result.rows.length===0)return null;
  const row=result.rows[0];
  if(!validUuid(row?.account_id)||!validUuid(row?.app_account_token)||
   row.account_id.toLowerCase()!==accountId.toLowerCase())
   throw Error('APPLE_NOTIFICATION_OWNER_UNAVAILABLE');
  if(row.fenced!==false||row.is_anonymous!==false)return null;
  return {accountId:row.account_id.toLowerCase(),
   expectedAppAccountToken:row.app_account_token.toLowerCase(),
   linkedAccount:true,anonymous:false,writeFenced:false,verifiedServerSide:true};
 };
}
