// GENERATED COPY of backend/apple-signed-data/purchase-settlement.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Sandbox-only server coordinator. No route, provider credentials or real ledger
// adapter. Never accept owner, account token, provider status or commit proof from clients.
import {APPLE_PRODUCTS} from '../apple-commerce-policy.mjs';
import {appleDeploymentKnown,appleEnvironmentKnown} from '../apple-deployment.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const JWS=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const validJws=s=>typeof s==='string'&&s.length<=65536&&JWS.test(s);
const reject=code=>{throw new Error(code)};
const lower=s=>s.toLowerCase();
function stage(config){if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl))reject('disabled')}
function ownerValid(o){return o&&UUID.test(o.accountId??'')&&UUID.test(o.sessionId??'')&&UUID.test(o.expectedAppAccountToken??'')&&o.live===true&&o.writeFenced===false}
function sameOwner(a,b){return ownerValid(b)&&['accountId','sessionId','expectedAppAccountToken'].every(k=>lower(a[k])===lower(b[k]))}
function checkFact(t,owner,now){
 if(!t||t.store!=='apple'||!appleEnvironmentKnown(t.environment)||!Object.hasOwn(APPLE_PRODUCTS,t.productId)||APPLE_PRODUCTS[t.productId].canonicalId!==t.canonicalId||
 t.appAccountToken!==lower(owner.expectedAppAccountToken)||typeof t.transactionId!=='string'||!/^[0-9]{1,32}$/.test(t.transactionId)||
 typeof t.originalTransactionId!=='string'||!/^[0-9]{1,32}$/.test(t.originalTransactionId)||
 !Number.isSafeInteger(t.purchaseDate)||t.purchaseDate<=0||t.purchaseDate>now||!Number.isSafeInteger(t.signedDate)||t.signedDate<t.purchaseDate||t.signedDate>now+60000)reject('transaction_invalid');
}
const immutable=['transactionId','originalTransactionId','productId','canonicalId','appAccountToken','purchaseDate'];
// Dependencies must be trusted server adapters. The durable commit must perform
// account/session/fence revalidation, ledger update, subscription snapshot and
// source-union entitlement projection in ONE transaction. No optimistic receipt.
export async function settleApplePurchase(signedTransaction,sessionCredential,deps){
 stage(deps.config);
 if(!validJws(signedTransaction))reject('invalid_input');
 const owner=await deps.sessions.resolve(sessionCredential);
 if(!ownerValid(owner))reject('session_required');
 const now=deps.now();
 if(!Number.isSafeInteger(now)||now<=0)reject('invalid_clock');
 const submitted=await deps.verifier.transaction(signedTransaction,owner);
 checkFact(submitted,owner,now);
 // ASC mapping confirmed: Supporter (1 month). Explicit runtime readiness gate stays off until Sandbox validation.
 if(submitted.canonicalId==='supporter_monthly'&&deps.config.supporterConfirmed!==true)reject('supporter_not_ready');
 // Retrieve current signed evidence directly from Apple, not a client assertion.
 // A previously valid purchased JWS can predate a refund.
 const freshJws=await deps.provider.getTransactionInfo(submitted.transactionId,submitted.environment);
 if(!validJws(freshJws))reject('provider_evidence_missing');
 const current=await deps.verifier.transaction(freshJws,owner);
 checkFact(current,owner,deps.now());
 if(immutable.some(k=>current[k]!==submitted[k])||current.environment!==submitted.environment||current.signedDate<submitted.signedDate)reject('provider_evidence_conflict');
 if(submitted.revocationDate!==null&&current.revocationDate!==submitted.revocationDate)reject('refund_reversal_review');
 let subscription=null;
 if(current.canonicalId==='supporter_monthly'){
  // Adapter allocates a durable sequence, obtains server API status and verifies
  // signed transaction/renewal evidence. Commit applies existing lifecycle policy
  // against the latest snapshot under lock, not the pre-read snapshot.
  subscription=await deps.provider.getVerifiedSubscriptionEvidence(current,owner);
  if(!subscription||subscription.transaction?.originalTransactionId!==current.originalTransactionId||
    subscription.transaction?.appAccountToken!==current.appAccountToken||
    subscription.transaction?.productId!==current.productId||
    !Number.isSafeInteger(subscription.requestSequence)||subscription.requestSequence<=0)reject('subscription_evidence_missing');
 }
 const latest=await deps.sessions.resolve(sessionCredential);
 if(!sameOwner(owner,latest))reject('account_changed');
 const receipt=await deps.ledger.commitVerifiedSettlement({owner,transaction:current,subscription});
 // A successful HTTP response alone is not evidence that content was delivered.
 // Exact binding and a durable current projection are mandatory.
 if(receipt?.durablyCommitted!==true||receipt.accountId!==lower(owner.accountId)||
 receipt.transactionId!==current.transactionId||receipt.productId!==current.productId||
 !['delivered','already_delivered','not_entitled','review'].includes(receipt.disposition))reject('settlement_unconfirmed');
 const finalOwner=await deps.sessions.resolve(sessionCredential);
 if(!sameOwner(owner,finalOwner))reject('account_changed');
 // A refunded or expired transaction must not present a successful restore.
 const delivered=current.revocationDate===null&&['delivered','already_delivered'].includes(receipt.disposition);
 return {accountId:lower(owner.accountId),sessionId:lower(owner.sessionId),durablyCommitted:true,transactionId:current.transactionId,productId:current.productId,
  disposition:delivered?receipt.disposition:receipt.disposition==='review'?'review':'not_entitled',
  mayFinish:delivered};
}
// A restore is a bounded series of independent settlements, never a blanket
// account transfer. Do not remove any benefit because the list is empty.
export async function restoreApplePurchases(signedTransactions,sessionCredential,deps){
 stage(deps.config);
 if(!Array.isArray(signedTransactions)||signedTransactions.length>25||signedTransactions.some(s=>!validJws(s)))reject('invalid_restore_batch');
 const initial=await deps.sessions.resolve(sessionCredential);
 if(!ownerValid(initial))reject('session_required');
 const results=[];
 // Bind the entire restore to the initial identity; a session switch must stop
 // the batch rather than restoring remaining receipts to a different account.
 const scoped={...deps,sessions:{resolve:async credential=>{
  const current=await deps.sessions.resolve(credential);
  if(!sameOwner(initial,current))reject('account_changed');return current;
 }}};
 for(const signed of new Set(signedTransactions)){
  await scoped.sessions.resolve(sessionCredential);
  try{results.push(await settleApplePurchase(signed,sessionCredential,scoped));}
  catch(e){if(e?.message==='account_changed')throw e;
   results.push({disposition:'unresolved',mayFinish:false});}
 }
 await scoped.sessions.resolve(sessionCredential);
 return {results,complete:results.every(r=>['delivered','already_delivered','not_entitled'].includes(r.disposition))};
}
