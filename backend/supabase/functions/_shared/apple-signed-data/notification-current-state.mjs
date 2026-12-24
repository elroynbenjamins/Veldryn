// GENERATED COPY of backend/apple-signed-data/notification-current-state.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only READ-ONLY Apple current-state probe for queued V2 notifications.
// This module has NO entitlement writer, no durable ledger receipt, no HTTP
// handler, and never returns "durably_committed" or "verified_no_effect".
// It is not a replacement for the existing atomic settlement coordinator.
import {createHash} from 'node:crypto';
import {APPLE_BUNDLE_ID,isAppleSupporterProduct} from '../apple-commerce-policy.mjs';
import {appleDeploymentKnown,appleEnvironmentKnown} from '../apple-deployment.mjs';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TX=/^[0-9]{1,32}$/;
const JWS=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const uuid=value=>typeof value==='string'&&UUID.test(value);
const tid=value=>typeof value==='string'&&TX.test(value);
const signed=value=>typeof value==='string'&&value.length<=65536&&JWS.test(value);
const fail=()=>{throw Error('APPLE_CURRENT_STATE_UNAVAILABLE')};
const goodTime=(value,now)=>Number.isSafeInteger(value)&&value>0&&value<=now+60000;
function checkTransaction(tx,owner,original,now){
 if(tx?.store!=='apple'||!appleEnvironmentKnown(tx.environment)||!uuid(tx.appAccountToken)||
  tx.appAccountToken.toLowerCase()!==owner.expectedAppAccountToken.toLowerCase()||
  tx.originalTransactionId!==original||
  !['vip','vipplus','Supporter','SupporterQuarterly','SupporterSemiAnnual'].includes(tx.productId)||
  !tid(tx.transactionId)||!goodTime(tx.purchaseDate,now)||
  !goodTime(tx.signedDate,now)||tx.signedDate<tx.purchaseDate||
  !(tx.revocationDate===null||goodTime(tx.revocationDate,now)))fail();
 if(((tx.productId==='Supporter'||tx.productId==='SupporterQuarterly'||tx.productId==='SupporterSemiAnnual')&&tx.canonicalId!=='supporter_monthly')||
  (tx.productId==='vip'&&tx.canonicalId!=='vip')||
  (tx.productId==='vipplus'&&tx.canonicalId!=='vip_plus'))fail();
}
export function createAppleNotificationCurrentStateProbe({config,provider,verifier,now=Date.now}){
 if(config?.enabled!==true||!appleDeploymentKnown(config.supabaseUrl)||
  config.providerVerified!==true||config.verifierReady!==true||
  typeof provider?.getTransactionInfo!=='function'||
  typeof provider?.getAllSubscriptionStatuses!=='function'||
  typeof verifier?.transaction!=='function'||typeof verifier?.renewal!=='function'||
  typeof now!=='function')throw Error('APPLE_CURRENT_STATE_DISABLED');
 return Object.freeze({
  async inspect(task,owner){
   if(!uuid(task?.notificationId)||!uuid(task?.accountId)||!tid(task?.transactionId)||
    !tid(task?.originalTransactionId)||
    !['reconcile_transaction','reconcile_subscription'].includes(task?.action)||
    !uuid(owner?.accountId)||owner.accountId.toLowerCase()!==task.accountId.toLowerCase()||
    !uuid(owner.expectedAppAccountToken)||owner.verifiedServerSide!==true||
    owner.linkedAccount!==true||owner.anonymous!==false||owner.writeFenced!==false)fail();
   const started=now();
   if(!Number.isSafeInteger(started)||started<=0)fail();
   let signedEvent;
   try{signedEvent=await provider.getTransactionInfo(task.transactionId)}catch{fail()}
   if(!signed(signedEvent))fail();
   const expectedOwner={expectedAppAccountToken:owner.expectedAppAccountToken.toLowerCase()};
   let event;
   try{event=await verifier.transaction(signedEvent,expectedOwner)}catch{fail()}
   checkTransaction(event,expectedOwner,task.originalTransactionId,now());
   if(event.transactionId!==task.transactionId)fail();
   const subscribed=event.productId==='Supporter'||event.productId==='SupporterQuarterly'||event.productId==='SupporterSemiAnnual';
   if((task.action==='reconcile_subscription')!==subscribed)fail();
   let current=event,renewal=null,status=null,signedSnapshot=signedEvent;
   if(subscribed){
    // Historical event status cannot settle a subscription. Apple's current
    // group status may refer to a LATER transaction in the same original chain.
    let response;
    try{response=await provider.getAllSubscriptionStatuses(task.originalTransactionId,event.environment)}catch{fail()}
    if(response?.environment!==event.environment||response.bundleId!==APPLE_BUNDLE_ID||
      !Array.isArray(response.data)||response.data.length>100)fail();
    const matches=[];
    for(const group of response.data){
     if(!Array.isArray(group?.lastTransactions)||group.lastTransactions.length>100)fail();
     for(const entry of group.lastTransactions){
      if(entry?.originalTransactionId===task.originalTransactionId)matches.push(entry);
     }
    }
    if(matches.length!==1)fail();
    const selected=matches[0];
    if(![1,2,3,4,5].includes(selected?.status)||
      !signed(selected.signedTransactionInfo)||!signed(selected.signedRenewalInfo))fail();
    try{
     current=await verifier.transaction(selected.signedTransactionInfo,expectedOwner);
     renewal=await verifier.renewal(selected.signedRenewalInfo);
    }catch{fail()}
    checkTransaction(current,expectedOwner,task.originalTransactionId,now());
    if(!isAppleSupporterProduct(current.productId)||current.canonicalId!=='supporter_monthly'||
      !goodTime(renewal?.signedDate,now())||renewal.environment!==current.environment||current.environment!==event.environment||
      renewal.originalTransactionId!==task.originalTransactionId||
      renewal.productId!==current.productId||
      (renewal.appAccountToken!==undefined&&
       (typeof renewal.appAccountToken!=='string'||
        renewal.appAccountToken.toLowerCase()!==expectedOwner.expectedAppAccountToken)))fail();
    status=selected.status;
    signedSnapshot=selected.signedTransactionInfo+'|'+selected.signedRenewalInfo;
   }else if(current.expiresDate!==null)fail();
   const observedAt=now();
   if(!Number.isSafeInteger(observedAt)||observedAt<started||observedAt-started>120000)fail();
   // An SHA256 digest of signed provider evidence is a correlation key, NOT
   // cryptographic proof of a DB commit and never a grant authorization.
   const evidenceDigest=createHash('sha256').update(signedSnapshot,'utf8').digest('hex');
   return Object.freeze({
    kind:'verified_provider_snapshot',
    notificationId:task.notificationId,accountId:task.accountId,
    originalTransactionId:task.originalTransactionId,
    eventTransactionId:task.transactionId,
    productId:current.productId,canonicalId:current.canonicalId,
    currentTransaction:current,renewal,status,observedAt,evidenceDigest
   });
  }
 });
}
