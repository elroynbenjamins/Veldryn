// Reference policy only; no provider call, database write, or public endpoint.
// The status is from an authenticated, server-initiated Apple API response;
// transaction and renewal are independently verified signed payloads.
import {appleDeploymentKnown,appleEnvironmentKnown} from './apple-deployment.mjs';
import {isAppleSupporterProduct} from './apple-commerce-policy.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const tid=x=>typeof x==='string'&&/^[0-9]{1,32}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>0;
const fail=code=>{throw new Error(code);};
export const APPLE_SUBSCRIPTION_STATUS=Object.freeze({ACTIVE:1,EXPIRED:2,BILLING_RETRY:3,GRACE:4,REVOKED:5});
/** A server-owned request sequence is allocated durably before calling Apple.
 * Never accept a status, request sequence or chain/account identifier supplied
 * by a player. A notification is a reconciliation trigger, not a grant. */
export function reconcileAppleSupporter(previous,input,context){
 if(context?.enabled!==true||!appleDeploymentKnown(context.supabaseUrl))fail('disabled');
 const {accountId,appAccountToken,originalTransactionId,now}=context;
 const {transaction:t,renewal:r,status,requestSequence,observedAt}=input??{};
 if(typeof accountId!=='string'||!uuid.test(accountId)||typeof appAccountToken!=='string'||!uuid.test(appAccountToken)||!tid(originalTransactionId)||!ms(now)||!ms(requestSequence)||!ms(observedAt)||observedAt>now||now-observedAt>300000)fail('invalid_context');
 if(!t||t.store!=='apple'||!appleEnvironmentKnown(t.environment)||!isAppleSupporterProduct(t.productId)||t.canonicalId!=='supporter_monthly'||t.originalTransactionId!==originalTransactionId||t.appAccountToken!==appAccountToken.toLowerCase()||!tid(t.transactionId)||!ms(t.purchaseDate)||!ms(t.expiresDate)||t.expiresDate<=t.purchaseDate||!ms(t.signedDate)||t.signedDate<t.purchaseDate||t.signedDate>now+60000||t.purchaseDate>now|| (t.revocationDate!==null&&(!ms(t.revocationDate)||t.revocationDate<t.purchaseDate||t.revocationDate>t.signedDate)))fail('transaction_binding');
 if(!r||r.environment!==t.environment||r.originalTransactionId!==originalTransactionId||r.productId!==t.productId||!isAppleSupporterProduct(r.autoRenewProductId)||![0,1].includes(r.autoRenewStatus)||!ms(r.signedDate)||r.signedDate>now+60000||(r.appAccountToken!==undefined&&(typeof r.appAccountToken!=='string'||r.appAccountToken.toLowerCase()!==appAccountToken.toLowerCase())))fail('renewal_binding');
 if(!Object.values(APPLE_SUBSCRIPTION_STATUS).includes(status))fail('unknown_status');
 if(status===5&&t.revocationDate===null)fail('inconsistent_revocation');
 if(status!==5&&t.revocationDate!==null)fail('inconsistent_revocation');
 const grace=r.gracePeriodExpiresDate??null;
 if(grace!==null&&(!ms(grace)||grace<t.expiresDate))fail('invalid_grace');
 if(status===4&&(grace===null||r.isInBillingRetryPeriod!==true))fail('invalid_grace');
 const next=Object.freeze({accountId:accountId.toLowerCase(),appAccountToken:appAccountToken.toLowerCase(),originalTransactionId,transactionId:t.transactionId,status,requestSequence,observedAt,purchaseDate:t.purchaseDate,transactionSignedDate:t.signedDate,renewalSignedDate:r.signedDate,expiresDate:t.expiresDate,gracePeriodExpiresDate:grace,revocationDate:t.revocationDate,autoRenew:r.autoRenewStatus===1});
 if(previous){
  for(const key of ['accountId','appAccountToken','originalTransactionId'])if(previous[key]!==next[key])fail('chain_conflict');
  if(requestSequence<previous.requestSequence)return {snapshot:previous,changed:false};
  if(requestSequence===previous.requestSequence){
   if(Object.keys(next).some(k=>next[k]!==previous[k]))fail('equal_sequence_conflict');
   return {snapshot:previous,changed:false};
  }
  if(observedAt<previous.observedAt||next.purchaseDate<previous.purchaseDate||next.transactionSignedDate<previous.transactionSignedDate||next.renewalSignedDate<previous.renewalSignedDate)fail('stale_provider_evidence');
  // Explicit refund reversal workflow is still required. A distinct renewal
  // can recover a subscription, but cannot clear a prior receipt tombstone.
  if(previous.revocationDate!==null&&previous.transactionId===next.transactionId&&next.revocationDate!==previous.revocationDate)fail('revocation_conflict');
 }
 return {snapshot:next,changed:true};
}
/** Expiration is evaluated at read time. No duration is added on retries or
 * duplicate receipts. Auto-renew off does not end a paid period early. */
export function appleSupporterProjection(snapshots,accountId,now){
 if(typeof accountId!=='string'||!uuid.test(accountId)||!ms(now)||!Array.isArray(snapshots))fail('invalid_context');
 let expiry=null;
 for(const s of snapshots){
  if(s.accountId!==accountId.toLowerCase()||s.revocationDate!==null||s.purchaseDate>now)continue;
  const until=s.status===1?s.expiresDate:s.status===4?s.gracePeriodExpiresDate:null;
  if(ms(until)&&until>now)expiry=Math.max(expiry??0,until);
 }
 return {vip:false,vipPlus:false,supporter:expiry!==null,supporterExpiresAt:expiry};
}
