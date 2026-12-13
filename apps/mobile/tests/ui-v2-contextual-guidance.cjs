const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const model=read('src/core/contextual-guidance-v2.ts'),projector=read('src/core/first-session-tutorial.ts'),guide=read('src/components/OnboardingHubV2Review.tsx'),home=read('src/components/HomeDashboardV2Review.tsx'),card=read('src/components/ContextualGuideV2.tsx'),shell=read('src/dev/GameShellV2Review.tsx'),goals=read('src/components/GoalsHubV2Review.tsx');
assert.match(guide,/firstSessionTutorialStep\(state\)/);assert.match(home,/firstSessionTutorialStep\(state\)/);assert.match(guide,/!availableOnly\|\|g.unlock\(state\)/);assert.match(guide,/unlocked\?<\>/);assert.match(guide,/Search game guide/);
assert.match(card,/!action.required\?/);assert.match(card,/useState\(false\)/);assert.match(home,/next.priority==='urgent'/);assert.match(home,/Resume guidance/);assert.match(shell,/state=\{fixture\} dismissed=\{dismissedGuide\}/);assert.match(shell,/case 'activity':Keyboard.dismiss\(\);setActivityOpen\(true\)/);assert.match(shell,/\|\|foodHelp\}/);assert.match(goals,/providedState\?\?localState/);
assert.doesNotMatch(card+guide,/executeGameCommand|completeFirstSessionTutorialStep|claimQuest\(|AsyncStorage/);
assert.doesNotMatch(read('App.tsx'),/ContextualGuideV2|OnboardingHubV2Review/);
(async()=>{
 const {stripTypeScriptTypes}=require('node:module');
 const load=src=>import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'));
 const {tutorialActionV2,GUIDE_TARGETS_V2}=await load(model);
 const {firstSessionTutorialStep,firstSessionTutorialSteps}=await load(projector);
 const ids=['QST_001','QST_002','QST_003','QST_004','QST_005'];
 const state=(index,patch={})=>({character:{level:1,starterFoodTutorial:false},inventory:{stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]},quests:ids.map((questId,i)=>({questId,status:i<index?'claimed':i===index?'active':'locked',progress:0})),activity:null,currentRegionId:'GREENFIELDS',...patch});
 const verify=(snapshot,id,target)=>{const step=firstSessionTutorialStep(snapshot);assert.equal(step?.id,id);assert.equal(tutorialActionV2(step).target,target);};
 verify(state(0,{character:{level:1,starterFoodTutorial:true}}),'first_hunt','combat');
 verify(state(0),'first_hunt','combat');verify(state(0,{activity:{kind:'combat',targetId:'MOSS_RAT'}}),'first_hunt_collect','activity');
 // Food comes before the first gathering skill: carrying rations is not the same
 // as having a rotation set, so the step holds until one of them is chosen.
 verify(state(1),'food_intro','food');
 verify(state(1,{character:{level:1,starterFoodTutorial:false,equippedFoodId:'TRAVEL_RATION'}}),'first_skill','gathering');
 verify(state(1,{character:{level:1,starterFoodTutorial:false,foodQueueIds:['TRAVEL_RATION']}}),'first_skill','gathering');
 verify(state(1,{character:{level:1,starterFoodTutorial:false,equippedFoodId:'TRAVEL_RATION'},activity:{kind:'mining',targetId:'GREENFIELDS_COPPER_OUTCROP'}}),'first_skill_collect','activity');
 verify(state(2),'ironwood_prepare','crafting');verify(state(2,{character:{level:7}}),'gear_ready','inventory');
 // The level alone is not readiness: Ironwood waits on a weapon and one armor piece.
 verify(state(2,{character:{level:7,equipment:{weapon:'W',chest:'C'}}}),'ironwood_travel','regions');verify(state(2,{character:{level:7},currentRegionId:'IRONWOOD'}),'ironwood_scout','scouting');verify(state(2,{character:{level:7},currentRegionId:'IRONWOOD',activity:{kind:'exploration',targetId:'SCOUT_IRONWOOD'}}),'ironwood_scout_collect','activity');
 verify(state(3),'gear_check','inventory');verify(state(4),'level_ten','combat');
 for(let i=0;i<5;i++){const snapshot=state(i);snapshot.quests[i].status='complete';verify(snapshot,'claim_qst00'+(i+1),'quests');}
 assert.equal(firstSessionTutorialStep(state(5)),undefined);
 for(const step of firstSessionTutorialSteps()){const action=tutorialActionV2(step);assert.equal(action.required,false);assert.ok(shell.includes("case '"+action.target+"':"),action.target);}
 for(const target of Object.values(GUIDE_TARGETS_V2))assert.ok(shell.includes("case '"+target+"':"),target);
 console.log('PASS: all first-session stages, canonical destinations, feature gates and shared guidance');
})().catch(error=>{console.error(error);process.exitCode=1;});
