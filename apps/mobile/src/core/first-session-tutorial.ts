import {NOVICE_RECIPES,noviceRecipeId} from '../content/novice-sets';
import {EQUIPMENT_CRAFT_SKILL_BY_CLASS} from '../content/equipment-recipes-v33';
import type {ClassId} from './types';
/** Minimal read-only projection: navigation guidance never grants progress or completes quests. */
export interface FirstSessionTutorialHost{
 character:{level:number;classId?:string;equipment?:Readonly<Record<string,unknown>>;starterFoodTutorial?:boolean;equippedFoodId?:string;foodQueueIds?:readonly string[]}|null;
 skills?:readonly {skillId:string;level:number;xp:number}[];
 inventory?:{stacks:readonly {itemId:string;quantity:number}[]};
 quests:readonly {questId:string;status:'locked'|'active'|'complete'|'claimed';progress:number}[];
 activity?:{kind:string;targetId:string}|null;
 currentRegionId?:string;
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
export type FirstSessionTutorialId='scouting2_open'|'food_setup'|'food_primary'|'first_hunt'|'first_hunt_collect'|'first_skill'|'first_skill_collect'|'first_gear'|'ironwood_hunt'|'ironwood_prepare'|'ironwood_travel'|'ironwood_scout'|'ironwood_scout_collect'|'gear_check'|'level_ten'|'core_loop_complete'|'claim_qst001'|'claim_qst002'|'claim_qst003'|'claim_qst004'|'claim_qst005';
export type FirstSessionTutorialDestination='World'|'Combat'|'Skills'|'Inventory'|'More'|'Home'|'Quests';
export interface FirstSessionTutorialStep{
 id:FirstSessionTutorialId;questId:string;eyebrow:string;title:string;body:string;hint:string;actionLabel:string;
 destination:FirstSessionTutorialDestination;
 // Do not highlight Account when the real target is Home or the Quests shortcut.
 highlightPrimary?:'World'|'Skills'|'Inventory'|'More';
 /** Optional in-screen beacon id activated while this step is visible. */
 highlightBeacon?:string;
}
const STEPS:readonly FirstSessionTutorialStep[]=[
 {id:'first_hunt',questId:'QST_001',eyebrow:'FIRST HUNT',title:'Make the road safer',body:'Start with 5 Moss Rats. Your character handles the fight once you start the hunt. Set up your food rotation along the way — it keeps you healed automatically.',hint:'Open Combat and tap the Moss Rat card in Greenfields. Tapping an enemy card starts the hunt. The food setup opens automatically before your first fight.',actionLabel:'Show Combat',destination:'Combat'},
 {id:'first_hunt_collect',questId:'QST_001',eyebrow:'YOUR HUNT IS RUNNING',title:'Collect your progress',body:'Hunt rewards update your XP, items and quest progress when collected.',hint:'Use Collect on the activity screen when rewards are available. Keep hunting until all 5 rats are counted.',actionLabel:'Show activity',destination:'Home'},
 {id:'first_skill',questId:'QST_002',eyebrow:'ONE GATHERING SKILL',title:'Learn from the land',body:'Complete 3 gathering actions in any gathering skill.',hint:'Open Skills and tap a resource marked TAP TO GATHER. Tapping the card starts it. Collect its rewards to gain skill XP.',actionLabel:'Show Skills',destination:'Skills',highlightPrimary:'Skills'},
 {id:'first_skill_collect',questId:'QST_002',eyebrow:'GATHERING IS RUNNING',title:'Turn rewards into skill XP',body:'The activity can continue while you explore other screens.',hint:'Collect gathering rewards on the activity screen to update your skill level.',actionLabel:'Show activity',destination:'Home'},
 {id:'first_gear',questId:'QST_003',eyebrow:'YOUR FIRST GEAR',title:'Craft your first armor',body:'You only carry a starting weapon. Craft your class armor from Greenfields materials before the Ironwood trail.',hint:'Gather Copper Ore and Greenwood Logs in Skills, collect Moss Fiber from Moss Rats, then craft and equip the armor in the Novice Workshop.',actionLabel:'Open Novice Workshop',destination:'Skills',highlightPrimary:'Skills'},
 {id:'ironwood_prepare',questId:'QST_003',eyebrow:'PREPARE FOR THE TRAIL',title:'Prepare for Ironwood',body:'Prepare food for longer hunts. Combat rewards raise your character level.',hint:'Open Skills to gather logs and fish, then use Cooking. Combat rewards raise your character level for the Ironwood trail.',actionLabel:'Open Skills',destination:'Skills',highlightPrimary:'Skills'},
 {id:'ironwood_travel',questId:'QST_003',eyebrow:'FIND THE TRAIL',title:'Travel to Ironwood Forest',body:'The wolf trail begins beyond Greenfields. Travel to Ironwood Forest before you can scout the route that reveals the pack.',hint:'Open World, choose Ironwood Forest, and travel there. The route opens at character level 7.',actionLabel:'Open World',destination:'World',highlightPrimary:'World',highlightBeacon:'world-travel'},
 {id:'ironwood_scout',questId:'QST_003',eyebrow:'FIND THE TRAIL',title:'Scout before you hunt',body:'You have reached Ironwood Forest, but the Ironwood Wolf encounter has not been discovered yet. Trace the forest paths to reveal it.',hint:'Open Skills → Exploration, then start Trace Ironwood paths.',actionLabel:'Show Exploration',destination:'Skills',highlightPrimary:'Skills'},
 {id:'ironwood_scout_collect',questId:'QST_003',eyebrow:'TRAIL IN PROGRESS',title:'Finish the scouting route',body:'Trace Ironwood paths is revealing the encounter. Exploration progress is awarded when you collect the completed route.',hint:'Let the 96-second route finish, then collect it to discover Ironwood Wolves and complete this objective.',actionLabel:'Show activity',destination:'Home'},
 {id:'gear_check',questId:'QST_004',eyebrow:'EQUIPMENT',title:'Add to your starting kit',body:'Equip at least 2 gear pieces in total. Your starting weapon already counts as one.',hint:'Equip an owned piece from Inventory; withdraw it first if it is in Bank. Craft missing armor through Skills when needed.',actionLabel:'Show Inventory',destination:'Inventory',highlightPrimary:'Inventory'},
 {id:'level_ten',questId:'QST_005',eyebrow:'YOUR NEXT MILESTONE',title:'Reach character Level 10',body:'This objective uses your character level, not the total of your skill levels.',hint:'Continue safe hunts and collect combat rewards. Better equipment and food help you keep going.',actionLabel:'Show World',destination:'World',highlightPrimary:'World'},
 ...(['QST_001','QST_002','QST_003','QST_004','QST_005'] as const).map((questId,index):FirstSessionTutorialStep=>({id:`claim_qst00${index+1}` as FirstSessionTutorialId,questId,eyebrow:'OBJECTIVE COMPLETE',title:'Claim your story reward',body:'You have finished this objective. Claim its reward to continue the story.',hint:'Open the Asterfall Journal and claim the completed story quest.',actionLabel:'Open Asterfall Journal',destination:'Quests'})),
];
const IDS=new Set<string>(['scouting2_open',...STEPS.map(row=>row.id),'ironwood_hunt','core_loop_complete','food_primary']);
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
 // Between the gathering objective and the Ironwood trail the story quest is level-locked.
 // Guide the first crafted armor piece first, then the remaining levels.
 if(quest?.status==='locked'&&questId==='QST_003'){
  id=tutorialEquippedGearCount(state)<2?'first_gear':'ironwood_prepare';
  return completed.includes(id)?undefined:STEPS.find(row=>row.id===id);
 }
 if(!quest||quest.status==='locked')return undefined;
 if(quest.status==='complete')id=`claim_qst00${sequence.indexOf(questId)+1}` as FirstSessionTutorialId;
 else if(questId==='QST_001')id=state.activity?.kind==='combat'&&state.activity.targetId==='MOSS_RAT'?'first_hunt_collect':'first_hunt';
 else if(questId==='QST_002')id=state.activity&&['mining','woodcutting','fishing','herbalism'].includes(state.activity.kind)?'first_skill_collect':'first_skill';
 else if(questId==='QST_003'){if(state.character.level<7)id='ironwood_prepare';else id=(state.currentRegionId??'GREENFIELDS')!=='IRONWOOD'?'ironwood_travel':state.activity?.kind==='exploration'&&state.activity.targetId==='SCOUT_IRONWOOD'?'ironwood_scout_collect':'ironwood_scout';}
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
/** True when the food tutorial should auto-open on the combat screen (before the first hunt). */
export function shouldAutoOpenFoodTutorial(state:FirstSessionTutorialHost,completed:readonly string[]):boolean{
 if(!state.character?.starterFoodTutorial)return false;
 if(completed.includes('food_setup'))return false;
 if(state.activity)return false;
 return ['TRAVEL_RATION','COOKED_MEADOW_PERCH'].every(id=>state.inventory?.stacks.some(stack=>stack.itemId===id&&stack.quantity>0));
}
export function replayFirstSessionTutorialStep(state:FirstSessionTutorialHost,completed:readonly string[]){
 return firstSessionTutorialStep(state,completed.filter(id=>id==='food_setup'||id==='food_primary'));
}
export function firstSessionTutorialSteps(){return STEPS;}

/** Icon rows shown instead of paragraphs. Display only: rows never grant or complete anything. */
export type TutorialVisualIcon={kind:'skill';id:string}|{kind:'item';id:string}|{kind:'nav';id:'world'|'skills'|'inventory'|'quests'|'home'};
export interface TutorialVisualRow{
 id:string;icon:TutorialVisualIcon;label:string;detail?:string;
 /** Owned / required amount for material rows. */
 have?:number;need?:number;done?:boolean;
 /** Tapping the row opens this skill directly. */
 openSkill?:string;
}
export interface TutorialVisual{caption?:string;rows:TutorialVisualRow[]}
function ownedQuantity(state:FirstSessionTutorialHost,itemId:string){return state.inventory?.stacks.filter(row=>row.itemId===itemId).reduce((sum,row)=>sum+row.quantity,0)??0;}
/** The first armor piece of the character's class set and the skill that crafts it. */
export function tutorialFirstArmorPlan(state:FirstSessionTutorialHost){
 const classId=state.character?.classId as ClassId|undefined;
 const recipe=classId?NOVICE_RECIPES.find(row=>row.id===noviceRecipeId(classId,'chest')):undefined;
 if(!classId||!recipe)return undefined;
 return {craftSkill:EQUIPMENT_CRAFT_SKILL_BY_CLASS[classId],inputs:recipe.inputs.map(input=>({itemId:input.itemId,need:input.quantity,have:ownedQuantity(state,input.itemId)}))};
}
const MATERIAL_ROWS:Record<string,{icon:TutorialVisualIcon;label:string;openSkill?:string}>={
 COPPER_ORE:{icon:{kind:'skill',id:'mining'},label:'Gather Copper Ore',openSkill:'mining'},
 GREENWOOD_LOG:{icon:{kind:'skill',id:'woodcutting'},label:'Gather Greenwood Logs',openSkill:'woodcutting'},
 MOSS_FIBER:{icon:{kind:'skill',id:'combat'},label:'Hunt Moss Rats for Moss Fiber'},
};
export function tutorialVisual(state:FirstSessionTutorialHost,step:FirstSessionTutorialStep):TutorialVisual|undefined{
 const skill=(id:string):TutorialVisualIcon=>({kind:'skill',id}),nav=(id:'world'|'skills'|'inventory'|'quests'|'home'):TutorialVisualIcon=>({kind:'nav',id}),item=(id:string):TutorialVisualIcon=>({kind:'item',id});
 if(step.id.startsWith('claim_qst'))return {rows:[{id:'journal',icon:nav('quests'),label:'Open the Journal',detail:'Claim your reward'}]};
 switch(step.id){
  case 'first_hunt':return {rows:[
   {id:'open',icon:nav('world'),label:'Open Combat'},
   {id:'tap',icon:skill('combat'),label:'Tap the Moss Rat',detail:'Tapping an enemy starts the hunt'},
   {id:'food',icon:item('TRAVEL_RATION'),label:'Food heals you automatically'}]};
  case 'first_hunt_collect':return {rows:[
   {id:'run',icon:skill('combat'),label:'The hunt runs on its own'},
   {id:'collect',icon:nav('home'),label:'Collect your rewards'}]};
  case 'first_skill':return {caption:'Pick one, then tap a resource to start',rows:[
   {id:'mining',icon:skill('mining'),label:'Mine ore',openSkill:'mining'},
   {id:'woodcutting',icon:skill('woodcutting'),label:'Gather wood',openSkill:'woodcutting'},
   {id:'fishing',icon:skill('fishing'),label:'Catch fish',openSkill:'fishing'}]};
  case 'first_skill_collect':return {rows:[
   {id:'run',icon:skill(state.activity?.kind&&['mining','woodcutting','fishing','herbalism'].includes(state.activity.kind)?state.activity.kind:'mining'),label:'Gathering runs on its own'},
   {id:'collect',icon:nav('home'),label:'Collect your rewards'}]};
  case 'first_gear':{
   const plan=tutorialFirstArmorPlan(state);if(!plan)return undefined;
   const materials=plan.inputs.flatMap((input):TutorialVisualRow[]=>{const row=MATERIAL_ROWS[input.itemId];return row?[{id:input.itemId,...row,have:Math.min(input.have,input.need),need:input.need,done:input.have>=input.need}]:[];});
   return {rows:[...materials,{id:'craft',icon:skill(plan.craftSkill),label:'Craft your armor',done:false}]};
  }
  case 'ironwood_travel':return {rows:[{id:'travel',icon:nav('world'),label:'Travel to Ironwood Forest'}]};
  case 'ironwood_scout':return {rows:[
   {id:'open',icon:skill('exploration'),label:'Open Exploration'},
   {id:'start',icon:skill('exploration'),label:'Start Trace Ironwood paths'}]};
  case 'ironwood_scout_collect':return {rows:[{id:'collect',icon:skill('exploration'),label:'Collect the finished route'}]};
  case 'gear_check':{const have=Math.min(2,tutorialEquippedGearCount(state));return {rows:[{id:'equip',icon:nav('inventory'),label:'Equip 2 gear pieces',detail:'Your weapon counts as one',have,need:2,done:have>=2}]};}
  case 'level_ten':return {rows:[{id:'hunt',icon:skill('combat'),label:'Hunt to level up'}]};
  default:return undefined;
 }
}

/** Cutover entry only. Once on Exploration, authoritative reports drive the
 * contextual guide; opening or dismissing it never completes QST_003. */
export function firstSessionTutorialForScoutingCutover(state:FirstSessionTutorialHost,completed:readonly string[],enabled:boolean,replay=false):FirstSessionTutorialStep|undefined{
 const prior=replay?replayFirstSessionTutorialStep(state,completed):firstSessionTutorialStep(state,completed);
 if(!enabled||!state.character||!['QST_001','QST_002'].every(id=>state.quests.some(q=>q.questId===id&&q.status==='claimed'))||!state.quests.some(q=>q.questId==='QST_003'&&q.status==='active'))return prior;
 if(!replay&&completed.includes('scouting2_open'))return undefined;
 return {id:'scouting2_open',questId:'QST_003',eyebrow:'EXPLORATION',title:'Map the trail to Ironwood',body:'Send a free local guide from Exploration. Collect each route report and practice to unlock the Ironwood trail. No companion is required.',hint:'Open Exploration to see your next step. Scouting has its own timer; your character can continue other activities.',actionLabel:'Open Exploration',destination:'Skills',highlightPrimary:'Skills'};
}
