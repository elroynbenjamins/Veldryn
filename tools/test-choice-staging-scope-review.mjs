import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stagingChoiceScopeV2,CHOICE_STAGING_URL_V2,productionChoiceScopeV2,CHOICE_PRODUCTION_URL_V2,productionChoiceClientEnabledV2} from '../apps/mobile/src/core/choice-staging-scope-v2.ts';
const c={id:'C',classId:'WAYFINDER'},input={enabled:true,url:CHOICE_STAGING_URL_V2,accountId:'A',recovering:false,visibleCharacter:c,visibleAccountId:'A',confirmed:{accountId:'A',character:c}};
assert.deepEqual(stagingChoiceScopeV2(input),{accountId:'A',characterId:'C',classId:'WAYFINDER'});
for(const patch of [{enabled:false},{url:'https://nyjwigipamnvpdvpauuv.supabase.co'},{recovering:true},{accountId:undefined},{visibleAccountId:'B'},{confirmed:null},{visibleCharacter:null},{confirmed:{accountId:'B',character:c}},{confirmed:{accountId:'A',character:{...c,id:'D'}}},{confirmed:{accountId:'A',character:{...c,classId:'RAVAGER'}}}])assert.equal(stagingChoiceScopeV2({...input,...patch}),null);
const production={...input,url:CHOICE_PRODUCTION_URL_V2};
assert.deepEqual(productionChoiceScopeV2(production),{accountId:'A',characterId:'C',classId:'WAYFINDER'});
for(const patch of [{enabled:false},{url:CHOICE_STAGING_URL_V2},{recovering:true},{accountId:undefined},{visibleAccountId:'B'},{confirmed:null},{visibleCharacter:null},{confirmed:{accountId:'B',character:c}},{confirmed:{accountId:'A',character:{...c,id:'D'}}},{confirmed:{accountId:'A',character:{...c,classId:'RAVAGER'}}}])assert.equal(productionChoiceScopeV2({...production,...patch}),null);
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('apps/mobile/App.tsx'),hub=read('apps/mobile/src/screens/SkillsScreen.tsx'),native=read('apps/mobile/src/online/choice-loadouts.ts'),host=read('apps/mobile/src/components/ChoiceLoadoutV2Preview.tsx');
assert.match(app,/serverGameplayEnabled&&process.env.EXPO_PUBLIC_STAGING_CHOICE_SAVE==='true'/);
assert.equal((app.match(/loadoutRepository=\{choiceRepository\}/g)||[]).length,3);
assert.equal((hub.match(/loadoutRepository=\{loadoutRepository\}/g)||[]).length,2);
assert.match(native,/process.env.EXPO_PUBLIC_SUPABASE_URL!==CHOICE_STAGING_URL_V2/);
assert.match(native,/JSON.stringify\(\[url,scope.functionName,accountId,characterId,policyVersion\]\)/);
assert.match(native,/functionName:'choice-loadouts-staging',newRequestId:randomUUID/);
assert.match(host,/Save-only preview · saved choices do not affect combat/);
assert.match(app,/serverGameplayEnabled&&productionChoiceClientEnabledV2\(process\.env\.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE\)/);
assert.match(app,/productionChoiceRepository\.probeAvailability\(\)/);
assert.match(app,/approvedChoiceRepository===productionChoiceRepository\?productionChoiceRepository:undefined/);
assert.equal(productionChoiceClientEnabledV2(undefined),true);
assert.equal(productionChoiceClientEnabledV2('false'),false);
assert.match(native,/process.env.EXPO_PUBLIC_SUPABASE_URL!==CHOICE_PRODUCTION_URL_V2/);
assert.match(native,/functionName:'choice-loadouts',newRequestId:randomUUID/);
assert.match(host,/!saveOnly&&view.activeSlot!==item.slot/);
assert.match(host,/!saveOnly&&item.gear&&view.gearOptions/);
assert.match(host,/!saveOnly&&view.extrasOptions/);
assert.match(host,/action:'create',slot:item.slot,expectedRevision:view.revision,name:'Combat',skills,gear:\{\}/);
console.log('PASS: staging-only project/account/character scope, both entry routes, first-build creation, no gameplay activation or gear writes.');

const eas=JSON.parse(read('apps/mobile/eas.json'));
const profile=eas.build['staging-choice'];
assert.equal(profile.extends,'staging');
assert.equal(profile.distribution,'internal');
assert.equal(profile.env.EXPO_NO_DOTENV,'1');
assert.equal(profile.env.EXPO_PUBLIC_STAGING_CHOICE_SAVE,'true');
assert.equal(eas.build.staging.env.EXPO_PUBLIC_SUPABASE_URL,CHOICE_STAGING_URL_V2);
assert.equal(eas.build.staging.env.EXPO_PUBLIC_SERVER_GAMEPLAY,'true');
for(const [name,config] of Object.entries(eas.build)){
 if(name==='production'){assert.equal(config.env.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE,'true');assert.equal(config.env.EXPO_PUBLIC_SUPABASE_URL,CHOICE_PRODUCTION_URL_V2);}
 if(name==='production-choice'){
  assert.equal(config.extends,'production');assert.equal(config.distribution,'internal');assert.equal(config.android?.buildType,'apk');assert.equal(config.env.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE,'true');continue;
 }
 if(name!=='production')assert.notEqual(config.env?.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE,'true');
 if(name==='staging-choice')continue;
 assert.notEqual(config.extends,'staging-choice');
 assert.notEqual(config.env?.EXPO_PUBLIC_STAGING_CHOICE_SAVE,'true');
}
assert.ok(!eas.submit?.['staging-choice']);assert.ok(!eas.submit?.['production-choice']);
console.log('PASS: dedicated internal choice QA profiles and production discovery; server preflight required, other profiles remain isolated.');
