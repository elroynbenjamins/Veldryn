// GENERATED COPY of backend/apple-signed-data/notification-worker.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Internal notification orchestration reference only. No HTTP endpoint or live grants.
// verifier must be createAppleSandboxVerifier; lookupBinding must be server-owned.
// inbox must atomically persist verified notification ID, digest, and task before
// returning "inserted". This module never returns an HTTP acknowledgement.
import {createHash} from 'node:crypto';
import {APPLE_BUNDLE_ID} from '../apple-commerce-policy.mjs';
import {appleDeploymentKnown,appleEnvironmentKnown} from '../apple-deployment.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const validTime=x=>Number.isSafeInteger(x)&&x>0;
const known=new Set(['SUBSCRIBED','DID_RENEW','EXPIRED','DID_FAIL_TO_RENEW','DID_CHANGE_RENEWAL_STATUS','DID_CHANGE_RENEWAL_PREF','GRACE_PERIOD_EXPIRED','REFUND','REFUND_REVERSED','REVOKE','RENEWAL_EXTENDED','OFFER_REDEEMED','ONE_TIME_CHARGE','PRICE_INCREASE']);
const fail=code=>{throw new Error(code);};
export async function planAppleNotification(signedPayload,{verifier,lookupBinding,now,config}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl))fail('disabled');
 if(typeof signedPayload!=='string'||signedPayload.length>65536||!validTime(now))fail('invalid_input');
 const n=await verifier.notification(signedPayload);
 if(!n||typeof n.notificationUUID!=='string'||!uuid.test(n.notificationUUID)||n.version!=='2.0'||!validTime(n.signedDate)||n.signedDate>now+60000||typeof n.notificationType!=='string'||!/^[A-Z_]{1,80}$/.test(n.notificationType))fail('invalid_notification');
 const identity={notificationId:n.notificationUUID.toLowerCase(),digest:createHash('sha256').update(signedPayload).digest('hex'),signedDate:n.signedDate,type:n.notificationType};
 // A TEST may lack a data object. It proves receipt, never purchase ownership.
 if(n.notificationType==='TEST'&&!n.data)return {...identity,action:'test'};
 // Summary, consumption and unfamiliar types go to manual review; never grant.
 if(!known.has(n.notificationType))return {...identity,action:'review',reason:'unsupported_type'};
 const d=n.data;
 if(!d||!appleEnvironmentKnown(d.environment)||d.bundleId!==APPLE_BUNDLE_ID||typeof d.signedTransactionInfo!=='string')fail('invalid_notification_data');
 const owned=await verifier.notificationTransaction(d.signedTransactionInfo,lookupBinding);
 if(!owned)return {...identity,action:'review',reason:'missing_binding'};
 const {accountId,transaction:t}=owned;
 if(typeof accountId!=='string'||!uuid.test(accountId)||t.environment!==d.environment||t.signedDate>now+60000)fail('invalid_transaction');
 if(d.signedRenewalInfo!==undefined){
  const r=await verifier.renewal(d.signedRenewalInfo);
  if(!r||r.environment!==t.environment||r.originalTransactionId!==t.originalTransactionId||r.productId!==t.productId||!validTime(r.signedDate)||r.signedDate>now+60000||(r.appAccountToken!==undefined&&(typeof r.appAccountToken!=='string'||r.appAccountToken.toLowerCase()!==t.appAccountToken)))fail('renewal_mismatch');
 }
 // A notification's status is historical. Fetch authoritative current state
 // using the server API, even when the notification says renewal/refund.
 const action=n.notificationType==='REFUND_REVERSED'?'review':t.canonicalId==='supporter_monthly'?'reconcile_subscription':'reconcile_transaction';
 return {...identity,action,accountId:accountId.toLowerCase(),originalTransactionId:t.originalTransactionId,transactionId:t.transactionId,productId:t.productId,...(action==='review'?{reason:'refund_reversal'}:{})};
}
export async function acceptAppleNotification(signedPayload,deps){
 const plan=await planAppleNotification(signedPayload,deps);
 // The adapter MUST enforce unique notification UUID + digest and atomic
 // task insertion. No separate "mark processed" call, no ack before commit.
 const result=await deps.inbox.persist(plan);
 if(!['inserted','duplicate'].includes(result))fail('inbox_not_committed');
 return {durablyAccepted:true,duplicate:result==='duplicate'};
}
