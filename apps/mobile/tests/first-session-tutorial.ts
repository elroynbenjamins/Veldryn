import {assert} from './test-assert';
import {firstSessionTutorialStep as step,firstSessionTutorialSteps,normalizeFirstSessionTutorialCompleted as normalize,type FirstSessionTutorialHost} from '../src/core/first-session-tutorial';
const questIds=['QST_001','QST_002','QST_003','QST_004','QST_005'];
function at(index:number,level=1):FirstSessionTutorialHost{return {character:{level},activity:null,currentRegionId:'GREENFIELDS',quests:questIds.map((questId,i)=>({questId,status:i<index?'claimed':i===index?'active':'locked',progress:0}))};}
let checks=0;
function check(name:string,run:()=>void){run();checks++;console.log('PASS '+name)}
check('no tutorial before character creation',()=>assert.equal(step({...at(0),character:null}),undefined));
check('fresh character opens Combat for the first hunt',()=>{assert.equal(step(at(0))?.id,'first_hunt');assert.equal(step(at(0))?.destination,'Combat');assert.equal(step(at(0))?.highlightPrimary,undefined)});
check('new starter supplies introduce HP food setup before hunting',()=>{const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};assert.equal(step(s)?.id,'food_setup');assert.equal(step(s,['food_primary'])?.id,'food_setup');assert.equal(step(s,['food_setup'])?.id,'first_hunt');s.inventory={stacks:[]};assert.equal(step(s)?.id,'first_hunt');});
check('starter food tutorial does not interrupt an active hunt',()=>{const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};s.activity={kind:'combat',targetId:'MOSS_RAT'};assert.equal(step(s)?.id,'first_hunt_collect');});
check('acknowledged start is not nagged',()=>assert.equal(step(at(0),['first_hunt']),undefined));
check('running Moss Rat hunt explains Collect',()=>{const s=at(0);s.activity={kind:'combat',targetId:'MOSS_RAT'};assert.equal(step(s,['first_hunt'])?.id,'first_hunt_collect');assert.equal(step(s)?.destination,'Home');assert.equal(step(s)?.highlightPrimary,undefined)});
check('unrelated hunt does not imply Moss Rat progress',()=>{const s=at(0);s.activity={kind:'combat',targetId:'FIELD_WISP'};assert.equal(step(s)?.id,'first_hunt')});
check('uncollected preview does not complete a quest',()=>{const s=at(0);s.quests[0].progress=5;assert.equal(step(s)?.id,'first_hunt')});
for(let i=0;i<questIds.length;i++)check(`${questIds[i]} complete means claim, not repeat objective`,()=>{const s=at(i,10);s.quests[i].status='complete';assert.equal(step(s)?.id,`claim_qst00${i+1}`);assert.equal(step(s)?.destination,'Quests');assert.equal(step(s)?.highlightPrimary,undefined)});
check('gathering follows first quest claim',()=>assert.equal(step(at(1))?.id,'first_skill'));
check('running guided gathering explains skill XP collection',()=>{const s=at(1);s.activity={kind:'fishing',targetId:'MEADOW_PERCH_POOL'};assert.equal(step(s)?.id,'first_skill_collect')});
check('processing is not a gathering tutorial objective',()=>{const s=at(1);s.activity={kind:'processing',targetId:'SMELT_COPPER_INGOT'};assert.equal(step(s)?.id,'first_skill')});
check('level 6 teaches wood, fish and cooking preparation before the trail unlocks',()=>{assert.equal(step(at(2,6))?.id,'ironwood_prepare');assert.equal(step(at(2,6))?.destination,'Skills');assert.ok(step(at(2,6))?.hint.includes('Combat rewards'))});
check('level 7 first teaches travel to Ironwood before scouting',()=>{assert.equal(step(at(2,7))?.id,'ironwood_travel');assert.equal(step(at(2,7))?.destination,'World');assert.ok(step(at(2,7))?.hint.includes('Ironwood Forest'))});
check('arriving in Ironwood directs the player to scout before hunting',()=>{const s=at(2,7);s.currentRegionId='IRONWOOD';assert.equal(step(s)?.id,'ironwood_scout');assert.equal(step(s)?.destination,'Skills');assert.ok(step(s)?.hint.includes('Trace Ironwood paths'))});
check('running Ironwood scouting explains route collection',()=>{const s=at(2,7);s.currentRegionId='IRONWOOD';s.activity={kind:'exploration',targetId:'SCOUT_IRONWOOD'};assert.equal(step(s)?.id,'ironwood_scout_collect');assert.equal(step(s)?.destination,'Home')});
check('equipment goal counts the starter weapon',()=>{assert.equal(step(at(3))?.destination,'Inventory');assert.ok(step(at(3))?.body.includes('already counts as one'))});
check('level 10 objective distinguishes character and skill levels',()=>{assert.equal(step(at(4))?.id,'level_ten');assert.ok(step(at(4))?.body.includes('not the total'));assert.ok(step(at(4))?.hint.includes('combat rewards'))});
check('no extra Account tour after QST_005',()=>assert.equal(step(at(5,10)),undefined));
check('malformed or missing first quest fails quiet',()=>assert.equal(step({...at(0),quests:[]}),undefined));
check('locked current quest does not suggest progression',()=>{const s=at(1);s.quests[1].status='locked';assert.equal(step(s),undefined)});
check('future progress cannot skip an earlier unclaimed quest',()=>{const s=at(0);s.quests[4].status='claimed';assert.equal(step(s)?.id,'first_hunt')});
check('normalization rejects non-array storage',()=>assert.deepEqual(normalize({first_hunt:true}),[]));
check('normalization deduplicates and removes unknown IDs',()=>assert.deepEqual(normalize(['first_hunt',17,'bad','first_hunt','claim_qst001']),['first_hunt','claim_qst001']));
check('legacy completion stays readable without a new tour',()=>assert.deepEqual(normalize(['core_loop_complete']),['core_loop_complete']));
check('every guidance ID is unique',()=>{const rows=firstSessionTutorialSteps();assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)});
check('navigation projection does not mutate the game',()=>{const s=at(2);const before=JSON.stringify(s);step(s);assert.equal(JSON.stringify(s),before)});
import {MAIN_SCREEN_TOUR,mainScreenTourStep} from '../src/core/main-screen-tour';
check('main screen tour covers the six primary learning stops',()=>assert.deepEqual(MAIN_SCREEN_TOUR.map(row=>row.destination),['Home','Character','Skills','World','Inventory','More']));
check('main screen tour IDs are unique',()=>assert.equal(new Set(MAIN_SCREEN_TOUR.map(row=>row.id)).size,MAIN_SCREEN_TOUR.length));
check('main screen tour lookup fails quiet outside the sequence',()=>{assert.equal(mainScreenTourStep(-1),undefined);assert.equal(mainScreenTourStep(MAIN_SCREEN_TOUR.length),undefined)});
console.log(`PASS ${checks} first-session tutorial scenarios`);

import {createTutorialPreferenceStore} from '../src/core/tutorial-preferences';
async function preferenceChecks(){
 const saved=new Map<string,string>();let reads=0,writes=0,failRead=false,failWrite=false;
 const storage={async getItem(key:string){reads++;if(failRead)throw new Error('read unavailable');await Promise.resolve();return saved.get(key)??null},async setItem(key:string,value:string){writes++;if(failWrite)throw new Error('write unavailable');await Promise.resolve();saved.set(key,value)}};
 let store=createTutorialPreferenceStore(storage),tested=0;
 const pass=(name:string)=>{tested++;console.log('PASS preferences: '+name)};
 assert.deepEqual(await store.load('missing'),[]);pass('missing storage');
 saved.set('veldryn.first-session-tutorial.v1:corrupt','{bad json');assert.deepEqual(await store.load('corrupt'),[]);pass('malformed JSON');
 saved.set('veldryn.first-session-tutorial.v1:valid',JSON.stringify(['bad','first_hunt','first_hunt']));assert.deepEqual(await store.load('valid'),['first_hunt']);pass('normalizes stored IDs');
 const before=reads;await Promise.all([store.load('concurrent'),store.load('concurrent')]);assert.equal(reads-before,1);pass('coalesces simultaneous loads');
 await Promise.all([store.complete('parallel','first_hunt'),store.complete('parallel','first_hunt_collect'),store.complete('parallel','claim_qst001')]);assert.deepEqual(JSON.parse(saved.get('veldryn.first-session-tutorial.v1:parallel')!),['first_hunt','first_hunt_collect','claim_qst001']);pass('serial writes do not lose acknowledgements');
 await store.complete('parallel','first_hunt');assert.equal((await store.load('parallel')).length,3);pass('repeated acknowledgement is idempotent');
 assert.deepEqual(await store.load('other-character'),[]);pass('characters remain isolated');
 const exposed=await store.load('parallel');exposed.length=0;assert.equal((await store.load('parallel')).length,3);pass('consumer cannot mutate cached progress');
 failWrite=true;await store.complete('retry','first_hunt');assert.deepEqual(await store.load('retry'),['first_hunt']);failWrite=false;await store.complete('retry','first_hunt_collect');assert.deepEqual(JSON.parse(saved.get('veldryn.first-session-tutorial.v1:retry')!),['first_hunt','first_hunt_collect']);pass('failed write stays in memory and is retried');
 failRead=true;store=createTutorialPreferenceStore(storage);assert.deepEqual(await store.load('read-failure'),[]);failRead=false;pass('read rejection does not block play');
 const writeCount=writes;assert.deepEqual(await store.complete('','first_hunt'),[]);assert.equal(writes,writeCount);pass('missing character never writes shared preferences');
 console.log(`PASS ${tested} tutorial preference scenarios`);
}
void preferenceChecks().catch(error=>{throw error});


import {firstSessionObjectiveReview as objective} from '../src/core/first-session-objective-review';
const reviewCases:[string,()=>void][]=[
 ['acknowledging the hunt hides the popup, not the goal',()=>{const v=objective(at(0),['first_hunt']);assert.equal(v?.objective.id,'first_hunt');assert.equal(v?.automaticPrompt,undefined)}],
 ['claim guidance stays after acknowledgement',()=>{const s=at(0);s.quests[0].status='complete';const v=objective(s,['claim_qst001']);assert.equal(v?.objective.id,'claim_qst001');assert.equal(v?.questStatus,'complete');assert.equal(v?.automaticPrompt,undefined)}],
 ['all completed legacy quests have no tutorial objective',()=>assert.equal(objective(at(5,10),['core_loop_complete']),undefined)],
 ['food setup is preparation, not a replacement story goal',()=>{const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};const v=objective(s);assert.equal(v?.objective.id,'first_hunt');assert.equal(v?.preparation?.id,'food_setup');assert.equal(objective(s,['food_setup'])?.preparation,undefined)}],
 ['food depletion removes preparation without losing objective',()=>{const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[]};assert.equal(objective(s)?.preparation,undefined);assert.equal(objective(s)?.objective.id,'first_hunt')}],
 ['settled quest progress is reflected without guessing completion',()=>{const s=at(0);s.quests[0].progress=5;const v=objective(s);assert.equal(v?.progress,5);assert.equal(v?.questStatus,'active')}],
 ['actual running activity changes guidance even after earlier acknowledgement',()=>{const s=at(0);s.activity={kind:'combat',targetId:'MOSS_RAT'};assert.equal(objective(s,['first_hunt','first_hunt_collect'])?.objective.id,'first_hunt_collect')}],
 ['missing and locked evidence remains quiet',()=>{assert.equal(objective({...at(0),quests:[]}),undefined);const s=at(0);s.quests[0].status='locked';assert.equal(objective(s),undefined)}],
 ['no character has no objective',()=>assert.equal(objective({...at(0),character:null}),undefined)],
 ['projection is read-only and returned step is a detached copy',()=>{const s=at(3);const before=JSON.stringify(s);const v=objective(s)!;v.objective.title='changed';assert.equal(JSON.stringify(s),before);assert.ok(objective(s)?.objective.title!=='changed')}],
];
for(const [name,run] of reviewCases){run();console.log('PASS objective review: '+name)}
console.log('PASS '+reviewCases.length+' objective review scenarios');

import {CLASSES} from '../src/content/classes';
import {starterCombatGuideReview as combatGuide,starterUpgradeGuideReview as upgradeGuide} from '../src/core/starter-learning-review';
const scope={characterId:'review-hero',revision:4};
const combatBase={classId:'IRONWARDEN',actionState:'idle' as const,targetAvailable:true,foodConfigured:true,carriedHealingFood:10,queuedHealingFood:10,recoveryAvailable:true};
const upgradeBase={equippedUpgrade:false,ownedEquippableUpgrade:false,recipeAvailable:true,recipeAffordable:true,missingMaterials:false,reachableMaterialSource:false,craftState:'idle' as const};
const starterChecks:[string,()=>void][]=[
 ...CLASSES.map(c=>['class '+c.id+' uses actual role, not a safety guarantee',()=>{const v=combatGuide(scope,{...scope,value:{...combatBase,classId:c.id}});assert.equal(v.id,'review_hunt');assert.equal(v.role,c.role);assert.equal(v.authorizesAction,false)}] as [string,()=>void]),
 ['unselected carried food',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,foodConfigured:false,queuedHealingFood:0}}).id,'configure_food')],
 ['depleted supplies with recovery',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,carriedHealingFood:0,queuedHealingFood:0}}).id,'replenish_food')],
 ['depleted supplies without recovery',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,carriedHealingFood:0,queuedHealingFood:0,recoveryAvailable:false}}).id,'food_unavailable')],
 ['running hunt does not redirect to food configuration',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,actionState:'running',queuedHealingFood:0}}).id,'hunt_running')],
 ['claimable hunt prioritizes collection',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,actionState:'claimable',queuedHealingFood:0}}).id,'collect_hunt')],
 ['pending hunt is not retried blindly',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,actionState:'pending'}}).id,'review_pending')],
 ['failed hunt exposes recovery',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,actionState:'failed'}}).id,'recover_hunt')],
 ['unavailable hunt target',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,targetAvailable:false}}).id,'choose_available_hunt')],
 ['reject contradictory food evidence',()=>assert.equal(combatGuide(scope,{...scope,value:{...combatBase,queuedHealingFood:11}}).id,'review_pending')],
 ['reject stale or cross-character evidence',()=>{assert.equal(combatGuide(scope,{...scope,revision:3,value:combatBase}).id,'review_pending');assert.equal(upgradeGuide(scope,{...scope,characterId:'other',value:upgradeBase}).id,'review_pending')}],
 ['missing evidence is quiet',()=>{assert.equal(combatGuide(scope).id,'review_pending');assert.equal(upgradeGuide(scope).id,'review_pending')}],
 ['already equipped upgrade needs no new craft',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,equippedUpgrade:true}}).id,'upgrade_equipped')],
 ['owned usable gear prioritized over recipe',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,ownedEquippableUpgrade:true}}).id,'equip_owned_upgrade')],
 ['affordable available recipe',()=>assert.equal(upgradeGuide(scope,{...scope,value:upgradeBase}).id,'review_recipe')],
 ['missing materials with reachable source',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,recipeAffordable:false,missingMaterials:true,reachableMaterialSource:true}}).id,'find_materials')],
 ['unreachable material source does not send player there',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,recipeAffordable:false,missingMaterials:true}}).id,'review_other_sources')],
 ['locked recipe not offered',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,recipeAvailable:false,recipeAffordable:false}}).id,'review_other_sources')],
 ['queued craft is not completion',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,craftState:'running'}}).id,'craft_running')],
 ['ready forge result must be claimed',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,craftState:'claimable'}}).id,'claim_craft')],
 ['pending or failed craft distinct',()=>{assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,craftState:'pending'}}).id,'review_pending');assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,craftState:'failed'}}).id,'recover_craft')}],
 ['contradictory recipe evidence fails closed',()=>assert.equal(upgradeGuide(scope,{...scope,value:{...upgradeBase,missingMaterials:true}}).id,'review_pending')],
 ['projections do not mutate or authorize rewards',()=>{const e={...scope,value:{...upgradeBase}};const before=JSON.stringify(e);const v=upgradeGuide(scope,e);assert.equal(JSON.stringify(e),before);assert.equal(v.authorizesAction,false);assert.equal(v.grantsReward,false)}],
];
for(const [name,run] of starterChecks){run();console.log('PASS starter review: '+name)}
console.log('PASS '+starterChecks.length+' starter review scenarios');
