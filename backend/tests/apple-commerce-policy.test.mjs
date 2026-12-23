import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {APPLE_BUNDLE_ID,APPLE_PRODUCTS,normalizeVerifiedAppleTransaction} from '../supabase/functions/_shared/apple-commerce-policy.mjs';
const owner='11111111-2222-4333-8444-555555555555';
const ctx={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',expectedAppAccountToken:owner};
const purchaseDate=1796140800000;
const tx=(extra={})=>({environment:'Sandbox',bundleId:APPLE_BUNDLE_ID,productId:'vip',type:'Non-Consumable',quantity:1,appAccountToken:owner,inAppOwnershipType:'PURCHASED',transactionId:'100000000000001',originalTransactionId:'100000000000001',purchaseDate,signedDate:purchaseDate+100,...extra});
test('exact product mapping and store isolation',()=>{
 assert.deepEqual(Object.keys(APPLE_PRODUCTS),['vip','vipplus','Supporter','SupporterQuarterly','SupporterSemiAnnual']);
 const mobile=readFileSync(new URL('../../apps/mobile/src/content/apple-commerce-products.ts',import.meta.url),'utf8');
 const android=readFileSync(new URL('../../apps/mobile/src/content/commerce-products.ts',import.meta.url),'utf8');
 for(const [productId,{canonicalId,type}] of Object.entries(APPLE_PRODUCTS)){
  const ptType=type==='Non-Consumable'?'in-app':'subs';
  const directMatch=mobile.includes(canonicalId+":{productId:'"+productId+"',productType:'"+ptType+"'}");
  const planMatch=mobile.includes("'"+productId+"'");
  assert.ok(directMatch||planMatch,'mobile must reference '+productId);
  assert.ok(android.includes("id:'"+canonicalId+"'"));assert.ok(android.includes("playProductId:'"+canonicalId+"'"));
 }
});
test('normalize verified facts without a grant decision',()=>{
 const vip=normalizeVerifiedAppleTransaction(tx(),ctx);
 assert.equal(vip.canonicalId,'vip');assert.equal(vip.expiresDate,null);
 const plus=normalizeVerifiedAppleTransaction(tx({productId:'vipplus'}),ctx);assert.equal(plus.canonicalId,'vip_plus');
 const supporter=normalizeVerifiedAppleTransaction(tx({productId:'Supporter',type:'Auto-Renewable Subscription',expiresDate:purchaseDate+2592000000}),ctx);
 assert.equal(supporter.canonicalId,'supporter_monthly');assert.equal(supporter.expiresDate,purchaseDate+2592000000);
 assert.equal(Object.hasOwn(supporter,'entitlementActive'),false);assert.equal(Object.hasOwn(vip,'grant'),false);
});
test('wrong environment, owner, bundle, unknown or Android-only SKU fail closed',()=>{
 for(const [fields,code] of [[{environment:'Production'},'environment_or_bundle'],[{environment:'Xcode'},'environment_or_bundle'],[{bundleId:'other'},'environment_or_bundle'],[{productId:'vip_plus'},'unknown_product'],[{productId:'supporter_monthly'},'unknown_product'],[{productId:'supporter'},'unknown_product'],[{productId:'__proto__'},'unknown_product'],[{productId:'VIP'},'unknown_product'],[{appAccountToken:undefined},'account_binding'],[{appAccountToken:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'},'account_binding'],[{inAppOwnershipType:'FAMILY_SHARED'},'ownership']]){
  assert.throws(()=>normalizeVerifiedAppleTransaction(tx(fields),ctx),{code});
 }
 for(const config of [{...ctx,enabled:false},{...ctx,supabaseUrl:'https://example.supabase.co'},{...ctx,supabaseUrl:undefined}])assert.throws(()=>normalizeVerifiedAppleTransaction(tx(),config),{code:'disabled'});
});
test('reject mismatched type, quantities and malformed transaction data',()=>{
 for(const [fields,code] of [[{type:'Consumable'},'product_type'],[{quantity:2},'product_type'],[{transactionId:123},'transaction_fields'],[{transactionId:'not-a-number'},'transaction_fields'],[{signedDate:purchaseDate-1},'transaction_fields'],[{revocationDate:purchaseDate-1},'transaction_fields'],[{expiresDate:purchaseDate+1},'product_type'],[{productId:'Supporter',type:'Auto-Renewable Subscription'},'subscription_fields'],[{productId:'Supporter',type:'Auto-Renewable Subscription',expiresDate:purchaseDate},'subscription_fields']])assert.throws(()=>normalizeVerifiedAppleTransaction(tx(fields),ctx),{code});
});
test('retain revocation and expiry as facts; do not assume refund or renewal is a new grant',()=>{
 const revoked=normalizeVerifiedAppleTransaction(tx({revocationDate:purchaseDate+500,signedDate:purchaseDate+600}),ctx);
 assert.equal(revoked.revocationDate,purchaseDate+500);
 const a=normalizeVerifiedAppleTransaction(tx({productId:'Supporter',type:'Auto-Renewable Subscription',expiresDate:purchaseDate+2592000000}),ctx);
 const b=normalizeVerifiedAppleTransaction(tx({productId:'Supporter',type:'Auto-Renewable Subscription',transactionId:'100000000000002',expiresDate:purchaseDate+5184000000}),ctx);
 assert.equal(a.originalTransactionId,b.originalTransactionId);assert.notEqual(a.transactionId,b.transactionId);
});
test('each deployment accepts only its own App Store environments',()=>{
 const production={...ctx,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'};
 // Staging never accepts Production; production accepts Sandbox only while attested.
 assert.throws(()=>normalizeVerifiedAppleTransaction(tx({environment:'Production'}),ctx),{code:'environment_or_bundle'});
 assert.throws(()=>normalizeVerifiedAppleTransaction(tx({environment:'Production'}),{...ctx,sandboxOnProduction:true}),{code:'environment_or_bundle'});
 assert.throws(()=>normalizeVerifiedAppleTransaction(tx(),production),{code:'environment_or_bundle'});
 assert.equal(normalizeVerifiedAppleTransaction(tx({environment:'Production'}),production).environment,'Production');
 assert.equal(normalizeVerifiedAppleTransaction(tx(),{...production,sandboxOnProduction:true}).environment,'Sandbox');
 assert.equal(normalizeVerifiedAppleTransaction(tx({environment:'Production'}),{...production,sandboxOnProduction:true}).environment,'Production');
 assert.equal(normalizeVerifiedAppleTransaction(tx(),ctx).environment,'Sandbox');
 for(const environment of ['Xcode','LocalTesting','production',undefined])assert.throws(()=>normalizeVerifiedAppleTransaction(tx({environment}),{...production,sandboxOnProduction:true}),{code:'environment_or_bundle'});
});
