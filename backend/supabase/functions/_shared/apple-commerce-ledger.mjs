// Offline reference model only: no persistence, RPC, or entitlement mutation.
// Inputs must be server-verified facts. Never accept these objects from clients.
import { APPLE_PRODUCTS } from './apple-commerce-policy.mjs';
import {appleEnvironmentKnown} from './apple-deployment.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const tid=x=>typeof x==='string'&&/^[0-9]{1,32}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>0;
const fail=code=>{throw new Error(code);};
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k])&&Object.keys(a).length===Object.keys(b).length;
export function createAppleLedger(){return Object.freeze({chains:Object.freeze([]),transactions:Object.freeze([])});}
export function recordVerifiedAppleFact(ledger,accountId,fact){
 if(!uuid.test(accountId)||fact?.store!=='apple'||!appleEnvironmentKnown(fact.environment)||!uuid.test(fact.appAccountToken??'')||!tid(fact.transactionId)||!tid(fact.originalTransactionId)||!Object.hasOwn(APPLE_PRODUCTS,fact.productId)||APPLE_PRODUCTS[fact.productId].canonicalId!==fact.canonicalId||!ms(fact.purchaseDate)||!ms(fact.signedDate)||fact.signedDate<fact.purchaseDate)fail('invalid_fact');
 const sub=fact.canonicalId==='supporter_monthly';
 if(sub?(!ms(fact.expiresDate)||fact.expiresDate<=fact.purchaseDate):fact.expiresDate!==null)fail('invalid_fact');
 if(fact.revocationDate!==null&&(!ms(fact.revocationDate)||fact.revocationDate<fact.purchaseDate||fact.revocationDate>fact.signedDate))fail('invalid_fact');
 accountId=accountId.toLowerCase();
 const token=fact.appAccountToken.toLowerCase();
 const chain=ledger.chains.find(c=>c.id===fact.originalTransactionId);
 if(chain&&(chain.accountId!==accountId||chain.token!==token||chain.productId!==fact.productId))fail('chain_conflict');
 if(ledger.chains.some(c=>(c.token===token&&c.accountId!==accountId)||(c.accountId===accountId&&c.token!==token)))fail('binding_conflict');
 const next=Object.freeze({accountId,token,transactionId:fact.transactionId,originalTransactionId:fact.originalTransactionId,productId:fact.productId,canonicalId:fact.canonicalId,purchaseDate:fact.purchaseDate,signedDate:fact.signedDate,expiresDate:fact.expiresDate,revocationDate:fact.revocationDate});
 const prior=ledger.transactions.find(t=>t.transactionId===next.transactionId);
 if(prior){
  for(const k of ['accountId','token','originalTransactionId','productId','canonicalId','purchaseDate'])if(prior[k]!==next[k])fail('transaction_conflict');
  if(next.signedDate<prior.signedDate)return {ledger,changed:false};
  if(next.signedDate===prior.signedDate){if(!same(prior,next))fail('equal_version_conflict');return {ledger,changed:false};}
  // A refund cannot be reversed merely by a newer ordinary transaction. A
  // verified REFUND_REVERSED event needs a separately reviewed transition.
  if(prior.revocationDate!==null&&prior.revocationDate!==next.revocationDate)fail('revocation_conflict');
 }
 const chains=chain?ledger.chains:Object.freeze([...ledger.chains,Object.freeze({id:next.originalTransactionId,accountId,token,productId:next.productId})]);
 const transactions=Object.freeze([...ledger.transactions.filter(t=>t.transactionId!==next.transactionId),next]);
 return {ledger:Object.freeze({chains,transactions}),changed:true};
}
/** Apple permanent entitlement projection only. Subscription state must come
 * from authoritative subscription-status reconciliation, not a single JWS. */
export function applePermanentBenefits(ledger,accountId,now){
 if(!uuid.test(accountId)||!ms(now))fail('invalid_context');
 const rows=ledger.transactions.filter(t=>t.accountId===accountId.toLowerCase()&&t.purchaseDate<=now&&t.revocationDate===null);
 return {vip:rows.some(t=>t.canonicalId==='vip'),vipPlus:rows.some(t=>t.canonicalId==='vip_plus')};
}
/** Each input is an independently verified, current, account-owned projection.
 * A lifetime grant wins; otherwise the maximum active expiry wins, not sum.
 * Existing runtime semantics: VIP+ includes effective VIP; raw purchase facts remain independent. No negative flags overriding another source. */
export function effectiveMemberships(sources,now){
 if(!ms(now)||!Array.isArray(sources))fail('invalid_context');
 let vip=false,vipPlus=false,lifetime=false,expiry=null;
 for(const s of sources){
  if(!s||typeof s.vip!=='boolean'||typeof s.vipPlus!=='boolean'||typeof s.supporter!=='boolean'||(s.supporterExpiresAt!==null&&!ms(s.supporterExpiresAt)))fail('invalid_source');
  vip ||= s.vip;vipPlus ||= s.vipPlus;
  if(s.supporter){if(s.supporterExpiresAt===null)lifetime=true;else if(s.supporterExpiresAt>now)expiry=Math.max(expiry??0,s.supporterExpiresAt);}
 }
 return {vip:vip||vipPlus,vipPlus,supporter:lifetime||expiry!==null,supporterExpiresAt:lifetime?null:expiry};
}
