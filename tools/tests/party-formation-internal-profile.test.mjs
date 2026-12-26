import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const config=JSON.parse(read('apps/mobile/eas.json'));
const app=JSON.parse(read('apps/mobile/app.json')).expo;
const name='party-formation-play-internal';
const flag='EXPO_PUBLIC_PARTY_FORMATION_ROUTE_V1';
const production=config.build.production;
const test=config.build[name];
// Normal production Android opts in to the selected-only B route. The optional
// Play internal profile still builds a store AAB, not an EAS internal APK.
assert.deepEqual(test,{
 extends:'production',distribution:'store',
 android:{buildType:'app-bundle',env:{EXPO_NO_DOTENV:'1',[flag]:'true'}},
});
assert.equal(config.cli.appVersionSource,'remote');
assert.equal(production.autoIncrement,true);
assert.equal(production.environment,'production');
assert.equal(production.env.EXPO_PUBLIC_RELEASE_CHANNEL,'production');
assert.equal(production.env.EXPO_PUBLIC_SUPABASE_URL,'https://nyjwigipamnvpdvpauuv.supabase.co');
assert.equal(production.env.EXPO_PUBLIC_COOP_API_URL,production.env.EXPO_PUBLIC_SUPABASE_URL+'/functions/v1/coop');
assert.equal(production.env.EXPO_PUBLIC_SERVER_GAMEPLAY,'true');
assert.equal(production.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED,'false');
assert.equal(app.version,JSON.parse(read('apps/mobile/package.json')).version);
assert.match(app.version,/^\d+\.\d+\.\d+$/);
assert.equal(app.android.package,'com.elroybenjamins.veldryn');
assert.equal(app.ios.bundleIdentifier,'com.elroybenjamins.veldryn');
assert.equal(config.submit?.[name],undefined,'No automatic submission profile for the internal test.');
// Only production Android (including its optional derived profile) routes B;
// iOS/TestFlight/staging remain off. Authorization is still independent.
for(const [profile,settings] of Object.entries(config.build)){
 assert.notEqual(settings.env?.[flag],'true',profile+' common');
 assert.notEqual(settings.ios?.env?.[flag],'true',profile+' iOS');
 if(profile!==name&&profile!=='production')assert.notEqual(settings.android?.env?.[flag],'true',profile+' Android');
 assert.notEqual(settings.extends,name,profile+' must not inherit private route');
}
const normalAndroid={...production.env,...production.android?.env};
assert.equal(normalAndroid[flag],'true');assert.equal(normalAndroid.EXPO_NO_DOTENV,'1');
assert.equal({...normalAndroid,...config.build['production-choice'].env,...config.build['production-choice'].android.env}[flag],'false','separate Choice QA APK remains route-off');
const mergedAndroid={...production.env,...test.env,...production.android?.env,...test.android.env};
const otherPlatform={...production.env,...test.env,...production.ios?.env,...test.ios?.env};
assert.equal(mergedAndroid[flag],'true');
assert.equal(otherPlatform[flag],undefined);
assert.equal(mergedAndroid.EXPO_NO_DOTENV,'1');
// Expo statically replaces dot-notation process.env.EXPO_PUBLIC_* access.
const client=read('apps/mobile/src/online/coop-client.ts');
assert.ok(client.includes("partyFormationProductionBaseV1(apiBase,process.env.EXPO_PUBLIC_PARTY_FORMATION_ROUTE_V1==='true')"));
assert.ok(client.includes("partyFormationRouteEnabled=process.env.EXPO_PUBLIC_PARTY_FORMATION_ROUTE_V1==='true'")&&client.includes('},partyFormationRouteEnabled);'),'misconfigured opted-in URL may not enable the legacy transport');
// Compile and execute the real pure transport, rather than inventing a URL
// mapping in this test. TypeScript is the existing locked mobile dependency.
const require=createRequire(path.join(root,'apps/mobile/package.json'));
const ts=require('typescript');
const transportSource=read('apps/mobile/src/core/party-formation-transport-v1.ts');
const {outputText}=ts.transpileModule(transportSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const mod={exports:{}};
new Function('module','exports',outputText)(mod,mod.exports);
const resolve=mod.exports.partyFormationProductionBaseV1;
assert.equal(resolve(mergedAndroid.EXPO_PUBLIC_COOP_API_URL,mergedAndroid[flag]==='true'),production.env.EXPO_PUBLIC_SUPABASE_URL+'/functions/v1/party-formation');
assert.equal(resolve(otherPlatform.EXPO_PUBLIC_COOP_API_URL,otherPlatform[flag]==='true'),undefined);
assert.equal(resolve(normalAndroid.EXPO_PUBLIC_COOP_API_URL,normalAndroid[flag]==='true'),production.env.EXPO_PUBLIC_SUPABASE_URL+'/functions/v1/party-formation');
assert.equal(resolve(config.build.staging.env.EXPO_PUBLIC_COOP_API_URL,true),undefined);
assert.equal(resolve('https://unrelated.example/functions/v1/coop',true),undefined);
console.log('PASS normal production Android and optional internal AAB dedicated route, old/iOS/staging off, no submit profile or version change.');
