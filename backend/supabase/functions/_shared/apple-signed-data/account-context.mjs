// GENERATED COPY of backend/apple-signed-data/account-context.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only account context for the unmounted Apple Sandbox billing handler.
// No public route, Auth signing keys, pool credentials or activation flags here.
// verifySession MUST verify JWT signature, issuer, audience, expiry and actual
// server-owned account recovery status (not user_metadata).
import {appleDeploymentKnown} from '../apple-deployment.mjs';
import {APPLE_PRODUCTS} from '../apple-commerce-policy.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const tokenOk=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,16384}$/.test(x);
const fail=()=>{throw Error('APPLE_SESSION_REQUIRED')};
const same=(a,b)=>a.accountId===b.accountId&&a.sessionId===b.sessionId&&a.expectedAppAccountToken===b.expectedAppAccountToken;
export function createAppleBillingAccountPort({config,db,verifySession,now=Date.now}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.contextIdentityVerified!==true||typeof db?.connect!=='function'||typeof verifySession!=='function'||typeof now!=='function')
  throw Error('APPLE_CONTEXT_DISABLED');
 // The SQL function provides a stable random app_account_token, checks Auth
 // session still exists, and locks the shared account-erasure serial gate.
 async function context(accountId,sessionId){
  let c,began=false,committing=false,discard=false;
  try{
   c=await db.connect();
   await c.query('BEGIN');began=true;
   const identity=await c.query('select current_user::text as role_name, session_user::text as login_name');
   if(identity?.rows?.length!==1||
    identity.rows[0]?.role_name!=='veldryn_apple_context_candidate'||
    identity.rows[0]?.login_name!=='veldryn_apple_context_login')fail();
   await c.query("SET LOCAL statement_timeout = '5s'");
   await c.query("SET LOCAL lock_timeout = '2s'");
   const r=await c.query('select app_account_token,vip,vip_plus,supporter from private.apple_current_context_candidate($1::uuid,$2::uuid)',[accountId,sessionId]);
   if(!Array.isArray(r?.rows)||r.rows.length!==1)fail();
   const row=r.rows[0];
   if(!validUuid(row?.app_account_token)||typeof row.vip!=='boolean'||typeof row.vip_plus!=='boolean'||typeof row.supporter!=='boolean')fail();
   committing=true;
   if((await c.query('COMMIT'))?.command!=='COMMIT')fail();
   began=false;
   return row;
  }catch{
   discard=true;
   if(c&&began&&!committing){try{await c.query('ROLLBACK')}catch{}}
   fail();
  }finally{if(c){try{c.release(discard)}catch{}}}
 }
 const sessions=Object.freeze({
  async resolve(credential){
   if(!tokenOk(credential))return null;
   let identity;
   try{identity=await verifySession(credential)}catch{return null}
   // Both JWT verification and independent server identity checks are
   // mandatory. Never use a decoded JWT or user-supplied UUID alone.
   const t=now();
   if(identity?.signatureVerified!==true||identity?.recoveryVerified!==true||
    identity.isAnonymous!==false||!validUuid(identity.accountId)||
    !validUuid(identity.sessionId)||!Number.isSafeInteger(identity.expiresAtMs)||
    !Number.isSafeInteger(t)||identity.expiresAtMs<=t)return null;
   try{
    const row=await context(identity.accountId,identity.sessionId);
    return {accountId:identity.accountId,sessionId:identity.sessionId,
     expectedAppAccountToken:row.app_account_token,live:true,writeFenced:false,recoverable:true};
   }catch{return null}
  }
 });
 async function readContext(owner,productId){
  if(!validUuid(owner?.accountId)||!validUuid(owner?.sessionId)||!validUuid(owner?.expectedAppAccountToken)||
   owner.live!==true||owner.writeFenced!==false||owner.recoverable!==true||
   (productId!==undefined&&!Object.hasOwn(APPLE_PRODUCTS,productId)))fail();
  const row=await context(owner.accountId,owner.sessionId);
  if(row.app_account_token!==owner.expectedAppAccountToken)fail();
  // No checkout or restore until all three release attestations are present.
  // These are privileged deployment configuration, never client input.
  const operational=config.providerVerified===true&&config.ledgerVerified===true&&config.notificationWorkerReady===true;
  const checkoutAvailable=operational&&config.checkoutReleased===true;
  const restoreAvailable=operational&&config.restoreReleased===true;
  const supporterAvailable=operational&&config.supporterConfirmed===true&&config.subscriptionSettlementVerified===true;
  return {vip:row.vip,vipPlus:row.vip_plus,supporter:row.supporter,
   checkoutAvailable,restoreAvailable,supporterAvailable};
 }
 return Object.freeze({sessions,readContext});
}
