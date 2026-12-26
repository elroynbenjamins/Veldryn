import type {GameState} from './types';
/** Minimal read-only projection: navigation guidance never grants progress or completes quests. */
export interface FirstSessionTutorialHost{
 character:{id?:string;level:number;gold?:number;classId?:string;equipment?:Readonly<Record<string,unknown>>;equipmentPouch?:{stacks:readonly {itemId:string;quantity:number}[]};starterFoodTutorial?:boolean;equippedFoodId?:string;foodQueueIds?:readonly string[]}|null;
 skills?:readonly {skillId:string;level:number;xp:number}[];
 inventory?:{stacks:readonly {itemId:string;quantity:number}[]};
 bank?:{stacks:readonly {itemId:string;quantity:number}[]};
 quests:readonly {questId:string;status:'locked'|'active'|'complete'|'claimed';progress:number}[];
 activity?:{kind:string;targetId:string}|null;
 currentRegionId?:string;
 account?:GameState['account'];
}
/** Display-only account mode check; never authorizes gameplay or changes a quest. */
export function tutorialCompanionScoutingEnabled(state:Pick<FirstSessionTutorialHost,'account'>){
 const p=state.account?.explorationProgress;
 return !!p&&p.version===1&&!!p.accountId&&p.accountId===state.account?.longTermAccountScopeId&&Number.isSafeInteger(p.xp)&&p.xp>=0&&Number.isInteger(p.retainedSlots)&&p.retainedSlots>=1&&p.retainedSlots<=5;
}
export const TUTORIAL_PREPARATION_SKILLS=['woodcutting','fishing','cooking'] as const;
export type TutorialPreparationSkill=typeof TUTORIAL_PREPARATION_SKILLS[number];
/** XP earned in the skill is evidence of practice, not inventory ownership or quest completion. */
export function tutorialPreparationProgress(state:Pick<FirstSessionTutorialHost,'skills'>){
 return TUTORIAL_PREPARATION_SKILLS.map(skillId=>{
  const skill=state.skills?.find(row=>row.skillId===skillId);
  return {skillId,practiced:!!skill&&(skill.level>1||skill.xp>0)};
 });
}
export type FirstSessionTutorialId='scouting2_open'|'food_setup'|'food_skipped'|'food_primary'|'food_intro'|'first_hunt'|'first_hunt_collect'|'first_skill'|'first_skill_collect'|'first_gear'|'ironwood_hunt'|'ironwood_prepare'|'ironwood_travel'|'ironwood_scout'|'ironwood_scout_collect'|'gear_check'|'gear_ready'|'level_ten'|'core_loop_complete'|'claim_qst001'|'claim_qst002'|'claim_qst003'|'claim_qst004'|'claim_qst005';
export type FirstSessionTutorialDestination='World'|'Combat'|'Skills'|'Inventory'|'More'|'Home'|'Quests';
export interface FirstSessionTutorialStep{
 id:FirstSessionTutorialId;questId:string;eyebrow:string;title:string;body:string;hint:string;actionLabel:string;
 destination:FirstSessionTutorialDestination;
 // Do not highlight Account when the real target is Home or the Quests shortcut.
 highlightPrimary?:'World'|'Skills'|'Inventory'|'More';
 /** Optional in-screen beacon id activated while this step is visible. */
 highlightBeacon?:string;
}
/** Character-level gates, rebased with the combat XP curve. This module is evaluated
 * standalone by the UI 2.0 contract runner, so it cannot import QUESTS to derive them:
 * first-session-tutorial.ts's own test pins both to the quests instead. Change them there
 * and here together. */
export const IRONWOOD_GATE_LEVEL=6;
export const TUTORIAL_MILESTONE_LEVEL=8;

const STARTER_SCOUT_STEP:FirstSessionTutorialStep={id:'scouting2_open',questId:'QST_003',eyebrow:'EXPLORATION',title:'Your first exploration',body:'Recruit your first companion, then send them to Greenfields and collect their report. Discoveries reveal new encounters while your character continues other activities.',hint:'Open Skills → Exploration → Explore. Collect finished reports in Assignments.',actionLabel:'Open Exploration',destination:'Skills',highlightPrimary:'Skills',highlightBeacon:'scouting-overview'};
const STEPS:readonly FirstSessionTutorialStep[]=[
 STARTER_SCOUT_STEP,
 {id:'first_hunt',questId:'QST_001',eyebrow:'FIRST HUNT',title:'Make the road safer',body:'Start with 5 Moss Rats. Your character handles the fight once you start the hunt. Set up your food rotation along the way — it keeps you healed automatically.',hint:'Open Combat and tap the Moss Rat card in Greenfields. Tapping an enemy card starts the hunt. The food setup opens automatically before your first fight.',actionLabel:'Show Combat',destination:'Combat'},
 {id:'first_hunt_collect',questId:'QST_001',eyebrow:'YOUR HUNT IS RUNNING',title:'Collect your progress',body:'Hunt rewards update your XP, items and quest progress when collected.',hint:'Use Collect on the activity screen when rewards are available. Keep hunting until all 5 rats are counted.',actionLabel:'Show activity',destination:'Home'},
 {id:'food_intro',questId:'QST_002',eyebrow:'STAY HEALTHY',title:'Set up your food rotation',body:'Food heals your character automatically between fights. Set a primary food now so you stay topped up for gathering and combat.',hint:'Tap the HP bar to equip healing food.',actionLabel:'Show HP bar',destination:'Combat',highlightBeacon:'starter-hp'},
 {id:'first_skill',questId:'QST_002',eyebrow:'ONE GATHERING SKILL',title:'Learn from the land',body:'Gather resources and collect rewards from 3 gathering actions in any gathering skill.',hint:'Open Skills and tap a resource marked TAP TO GATHER. Tapping the card starts it. Collect its rewards to gain skill XP.',actionLabel:'Show Skills',destination:'Skills',highlightPrimary:'Skills'},
 {id:'first_skill_collect',questId:'QST_002',eyebrow:'GATHERING IS RUNNING',title:'Turn rewards into skill XP',body:'The activity can continue while you explore other screens.',hint:'Collect gathering rewards on the activity screen to update your skill level.',actionLabel:'Show activity',destination:'Home'},
 {id:'first_gear',questId:'QST_003',eyebrow:'YOUR FIRST GEAR',title:'Craft your first armor',body:'Add armor to your starting weapon to improve your combat stats and survive longer hunts.',hint:'Follow the checklist: collect the required materials, refine them, craft your armor, claim it and equip it.',actionLabel:'Open Forge',destination:'Skills',highlightPrimary:'Skills'},
 {id:'ironwood_prepare',questId:'QST_003',eyebrow:'PREPARE FOR THE TRAIL',title:'Prepare for Ironwood',body:'The wardens open the Ironwood trail at character level '+IRONWOOD_GATE_LEVEL+'. Hunt to reach it, and cook food along the way so the longer hunts keep paying.',hint:'Collect combat rewards to raise your character level. Gather logs and fish, then use Cooking to stock food for the trail.',actionLabel:'Open Skills',destination:'Skills',highlightPrimary:'Skills'},
 {id:'gear_ready',questId:'QST_003',eyebrow:'GEAR CHECK',title:'Equip before you travel',body:'Ironwood wolves hit harder than Moss Rats. Make sure you have at least a weapon and one armor piece equipped before heading out.',hint:'Open Inventory and equip any armor you crafted or found. Your starting weapon counts as one piece.',actionLabel:'Show Inventory',destination:'Inventory',highlightPrimary:'Inventory'},
 {id:'ironwood_travel',questId:'QST_003',eyebrow:'FIND THE TRAIL',title:'Travel to Ironwood Forest',body:'The wolf trail begins beyond Greenfields. Travel to Ironwood Forest before you can scout the route that reveals the pack.',hint:'Open World, choose Ironwood Forest, and travel there. Check the region requirements before travelling.',actionLabel:'Open World',destination:'World',highlightPrimary:'World',highlightBeacon:'world-travel'},
 {id:'ironwood_scout',questId:'QST_003',eyebrow:'FIND THE TRAIL',title:'Scout before you hunt',body:'You have reached Ironwood Forest, but the Ironwood Wolf encounter has not been discovered yet. Trace the forest paths to reveal it.',hint:'Open Skills → Exploration, then start Trace Ironwood paths.',actionLabel:'Show Exploration',destination:'Skills',highlightPrimary:'Skills'},
 {id:'ironwood_scout_collect',questId:'QST_003',eyebrow:'TRAIL IN PROGRESS',title:'Finish the scouting route',body:'Trace Ironwood paths is revealing the encounter. Exploration progress is awarded when you collect the completed route.',hint:'Let the 96-second route finish, then collect it to discover Ironwood Wolves and complete this objective.',actionLabel:'Show activity',destination:'Home'},
 {id:'gear_check',questId:'QST_004',eyebrow:'EQUIPMENT',title:'Add to your starting kit',body:'Equip a second gear piece to improve your combat stats. Your starting weapon counts as one.',hint:'Follow the materials, crafting and equipment steps below. If you already own wearable gear, equip it from Inventory.',actionLabel:'Show Inventory',destination:'Inventory',highlightPrimary:'Inventory'},
 {id:'level_ten',questId:'QST_005',eyebrow:'YOUR NEXT MILESTONE',title:'Reach character Level '+TUTORIAL_MILESTONE_LEVEL,body:'This objective uses your character level, not the total of your skill levels.',hint:'Continue safe hunts and collect combat rewards. Better equipment and food help you keep going.',actionLabel:'Show World',destination:'World',highlightPrimary:'World'},
 ...(['QST_001','QST_002','QST_003','QST_004','QST_005'] as const).map((questId,index):FirstSessionTutorialStep=>({id:`claim_qst00${index+1}` as FirstSessionTutorialId,questId,eyebrow:'OBJECTIVE COMPLETE',title:'Claim your story reward',body:'You have finished this objective. Claim its reward to continue the story.',hint:'Open the Asterfall Journal and claim the completed story quest.',actionLabel:'Open Asterfall Journal',destination:'Quests'})),
];
const IDS=new Set<string>(['scouting2_open',...STEPS.map(row=>row.id),'ironwood_hunt','core_loop_complete','food_primary','food_intro','gear_ready','food_setup','food_skipped']);
export function normalizeFirstSessionTutorialCompleted(value:unknown):FirstSessionTutorialId[]{
 return Array.isArray(value)?[...new Set(value.filter((id):id is FirstSessionTutorialId=>typeof id==='string'&&IDS.has(id)))]:[];
}
/** Equipped pieces including the starting weapon. Display guidance only. */
export function tutorialEquippedGearCount(state:Pick<FirstSessionTutorialHost,'character'>){
 return Object.values(state.character?.equipment??{}).filter(Boolean).length;
}
export function firstSessionTutorialStep(state:FirstSessionTutorialHost,completed:readonly string[]=[]):FirstSessionTutorialStep|undefined{
 if(!state.character)return undefined;
 const sequence=['QST_001','QST_002','QST_003','QST_004','QST_005'];
 const questId=sequence.find(id=>state.quests.find(row=>row.questId===id)?.status!=='claimed');
 if(!questId)return undefined; // No extra Account tour on top of the QST_005 feature unlocks.
 const quest=state.quests.find(row=>row.questId===questId);
 let id:FirstSessionTutorialId;
 if(questId==='QST_003'&&quest?.status==='active'&&tutorialCompanionScoutingEnabled(state))return completed.includes('scouting2_open')?undefined:STARTER_SCOUT_STEP;
 // Between the gathering objective and the Ironwood trail the story quest is level-locked.
 // Guide the first crafted armor piece first, then the remaining levels.
 if(quest?.status==='locked'&&questId==='QST_003'){
  id=tutorialEquippedGearCount(state)<2?'first_gear':'ironwood_prepare';
  return completed.includes(id)?undefined:STEPS.find(row=>row.id===id);
 }
 if(!quest||quest.status==='locked')return undefined;
 if(quest.status==='complete')id=`claim_qst00${sequence.indexOf(questId)+1}` as FirstSessionTutorialId;
 else if(questId==='QST_001')id=state.activity?.kind==='combat'&&state.activity.targetId==='MOSS_RAT'?'first_hunt_collect':'first_hunt';
 else if(questId==='QST_002'){
  if(!completed.includes('food_intro')&&!state.character.equippedFoodId&&!(state.character.foodQueueIds&&state.character.foodQueueIds.length>0))id='food_intro';
  else id=state.activity&&['mining','woodcutting','fishing','herbalism'].includes(state.activity.kind)?'first_skill_collect':'first_skill';
 }
 else if(questId==='QST_003'){
  if(state.character.level<IRONWOOD_GATE_LEVEL)id='ironwood_prepare';
  else if((state.currentRegionId??'GREENFIELDS')!=='IRONWOOD'){
   if(tutorialEquippedGearCount(state)<2&&!completed.includes('gear_ready'))id='gear_ready';
   else id='ironwood_travel';
  }else id=state.activity?.kind==='exploration'&&state.activity.targetId==='SCOUT_IRONWOOD'?'ironwood_scout_collect':'ironwood_scout';
 }
 else id=questId==='QST_004'?'gear_check':'level_ten';
 return completed.includes(id)?undefined:STEPS.find(row=>row.id===id);
}
/** Display only collected quest progress. Never infer completion from an activity preview. */
export function tutorialObjectiveProgress(state:FirstSessionTutorialHost,step:FirstSessionTutorialStep,required:number){
 if(!Number.isFinite(required)||required<=0)return undefined;
 const quest=state.quests.find(row=>row.questId===step.questId);
 if(!quest||quest.status==='locked')return undefined;
 const raw=quest.status==='complete'||quest.status==='claimed'?required:quest.progress;
 const current=Math.max(0,Math.min(required,Number.isFinite(raw)?raw:0));
 return {current,target:required};
}
/** First-hunt counter shown while the hunt runs: collected progress plus defeats waiting to be collected.
 * Display only; the quest itself still advances only when rewards are collected. */
export function firstHuntObjectiveCount(state:Pick<FirstSessionTutorialHost,'quests'|'activity'>,required:number,waiting=0){
 const quest=state.quests.find(row=>row.questId==='QST_001');
 if(!quest||quest.status!=='active'||!Number.isFinite(required)||required<=0)return undefined;
 const hunting=state.activity?.kind==='combat'&&state.activity.targetId==='MOSS_RAT';
 const collected=Math.max(0,Math.min(required,Number.isFinite(quest.progress)?quest.progress:0));
 const ready=hunting&&Number.isFinite(waiting)?Math.max(0,Math.floor(waiting)):0;
 return {current:Math.min(required,collected+ready),collected,target:required};
}
/** True when the food tutorial should auto-open on the combat screen (before the first hunt). */
export function shouldAutoOpenFoodTutorial(state:FirstSessionTutorialHost,completed:readonly string[]):boolean{
 if(!state.character?.starterFoodTutorial)return false;
 if(completed.includes('food_setup')||completed.includes('food_skipped'))return false;
 if(state.activity)return false;
 const first=state.quests.find(row=>row.questId==='QST_001');
 if(first?.status!=='active'||first.progress!==0)return false;
 return ['TRAVEL_RATION','COOKED_MEADOW_PERCH'].every(id=>state.inventory?.stacks.some(stack=>stack.itemId===id&&stack.quantity>0));
}
export function replayFirstSessionTutorialStep(state:FirstSessionTutorialHost,completed:readonly string[]){
 return firstSessionTutorialStep(state,completed.filter(id=>id==='food_setup'||id==='food_primary'||id==='food_intro'));
}
export function firstSessionTutorialSteps(){return STEPS;}

/** Cutover entry only. Once on Exploration, authoritative reports drive the
 * contextual guide; opening or dismissing it never completes QST_003. */
export function firstSessionTutorialForScoutingCutover(state:FirstSessionTutorialHost,completed:readonly string[],enabled:boolean,replay=false):FirstSessionTutorialStep|undefined{
 const prior=replay?replayFirstSessionTutorialStep(state,completed):firstSessionTutorialStep(state,completed);
 if(!enabled||!state.character||!['QST_001','QST_002'].every(id=>state.quests.some(q=>q.questId===id&&q.status==='claimed'))||!state.quests.some(q=>q.questId==='QST_003'&&q.status==='active'))return prior;
 if(!replay&&completed.includes('scouting2_open'))return undefined;
 return STARTER_SCOUT_STEP;
}
