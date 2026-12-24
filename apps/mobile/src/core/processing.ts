import {captureSkillAffinity,affinityXpRemainderKey} from './class-skill-affinities';
import {professionActionPace} from './profession-action-pace';
import {recipeDef,type Recipe} from '../content/skills';
import {itemDef} from '../content/items';
import type {GameState,ItemStack,RewardBundle,SkillId} from './types';
import {characterPermanentMultipliers} from './permanent-boosts';
import {professionMasteryMultipliers} from './profession-mastery-v40';
import {totalXpAtLevel} from './progression';
import {assertAccountEnchantingOwnership,enchantingSkillView,nextEnchantingJobLevel,normalizeEnchantingJobLevel} from './account-enchanting-progress';
import {isWinterHearthLightRecipe,winterHearthLightRecipeAvailable,WINTER_HEARTH_2026_END_MS,winterHearthCraftWeekEndMs,winterHearthRemainingCraftBatches,winterHearthCompletedBatchAllowance,WINTER_HEARTH_LIGHTS_PER_BATCH} from './winter-hearth-2026';
import {mealBonusDef} from './meal-buffs';

// One processing start reserves the complete AFK run, capped by its normal AFK window.
export const MAX_PROCESSING_BATCHES=10_000;
export type ProcessingSkillId=Extract<SkillId,'smithing'|'cooking'|'tailoring'|'enchanting'>;
export interface ProcessingBatchState{
  version:1;
  recipeId:string;
  skillId:ProcessingSkillId;
  totalBatches:number;
  remainingBatches:number;
  inputsPerBatch:ItemStack[];
  goldPerBatch:number;
  outputPerBatch:ItemStack;
  /** New bonus meal reservations yield exactly one portion; old reservations retain their terms. */
  fixedMealOutput?:true;
  cycleSeconds:number;
  xpPerBatch:number;
  /** Shared Enchanting level frozen at this reservation; a merged account level
   * never applies retroactively to batches already reserved. */
  enchantingLevel?:number;
  seasonEndsAtMs?:number;
}

function storedQuantity(stacks:readonly ItemStack[],itemId:string){
  return stacks.filter(stack=>stack.itemId===itemId).reduce((total,stack)=>total+stack.quantity,0);
}
function take(stacks:readonly ItemStack[],itemId:string,quantity:number):ItemStack[]{
  let remaining=quantity;
  const next=stacks.map(stack=>{const amount=stack.itemId===itemId?Math.min(remaining,stack.quantity):0;remaining-=amount;return {...stack,quantity:stack.quantity-amount};}).filter(stack=>stack.quantity>0);
  if(remaining>0)throw new Error('Not enough ingredients.');
  return next;
}
export function processingRecipeDef(recipeId:string):Recipe|undefined{
  const recipe=recipeDef(recipeId);
  if(!recipe||!recipe.repeatableTraining||recipe.skillId==='alchemy'||recipe.noviceSetId)return undefined;
  const output=itemDef(recipe.output.itemId);
  return output.type==='material'||output.type==='food'?recipe:undefined;
}
export function isTimedProcessingRecipe(recipeId:string){return !!processingRecipeDef(recipeId);}

/** UI may opt into replacement readiness; the start primitive itself remains strict. */
export function processingAvailability(state:GameState,recipeId:string,batches=1,allowActivityReplacement=false,nowMs=Date.now()){
  const recipe=processingRecipeDef(recipeId),countValid=Number.isSafeInteger(batches)&&batches>=1&&batches<=MAX_PROCESSING_BATCHES,count=countValid?batches:1;
  const inputs=(recipe?.inputs??[]).map(input=>({...input,quantity:input.quantity*count,inventory:storedQuantity(state.inventory.stacks,input.itemId),bank:storedQuantity(state.bank.stacks,input.itemId)}));
  const gold=(recipe?.gold??0)*count,skill=recipe?(recipe.skillId==='enchanting'?enchantingSkillView(state):state.skills.find(entry=>entry.skillId===recipe.skillId)):undefined;
  const materialMax=recipe&&recipe.inputs.length?Math.min(...recipe.inputs.map(input=>Math.floor((storedQuantity(state.inventory.stacks,input.itemId)+storedQuantity(state.bank.stacks,input.itemId))/input.quantity))):MAX_PROCESSING_BATCHES;
  const goldMax=recipe?.gold?Math.floor((state.character?.gold??0)/recipe.gold):MAX_PROCESSING_BATCHES;
  const seasonal=isWinterHearthLightRecipe(recipeId),seasonalOpen=!seasonal||winterHearthLightRecipeAvailable(state,nowMs),weeklyBatches=seasonal?(seasonalOpen?winterHearthRemainingCraftBatches(state,nowMs):0):MAX_PROCESSING_BATCHES;
  const maxBatches=Math.max(0,Math.min(MAX_PROCESSING_BATCHES,materialMax,goldMax,weeklyBatches));
  const reason=!recipe?'This recipe is not a repeatable processing recipe.':!state.character?'Create a character first.':!countValid?`Choose 1–${MAX_PROCESSING_BATCHES.toLocaleString()} batches.`:
    !seasonalOpen?'Winter Hearth crafting is closed.':seasonal&&count>weeklyBatches?'Winter Hearth weekly crafting allowance reached.':state.activity&&!allowActivityReplacement?'Stop the current activity before starting processing.':recipe.classId&&recipe.classId!==state.character.classId?'This recipe belongs to another class.':
    state.character.level<(recipe.characterLevel??1)?`Requires character level ${recipe.characterLevel}.`:(skill?.level??0)<recipe.level?`Requires ${recipe.skillId} level ${recipe.level}.`:
    state.character.gold<gold?`Requires ${gold} Gold on this character.`:inputs.some(input=>input.inventory+input.bank<input.quantity)?'Missing ingredients. Inventory and Bank are available; overflow is not.':'Ready to reserve and process.';
  return {ready:!!recipe&&!!state.character&&countValid&&seasonalOpen&&count<=weeklyBatches&&(allowActivityReplacement||!state.activity)&&(!recipe.classId||recipe.classId===state.character.classId)&&state.character.level>=(recipe.characterLevel??1)&&(skill?.level??0)>=recipe.level&&state.character.gold>=gold&&inputs.every(input=>input.inventory+input.bank>=input.quantity),reason,inputs,gold,maxBatches,recipe,weeklyRemainingLights:seasonal?weeklyBatches*WINTER_HEARTH_LIGHTS_PER_BATCH:undefined};
}

/** Reserves every chosen batch up front. Outputs and skill XP arrive only as timed cycles complete. */
export function startProcessingBatch(state:GameState,recipeId:string,batches:number,nowMs:number):GameState{
  if(!Number.isFinite(nowMs)||nowMs<0)throw new Error('Invalid processing time.');
  if(isWinterHearthLightRecipe(recipeId)&&!winterHearthLightRecipeAvailable(state,nowMs))throw new Error('Winter Hearth crafting is closed.');
  const status=processingAvailability(state,recipeId,batches,false,nowMs);if(!status.ready)throw new Error(status.reason);
  const recipe=status.recipe!;
  let inventory=state.inventory.stacks,bank=state.bank.stacks;
  for(const input of status.inputs){
    const fromInventory=Math.min(storedQuantity(inventory,input.itemId),input.quantity);
    inventory=take(inventory,input.itemId,fromInventory);bank=take(bank,input.itemId,input.quantity-fromInventory);
  }
  const bonuses=characterPermanentMultipliers(state),pace=professionActionPace(state,recipe,'batch');
  // Shared Enchanting: one character at a time, at the level frozen on this reservation.
  if(recipe.skillId==='enchanting')assertAccountEnchantingOwnership(state,state.character!.id);
  const processing:ProcessingBatchState={version:1,recipeId:recipe.id,skillId:recipe.skillId as ProcessingSkillId,totalBatches:batches,remainingBatches:batches,
    inputsPerBatch:recipe.inputs.map(input=>({...input})),goldPerBatch:recipe.gold,outputPerBatch:{...recipe.output},
    ...(recipe.skillId==='cooking'&&mealBonusDef(recipe.output.itemId)?{fixedMealOutput:true as const}:{}),
    cycleSeconds:pace.cycleSeconds,xpPerBatch:pace.xpPerAction,...(recipe.skillId==='enchanting'?{enchantingLevel:nextEnchantingJobLevel(state)}:{}),...(isWinterHearthLightRecipe(recipe.id)?{seasonEndsAtMs:Math.min(WINTER_HEARTH_2026_END_MS,state.account.liveEvent!.endsAtMs,winterHearthCraftWeekEndMs(nowMs))}:{})};
  return {...state,character:{...state.character!,gold:state.character!.gold-status.gold},inventory:{...state.inventory,stacks:inventory},bank:{...state.bank,stacks:bank},
    activity:{kind:'processing',targetId:recipe.id,startedAtMs:nowMs,lastClaimAtMs:nowMs,progressFraction:0,bonusSnapshot:bonuses,skillAffinity:captureSkillAffinity(state,recipe.skillId),processing}};
}

/** Uses the same material, Gold and AFK-time limits for UI previews and actual reservations. */
export function processingRunCapacity(state:GameState,recipeId:string,afkCapSeconds:number,allowActivityReplacement=false,nowMs=Date.now()){
 const status=processingAvailability(state,recipeId,1,allowActivityReplacement,nowMs);
 const cycleSeconds=status.ready&&status.recipe?professionActionPace(state,status.recipe,'batch').cycleSeconds:0;
 const timeBatches=cycleSeconds>0&&Number.isFinite(afkCapSeconds)?Math.max(0,Math.floor(Math.max(0,afkCapSeconds)/cycleSeconds)):0;
 return {...status,timeBatches,availableBatches:status.ready?Math.min(status.maxBatches,timeBatches):0};
}

/** Starts as many cycles as the available materials, Gold and the current AFK allowance permit. */
export function startProcessingUntilLimited(state:GameState,recipeId:string,nowMs:number,afkCapSeconds:number):GameState{
 const status=processingRunCapacity(state,recipeId,afkCapSeconds,false,nowMs);
 if(!status.ready)throw new Error(status.reason);
 const batches=status.availableBatches;
 if(batches<1)throw new Error('Not enough AFK time for one processing cycle.');
 return startProcessingBatch(state,recipeId,batches,nowMs);
}

export function previewProcessingReward(state:GameState,elapsed:number,xpFactorAtWorkTime?:(atMs:number)=>number):RewardBundle{
  const activity=state.activity,processing=activity?.processing;
  if(activity?.kind!=='processing'||!processing)throw new Error('Missing reserved processing batch.');
  const seasonal=isWinterHearthLightRecipe(processing.recipeId),progress=elapsed/processing.cycleSeconds+(activity.progressFraction??0),actions=Math.min(processing.remainingBatches,seasonal?winterHearthCompletedBatchAllowance(state,activity.startedAtMs):MAX_PROCESSING_BATCHES,Math.max(0,Math.floor(progress+1e-10))),remaining=processing.remainingBatches-actions,remainders={...(state.rewardRemainders??{})};
  const first=Math.max(0,(1-(activity.progressFraction??0))*processing.cycleSeconds),times=Array.from({length:actions},(_,index)=>Math.round(activity.lastClaimAtMs+(first+index*processing.cycleSeconds)*1000));
  const xpKey=activity.skillAffinity?affinityXpRemainderKey(state.character!.id,processing.skillId):`xp:processing:${processing.skillId}`,rawXp=(xpFactorAtWorkTime?times.reduce((sum,at)=>sum+xpFactorAtWorkTime(at),0):actions)*processing.xpPerBatch+(remainders[xpKey]??0),wholeXp=Math.floor(rawXp+1e-10),skill=processing.skillId==='enchanting'?enchantingSkillView(state):state.skills.find(row=>row.skillId===processing.skillId);
  const xp=Math.max(0,Math.min(wholeXp,totalXpAtLevel(100)-(skill?.xp??0)));remainders[xpKey]=xp<wholeXp?0:Math.max(0,rawXp-wholeXp);
  const mastery=professionMasteryMultipliers(processing.recipeId,state.account.professionMasteryByAction?.[processing.recipeId]),yieldKey=`mastery:processing:${processing.recipeId}:yield`,yieldRaw=actions*processing.outputPerBatch.quantity*mastery.yield+(remainders[yieldKey]??0),yieldQuantity=seasonal?actions*WINTER_HEARTH_LIGHTS_PER_BATCH:processing.fixedMealOutput?actions:Math.floor(yieldRaw+1e-10);
  if(!seasonal&&!processing.fixedMealOutput)remainders[yieldKey]=Math.max(0,yieldRaw-yieldQuantity);
  const qualifyingActivitySeconds=remaining?elapsed:actions?Math.max(0,Math.min(elapsed,(times[times.length-1]-activity.lastClaimAtMs)/1000)):0;
  return {xp,gold:0,items:actions&&yieldQuantity?[{itemId:processing.outputPerBatch.itemId,quantity:yieldQuantity}]:[],kills:0,craftingActions:actions,elapsedSeconds:elapsed,qualifyingActivitySeconds,
    nextProcessingRemaining:remaining,nextProgressFraction:remaining?Math.max(0,Math.min(1-Number.EPSILON,progress-actions)):0,nextRewardRemainders:remainders,craftingCompletedAtMs:times,
    stoppedReason:remaining?undefined:'Reserved processing batch complete'};
}
export function processingRefund(processing:ProcessingBatchState){
  return {items:processing.inputsPerBatch.map(input=>({itemId:input.itemId,quantity:input.quantity*processing.remainingBatches})),gold:processing.goldPerBatch*processing.remainingBatches};
}
// Early smelting used to reserve only ore. Those already-paid in-flight runs
// must settle and refund their original snapshot without retroactive wood costs.
const LEGACY_ORE_ONLY_SMELTING:Readonly<Record<string,ItemStack>>={
 SMELT_COPPER_INGOT:{itemId:'COPPER_ORE',quantity:10},
 SMELT_ASTER_IRON_INGOT:{itemId:'ASTER_IRON_ORE',quantity:8},
 SMELT_OATHSTONE_INGOT:{itemId:'OATHSTONE_ORE',quantity:6},
};
/** Exact inputs of meals cooked before firewood and the larger regional portions. A run that was
 * already paid must settle or refund what it reserved. */
const PREVIOUS_MEAL_INPUTS:Readonly<Record<string,readonly ItemStack[]>>={
 COOK_MEADOW_PERCH:[{itemId:'MEADOW_PERCH',quantity:5}],
 COOK_SILVERFIN:[{itemId:'SILVERFIN',quantity:5}],
 COOK_RIVER_EEL:[{itemId:'RIVER_EEL',quantity:4}],
 COOK_ROOTSTREAM_TROUT:[{itemId:'ROOTSTREAM_TROUT',quantity:4}],
 COOK_CAVE_LOACH:[{itemId:'CAVE_LOACH',quantity:3}],
 COOK_CROWN_CARP:[{itemId:'CROWN_CARP',quantity:3}],
 COOK_OATHSCALE:[{itemId:'OATHSCALE_PIKE',quantity:3}],
 COOK_OASIS_CARP:[{itemId:'OASIS_CARP',quantity:4}],
 COOK_GLASSFIN_FEAST:[{itemId:'GLASSFIN',quantity:3},{itemId:'AMBERGLASS',quantity:1}],
 COOK_ICEFISH:[{itemId:'ICEFIN',quantity:3},{itemId:'WINTERMINT',quantity:1}],
 COOK_EMBERFIN:[{itemId:'EMBERFIN',quantity:3},{itemId:'ASHEN_MYRRH',quantity:1}],
 COOK_ASHLANDS_EMBER_STEW:[{itemId:'ASHEN_MYRRH',quantity:2},{itemId:'CINDER_HEART',quantity:1}],
};
/** Guild commission input identities from before each ingredient change. Existing server-reserved
 * batches must settle/refund their saved quantities without charging new inputs.
 * No new processing start uses these legacy ingredient lists.
 */
const PREVIOUS_GUILD_INPUT_IDS:Readonly<Record<string,readonly (readonly string[])[]>>={
 GUILD_FORGE_RIVETS:[['OATHSTONE_INGOT','OATHGLASS_SHARD'],['OATHSTONE_INGOT','OATHGLASS_SHARD','FALLEN_RIVET','LANTERNSTEEL_SHARD']],
 GUILD_TAILOR_WAX:[['ECHO_TOUCHED_PELT','TORN_OATHCLOTH']],
 GUILD_TAILOR_BEACON_OIL:[['ECHO_TOUCHED_PELT','WINTERMINT']],
};
export function normalizeProcessingBatch(value:unknown,targetId:string):ProcessingBatchState{
  const p=value as ProcessingBatchState|undefined,recipe=processingRecipeDef(targetId);
  const integer=(n:unknown,min:number,max:number)=>Number.isSafeInteger(n)&&Number(n)>=min&&Number(n)<=max;
  // Modern reservations must contain all current ingredients. Exact ore-only
  // snapshots from the three pre-fuel recipes remain valid until fully settled.
  const legacy=LEGACY_ORE_ONLY_SMELTING[targetId];
  const legacyGuild=PREVIOUS_GUILD_INPUT_IDS[targetId]??[],legacyMeal=PREVIOUS_MEAL_INPUTS[targetId];
  const inputsValid=!!p&&!!recipe&&Array.isArray(p.inputsPerBatch)&&(
    (p.inputsPerBatch.length===recipe.inputs.length&&recipe.inputs.every(input=>
      p.inputsPerBatch.filter(saved=>saved.itemId===input.itemId&&integer(saved.quantity,1,10000)).length===1))
    ||(!!legacy&&p.inputsPerBatch.length===1&&p.inputsPerBatch[0]?.itemId===legacy.itemId&&p.inputsPerBatch[0]?.quantity===legacy.quantity)
    ||(!!legacyMeal&&p.inputsPerBatch.length===legacyMeal.length&&legacyMeal.every(input=>
      p.inputsPerBatch.filter(saved=>saved.itemId===input.itemId&&saved.quantity===input.quantity).length===1))
    // Earlier guild runs have already paid their original inputs; keep their
    // stored amounts under the same bounded quantity rules as current runs.
    ||legacyGuild.some(ids=>p.inputsPerBatch.length===ids.length&&ids.every(id=>
      p.inputsPerBatch.filter(saved=>saved.itemId===id&&integer(saved.quantity,1,10000)).length===1))
    // Live v77 Tailoring runs reserved Moss Fiber before the Copper Ore change.
    ||(targetId==='CRAFT_FROSTFALL_CHRISTMAS_LIGHTS_TAILORING_2026'&&p.inputsPerBatch.length===3&&
      [{itemId:'MOSS_FIBER',quantity:8},{itemId:'DEWLEAF',quantity:4},{itemId:'WISP_DUST',quantity:1}].every(input=>p.inputsPerBatch.filter(saved=>saved.itemId===input.itemId&&saved.quantity===input.quantity).length===1)));
  const valid=!!p&&!!recipe&&p.version===1&&p.recipeId===targetId&&p.skillId===recipe.skillId&&integer(p.totalBatches,1,MAX_PROCESSING_BATCHES)&&integer(p.remainingBatches,1,p.totalBatches)&&
    integer(p.goldPerBatch,0,100000)&&Number.isFinite(p.cycleSeconds)&&p.cycleSeconds>=1&&p.cycleSeconds<=86400&&Number.isFinite(p.xpPerBatch)&&p.xpPerBatch>=0&&p.xpPerBatch<=100000&&
    p.outputPerBatch?.itemId===recipe.output.itemId&&integer(p.outputPerBatch?.quantity,1,10000)&&inputsValid&&
    (p.fixedMealOutput===undefined||(p.fixedMealOutput===true&&recipe.skillId==='cooking'&&!!mealBonusDef(recipe.output.itemId)&&p.outputPerBatch.quantity===1));
  if(!valid)throw new Error('Invalid reserved processing batch. Keep the save backup; do not reset or discard the reservation.');
  return {version:1,recipeId:targetId,skillId:recipe!.skillId as ProcessingSkillId,totalBatches:p!.totalBatches,remainingBatches:p!.remainingBatches,
    inputsPerBatch:p!.inputsPerBatch.map(input=>({...input})),goldPerBatch:p!.goldPerBatch,outputPerBatch:{...p!.outputPerBatch},...(p!.fixedMealOutput?{fixedMealOutput:true as const}:{}),cycleSeconds:p!.cycleSeconds,xpPerBatch:p!.xpPerBatch,...(normalizeEnchantingJobLevel(p!.enchantingLevel)!==undefined?{enchantingLevel:normalizeEnchantingJobLevel(p!.enchantingLevel)}:{}),...(isWinterHearthLightRecipe(targetId)&&Number.isFinite(p!.seasonEndsAtMs)?{seasonEndsAtMs:Math.min(WINTER_HEARTH_2026_END_MS,p!.seasonEndsAtMs!)}:{})};
}
