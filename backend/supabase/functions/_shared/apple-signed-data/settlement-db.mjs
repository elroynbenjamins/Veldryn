// GENERATED COPY of backend/apple-signed-data/settlement-db.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Server-only database bridge for the reviewed SQL settlement candidates.
// Requires a dedicated least-privilege PostgreSQL connection pool supplied by
// the host. No driver, credentials, connection URL or migration installed here.
import {reconcileAppleSupporter} from '../apple-supporter-lifecycle.mjs';
import {appleDeploymentKnown,appleEnvironmentKnown} from '../apple-deployment.mjs';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const tid=x=>typeof x==='string'&&/^[0-9]{1,32}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>0;
const fail=code=>{throw Error(code)};
const requireStage=c=>{if(c?.enabled!==true||!appleDeploymentKnown(c.supabaseUrl))fail('disabled')};
const ownerValid=o=>uuid(o?.accountId)&&uuid(o.sessionId)&&uuid(o.expectedAppAccountToken)&&o.live===true&&o.writeFenced===false;
const immutable=['transactionId','originalTransactionId','productId','canonicalId','appAccountToken','purchaseDate'];
// Only a confirmed COMMIT may produce a durable receipt. Discard a connection
// after any uncertain transaction/commit outcome; never retry implicitly.
async function transaction(pool,kind,work){
 let c;let begun=false,committing=false,discard=false;
 try{
  c=await pool.connect();
  await c.query('BEGIN');begun=true;
  const identity=await c.query('select current_user::text as role_name, session_user::text as login_name');
  if(identity?.rows?.length!==1||
   identity.rows[0]?.role_name!==`veldryn_apple_interactive_${kind}_candidate`||
   identity.rows[0]?.login_name!==`veldryn_apple_interactive_${kind}_login`)fail('database_identity');
  await c.query("SET LOCAL statement_timeout = '10s'");
  await c.query("SET LOCAL lock_timeout = '3s'");
  const result=await work(c);
  committing=true;
  const ack=await c.query('COMMIT');
  if(ack?.command!=='COMMIT')fail('commit_unconfirmed');
  begun=false;return result;
 }catch{
  discard=true;
  if(c&&begun&&!committing){try{await c.query('ROLLBACK')}catch{/* discard */}}
  fail(committing?'commit_unconfirmed':'database_unavailable');
 }finally{
  if(c){try{c.release(discard)}catch{/* committed result still valid; pool must evict broken connections */}}
 }
}
function one(result){
 if(!Array.isArray(result?.rows)||result.rows.length!==1)fail('unexpected_database_response');
 return result.rows[0];
}
function sequence(raw){
 if(typeof raw==='string'&&!/^[1-9][0-9]*$/.test(raw))fail('invalid_sequence');
 const n=typeof raw==='string'?Number(raw):raw;
 if(!Number.isSafeInteger(n)||n<=0)fail('invalid_sequence');
 return n;
}
const supporterProductId=id=>id==='Supporter'||id==='SupporterQuarterly'||id==='SupporterSemiAnnual';

export function createAppleSettlementDatabase({config,permanentPool,supporterPool,now=Date.now}){
 requireStage(config);
 if(config.interactiveIdentityVerified!==true||typeof permanentPool?.connect!=='function'||
  (config.supporterConfirmed===true&&(typeof supporterPool?.connect!=='function'||supporterPool===permanentPool)))
  fail('database_configuration');
 return Object.freeze({
  async allocateSequence(binding){
   requireStage(config);
   if(config.supporterConfirmed!==true||!uuid(binding?.accountId)||!uuid(binding.sessionId)||!uuid(binding.appAccountToken)||!tid(binding.originalTransactionId))fail('invalid_binding');
   const args=[binding.accountId,binding.sessionId,binding.appAccountToken,binding.originalTransactionId];
   return transaction(supporterPool,'supporter',async c=>sequence(one(await c.query('select private.apple_allocate_subscription_request_candidate($1::uuid,$2::uuid,$3::uuid,$4::text) as sequence_id',args)).sequence_id));
  },
  async commitVerifiedSettlement({owner,transaction:t,subscription}){
   requireStage(config);
   if(!ownerValid(owner)||t?.store!=='apple'||!appleEnvironmentKnown(t.environment)||!tid(t.transactionId)||!tid(t.originalTransactionId)||t.appAccountToken!==owner.expectedAppAccountToken.toLowerCase()||!ms(t.purchaseDate)||!ms(t.signedDate))fail('invalid_binding');
   const account=owner.accountId.toLowerCase(),session=owner.sessionId.toLowerCase(),token=owner.expectedAppAccountToken.toLowerCase();
   let query,args;
   if(t.productId==='vip'||t.productId==='vipplus'){
    if(subscription!==null||t.canonicalId!==(t.productId==='vip'?'vip':'vip_plus')||t.expiresDate!==null)fail('invalid_permanent_purchase');
    query='select private.apple_commit_permanent_settlement_candidate($1::uuid,$2::uuid,$3::uuid,$4::text,$5::text,$6::text,$7::text,$8::bigint,$9::bigint,$10::bigint) as receipt';
    args=[account,session,token,t.environment,t.productId,t.transactionId,t.originalTransactionId,t.purchaseDate,t.signedDate,t.revocationDate];
   }else if(supporterProductId(t.productId)&&t.canonicalId==='supporter_monthly'&&config.supporterConfirmed===true){
    const evidence=subscription;
    if(!evidence||immutable.some(k=>evidence.transaction?.[k]!==t[k]))fail('historical_subscription_review');
    if(evidence.transaction.revocationDate!==t.revocationDate||evidence.transaction.expiresDate!==t.expiresDate)fail('subscription_evidence_conflict');
    reconcileAppleSupporter(null,evidence,{enabled:true,supabaseUrl:config.supabaseUrl,accountId:account,appAccountToken:token,originalTransactionId:t.originalTransactionId,now:now()});
    const v=evidence.transaction,r=evidence.renewal;
    query='select private.apple_commit_subscription_candidate($1::uuid,$2::uuid,$3::uuid,$4::text,$5::bigint,$6::text,$7::bigint,$8::bigint,$9::bigint,$10::bigint,$11::bigint,$12::integer,$13::bigint,$14::boolean,$15::boolean,$16::timestamptz) as receipt';
    args=[account,session,token,t.originalTransactionId,evidence.requestSequence,v.transactionId,v.purchaseDate,v.signedDate,v.expiresDate,v.revocationDate,r.signedDate,evidence.status,r.gracePeriodExpiresDate??null,r.isInBillingRetryPeriod===true,r.autoRenewStatus===1,new Date(evidence.observedAt).toISOString()];
   }else fail('product_unavailable');
   const isSupporter=supporterProductId(t.productId);
   const kind=isSupporter?'supporter':'permanent';
   const receipt=await transaction(kind==='supporter'?supporterPool:permanentPool,kind,async c=>{
    const r=one(await c.query(query,args)).receipt;
    const dbProductId=isSupporter?'Supporter':t.productId;
    if(!r||r.accountId!==account||r.transactionId!==t.transactionId||r.productId!==dbProductId||!['delivered','already_delivered','not_entitled','review'].includes(r.disposition))fail('receipt_binding');
    return {accountId:account,transactionId:t.transactionId,productId:t.productId,disposition:r.disposition};
   });
   return {...receipt,durablyCommitted:true};
  }
 });
}
