import {NOVICE_RECIPES,noviceRecipeId} from '../content/novice-sets';
import {QUESTS} from '../content/quests';
import {itemDef} from '../content/items';
import {EQUIPMENT_CRAFT_SKILL_BY_CLASS} from '../content/equipment-recipes-v33';
import type {ClassId} from './types';
import {tutorialEquippedGearCount,type FirstSessionTutorialHost,type FirstSessionTutorialStep} from './first-session-tutorial';
/** Icon rows shown instead of paragraphs. Display only: rows never grant or complete anything. */
export type TutorialVisualIcon={kind:'skill';id:string}|{kind:'item';id:string}|{kind:'gold'}|{kind:'nav';id:'world'|'skills'|'inventory'|'quests'|'home'};
export interface TutorialVisualRow{
 id:string;icon:TutorialVisualIcon;label:string;detail?:string;
 /** Owned / required amount for material rows. */
 have?:number;need?:number;done?:boolean;
 /** Reward rows: amount granted on claim. `itemId` rows are labelled with the item's own name. */
 reward?:number;itemId?:string;
 /** Tapping the row opens this skill directly. */
 openSkill?:string;
}
export interface TutorialVisual{caption?:string;rows:TutorialVisualRow[]}
/** Crafting draws from the bag and the bank, so the checklist counts both. */
function ownedQuantity(state:FirstSessionTutorialHost,itemId:string){return [...(state.inventory?.stacks??[]),...(state.bank?.stacks??[])].filter(row=>row.itemId===itemId).reduce((sum,row)=>sum+row.quantity,0);}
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

