import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {productionChoiceScopeV2,stagingChoiceScopeV2,CHOICE_PRODUCTION_URL_V2,CHOICE_STAGING_URL_V2,productionChoiceClientEnabledV2} from '../apps/mobile/src/core/choice-staging-scope-v2.ts';
const c={id:'C',classId:'WAYFINDER'},input={enabled:true,url:CHOICE_PRODUCTION_URL_V2,accountId:'A',recovering:false,visibleCharacter:c,visibleAccountId:'A',confirmed:{accountId:'A',character:c}};
assert.deepEqual(productionChoiceScopeV2(input),{accountId:'A',characterId:'C',classId:'WAYFINDER'});
for(const patch of [{enabled:false},{url:CHOICE_STAGING_URL_V2},{recovering:true},{accountId:undefined},{visibleAccountId:'B'},{confirmed:null},{visibleCharacter:null},{confirmed:{accountId:'B',character:c}},{confirmed:{accountId:'A',character:{...c,id:'D'}}}])assert.equal(productionChoiceScopeV2({...input,...patch}),null);
assert.equal(stagingChoiceScopeV2(input),null);
assert.equal(productionChoiceClientEnabledV2(undefined),true);
assert.equal(productionChoiceClientEnabledV2('true'),true);
for(const setting of ['false','','TRUE','invalid'])assert.equal(productionChoiceClientEnabledV2(setting),false);
assert.equal(productionChoiceScopeV2({...input,enabled:productionChoiceClientEnabledV2(undefined),url:CHOICE_STAGING_URL_V2}),null);
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=read('apps/mobile/App.tsx'),host=read('apps/mobile/src/components/ChoiceLoadoutV2Preview.tsx'),repo=read('apps/mobile/src/core/choice-loadout-repository-v2.ts'),native=read('apps/mobile/src/online/choice-loadouts.ts');
assert.match(app,/serverGameplayEnabled&&productionChoiceClientEnabledV2\(process\.env\.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE\)/);
assert.match(native,/!productionChoiceClientEnabledV2\(process\.env\.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE\)/);
// The probe read was removed on purpose: since PR 2593 nothing used its answer, and it
// sent one extra server read on every visit to Skills. Keep it out.
assert.doesNotMatch(app,/probeAvailability/);
assert.equal((app.match(/onConfirmedWrite:online\.refreshAfterExternalWrite/g)||[]).length,2);
// Guild/event inventory refreshes do not receive a choice receipt. Preserve
// their fresh-read contract without permitting a receipt-less combat claim.
const onlineHook=read('apps/mobile/src/online/useOnlineGame.ts');
assert.match(onlineHook,/refreshAfterExternalWrite=useCallback\(async\(receipt\?:ConfirmedChoiceWriteV2\)=>\{/);
assert.match(onlineHook,/receipt&&repo\.accountId!==receipt\.accountId/);
assert.match(onlineHook,/const next=await refresh\(\);if\(!next\|\|active\.current!==repo\|\|await repo\.hasPending\(\)\)throw new Error\('Inventory refresh was not confirmed\.'\);\s*if\(!receipt\)return;[\s\S]*?shouldObserveLiveStatTreeV2\(next,receipt\)[\s\S]*?repo\.execute\(\{type:'claim'\},true\)/);
assert.match(app,/onRefreshExchange=\{serverGameplayEnabled\?online\.refreshAfterExternalWrite:undefined\}/);
assert.match(app,/onRefreshEventInventory=\{online\.refreshAfterExternalWrite\}/);
assert.match(native,/transport,pending,newRequestId,onConfirmedWrite/);
assert.match(repo,/await this\.pending\.write\(null\);[\s\S]*?await this\.onConfirmedWrite\?\.\(\{accountId:this\.accountId,characterId:this\.characterId,receiptRevision:/);
// The editor mounts on the authenticated scope alone. It used to be gated on a
// separate probe, which raced hydration and dropped valid accounts onto the
// local practice tree; PR 2593 removed that gate, so assert it stays removed
// rather than asserting the shape that carried the bug.
assert.match(app,/const choiceRepository=stagingChoiceRepository\?\?productionChoiceRepository;/);
assert.doesNotMatch(app,/approvedChoiceRepository===productionChoiceRepository\?productionChoiceRepository:undefined/);
assert.match(repo,/probeAvailability\(\)\{return this\.serial\(\(\)=>this\.read\(\)\);\}/);
// Skills, the stat tree, the skills preview and now the loadout manager, which
// edits the same server build and so must read the same repository.
assert.equal((app.match(/loadoutRepository=\{choiceRepository\}/g)||[]).length,4);
assert.match(native,/functionName:'choice-loadouts',newRequestId:randomUUID/);
assert.match(host,/Save-only preview · saved choices do not affect combat/);
// Activation moved from an inline button into the per-slot options menu, and
// the restructure dropped its save-only guard: a preview that cannot affect
// combat must not be able to choose the active build. Assert the guard, not the
// control's old shape.
assert.match(host,/disabled=\{saveOnly\|\|busy\|\|view\.busy\|\|!view\.slots\.find\(x=>x\.slot===menu\.slot\)\?\.activationAllowed\}/);
assert.match(host,/!saveOnly&&item.gear&&view.gearOptions/);
assert.match(host,/!saveOnly&&view.extrasOptions/);
const cfg=JSON.parse(read('apps/mobile/eas.json'));
assert.equal(cfg.build.production.env.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE,'true');
assert.equal(cfg.build.production.env.EXPO_PUBLIC_SUPABASE_URL,CHOICE_PRODUCTION_URL_V2);
assert.equal(cfg.build['production-choice'].extends,'production');
assert.equal(cfg.build['production-choice'].distribution,'internal');
assert.equal(cfg.build['staging-choice'].extends,'staging');
assert.equal(cfg.build['staging-choice'].env.EXPO_PUBLIC_STAGING_CHOICE_SAVE,'true');
for(const [name,p] of Object.entries(cfg.build))if(!['production','production-choice'].includes(name))assert.notEqual(p.env?.EXPO_PUBLIC_PRODUCTION_CHOICE_SAVE,'true');
console.log('PASS production scope, read-only eligibility preflight, save-only UI and project isolation. No combat activation.');
