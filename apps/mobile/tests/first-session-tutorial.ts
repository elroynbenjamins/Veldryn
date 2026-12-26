import {assert} from './test-assert';
import {IRONWOOD_GATE_LEVEL,TUTORIAL_MILESTONE_LEVEL} from '../src/core/first-session-tutorial';
import {QUESTS} from '../src/content/quests';
import {firstSessionTutorialStep as step,firstSessionTutorialSteps,tutorialObjectiveProgress,replayFirstSessionTutorialStep,shouldAutoOpenFoodTutorial as autoOpenFood,tutorialPreparationProgress,normalizeFirstSessionTutorialCompleted as normalize,type FirstSessionTutorialHost} from '../src/core/first-session-tutorial';
const questIds=['QST_001','QST_002','QST_003','QST_004','QST_005'];
function at(index:number,level=1):FirstSessionTutorialHost{return {character:{level},activity:null,currentRegionId:'GREENFIELDS',quests:questIds.map((questId,i)=>({questId,status:i<index?'claimed':i===index?'active':'locked',progress:0}))};}
let checks=0;
function check(name:string,run:()=>void){run();checks++;console.log('PASS '+name)}
check('no tutorial before character creation',()=>assert.equal(step({...at(0),character:null}),undefined));
check('fresh character opens Combat for the first hunt',()=>{assert.equal(step(at(0))?.id,'first_hunt');assert.equal(step(at(0))?.destination,'Combat');assert.equal(step(at(0))?.highlightPrimary,undefined)});
check('new starter supplies auto-open HP food setup without replacing the first hunt',()=>{const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};assert.equal(step(s)?.id,'first_hunt');assert.equal(autoOpenFood(s,[]),true);assert.equal(autoOpenFood(s,['food_primary']),true);assert.equal(autoOpenFood(s,['food_setup']),false);assert.equal(autoOpenFood(s,['food_skipped']),false);assert.equal(autoOpenFood(s,['food_primary']),true);assert.equal(autoOpenFood({...s,activity:{kind:'combat',targetId:'MOSS_RAT'}},[]),false);s.inventory={stacks:[]};assert.equal(autoOpenFood(s,[]),false);assert.equal(step(s)?.id,'first_hunt');});
check('starter food tutorial does not interrupt an active hunt',()=>{const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};s.activity={kind:'combat',targetId:'MOSS_RAT'};assert.equal(step(s)?.id,'first_hunt_collect');});
check('acknowledged start is not nagged',()=>assert.equal(step(at(0),['first_hunt']),undefined));
check('running Moss Rat hunt explains Collect',()=>{const s=at(0);s.activity={kind:'combat',targetId:'MOSS_RAT'};assert.equal(step(s,['first_hunt'])?.id,'first_hunt_collect');assert.equal(step(s)?.destination,'Home');assert.equal(step(s)?.highlightPrimary,undefined)});
check('unrelated hunt does not imply Moss Rat progress',()=>{const s=at(0);s.activity={kind:'combat',targetId:'FIELD_WISP'};assert.equal(step(s)?.id,'first_hunt')});
check('uncollected preview does not complete a quest',()=>{const s=at(0);s.quests[0].progress=5;assert.equal(step(s)?.id,'first_hunt')});
for(let i=0;i<questIds.length;i++)check(`${questIds[i]} complete means claim, not repeat objective`,()=>{const s=at(i,10);s.quests[i].status='complete';assert.equal(step(s)?.id,`claim_qst00${i+1}`);assert.equal(step(s)?.destination,'Quests');assert.equal(step(s)?.highlightPrimary,undefined)});
// QST_002 now teaches the food rotation before gathering, so a player who has set
// neither a primary food nor a queue sees food_intro first. The gathering checks
// below describe what comes after that step, so they acknowledge it.
check('food rotation is taught before gathering',()=>{assert.equal(step(at(1))?.id,'food_intro');assert.equal(step(at(1))?.questId,'QST_002')});
check('a set primary food lets gathering follow the first quest claim',()=>{const s=at(1);s.character!.equippedFoodId='COOKED_MEADOW_PERCH';assert.equal(step(s)?.id,'first_skill')});
check('gathering follows first quest claim',()=>assert.equal(step(at(1),['food_intro'])?.id,'first_skill'));
check('running guided gathering explains skill XP collection',()=>{const s=at(1);s.activity={kind:'fishing',targetId:'MEADOW_PERCH_POOL'};assert.equal(step(s,['food_intro'])?.id,'first_skill_collect')});
check('processing is not a gathering tutorial objective',()=>{const s=at(1);s.activity={kind:'processing',targetId:'SMELT_COPPER_INGOT'};assert.equal(step(s,['food_intro'])?.id,'first_skill')});
check('level 5 teaches wood, fish and cooking preparation before the trail unlocks',()=>{assert.equal(step(at(2,5))?.id,'ironwood_prepare');assert.equal(step(at(2,5))?.destination,'Skills');assert.ok(step(at(2,5))?.hint.toLowerCase().includes('combat rewards'));assert.ok(step(at(2,5))?.body.includes('character level '+IRONWOOD_GATE_LEVEL),'the prepare step must name the level that opens the trail')});
check('preparation rows use skill practice, not inventory or navigation',()=>{
 const s=at(2,4);s.inventory={stacks:[{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};
 s.skills=[{skillId:'woodcutting',level:1,xp:5},{skillId:'fishing',level:2,xp:0},{skillId:'cooking',level:1,xp:0}];
 const before=JSON.stringify(s);
 assert.deepEqual(tutorialPreparationProgress(s),[{skillId:'woodcutting',practiced:true},{skillId:'fishing',practiced:true},{skillId:'cooking',practiced:false}]);
 assert.equal(JSON.stringify(s),before);
 assert.equal(step(s)?.id,'ironwood_prepare');
});
check('missing skills do not imply completed preparation',()=>assert.deepEqual(tutorialPreparationProgress({}).map(row=>row.practiced),[false,false,false]));
check('reopening current tutorial does not skip gameplay or restore completed food setup',()=>{
 const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};
 const acknowledged=['food_setup','food_primary','first_hunt'];
 assert.equal(step(s,acknowledged),undefined);
 assert.equal(replayFirstSessionTutorialStep(s,acknowledged)?.id,'first_hunt');
 assert.equal(step(at(5,10),[]),undefined);
});
check('quest progress is clamped and read-only; active rewards are not treated as claims',()=>{
 const s=at(0);const guide=step(s)!;
 s.quests[0].progress=3;assert.deepEqual(tutorialObjectiveProgress(s,guide,5),{current:3,target:5});
 s.quests[0].progress=99;assert.deepEqual(tutorialObjectiveProgress(s,guide,5),{current:5,target:5});
 s.quests[0].progress=NaN;assert.deepEqual(tutorialObjectiveProgress(s,guide,5),{current:0,target:5});
 s.quests[0].status='complete';assert.deepEqual(tutorialObjectiveProgress(s,guide,5),{current:5,target:5});
 s.quests[0].status='locked';assert.equal(tutorialObjectiveProgress(s,guide,5),undefined);
 assert.equal(tutorialObjectiveProgress(s,guide,0),undefined);
});
// An under-equipped character is sent to the gear check before the trail, since
// Ironwood wolves outhit Moss Rats; travel guidance follows once it is seen.
check('level 7 checks gear before sending anyone to Ironwood',()=>{assert.equal(step(at(2,7))?.id,'gear_ready');assert.equal(step(at(2,7))?.questId,'QST_003')});
check('level 7 then teaches travel to Ironwood before scouting',()=>{const seen=['gear_ready'];assert.equal(step(at(2,7),seen)?.id,'ironwood_travel');assert.equal(step(at(2,7),seen)?.destination,'World');assert.ok(step(at(2,7),seen)?.hint.includes('Ironwood Forest'))});
check('arriving in Ironwood directs the player to scout before hunting',()=>{const s=at(2,7);s.currentRegionId='IRONWOOD';assert.equal(step(s)?.id,'ironwood_scout');assert.equal(step(s)?.destination,'Skills');assert.ok(step(s)?.hint.includes('Trace Ironwood paths'))});
check('running Ironwood scouting explains route collection',()=>{const s=at(2,7);s.currentRegionId='IRONWOOD';s.activity={kind:'exploration',targetId:'SCOUT_IRONWOOD'};assert.equal(step(s)?.id,'ironwood_scout_collect');assert.equal(step(s)?.destination,'Home')});
check('equipment goal counts the starter weapon',()=>{assert.equal(step(at(3))?.destination,'Inventory');assert.ok(step(at(3))?.body.includes('starting weapon counts as one'))});
check('level 10 objective distinguishes character and skill levels',()=>{assert.equal(step(at(4))?.id,'level_ten');assert.ok(step(at(4))?.body.includes('not the total'));assert.ok(step(at(4))?.hint.includes('combat rewards'))});
// Both early level gates are rebased with the combat XP curve. Tutorial copy that
// restates the pre-rebase number contradicts the Journal the player is reading.
check('the milestone step promises the level the quest actually requires',()=>{
 const milestone=QUESTS.find(quest=>quest.id==='QST_005')!;
 assert.equal(TUTORIAL_MILESTONE_LEVEL,milestone.required);
 assert.ok(step(at(4))?.title.includes(String(milestone.required)),'the step title must name the required level');
 assert.ok(milestone.description.includes(String(milestone.required)),'the quest description must name the same level');
 assert.equal(IRONWOOD_GATE_LEVEL,QUESTS.find(quest=>quest.id==='QST_003')!.requiredCharacterLevel);
});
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
 ['food setup auto-opens beside the hunt and is no longer a projected step',()=>{const s=at(0);s.character!.starterFoodTutorial=true;s.inventory={stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]};const v=objective(s);assert.equal(v?.objective.id,'first_hunt');assert.equal(v?.automaticPrompt?.id,'first_hunt');assert.equal(v?.preparation,undefined);assert.equal(autoOpenFood(s,[]),true);assert.equal(objective(s,['food_setup'])?.preparation,undefined)}],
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
const scope={accountId:'review-account',characterId:'review-hero',revision:4};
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
 ['reject stale, cross-account or cross-character evidence',()=>{assert.equal(combatGuide(scope,{...scope,revision:3,value:combatBase}).id,'review_pending');assert.equal(combatGuide(scope,{...scope,accountId:'other',value:combatBase}).id,'review_pending');assert.equal(upgradeGuide(scope,{...scope,characterId:'other',value:upgradeBase}).id,'review_pending')}],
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

import {progressionLearningReview as progressionGuide,travelLearningReview as travelGuide,featureLearningReview as featureGuide} from '../src/core/progression-travel-learning-review';
const learningScope={accountId:'account-review',characterId:'review-hero',revision:7};
const progressionEvidence={overallLevel:12,combatLevel:3,masteryLevel:5,masterySkillId:'class_combat' as const,abilityAvailable:true,skillPointAvailable:false};
const travelEvidence={mode:'scouting2' as const,questId:'QST_003',questStatus:'active' as const,routeId:'SCOUT_IRONWOOD',travel:'available' as const,scouting:'available' as const};
const unlockedFeature=(id:string)=>({id,released:true,unlocked:true,routeAvailable:true});
const handoffCases:[string,()=>void][]=[
 ['distinct overall combat and combined mastery levels',()=>{const v=progressionGuide(learningScope,{...learningScope,value:progressionEvidence});assert.equal(v.id,'explain_progression');if('masteryLevel' in v){assert.equal(v.overallLevel,12);assert.equal(v.combatLevel,3);assert.equal(v.masteryLevel,5);assert.equal(v.masterySkillId,'class_combat');assert.equal(v.showAbilityGuide,true);assert.equal(v.showSkillTreeGuide,false)}else throw Error('missing projected progression')}],
 ['invalid levels fail closed',()=>assert.equal(progressionGuide(learningScope,{...learningScope,value:{...progressionEvidence,combatLevel:0}}).id,'progression_unavailable')],
 ['other account evidence fails closed',()=>assert.equal(progressionGuide(learningScope,{...learningScope,accountId:'other',value:progressionEvidence}).id,'progression_unavailable')],
 ['stale character revision fails closed',()=>assert.equal(travelGuide(learningScope,{...learningScope,revision:6,value:travelEvidence}).id,'travel_review_pending')],
 ['background scouting can be available independently of travel',()=>{const v=travelGuide(learningScope,{...learningScope,value:{...travelEvidence,travel:'locked'}});assert.equal(v.id,'review_scout_dispatch');assert.equal(v.authorizesAction,false)}],
 ['legacy route requires travel before scouting',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,mode:'legacy'}}).id,'review_travel')],
 ['legacy route after arrival',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,mode:'legacy',travel:'arrived'}}).id,'review_legacy_exploration')],
 ['locked travel remains locked when no available assignment',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,travel:'locked',scouting:'unavailable'}}).id,'review_travel_requirements')],
 ['another character occupies shared scouting slot',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,scouting:'other_character_busy'}}).id,'review_account_scouting_slot')],
 ['running own assignment',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,scouting:'running',assignmentId:'assignment-1'}}).id,'view_scouting_assignment')],
 ['claimable own report',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,scouting:'claimable',assignmentId:'assignment-1'}}).id,'review_scouting_report')],
 ['missing assignment identity cannot suggest claim',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,scouting:'claimable'}}).id,'travel_review_pending')],
 ['pending report does not propose a new dispatch',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,scouting:'pending'}}).id,'travel_review_pending')],
 ['retained discovery does not force another assignment',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,travel:'arrived',scouting:'discovered'}}).id,'review_current_objective')],
 ['completed quest prioritizes claim not dispatch',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,questStatus:'complete'}}).id,'review_quest_claim')],
 ['claimed quest does not restart',()=>assert.equal(travelGuide(learningScope,{...learningScope,value:{...travelEvidence,questStatus:'claimed'}}).id,'no_active_travel_objective')],
 ['feature must be released unlocked and reachable',()=>{const v=featureGuide(learningScope,{...learningScope,value:{features:[unlockedFeature('pets'),{...unlockedFeature('faith'),unlocked:false},{...unlockedFeature('guild'),routeAvailable:false},{...unlockedFeature('party'),released:false}]}});assert.deepEqual(v.map(r=>r.id),['pets'])}],
 ['future feature IDs never appear',()=>assert.deepEqual(featureGuide(learningScope,{...learningScope,value:{features:['market','worldBoss','partyEvents','collectionHub','dungeonModifiers','guildPve','regionalCrises'].map(unlockedFeature)}}),[])],
 ['acknowledgement hides automatic prompt but preserves replay',()=>{const v=featureGuide(learningScope,{...learningScope,value:{features:[unlockedFeature('pets')]}},['pets']);assert.equal(v[0].id,'pets');assert.equal(v[0].automaticPromptEligible,false)}],
 ['duplicate feature evidence rejects ambiguity',()=>assert.deepEqual(featureGuide(learningScope,{...learningScope,value:{features:[unlockedFeature('pets'),unlockedFeature('pets')]}}),[])],
 ['feature evidence from other character is ignored',()=>assert.deepEqual(featureGuide(learningScope,{...learningScope,characterId:'other',value:{features:[unlockedFeature('guild')]}}),[])],
 ['review does not mutate or grant',()=>{const e={...learningScope,value:travelEvidence};const before=JSON.stringify(e);const v=travelGuide(learningScope,e);assert.equal(JSON.stringify(e),before);assert.equal(v.grantsReward,false)}],
];
for(const [name,run] of handoffCases){run();console.log('PASS learning handoff: '+name)}
console.log('PASS '+handoffCases.length+' learning handoff scenarios');

import {RETURNING_TOUR_TOPICS,returningTourReview,normalizeReturningTourPreference,acknowledgeReturningTourTopic,dismissReturningTourOffer,type ReturningTourEvidence} from '../src/core/returning-tour-review';
import {RETURNING_TOUR_COPY} from '../src/i18n/returning-tour-review';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
const tourScope={accountId:'returning-account',characterId:'returning-hero',revision:11};
const tourEvidence:ReturningTourEvidence={...tourScope,migration:'committed',coordinatedReleaseReady:true,availableTopics:['equipment','progression','objectives']};
const returningCases:[string,()=>void][]=[
 ['committed returning player can opt in, never auto modal',()=>{const v=returningTourReview(tourScope,tourEvidence);assert.deepEqual(v?.topics,['progression','equipment','objectives']);assert.equal(v?.offerInHelp,true);assert.equal(v?.automaticModal,false)}],
 ['fresh player does not get returning tour',()=>assert.equal(returningTourReview(tourScope,{...tourEvidence,migration:'not_applicable'}),null)],
 ['pending migration cannot offer walkthrough',()=>assert.equal(returningTourReview(tourScope,{...tourEvidence,migration:'pending'}),null)],
 ['release hold suppresses walkthrough',()=>assert.equal(returningTourReview(tourScope,{...tourEvidence,coordinatedReleaseReady:false}),null)],
 ['no available topics means no offer',()=>assert.equal(returningTourReview(tourScope,{...tourEvidence,availableTopics:[]}),null)],
 ['duplicate topic evidence rejected',()=>assert.equal(returningTourReview(tourScope,{...tourEvidence,availableTopics:['combat','combat']}),null)],
 ['cross-account evidence rejected',()=>assert.equal(returningTourReview(tourScope,{...tourEvidence,accountId:'other'}),null)],
 ['cross-character or stale evidence rejected',()=>{assert.equal(returningTourReview(tourScope,{...tourEvidence,characterId:'other'}),null);assert.equal(returningTourReview(tourScope,{...tourEvidence,revision:10}),null)}],
 ['preference from other account cannot suppress offer',()=>assert.equal(returningTourReview(tourScope,tourEvidence,{version:2,accountId:'other',dismissed:true,read:['progression']})?.offerInHelp,true)],
 ['invalid old preference is ignored',()=>assert.deepEqual(normalizeReturningTourPreference(tourScope.accountId,{version:1,accountId:tourScope.accountId,read:['combat']})?.read,[])],
 ['preference normalization drops invalid and duplicate topics',()=>assert.deepEqual(normalizeReturningTourPreference(tourScope.accountId,{version:2,accountId:tourScope.accountId,read:['combat','combat','future']})?.read,['combat'])],
 ['acknowledging a topic does not change underlying evidence',()=>{const before=JSON.stringify(tourEvidence);const p=acknowledgeReturningTourTopic(tourScope,tourEvidence,undefined,'equipment');assert.deepEqual(p?.read,['equipment']);assert.equal(JSON.stringify(tourEvidence),before);assert.equal(returningTourReview(tourScope,tourEvidence,p)?.grantsReward,false)}],
 ['unavailable topic cannot be marked read',()=>assert.equal(acknowledgeReturningTourTopic(tourScope,tourEvidence,undefined,'scouting'),null)],
 ['repeat acknowledgement is idempotent',()=>{const p=acknowledgeReturningTourTopic(tourScope,tourEvidence,undefined,'equipment');assert.deepEqual(acknowledgeReturningTourTopic(tourScope,tourEvidence,p,'equipment'),p)}],
 ['dismissal preserves replay and read state',()=>{const p=acknowledgeReturningTourTopic(tourScope,tourEvidence,undefined,'progression');const d=dismissReturningTourOffer(tourScope,tourEvidence,p);const v=returningTourReview(tourScope,tourEvidence,d);assert.equal(v?.offerInHelp,false);assert.equal(v?.canReplay,true);assert.deepEqual(d?.read,['progression'])}],
 ['account-scoped acknowledgements survive character switch with fresh evidence',()=>{const p=acknowledgeReturningTourTopic(tourScope,tourEvidence,undefined,'progression');const s={...tourScope,characterId:'alt',revision:12};const v=returningTourReview(s,{...tourEvidence,...s},p);assert.deepEqual(v?.unread,['equipment','objectives'])}],
 ['all read topics remain replayable',()=>{const v=returningTourReview(tourScope,tourEvidence,{version:2,accountId:tourScope.accountId,dismissed:false,read:['progression','equipment','objectives']});assert.equal(v?.offerInHelp,false);assert.equal(v?.canReplay,true)}],
 ...SUPPORTED_LANGUAGES.map(language=>['returning tour copy complete: '+language,()=>{const c=RETURNING_TOUR_COPY[language];assert.ok(c.title.trim()&&c.previous.trim()&&c.next.trim()&&c.close.trim());for(const t of RETURNING_TOUR_TOPICS){assert.ok(c.topics[t][0].trim());assert.ok(c.topics[t][1].trim())}}] as [string,()=>void]),
];
for(const [name,run] of returningCases){run();console.log('PASS returning tour: '+name)}
console.log('PASS '+returningCases.length+' returning tour scenarios');

import {composeTutorialReview,type TutorialReviewSnapshot} from '../src/core/tutorial-snapshot-review';
import {createReturningTourPreferenceStore} from '../src/core/returning-tour-preferences-review';
const hostScope={accountId:'host-account',characterId:'host-hero',revision:22};
const bind=<T>(value:T)=>({...hostScope,value});
const hostUpgradePathEvidence={recipeId:'CRAFT_NOVICE_IRONWARDEN_CHEST',outputItemId:'NOVICE_IRONWARDEN_CHEST',recipeAvailable:true,recipeAffordable:true,craftState:'idle' as const,inputs:[{itemId:'MOSS_FIBER',required:8,inventory:5,bank:0,sources:[{kind:'combat' as const,sourceId:'MOSS_RAT',released:true,accessible:true}]}]};
const hostSnapshot:TutorialReviewSnapshot={...hostScope,mode:'v2',coordinatedReleaseReady:true,
 objective:bind({questId:'QST_003',status:'active',progress:0,required:1}),
 combat:bind(combatBase),upgrade:bind(upgradeBase),upgradePath:bind(hostUpgradePathEvidence),progression:bind(progressionEvidence),
 travel:bind(travelEvidence),features:bind({features:[unlockedFeature('pets')]}),
 returning:{...hostScope,migration:'committed',coordinatedReleaseReady:true,availableTopics:['equipment']},
};
const hostCases:[string,()=>void][]=[
 ['coherent V2 review composes guidance without granting anything',()=>{const v=composeTutorialReview(hostScope,hostSnapshot);assert.equal(v?.mode,'v2');if(v?.mode!=='v2')throw Error('missing v2');assert.equal(v.objective?.questId,'QST_003');assert.equal(v.combat.id,'review_hunt');assert.equal(v.travel.id,'review_scout_dispatch');assert.equal(v.progression.id,'explain_progression');assert.equal(v.upgrade.id,'review_recipe');assert.equal(v.upgradePath.id,'collect_materials');assert.equal(v.features.length,1);assert.equal(v.returning?.canReplay,true);assert.equal(v.mayMountLive,false);assert.equal(v.grantsReward,false)}],
 ['release hold suppresses entire V2 review',()=>assert.equal(composeTutorialReview(hostScope,{...hostSnapshot,coordinatedReleaseReady:false}),null)],
 ['foreign account and stale revision reject entire snapshot',()=>{assert.equal(composeTutorialReview(hostScope,{...hostSnapshot,accountId:'other'}),null);assert.equal(composeTutorialReview(hostScope,{...hostSnapshot,revision:21}),null)}],
 ['foreign combat evidence cannot leak into same snapshot',()=>{const v=composeTutorialReview(hostScope,{...hostSnapshot,combat:{...hostSnapshot.combat!,accountId:'other'}});if(v?.mode!=='v2')throw Error('missing v2');assert.equal(v.combat.id,'review_pending')}],
 ['foreign upgrade-path evidence cannot leak into same snapshot',()=>{const v=composeTutorialReview(hostScope,{...hostSnapshot,upgradePath:{...hostSnapshot.upgradePath!,accountId:'other'}});if(v?.mode!=='v2')throw Error('missing v2');assert.equal(v.upgradePath.id,'review_pending')}],
 ['missing V2 objective never falls back to legacy thresholds',()=>{const v=composeTutorialReview(hostScope,{...hostSnapshot,objective:undefined,legacy:bind(at(2,7))});if(v?.mode!=='v2')throw Error('missing v2');assert.equal(v.objective,undefined);assert.equal(v.travel.id,'travel_review_pending')}],
 ['foreign quest or mismatched status suppresses travel guidance',()=>{for(const t of [{...travelEvidence,questId:'QST_004'},{...travelEvidence,questStatus:'complete' as const}]){const v=composeTutorialReview(hostScope,{...hostSnapshot,travel:bind(t)});if(v?.mode!=='v2')throw Error('missing v2');assert.equal(v.travel.id,'travel_review_pending')}}],
 ['invalid objective counts fail quiet',()=>{const v=composeTutorialReview(hostScope,{...hostSnapshot,objective:bind({questId:'QST_003',status:'active',progress:2,required:1})});assert.equal(v?.objective,undefined)}],
 ['activity reward retains popup priority, no new V2 auto modal',()=>{assert.equal(composeTutorialReview(hostScope,hostSnapshot,{}, {activityReward:true,firstSession:true})?.automaticPopup,'activity-reward');assert.equal(composeTutorialReview(hostScope,hostSnapshot,{}, {firstSession:true})?.automaticPopup,null)}],
 ['legacy acknowledged goal persists and its popup is suppressed',()=>{const v=composeTutorialReview(hostScope,{...hostScope,mode:'legacy',coordinatedReleaseReady:false,legacy:bind(at(0))},{legacyAcknowledged:['first_hunt']});if(v?.mode!=='legacy')throw Error('missing legacy');assert.equal(v.objective?.objective.id,'first_hunt');assert.equal(v.automaticPopup,null)}],
 ['foreign legacy snapshot suppressed',()=>{const v=composeTutorialReview(hostScope,{...hostScope,mode:'legacy',coordinatedReleaseReady:false,legacy:{...bind(at(0)),characterId:'other'}});assert.equal(v?.objective,undefined)}],
 ['projection does not modify inputs',()=>{const before=JSON.stringify(hostSnapshot);composeTutorialReview(hostScope,hostSnapshot);assert.equal(JSON.stringify(hostSnapshot),before)}],
];
for(const [name,run] of hostCases){run();console.log('PASS tutorial composition: '+name)}
console.log('PASS '+hostCases.length+' tutorial composition scenarios');
async function returningStorageChecks(){
 const saved=new Map<string,string>();let reads=0,writes=0,failWrite=false,failRead=false;
 const storage={async getItem(key:string){reads++;if(failRead)throw Error('unavailable');return saved.get(key)??null},async setItem(key:string,value:string){writes++;if(failWrite)throw Error('unavailable');saved.set(key,value)}};
 let store=createReturningTourPreferenceStore(storage);
 await Promise.all([store.load(tourScope.accountId),store.load(tourScope.accountId)]);
 assert.equal(reads,1);
 await Promise.all([store.update(tourScope,tourEvidence,{kind:'read',topic:'equipment'}),store.update(tourScope,tourEvidence,{kind:'read',topic:'progression'})]);
 assert.deepEqual((await store.load(tourScope.accountId))?.read,['equipment','progression']);
 failWrite=true;await store.update(tourScope,tourEvidence,{kind:'dismiss'});assert.equal((await store.load(tourScope.accountId))?.dismissed,true);
 failWrite=false;await store.update(tourScope,tourEvidence,{kind:'read',topic:'objectives'});
 store=createReturningTourPreferenceStore(storage);
 assert.deepEqual((await store.load(tourScope.accountId))?.read,['equipment','progression','objectives']);
 assert.equal((await store.load(tourScope.accountId))?.dismissed,true);
 assert.deepEqual((await store.load('other-account'))?.read,[]);
 const before=writes;assert.equal(await store.update(tourScope,{...tourEvidence,revision:0},{kind:'read',topic:'equipment'}),null);assert.equal(writes,before);
 const detached=await store.load(tourScope.accountId);detached!.read.length=0;assert.equal((await store.load(tourScope.accountId))?.read.length,3);
 store=createReturningTourPreferenceStore(storage);failRead=true;const beforeReadFailure=writes;assert.equal(await store.update(tourScope,tourEvidence,{kind:'dismiss'}),null);assert.equal(writes,beforeReadFailure);failRead=false;assert.equal((await store.load(tourScope.accountId))?.read.length,3);
 console.log('PASS returning tour storage: concurrent load/write, failure retry, restart, account isolation, stale evidence and detached preferences');
}
void returningStorageChecks().catch(error=>{throw error});


import {starterUpgradePathReview} from '../src/core/starter-upgrade-path-review';
const upgradePathScope={accountId:'upgrade-account',characterId:'upgrade-hero',revision:9};
const noviceChestEvidence={
 recipeId:'CRAFT_NOVICE_IRONWARDEN_CHEST',
 outputItemId:'NOVICE_IRONWARDEN_CHEST',
 recipeAvailable:true,
 recipeAffordable:true,
 craftState:'idle' as const,
 inputs:[
  {itemId:'COPPER_ORE',required:32,inventory:32,bank:0,sources:[{kind:'gathering' as const,sourceId:'GREENFIELDS_COPPER_OUTCROP',released:true,accessible:true}]},
  {itemId:'GREENWOOD_LOG',required:32,inventory:32,bank:0,sources:[{kind:'gathering' as const,sourceId:'GREENWOOD_TREE',released:true,accessible:true}]},
  {itemId:'MOSS_FIBER',required:8,inventory:5,bank:0,sources:[
   {kind:'combat' as const,sourceId:'MOSS_RAT',released:true,accessible:true},
   {kind:'quest' as const,sourceId:'QST_001',released:true,accessible:true},
  ]},
 ],
};
const upgradePathCases:[string,()=>void][]=[
 ['novice chest reports the exact missing starter material and canonical sources',()=>{
  const v=starterUpgradePathReview(upgradePathScope,{...upgradePathScope,value:noviceChestEvidence});
  assert.equal(v.id,'collect_materials');
  if(!('missing' in v))throw Error('missing material projection');
  assert.equal(v.missing.length,1);assert.equal(v.missing[0].itemId,'MOSS_FIBER');assert.equal(v.missing[0].needed,3);
  assert.deepEqual(v.missing[0].sources.map((s:{sourceId:string})=>s.sourceId),['MOSS_RAT','QST_001']);
  assert.equal(v.authorizesAction,false);assert.equal(v.grantsReward,false);
 }],
 ['banked inputs count toward starter recipe readiness',()=>{
  const value={...noviceChestEvidence,inputs:noviceChestEvidence.inputs.map(input=>input.itemId==='MOSS_FIBER'?{...input,inventory:5,bank:3}:input)};
  assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,value}).id,'craft_ready');
 }],
 ['locked or unreleased material sources are never recommended',()=>{
  const value={...noviceChestEvidence,inputs:noviceChestEvidence.inputs.map(input=>input.itemId==='MOSS_FIBER'?{...input,sources:input.sources.map(source=>({...source,accessible:false}))}:input)};
  const v=starterUpgradePathReview(upgradePathScope,{...upgradePathScope,value});
  assert.equal(v.id,'missing_source');
  if(!('missing' in v))throw Error('missing blocked material projection');
  assert.equal(v.missing[0].sources.length,0);
 }],
 ['recipe lock and gold shortage stay distinct from material acquisition',()=>{
  assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,value:{...noviceChestEvidence,recipeAvailable:false}}).id,'recipe_locked');
  const held={...noviceChestEvidence,recipeAffordable:false,inputs:noviceChestEvidence.inputs.map(input=>({...input,inventory:input.required,bank:0}))};
  assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,value:held}).id,'insufficient_gold');
 }],
 ['starter upgrade path rejects cross-account character and stale evidence',()=>{
  assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,accountId:'other',value:noviceChestEvidence}).id,'review_pending');
  assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,characterId:'other',value:noviceChestEvidence}).id,'review_pending');
  assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,revision:8,value:noviceChestEvidence}).id,'review_pending');
 }],
 ['duplicate material rows fail closed instead of double-counting holdings',()=>{
  const value={...noviceChestEvidence,inputs:[...noviceChestEvidence.inputs,noviceChestEvidence.inputs[0]]};
  assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,value}).id,'review_pending');
 }],
 ['craft settlement states take precedence over new acquisition guidance',()=>{
  for(const [state,id] of [['running','craft_running'],['claimable','claim_craft'],['pending','review_pending'],['failed','recover_craft']] as const)
   assert.equal(starterUpgradePathReview(upgradePathScope,{...upgradePathScope,value:{...noviceChestEvidence,craftState:state}}).id,id);
 }],
];
for(const [name,run] of upgradePathCases){run();console.log('PASS starter upgrade path: '+name)}
console.log('PASS '+upgradePathCases.length+' starter upgrade path scenarios');

check('guided food completion and skip survive preference normalization',()=>assert.deepEqual(normalize(['food_setup','food_skipped','food_skipped']),['food_setup','food_skipped']));
