// Server-only owner lookup for verified App Store V2 transaction JWS.
// Used ONLY after the Apple verifier has validated the signed inner JWS.
// Never create an account binding based on an Apple notification.
const STAGE='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const SQL=`select b.account_id::text as account_id,
 b.app_account_token::text as app_account_token,
 f.fenced as fenced,
 u.is_anonymous as is_anonymous
 from private.apple_account_bindings_candidate b
 left join private.account_erasure_write_fence_candidate f on f.account_id=b.account_id
 left join auth.users u on u.id=b.account_id
 where b.app_account_token=$1::uuid`;
export function createAppleNotificationOwnerLookup({config,db}){
 if(config?.enabled!==true||config.supabaseUrl!==STAGE||typeof db?.query!=='function')
  throw Error('APPLE_OWNER_LOOKUP_DISABLED');
 return async verifiedAppAccountToken=>{
  if(!validUuid(verifiedAppAccountToken))throw Error('APPLE_NOTIFICATION_TOKEN_INVALID');
  let result;
  try{result=await db.query(SQL,[verifiedAppAccountToken.toLowerCase()])}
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

const ACCOUNT_SQL=`select b.account_id::text as account_id,
 b.app_account_token::text as app_account_token,
 f.fenced as fenced,u.is_anonymous as is_anonymous
 from private.apple_account_bindings_candidate b
 left join private.account_erasure_write_fence_candidate f
 on f.account_id=b.account_id
 left join auth.users u on u.id=b.account_id
 where b.account_id=$1::uuid`;

/** Internal notification worker account reader. Resolve account -> immutable
 * Apple token after a trusted claimed task; no live mobile session is
 * available/required for App Store Server Notifications V2.
 * This is a preflight: ledger settlement must lock the writer fence again. */
export function createAppleNotificationAccountReader({config,db}){
 if(config?.enabled!==true||config.supabaseUrl!==STAGE||
  typeof db?.query!=='function')throw Error('APPLE_OWNER_READER_DISABLED');
 return async accountId=>{
  if(!validUuid(accountId))throw Error('APPLE_NOTIFICATION_ACCOUNT_INVALID');
  let result;
  try{result=await db.query(ACCOUNT_SQL,[accountId.toLowerCase()])}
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
