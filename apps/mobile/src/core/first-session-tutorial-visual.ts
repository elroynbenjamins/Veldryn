import {EQ2_GEAR_ITEMS,EQ2_GEAR_RECIPES} from '../content/equipment-v2-items';
import {RECIPES,GATHERING} from '../content/skills';
import {QUESTS} from '../content/quests';
import {itemDef} from '../content/items';
import {EQUIPMENT_CRAFT_SKILL_BY_CLASS} from '../content/equipment-recipes-v33';
import type {ClassId} from './types';
import {IRONWOOD_GATE_LEVEL,TUTORIAL_MILESTONE_LEVEL,tutorialEquippedGearCount,type FirstSessionTutorialHost,type FirstSessionTutorialStep} from './first-session-tutorial';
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
 /** Required inputs for the outstanding refining batches, shown even while blocked. */
 inputs?:readonly {itemId:string;quantity:number;name:string}[];
}
export interface TutorialVisual{caption?:string;rows:TutorialVisualRow[]}
/** Crafting draws from the bag and the bank, so the checklist counts both. */
function ownedQuantity(state:FirstSessionTutorialHost,itemId:string){return [...(state.inventory?.stacks??[]),...(state.bank?.stacks??[])].filter(row=>row.itemId===itemId).reduce((sum,row)=>sum+row.quantity,0);}
/** Parts every Tier 1 Workshop piece is made of, and how a new character gets each one. */
const STARTER_PARTS:Record<string,string>={COPPER_INGOT:'Craft Copper Ingots',EQ2_GREENWOOD_PLANK:'Craft Greenwood Planks',EQ2_STARTER_SOFT_LEATHER:'Craft Soft Leather',EQ2_MOSS_CLOTH:'Craft Moss Cloth'};
const RAW_ROWS:Record<string,{icon:TutorialVisualIcon;label:string;detail:string;openSkill:string}>={
 COPPER_ORE:{icon:{kind:'item',id:'COPPER_ORE'},label:'Gather Copper Ore',detail:'Mining · Greenfields',openSkill:'mining'},
 GREENWOOD_LOG:{icon:{kind:'item',id:'GREENWOOD_LOG'},label:'Gather Greenwood Logs',detail:'Woodcutting · Greenfields',openSkill:'woodcutting'},
 MOSS_FIBER:{icon:{kind:'item',id:'MOSS_FIBER'},label:'Collect Moss Fiber',detail:'Combat · Defeat Moss Rats and collect rewards',openSkill:'combat'},
 EQ2_MOSS_RAT_PELT:{icon:{kind:'item',id:'EQ2_MOSS_RAT_PELT'},label:'Collect Moss Rat Pelts',detail:'Combat · Defeat Moss Rats and collect rewards',openSkill:'combat'},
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
 // Aggregate raw needs across all missing processing batches before deciding which
 // parts can be crafted. This avoids hiding a second shortage or counting wood twice.
 const rawNeeds=new Map<string,number>(),parts:TutorialVisualRow[]=[];
 let goldNeed=recipe.gold;
 for(const input of recipe.inputs){
  const have=ownedQuantity(state,input.itemId),label=STARTER_PARTS[input.itemId],icon:TutorialVisualIcon={kind:'item',id:input.itemId};
  if(have>=input.quantity){parts.push({id:input.itemId,icon,label,detail:'Already owned',have:input.quantity,need:input.quantity,done:true});continue;}
  const process=RECIPES.find(row=>row.output.itemId===input.itemId&&row.repeatableTraining);
  if(!process){parts.push({id:input.itemId,icon,label,have,need:input.quantity,done:false});continue;}
  const batches=Math.ceil((input.quantity-have)/process.output.quantity);
  if(state.activity?.kind==='processing'&&state.activity.targetId===process.id){
   parts.push({id:input.itemId,icon,label:'Collect refined materials',detail:process.name,have,need:input.quantity,done:false,openSkill:'home'});continue;
  }
  goldNeed+=batches*process.gold;
  for(const raw of process.inputs)rawNeeds.set(raw.itemId,(rawNeeds.get(raw.itemId)??0)+raw.quantity*batches);
  parts.push({id:input.itemId,icon,label,detail:process.skillId==='smithing'?'Smithing · Refine materials':process.skillId==='tailoring'?'Tailoring · Refine materials':'Crafting · Refine materials',have,need:input.quantity,done:false,inputs:process.inputs.map(raw=>({itemId:raw.itemId,name:itemDef(raw.itemId).name,quantity:raw.quantity*batches})),openSkill:process.skillId,openRecipeId:process.id});
 }
 const rawRows:TutorialVisualRow[]=[];
 for(const [id,need] of rawNeeds){
  const have=ownedQuantity(state,id),source=RAW_ROWS[id];
  if(source)rawRows.push({id,...source,have:Math.min(have,need),need,done:have>=need,openSkill:have<need?source.openSkill:undefined});
  else {
   const gathering=GATHERING.find(row=>row.itemId===id);
   rawRows.push({id,icon:{kind:'item',id},label:'Collect '+itemDef(id).name,detail:gathering?'Gather and collect rewards':'Check material sources',have:Math.min(have,need),need,done:have>=need,openSkill:have<need?gathering?.skillId:undefined});
  }
 }
 // Keep the entire relevant production chain visible, but do not send players
 // into processing before all shared raw ingredients are available.
 const blocked=new Set(rawRows.filter(row=>!row.done).map(row=>row.id));
 const rows=[...rawRows,...parts.map(part=>{
  if(part.done||!part.openRecipeId)return part;
  const process=RECIPES.find(row=>row.id===part.openRecipeId);
  return process?.inputs.some(raw=>blocked.has(raw.itemId))
   ?{...part,openSkill:undefined,openRecipeId:undefined}:part;
 })];
 const gold=Math.max(0,Math.floor(state.character?.gold??0));
 return {craftSkill:recipe.skillId,recipeId:recipe.id,itemId:recipe.output.itemId,rows,gold:{have:Math.min(gold,goldNeed),need:goldNeed}};
}
/** Only an owned, wearable piece for an empty slot can advance this objective. */
export function hasAdditionalWearableGear(state:FirstSessionTutorialHost){
 const character=state.character;
 if(!character)return false;
 return [...(state.inventory?.stacks??[]),...(state.bank?.stacks??[]),...(character.equipmentPouch?.stacks??[])].some(stack=>{
  if(stack.quantity<=0)return false;
  try{
   const item=itemDef(stack.itemId);
   return item.type==='gear'&&!!item.slot&&!character.equipment?.[item.slot]
    &&(item.requiredLevel??1)<=character.level&&(!item.classRestriction||item.classRestriction===character.classId)
    &&(!item.classRestrictions||item.classRestrictions.some(id=>id===character.classId));
  }catch{return false;}
 });
}
/** Next actionable requirement; shared by the popup and Journal. */
export function tutorialNextArmorRow(rows:readonly TutorialVisualRow[]){
 const incomplete=rows.filter(row=>!row.done&&row.openSkill);
 return incomplete.find(row=>row.openSkill==='home')
  ??incomplete.find(row=>row.id!=='gold'&&row.id!=='craft'&&row.id!=='equip'&&!row.openRecipeId)
  ??incomplete.find(row=>row.id==='gold')
  ??incomplete[0];
}
export function tutorialArmorChecklist(state:FirstSessionTutorialHost):TutorialVisualRow[]|undefined{
 const have=Math.min(2,tutorialEquippedGearCount(state));
 const equip:TutorialVisualRow={id:'equip',icon:{kind:'nav',id:'inventory'},label:'Equip 2 gear pieces',detail:'Your starting weapon counts as one',have,need:2,done:have>=2};
 if(have>=2)return [equip];
 if(hasAdditionalWearableGear(state))return [{...equip,openSkill:'inventory',detail:'Equip an owned piece; withdraw it from Bank first if needed'}];
 const plan=tutorialFirstArmorPlan(state);if(!plan)return [{...equip,openSkill:'inventory'}];
 const pending=state.character?.id&&state.account?.equipmentCraftingQueue?.some(job=>job.ownerCharacterId===state.character?.id&&job.recipeId===plan.recipeId);
 if(pending)return [{id:'craft',icon:{kind:'skill',id:plan.craftSkill},label:'Collect your crafted armor',detail:'Open the Workshop and claim the finished item',openSkill:plan.craftSkill,openRecipeId:plan.recipeId},equip];
 const goldReady=plan.gold.have>=plan.gold.need,partsReady=plan.rows.every(row=>row.done);
 const gold:TutorialVisualRow={id:'gold',icon:{kind:'gold'},label:'Own Gold',detail:goldReady?'Pays for refining and crafting':'Hunt and collect rewards to earn Gold',have:plan.gold.have,need:plan.gold.need,done:goldReady,openSkill:goldReady?undefined:'combat'};
 const craft:TutorialVisualRow={id:'craft',icon:{kind:'skill',id:plan.craftSkill},label:'Craft your armor',detail:itemDef(plan.itemId).name+' · Claim when finished',done:false,openSkill:partsReady&&goldReady?plan.craftSkill:undefined,openRecipeId:partsReady&&goldReady?plan.recipeId:undefined};
 return [...plan.rows,gold,craft,equip];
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
   {id:'open',icon:nav('world'),label:'Open Combat',detail:'Find Moss Rats in Greenfields'},
   {id:'tap',icon:{kind:'monster',id:'MOSS_RAT'},label:'Hunt Moss Rats',detail:'Tap the enemy card to start combat'},
   {id:'food',icon:item('TRAVEL_RATION'),label:'Equip food for automatic healing',detail:'Food is consumed when your health falls below the selected threshold'}]};
  case 'first_hunt_collect':return {rows:[
   {id:'run',icon:{kind:'monster',id:'MOSS_RAT'},label:'The hunt runs on its own'},
   {id:'collect',icon:nav('home'),label:'Collect your rewards',detail:'Collected rewards update quest progress and inventory'}]};
  case 'first_skill':return {caption:'Pick one, then tap a resource to start',rows:[
   {id:'mining',icon:skill('mining'),label:'Gather Copper Ore',detail:'Mining · Collect ore for Smithing',openSkill:'mining'},
   {id:'woodcutting',icon:skill('woodcutting'),label:'Gather Greenwood Logs',detail:'Woodcutting · Collect wood for crafting',openSkill:'woodcutting'},
   {id:'fishing',icon:skill('fishing'),label:'Catch Meadow Perch',detail:'Fishing · Collect fish for Cooking',openSkill:'fishing'}]};
  case 'first_skill_collect':return {rows:[
   {id:'run',icon:skill(state.activity?.kind&&['mining','woodcutting','fishing','herbalism'].includes(state.activity.kind)?state.activity.kind:'mining'),label:'Gathering runs on its own'},
   {id:'collect',icon:nav('home'),label:'Collect your rewards'}]};
  case 'first_gear':
  case 'gear_check':{
   const rows=tutorialArmorChecklist(state);
   return rows?{rows}:undefined;
  }
  case 'food_intro':return {rows:[
   {id:'equip',icon:item('TRAVEL_RATION'),label:'Equip Travel Ration or cooked food'},
   {id:'auto',icon:item('COOKED_MEADOW_PERCH'),label:'Auto-healing keeps you topped up'}]};
  case 'gear_ready':{
   const have=Math.min(2,tutorialEquippedGearCount(state));
   return {rows:[{id:'equip',icon:nav('inventory'),label:'Equip at least 2 gear pieces',detail:'Weapon + armor for Ironwood',have,need:2,done:have>=2}]};
  }
  case 'ironwood_travel':return {rows:[{id:'travel',icon:nav('world'),label:'Travel to Ironwood Forest'}]};
  case 'ironwood_scout':return {rows:[
   {id:'open',icon:skill('exploration'),label:'Open Exploration'},
   {id:'start',icon:skill('exploration'),label:'Start Trace Ironwood paths',detail:'Discover the Ironwood Wolf encounter'}]};
  case 'ironwood_scout_collect':return {rows:[{id:'collect',icon:skill('exploration'),label:'Collect the finished route',detail:'Claim the report to register the discovery'}]};
  case 'ironwood_prepare':{
   // The Ironwood trail is gated on character level, so show that progress rather than
   // leaving the longest stretch of the first session without a visible target.
   const level=Math.max(1,state.character?.level??1);
   return {caption:'The trail opens at character level '+IRONWOOD_GATE_LEVEL,rows:[
    {id:'level',icon:skill('combat'),label:'Raise your character level',detail:'Collect combat rewards on Home',have:Math.min(level,IRONWOOD_GATE_LEVEL),need:IRONWOOD_GATE_LEVEL,done:level>=IRONWOOD_GATE_LEVEL,openSkill:level>=IRONWOOD_GATE_LEVEL?undefined:'combat'},
    {id:'food',icon:skill('cooking'),label:'Cook food for the longer hunts',detail:'Gather fish, then cook it to keep auto-healing stocked',openSkill:'cooking'}]};
  }
  case 'level_ten':{
   const level=Math.max(1,state.character?.level??1);
   return {rows:[{id:'hunt',icon:skill('combat'),label:'Hunt to level up',detail:'Collect combat XP to raise character level',have:Math.min(level,TUTORIAL_MILESTONE_LEVEL),need:TUTORIAL_MILESTONE_LEVEL,done:level>=TUTORIAL_MILESTONE_LEVEL,openSkill:level>=TUTORIAL_MILESTONE_LEVEL?undefined:'combat'}]};
  }
  default:return undefined;
 }
}

