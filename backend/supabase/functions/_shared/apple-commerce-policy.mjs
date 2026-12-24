// Pure StoreKit policy. NOT a signature verifier, endpoint, or entitlement writer.
import {appleDeploymentEnvironments,appleDeploymentKnown} from './apple-deployment.mjs';
export const APPLE_BUNDLE_ID='com.elroybenjamins.veldryn';
export const APPLE_PRODUCTS=Object.freeze({
 vip:Object.freeze({canonicalId:'vip',type:'Non-Consumable'}),
 vipplus:Object.freeze({canonicalId:'vip_plus',type:'Non-Consumable'}),
 Supporter:Object.freeze({canonicalId:'supporter_monthly',type:'Auto-Renewable Subscription'}),
 SupporterQuarterly:Object.freeze({canonicalId:'supporter_monthly',type:'Auto-Renewable Subscription'}),
 SupporterSemiAnnual:Object.freeze({canonicalId:'supporter_monthly',type:'Auto-Renewable Subscription'}),
});
/** Every Supporter plan length grants the same entitlement; only the period differs. */
export const isAppleSupporterProduct=id=>typeof id==='string'&&Object.hasOwn(APPLE_PRODUCTS,id)&&APPLE_PRODUCTS[id].canonicalId==='supporter_monthly';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const transactionId=x=>typeof x==='string'&&/^[0-9]{1,32}$/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>0;
export class AppleTransactionPolicyError extends Error{
 constructor(code){super(code);this.code=code;}
}
function reject(code){throw new AppleTransactionPolicyError(code);}

/**
 * Call only after Apple's server library has cryptographically verified the JWS,
 * including its certificate chain and environment. The expected appAccountToken
 * is retrieved from server-owned account binding, never from the client payload.
 * This only normalizes facts: no grants, expiry decision or ledger mutation.
 */
export function normalizeVerifiedAppleTransaction(claims,context){
 if(!appleDeploymentKnown(context?.supabaseUrl)||context?.enabled!==true)reject('disabled');
 if(!claims||!appleDeploymentEnvironments(context).includes(claims.environment)||claims.bundleId!==APPLE_BUNDLE_ID)reject('environment_or_bundle');
 if(typeof claims.productId!=='string'||!Object.hasOwn(APPLE_PRODUCTS,claims.productId))reject('unknown_product');
 const product=APPLE_PRODUCTS[claims.productId];
 if(claims.type!==product.type||claims.quantity!==1)reject('product_type');
 if(typeof context.expectedAppAccountToken!=='string'||!uuid.test(context.expectedAppAccountToken)||typeof claims.appAccountToken!=='string'||!uuid.test(claims.appAccountToken)||claims.appAccountToken.toLowerCase()!==context.expectedAppAccountToken.toLowerCase())reject('account_binding');
 // Shared family purchases and token-less historical purchases need an explicit
 // ownership/recovery policy. Never automatically attach them to a new account.
 if(claims.inAppOwnershipType!=='PURCHASED')reject('ownership');
 if(!transactionId(claims.transactionId)||!transactionId(claims.originalTransactionId)||!time(claims.purchaseDate)||!time(claims.signedDate)||claims.signedDate<claims.purchaseDate)reject('transaction_fields');
 if(claims.revocationDate!==undefined&&(!time(claims.revocationDate)||claims.revocationDate<claims.purchaseDate))reject('transaction_fields');
 const subscription=product.type==='Auto-Renewable Subscription';
 if(subscription&&(!time(claims.expiresDate)||claims.expiresDate<=claims.purchaseDate))reject('subscription_fields');
 if(!subscription&&claims.expiresDate!==undefined)reject('product_type');
 return Object.freeze({
  store:'apple',environment:claims.environment,productId:claims.productId,canonicalId:product.canonicalId,
  transactionId:claims.transactionId,originalTransactionId:claims.originalTransactionId,
  appAccountToken:claims.appAccountToken.toLowerCase(),purchaseDate:claims.purchaseDate,signedDate:claims.signedDate,
  expiresDate:subscription?claims.expiresDate:null,revocationDate:claims.revocationDate??null,
 });
}
