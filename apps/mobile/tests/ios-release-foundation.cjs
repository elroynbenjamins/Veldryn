const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const app = JSON.parse(read('app.json')).expo;
const eas = JSON.parse(read('eas.json'));
const profile = eas.build['ios-simulator'];
assert.equal(app.ios.bundleIdentifier, 'com.elroybenjamins.veldryn');
assert.equal(app.version, JSON.parse(read('package.json')).version);
assert.equal(profile.extends, 'staging');
assert.equal(profile.ios.simulator, true);
assert.equal(profile.distribution, 'internal');
assert.equal(profile.autoIncrement, false);
assert.equal(eas.build.staging.env.EXPO_PUBLIC_RELEASE_CHANNEL, 'staging');
assert.notEqual(eas.build.staging.env.EXPO_PUBLIC_SUPABASE_URL, eas.build.production.env.EXPO_PUBLIC_SUPABASE_URL);
assert.equal(eas.build.production.ios?.simulator ?? false, false);
assert.deepEqual(JSON.parse(read('modules/veldryn-play-games/expo-module.config.json')).platforms, ['android']);
const nativeConfig = require('../react-native.config.js');
assert.equal(nativeConfig.dependencies['react-native-nitro-google-signin'].platforms.ios, null);
assert.equal(nativeConfig.dependencies['react-native-nitro-google-signin'].platforms.android, undefined);
assert.equal(nativeConfig.dependencies.expo.platforms.android.packageImportPath, 'import expo.modules.ExpoModulesPackage;');
const account = read('src/components/OnlineAccountPanel.tsx');
assert.match(account, /if\(Platform\?\.OS==='ios'\)return;[\s\S]*?inspectPlayGamesConnection\(\)/);
assert.match(account, /Platform\?\.OS!=='ios'&&<View style=\{\[s\.servicesSection,compactSettings&&s\.servicesSectionCompact\]\}>/);
const billing = read('src/components/GooglePlayCommercePanel.tsx');
assert.match(billing, /if\(Platform\.OS!=='android'\|\|!expoIap\)return <NonAndroidCommercePanel/);
// iOS now has its own commerce panel; never fall through to Google Play.
// The native runtime and panel must independently keep checkout fenced.
assert.match(billing, /if\(Platform\.OS==='ios'\)return <AppleCommercePanel\b/);
assert.ok(billing.indexOf("if(Platform.OS==='ios')return <AppleCommercePanel") <
  billing.indexOf("if(Platform.OS!=='android'||!expoIap)return <NonAndroidCommercePanel"));
const appleBilling = read('src/components/AppleCommercePanel.tsx');
const appleNative = read('src/online/apple-native-purchase.ts');
assert.match(appleBilling, /const port=APPLE_NATIVE_PURCHASES_RELEASED&&runtime\?\.accountId===accountId\?runtime:undefined/);
assert.match(appleNative, /export const APPLE_NATIVE_PURCHASES_RELEASED=true;/);
assert.match(appleNative, /appleNativeRuntimeEnabled=\(\)=>APPLE_NATIVE_PURCHASES_RELEASED&&Platform\.OS==='ios';/);
assert.match(appleBilling, /disabled=\{!port\?\.restoreAvailable\|\|!accountId\|\|busy\|\|checking\}/);
console.log('iOS foundation: identifiers, staging isolation, unsigned build profile and Android service fences passed');

const ts = require('typescript');
const vm = require('node:vm');
const markerModule = {exports:{}};
vm.runInNewContext(ts.transpileModule(read('src/core/ios-smoke-guest.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:markerModule.exports});
const tag=markerModule.exports.iosSmokeGuestMetadata;
const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co', prod='https://nyjwigipamnvpdvpauuv.supabase.co';
const marker='ios-123-1-'+'a'.repeat(32);
assert.equal(tag('ios','staging',stage,marker).veldryn_ios_smoke_run,marker);
for (const args of [['android','staging',stage,marker],['ios','production',stage,marker],['ios','staging',prod,marker],['ios','staging',stage,'bad'],['ios','staging',stage,undefined]]) assert.equal(tag(...args),undefined);
console.log('iOS staging guest marker is excluded from Android and production');

// Signed TestFlight is a staging-only iOS profile, not the simulator or production.
const tf = eas.build['ios-testflight'];
assert.equal(tf.extends, 'staging');
assert.equal(tf.distribution, 'store');
assert.equal(tf.environment, 'preview');
assert.equal(tf.autoIncrement, true);
assert.equal(tf.ios.simulator, false);
assert.equal(eas.cli.appVersionSource, 'remote');
assert.equal(tf.env.EXPO_PUBLIC_GOOGLE_ACCOUNT_LINKING_ENABLED, 'false');
assert.equal(tf.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED, 'false');
assert.equal(tf.env.EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED, 'false');
assert.equal(tf.env.EXPO_NO_DOTENV, '1');
assert.ok(eas.submit['ios-testflight'].ios);
const {assertIosTestflightEnvironment} = require('../scripts/assert-ios-testflight.cjs');
const tfEnv = {...eas.build.staging.env, ...tf.env, EAS_BUILD_PROFILE:'ios-testflight', EAS_BUILD_PLATFORM:'ios'};
assert.doesNotThrow(() => assertIosTestflightEnvironment(tfEnv));
assert.doesNotThrow(() => assertIosTestflightEnvironment({EAS_BUILD_PROFILE:'production', EAS_BUILD_PLATFORM:'android'}));
for (const [key, value] of Object.entries({
  EAS_BUILD_PLATFORM:'android',
  EXPO_PUBLIC_SUPABASE_URL:prod,
  EXPO_PUBLIC_SUPABASE_ANON_KEY:eas.build.production.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_COOP_API_URL:prod+'/functions/v1/coop',
  EXPO_PUBLIC_RELEASE_CHANNEL:'production',
  EXPO_PUBLIC_IOS_SMOKE_RUN_ID:marker,
  EXPO_PUBLIC_GOOGLE_ACCOUNT_LINKING_ENABLED:'true',
  EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED:'true',
  EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED:'true',
  EXPO_NO_DOTENV:undefined
})) assert.throws(() => assertIosTestflightEnvironment({...tfEnv,[key]:value}), undefined, key);
assert.match(read('scripts/write-build-source.mjs'), /assertIosTestflightEnvironment\(process\.env\)/);
console.log('iOS TestFlight profile and fail-closed staging environment passed');

// Direct App Store builds must use production, never staging or QA markers.
const {assertIosProductionEnvironment} = require('../scripts/assert-ios-testflight.cjs');
const prodEnv = {...eas.build.production.env,EAS_BUILD_PROFILE:'production',EAS_BUILD_PLATFORM:'ios'};
assert.doesNotThrow(() => assertIosProductionEnvironment(prodEnv));
assert.doesNotThrow(() => assertIosProductionEnvironment({EAS_BUILD_PROFILE:'production',EAS_BUILD_PLATFORM:'android'}));
assert.doesNotThrow(() => assertIosProductionEnvironment(tfEnv));
for(const [key,value] of Object.entries({
  EXPO_PUBLIC_SUPABASE_URL:stage,
  EXPO_PUBLIC_SUPABASE_ANON_KEY:eas.build.staging.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_COOP_API_URL:stage+'/functions/v1/coop',
  EXPO_PUBLIC_RELEASE_CHANNEL:'staging',
  EXPO_PUBLIC_SOCIAL_NAMES_STAGING_PREVIEW:'true',
  EXPO_PUBLIC_IOS_SMOKE_RUN_ID:marker,
  EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED:'true',
  EXPO_PUBLIC_SERVER_GAMEPLAY:undefined
})) assert.throws(() => assertIosProductionEnvironment({...prodEnv,[key]:value}),undefined,key);
assert.match(read('scripts/write-build-source.mjs'), /assertIosProductionEnvironment\(process\.env\)/);
console.log('Direct iOS production environment and Android isolation passed');
