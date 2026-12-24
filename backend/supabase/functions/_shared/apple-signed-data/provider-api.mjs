// GENERATED COPY of backend/apple-signed-data/provider-api.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only Apple API adapter. No route registration or credentials in source.
import {AppStoreServerAPIClient,Environment} from '@apple/app-store-server-library';
import {APPLE_BUNDLE_ID,isAppleSupporterProduct} from '../apple-commerce-policy.mjs';
import {reconcileAppleSupporter} from '../apple-supporter-lifecycle.mjs';
import {appleDeploymentEnvironments,appleDeploymentKnown} from '../apple-deployment.mjs';
const tid=x=>typeof x==='string'&&/^[0-9]{1,32}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const signed=x=>typeof x==='string'&&x.length<=65536&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(x);
const validTime=x=>Number.isSafeInteger(x)&&x>0;
const fail=code=>{throw Error(code)};
const requireStage=c=>{if(c?.enabled!==true||!appleDeploymentKnown(c.supabaseUrl))fail('disabled')};
const ownerValid=o=>uuid(o?.accountId)&&uuid(o.sessionId)&&uuid(o.expectedAppAccountToken)&&o.live===true&&o.writeFenced===false;
// Bound caller latency and underlying outstanding work separately. The SDK
// request is read-only, but may continue after the deadline: retain its slot
// until it actually settles, never retry automatically or accept late evidence.
export function createBoundedAppleRead({timeoutMs=15000,maxInFlight=4,schedule=setTimeout,cancel=clearTimeout}={}){
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>300000||!Number.isSafeInteger(maxInFlight)||maxInFlight<1||maxInFlight>32)fail('apple_provider_configuration');
 let active=0;
 return async fn=>{
  if(active>=maxInFlight)fail('apple_provider_busy');
  let timer;
  const deadline=new Promise((_,reject)=>{timer=schedule(()=>reject(Error('apple_provider_timeout')),timeoutMs);});
  active++;
  const pending=Promise.resolve().then(fn).then(
   value=>{active--;return value;},
   ()=>{active--;fail('apple_provider_unavailable');}
  );
  try{return await Promise.race([pending,deadline]);}
  finally{cancel(timer);}
 };
}
/** Separate testable response validation from real SDK construction.
 * All dependencies are server-owned. Sequence allocation must commit before HTTP.
 * This module is not a ledger and cannot confer entitlement by itself. */
export function createAppleProviderAdapter({config,client,clients,verifier,allocateSequence,now=Date.now}){
 requireStage(config);
 // `client` alone serves a deployment with a single environment (staging).
 // Production passes `clients`, one per accepted environment.
 const environments=appleDeploymentEnvironments(config);
 const supplied=clients??(environments.length===1?{[environments[0]]:client}:null);
 if(!supplied||!environments.length||environments.some(e=>!supplied[e]))fail('apple_provider_configuration');
 // Only the accepted environments are reachable, whatever was supplied.
 const byEnvironment=Object.freeze(Object.fromEntries(environments.map(e=>[e,supplied[e]])));
 const call=createBoundedAppleRead();
 // Apple does not say which environment an identifier belongs to. When the
 // caller has no verified environment, ask in deployment order (Production
 // first) and accept the first environment that answers and validates.
 const each=async(environment,fn)=>{
  const order=environment===undefined?environments:[environment];
  if(order.some(e=>!environments.includes(e)))fail('provider_environment');
  let error;
  for(const e of order){try{return await fn(byEnvironment[e],e)}catch(x){error=x}}
  throw error;
 };
 return Object.freeze({
  async getTransactionInfo(id,environment){
   requireStage(config);if(!tid(id))fail('invalid_transaction_id');
   return each(environment,async client=>{
    const r=await call(()=>client.getTransactionInfo(id));
    if(!signed(r?.signedTransactionInfo))fail('provider_evidence_missing');
    // The settlement coordinator independently verifies and binds this JWS.
    return r.signedTransactionInfo;
   });
  },
  // Read-only, session-independent lookup for durable signed V2 notification
  // tasks. The caller must independently verify each returned signed JWS
  // against the server-owned existing account binding. Never grant from
  // status integers or the API JSON envelope alone.
  async getAllSubscriptionStatuses(originalTransactionId,environment){
   requireStage(config);if(!tid(originalTransactionId))fail('invalid_transaction_id');
   return each(environment,async(client,asked)=>{
    const response=await call(()=>client.getAllSubscriptionStatuses(originalTransactionId));
    if(response?.environment!==asked||response.bundleId!==APPLE_BUNDLE_ID||
     !Array.isArray(response.data)||response.data.length>100)fail('provider_response_binding');
    for(const group of response.data){
     if(!Array.isArray(group?.lastTransactions)||group.lastTransactions.length>100)
      fail('provider_response_invalid');
    }
    return response;
   });
  },
  async getVerifiedSubscriptionEvidence(current,owner){
   requireStage(config);
   if(config.supporterConfirmed!==true)fail('supporter_not_ready');
   if(!ownerValid(owner)||current?.store!=='apple'||!byEnvironment[current.environment]||!isAppleSupporterProduct(current.productId)||current.canonicalId!=='supporter_monthly'||!tid(current.transactionId)||!tid(current.originalTransactionId)||current.appAccountToken!==owner.expectedAppAccountToken.toLowerCase())fail('subscription_binding');
   const binding=Object.freeze({accountId:owner.accountId.toLowerCase(),sessionId:owner.sessionId.toLowerCase(),appAccountToken:owner.expectedAppAccountToken.toLowerCase(),originalTransactionId:current.originalTransactionId});
   const requestSequence=await allocateSequence(binding);
   if(!Number.isSafeInteger(requestSequence)||requestSequence<=0)fail('sequence_unavailable');
   const requestedAt=now();if(!validTime(requestedAt))fail('invalid_clock');
   // No status filter: expired, retry and revoked evidence must not disappear.
   const r=await call(()=>byEnvironment[current.environment].getAllSubscriptionStatuses(binding.originalTransactionId));
   const observedAt=now();
   if(!validTime(observedAt)||observedAt<requestedAt||observedAt-requestedAt>300000)fail('provider_evidence_stale');
   if(r?.environment!==current.environment||r.bundleId!==APPLE_BUNDLE_ID||!Array.isArray(r.data)||r.data.length>100)fail('provider_response_binding');
   const matches=[];
   for(const group of r.data){
    if(!Array.isArray(group?.lastTransactions)||group.lastTransactions.length>100)fail('provider_response_invalid');
    for(const entry of group.lastTransactions){if(entry?.originalTransactionId===binding.originalTransactionId)matches.push(entry);}
   }
   if(matches.length!==1)fail('subscription_chain_ambiguous');
   const e=matches[0];
   if(!signed(e.signedTransactionInfo)||!signed(e.signedRenewalInfo)||![1,2,3,4,5].includes(e.status))fail('subscription_evidence_missing');
   const transaction=await verifier.transaction(e.signedTransactionInfo,owner);
   const renewal=await verifier.renewal(e.signedRenewalInfo);
   const checkedAt=now();
   const evidence={transaction,renewal,status:e.status,requestSequence,observedAt};
   // Validate against the same policy as the durable adapter. Previous
   // snapshot comparison still MUST be done within its DB transaction.
   reconcileAppleSupporter(null,evidence,{enabled:true,supabaseUrl:config.supabaseUrl,accountId:binding.accountId,appAccountToken:binding.appAccountToken,originalTransactionId:binding.originalTransactionId,now:checkedAt});
   return evidence;
  }
 });
}
export function createAppleSandboxProvider(config,ports){
 requireStage(config);
 const {signingKey,keyId,issuerId}=config;
 if(typeof signingKey!=='string'||signingKey.length>16384||!signingKey.includes('-----BEGIN PRIVATE KEY-----')||typeof keyId!=='string'||! /^[A-Z0-9]{10}$/.test(keyId)||!uuid(issuerId))fail('apple_provider_configuration');
 // The same In-App Purchase key signs requests to both App Store environments.
 const clients={};
 try{for(const e of appleDeploymentEnvironments(config))clients[e]=new AppStoreServerAPIClient(signingKey,keyId,issuerId,APPLE_BUNDLE_ID,e==='Production'?Environment.PRODUCTION:Environment.SANDBOX)}
 catch{fail('apple_provider_configuration')}
 return createAppleProviderAdapter({...ports,config,clients});
}
