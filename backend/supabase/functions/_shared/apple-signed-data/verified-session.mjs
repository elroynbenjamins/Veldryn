// GENERATED COPY of backend/apple-signed-data/verified-session.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
import {createAppleBillingAccountPort} from './account-context.mjs';
import {appleDeploymentKnown} from '../apple-deployment.mjs';
// Server-only Supabase Auth verifier for Apple Sandbox commerce.
// Pass a trusted server SDK's auth client. Never decode JWT claims without
// verifying them; never use raw_user_meta_data for authorization decisions.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validUuid=x=>typeof x==='string'&&UUID.test(x);
const tokenOk=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,16384}$/.test(x);
export function createVerifiedAppleBillingSession({config,auth,now=Date.now}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  typeof auth?.getClaims!=='function'||typeof auth?.getUser!=='function'||typeof now!=='function')
  throw Error('APPLE_SESSION_VERIFIER_DISABLED');
 return async accessToken=>{
  if(!tokenOk(accessToken))return null;
  try{
   // Supabase getClaims validates JWT cryptography; getUser(token) separately
   // checks the account at Auth, not only a cached JWT payload.
   const {data:claimsResult,error:claimsError}=await auth.getClaims(accessToken);
   const claims=claimsResult?.claims;
   const nowMs=now();
   if(claimsError||!claims||!Number.isSafeInteger(nowMs)||
    claims.iss!==config.supabaseUrl+'/auth/v1'||claims.aud!=='authenticated'||claims.role!=='authenticated'||
    claims.is_anonymous===true||!validUuid(claims.sub)||!validUuid(claims.session_id)||
    !Number.isSafeInteger(claims.exp)||claims.exp*1000<=nowMs||
    !Number.isSafeInteger(claims.iat)||claims.iat*1000>nowMs+60000)return null;
   const {data:userResult,error:userError}=await auth.getUser(accessToken);
   const user=userResult?.user;
   if(userError||!user||user.id!==claims.sub||user.is_anonymous!==false)return null;
   // Auth provider identities are server-owned. Verified email addresses or
   // provider-linked Apple/Google identities are recoverable; never trust
   // user_metadata or an anonymous account's display profile.
   const linked=(Array.isArray(user.identities)?user.identities:[]).some(i=>
    i&&(['apple','google'].includes(i.provider)||
     (i.provider==='email'&&typeof user.email_confirmed_at==='string'&&
      Number.isFinite(Date.parse(user.email_confirmed_at)))));
   if(!linked)return null;
   return {accountId:claims.sub,sessionId:claims.session_id,
    expiresAtMs:claims.exp*1000,signatureVerified:true,recoveryVerified:true,isAnonymous:false};
  }catch{return null}
 };
}

/** Unmounted composition point for the existing Apple billing handler.
 * Inject the real server-only Supabase Auth and PostgreSQL ports; the mobile
 * client must never supply either identity information or readiness flags. */
export function createAppleSandboxBillingAccountAdapters({config,db,auth,now=Date.now}){
 const verifySession=createVerifiedAppleBillingSession({config,auth,now});
 return createAppleBillingAccountPort({config,db,verifySession,now});
}
