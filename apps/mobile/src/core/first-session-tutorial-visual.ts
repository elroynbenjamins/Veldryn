import {EQ2_GEAR_ITEMS,EQ2_GEAR_RECIPES} from '../content/equipment-v2-items';
import {RECIPES} from '../content/skills';
import {QUESTS} from '../content/quests';
import {itemDef} from '../content/items';
import {EQUIPMENT_CRAFT_SKILL_BY_CLASS} from '../content/equipment-recipes-v33';
import type {ClassId} from './types';
import {tutorialEquippedGearCount,type FirstSessionTutorialHost,type FirstSessionTutorialStep} from './first-session-tutorial';
/** Icon rows shown instead of paragraphs. Display only: rows never grant or complete anything. */
export type TutorialVisualIcon={kind:'skill';id:string}|{kind:'item';id:string}|{kind:'monster';id:string}|{kind:'gold'}|{kind:'nav';id:'world'|'skills'|'inventory'|'quests'|'home'};
export interface TutorialVisualRow{
 id:string;icon:TutorialVisualIcon;label:string;detail?:string;
 /** Owned / required amount for material rows. */
 have?:number;need?:number;done?:boolean;
 /** Reward rows: amount granted on claim. `itemId` rows are labelled with the item's own name. */
 reward?:number;itemId?:string;
 /** Tapping the row opens this skill directly; `combat` opens the Moss Rat hunt. */
 openSkill?:string;
 /** With a crafting skill: the recipe to open there. */
 openRecipeId?:string;
}
export interface TutorialVisual{caption?:string;rows:TutorialVisualRow[]}
/** Crafting draws from the bag and the bank, so the checklist counts both. */
function ownedQuantity(state:FirstSessionTutorialHost,itemId:string){return [...(state.inventory?.stacks??[]),...(state.bank?.stacks??[])].filter(row=>row.itemId===itemId).reduce((sum,row)=>sum+row.quantity,0);}
/** Parts every Tier 1 Workshop piece is made of, and how a new character gets each one. */
const STARTER_PARTS:Record<string,string>={COPPER_INGOT:'Smelt Copper Ingots',EQ2_GREENWOOD_PLANK:'Saw Greenwood Planks',EQ2_STARTER_SOFT_LEATHER:'Tan Soft Leather',EQ2_MOSS_CLOTH:'Weave Moss Cloth'};
const RAW_ROWS:Record<string,{icon:TutorialVisualIcon;label:string;openSkill:string}>={
 COPPER_ORE:{icon:{kind:'skill',id:'mining'},label:'Gather Copper Ore',openSkill:'mining'},
 GREENWOOD_LOG:{icon:{kind:'item',id:'GREENWOOD_LOG'},label:'Gather Greenwood Logs',openSkill:'woodcutting'},
 MOSS_FIBER:{icon:{kind:'monster',id:'MOSS_RAT'},label:'Gather Moss Fiber',openSkill:'herbalism'},
 EQ2_MOSS_RAT_PELT:{icon:{kind:'monster',id:'MOSS_RAT'},label:'Hunt Moss Rats for pelts',openSkill:'combat'},
};
const STARTER_SLOTS=['gloves','boots','helmet','cape','legs','chest'];
/** The cheapest Tier 1 Workshop armor piece the class's own craft skill makes from starter parts only. */
export function tutorialFirstArmorRecipe(classId:ClassId){
 const craftSkill=EQUIPMENT_CRAFT_SKILL_BY_CLASS[classId];
 const weight=(recipe:typeof EQ2_GEAR_RECIPES[number])=>recipe.inputs.reduce((sum,input)=>sum+input.quantity,0);
 return EQ2_GEAR_RECIPES.filter(recipe=>{
  const item=EQ2_GEAR_ITEMS.find(row=>row.id===recipe.output.itemId);
  return !!item&&item.equipmentTier===1&&recipe.skillId===craftSkill&&!recipe.requiredKnowledgeId&&(!recipe.classId||recipe.classId===classId)
   &&recipe.level===1&&(recipe.characterLevel??1)===1&&(!item.classRestrictions||item.classRestrictions.includes(classId))
   &&STARTER_SLOTS.includes(item.slot)&&recipe.inputs.every(input=>input.itemId in STARTER_PARTS);
 }).sort((a,b)=>a.gold-b.gold||weight(a)-weight(b)||a.id.localeCompare(b.id))[0];
}
/** The first armor piece, the parts it needs, and the next thing to do for each part. Display only. */
export function tutorialFirstArmorPlan(state:FirstSessionTutorialHost){
 const classId=state.character?.classId as ClassId|undefined;
 const recipe=classId?tutorialFirstArmorRecipe(classId):undefined;
 if(!classId||!recipe)return undefined;
 const reserved=new Map<string,number>();
 let goldNeed=recipe.gold;
 const rows=recipe.inputs.map((input):TutorialVisualRow=>{
  const have=ownedQuantity(state,input.itemId),label=STARTER_PARTS[input.itemId],icon:TutorialVisualIcon={kind:'item',id:input.itemId};
  if(have>=input.quantity)return {id:input.itemId,icon,label,have:input.quantity,need:input.quantity,done:true};
  const process=RECIPES.find(row=>row.output.itemId===input.itemId&&row.repeatableTraining);
  if(!process)return {id:input.itemId,icon,label,have,need:input.quantity,done:false};
  const batches=Math.ceil((input.quantity-have)/process.output.quantity);
  goldNeed+=batches*process.gold;
  let short:TutorialVisualRow|undefined;
  for(const raw of process.inputs){
   const need=raw.quantity*batches,free=Math.max(0,ownedQuantity(state,raw.itemId)-(reserved.get(raw.itemId)??0));
   reserved.set(raw.itemId,(reserved.get(raw.itemId)??0)+Math.min(free,need));
   const source=RAW_ROWS[raw.itemId];
   if(free<need&&!short&&source)short={id:raw.itemId,...source,have:free,need,done:false};
  }
  return short??{id:input.itemId,icon,label,have,need:input.quantity,done:false,openSkill:process.skillId,openRecipeId:process.id};
 });
 // A resource can be required by more than one starter part. Show it once and add the quantities.
 const grouped=new Map<string,TutorialVisualRow>();
 for(const row of rows){
  const prior=grouped.get(row.id);
  if(!prior){grouped.set(row.id,{...row});continue;}
  const have=(prior.have??0)+(row.have??0),need=(prior.need??0)+(row.need??0);
  grouped.set(row.id,{...prior,have,need,done:have>=need,openSkill:prior.openSkill??row.openSkill,openRecipeId:prior.openRecipeId??row.openRecipeId});
 }
 const gold=Math.max(0,Math.floor(state.character?.gold??0));
 return {craftSkill:recipe.skillId,recipeId:recipe.id,itemId:recipe.output.itemId,rows:[...grouped.values()],gold:{have:Math.min(gold,goldNeed),need:goldNeed}};
}
export function tutorialVisual(state:FirstSessionTutorialHost,step:FirstSessionTutorialStep):TutorialVisual|undefined{
 const skill=(id:string):TutorialVisualIcon=>({kind:'skill',id}),nav=(id:'world'|'skills'|'inventory'|'quests'|'home'):TutorialVisualIcon=>({kind:'nav',id}),item=(id:string):TutorialVisualIcon=>({kind:'item',id});
 if(step.id.startsWith('claim_qst')){
  // The reward is shown and claimed right here; no trip to the Journal.
  const quest=QUESTS.find(row=>row.id===step.questId),rows:TutorialVisualRow[]=[];
  if(quest?.rewardGold)rows.push({id:'gold',icon:{kind:'gold'},label:'Gold',reward:quest.rewardGold});
  if(quest?.rewardItemId&&quest.rewardItemQty)rows.push({id:'item',icon:item(quest.rewardItemId),label:itemDef(quest.rewardItemId).name,itemId:quest.rewardItemId,reward:quest.rewardItemQty});
  return rows.length?{caption:'Your reward',rows}:{rows:[{id:'journal',icon:nav('quests'),label:'Open the Journal',detail:'Claim your reward'}]};
 }
 switch(step.id){
  case 'first_hunt':return {rows:[
   {id:'open',icon:nav('world'),label:'Open Combat'},
   {id:'tap',icon:{kind:'monster',id:'MOSS_RAT'},label:'Tap the Moss Rat',detail:'Tapping an enemy starts the hunt'},
   {id:'food',icon:item('TRAVEL_RATION'),label:'Food heals you automatically'}]};
  case 'first_hunt_collect':return {rows:[
   {id:'run',icon:{kind:'monster',id:'MOSS_RAT'},label:'The hunt runs on its own'},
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
   return {rows:[...plan.rows,{id:'gold',icon:{kind:'gold'},label:'Gold',have:plan.gold.have,need:plan.gold.need,done:plan.gold.have>=plan.gold.need},{id:'craft',icon:skill(plan.craftSkill),label:'Craft your armor',done:false,openSkill:plan.craftSkill,openRecipeId:plan.recipeId}]};
  }
  case 'ironwood_travel':return {rows:[{id:'travel',icon:nav('world'),label:'Travel to Ironwood Forest'}]};
  case 'ironwood_scout':return {rows:[
   {id:'open',icon:skill('exploration'),label:'Open Exploration'},
   {id:'start',icon:skill('exploration'),label:'Start Trace Ironwood paths'}]};
  case 'ironwood_scout_collect':return {rows:[{id:'collect',icon:skill('exploration'),label:'Collect the finished route'}]};
  case 'gear_check':{
   const have=Math.min(2,tutorialEquippedGearCount(state)),plan=tutorialFirstArmorPlan(state);
   const equip:TutorialVisualRow={id:'equip',icon:nav('inventory'),label:'Equip 2 gear pieces',detail:'Your weapon counts as one',have,need:2,done:have>=2};
   // If the recommended piece is already owned, return to Inventory instead of crafting another.
   if(have>=2||!plan||ownedQuantity(state,plan.itemId)>0)return {rows:[equip]};
   return {rows:[equip,...plan.rows,{id:'gold',icon:{kind:'gold'},label:'Gold',have:plan.gold.have,need:plan.gold.need,done:plan.gold.have>=plan.gold.need},{id:'craft',icon:skill(plan.craftSkill),label:'Craft your armor',openSkill:plan.craftSkill,openRecipeId:plan.recipeId}]};
  }
  case 'level_ten':return {rows:[{id:'hunt',icon:skill('combat'),label:'Hunt to level up'}]};
  default:return undefined;
 }
}

