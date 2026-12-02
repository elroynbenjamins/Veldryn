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
