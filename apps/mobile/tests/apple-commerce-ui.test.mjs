import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
test('iOS dispatches to shared membership catalog; Android still owns Play billing',()=>{
 const route=read('components/GooglePlayCommercePanel.tsx');
 assert.match(route,/Platform.OS==='ios'\)return <AppleCommercePanel/);
 assert.match(route,/<AndroidGooglePlayCommercePanel/);
 const panel=read('components/AppleCommercePanel.tsx');
 assert.match(panel,/billingStore="apple"/);
 assert.match(panel,/appleCommerceProduct\(id\).productId/);
 assert.match(panel,/loadAccountCommerceEntitlements\(owner\)/);
 assert.match(panel,/APPLE_NATIVE_PURCHASES_RELEASED&&supabasePublicEndpoint===STAGING&&runtime\?\.accountId===accountId/);
 assert.doesNotMatch(panel,/useIAP\(|initConnection\(|finishTransaction\(|requestPurchase\(/);
 assert.match(panel,/disabled=\{!port\?\.restoreAvailable\|\|!accountId\|\|busy\|\|checking\}/);
 assert.match(panel,/https:\/\/apps.apple.com\/account\/subscriptions/);
});
test('catalog retains Play default and Apple-specific purchase text',()=>{
 const catalog=read('components/CommerceCatalog.tsx');
 assert.match(catalog,/billingStore='google'/);
 assert.match(catalog,/billingStore==='apple'\?'App Store':'Google Play'/);
 assert.match(catalog,/Payment and final price are confirmed in the App Store/);
 assert.match(catalog,/Payment and final price are confirmed in Google Play/);
 const map=read('content/apple-commerce-products.ts');
 assert.match(map,/supporter_monthly:\{productId:'Supporter',productType:'subs'\}/);
 assert.match(read('online/apple-native-purchase.ts'),/APPLE_NATIVE_PURCHASES_RELEASED=false/);
});

test('one app-scoped provider owns native listeners, real localized prices and explicit restore',()=>{
 const app=readFileSync(new URL('../App.tsx',import.meta.url),'utf8');
 assert.match(app,/<AuthSessionProvider><ApplePurchaseProvider>/);
 assert.match(app,/online.refreshCommerce\(appleDelivery.accountId\)/);
 const provider=read('online/ApplePurchaseProvider.tsx');
 assert.match(provider,/runtime.bridge.restore\(false\)/);
 assert.match(provider,/runtime.bridge.restore\(true\)/);
 assert.match(provider,/owner.sessionId/);
 assert.match(provider,/await stop\?\.\(\)/);
 const native=read('online/apple-native-purchase.ts');
 assert.match(native,/sync:async\(\)=>syncIOS\(\)/);
 assert.match(native,/getPendingTransactionsIOS\(\)/);
 assert.match(native,/fetchProducts\(\{skus:\['Supporter'\],type:'subs'\}\)/);
 assert.match(native,/p.displayPrice/);
 assert.match(read('components/AppleCommercePanel.tsx'),/useApplePurchaseRuntime\(\)/);
});

test('same-account session replacement retires native listener; Refresh purchases can explicitly reconnect',()=>{
 const provider=read('online/ApplePurchaseProvider.tsx');
 const panel=read('components/AppleCommercePanel.tsx');
 assert.match(provider,/latest\?\.accountId===ownerId&&latest\.sessionId!==owner\.sessionId\)\{reconnect\(\);return;/);
 assert.match(provider,/setPort\(undefined\);setDelivery\(undefined\);setConnectionRevision\(value=>value\+1\)/);
 assert.match(provider,/\[accountId,connectionRevision,reconnect\]/);
 assert.match(provider,/tail\.current=boot\.catch\(\(\)=>\{\}\)\.then\(async\(\)=>\{foreground\?\.remove\(\);await stop\?\.\(\)\}\)/);
 assert.match(panel,/appRuntime\.reconnect\(\);void refresh\(\)/);
 assert.match(panel,/APPLE_NATIVE_PURCHASES_RELEASED&&supabasePublicEndpoint===STAGING/);
});

test('reconnect fences old runtime callbacks before React effect cleanup',()=>{
 const provider=read('online/ApplePurchaseProvider.tsx');
 assert.match(provider,/liveGeneration\.current\+\+;\s*setPort\(undefined\)/);
 assert.match(provider,/generation=liveGeneration\.current/);
 assert.match(provider,/current=\(\)=>alive&&viewer\.current===ownerId&&liveGeneration\.current===generation/);
 assert.match(provider,/if\(!current\(\)\|\|!await boundServer\.owner\(\)\|\|!current\(\)\)throw Error\('ACCOUNT_CHANGED'\)/);
 assert.match(provider,/return current\(\)&&now\?\.accountId===ownerId&&now\.sessionId===owner\.sessionId\?now:null/);
});
