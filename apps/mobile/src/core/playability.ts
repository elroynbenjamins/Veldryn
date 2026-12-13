import {recipeDef} from '../content/skills';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {ActiveActivity,ActivityLoadoutCategory,CombatTacticId,GameState,RewardBundle} from './types';
import type {HuntGoalId} from './hunt-goals';
import {claimActivity,effectiveStats,settleOutOfCombatRecovery,craftRecipe,startCombat,startGathering,startHerbalism,stopActivity} from './game';
import {gatheringToolDef} from '../content/gathering-tools';
import {equipmentCraftAvailability} from './equipment-crafting-queue';
import {processingAvailability} from './processing';
import {isWinterHearthLightRecipe} from './winter-hearth-2026';
import {applyCharacterLoadoutFull,characterLoadoutSlotCount,normalizeCharacterLoadouts} from './character-loadouts';
import {resolveActivityLoadoutRoute} from './activity-loadout-routing';

function resolveCategory(next:{kind:'combat'|'gathering';id:string}):ActivityLoadoutCategory|undefined{
 if(next.kind==='combat')return 'combat';
 if(HERB_NODES.some(row=>row.id===next.id))return 'herbalism';
 const node=GATHERING.find(row=>row.id===next.id);
 return node?node.skillId as ActivityLoadoutCategory:undefined;
}

/**
 * Applies the build bound to an activity category, when the player has
 * auto-switch on and has bound one. Returns the state unchanged when
 * auto-switch is off, nothing is bound, or a fight is already underway — gear
 * cannot change mid-combat, and a boss attempt should not fail over it.
 */
export function applyBoundActivityLoadout(state:GameState,category:ActivityLoadoutCategory):GameState{
  if(!state.character?.activityLoadoutAutoSwitch||state.activity?.kind==='combat')return state;
  const slotCount=characterLoadoutSlotCount(state);
  const presets=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,slotCount);
  const route=resolveActivityLoadoutRoute({slotCount,autoSwitch:true,activity:category,
    bindings:state.character.activityLoadoutBindings??[],
    availablePresets:presets.map(p=>({id:p.id,slotIndex:p.slotIndex}))});
  if(route.decision==='candidate'&&route.presetId)return applyCharacterLoadoutFull(state,route.presetId);
  if(route.decision==='locked'||route.decision==='missing')
    throw new Error(`Assigned ${category} loadout is ${route.decision}. Review its saved equipment before starting.`);
  return state;
}

/** Settle earned rewards before replacing or stopping an activity. Pure and atomic.
 * When auto-switch is enabled and the target category has a bound loadout, applies it. */
export function transitionActivity(state:GameState,nowMs:number,next?:{kind:'combat'|'gathering';id:string;tacticId?:CombatTacticId;goalId?:HuntGoalId},soloTree?:import('./stat-tree-stat-projection-v2').SoloHuntTreeContextV2){
  const claimed=claimActivity(state,nowMs,undefined,undefined,soloTree);
  let stopped=stopActivity(claimed.state,nowMs);
  if(next){
    const category=resolveCategory(next);
    if(category)stopped=applyBoundActivityLoadout(stopped,category);
  }
  const updated=next
    ?next.kind==='combat'?startCombat(stopped,next.id,nowMs,next.tacticId??'balanced',next.goalId??'open',soloTree):startGathering(stopped,next.id,nowMs)
    :stopped;
  return {state:updated,reward:claimed.reward};
}

export function rewardHasProgress(reward:RewardBundle){
  if(reward.goalReached||reward.queuePausedReason||reward.activityResults?.some(row=>row.goalReached))return true;
  return !!reward.classSkillXp?.some(s=>s.xp>0)||reward.kills>0||reward.xp>0||reward.gold>0||reward.items.some(item=>item.quantity>0)||!!reward.stoppedReason||!!reward.eventDrops?.some(drop=>drop.quantity>0)||!!reward.eventDiscoveries?.some(entry=>entry.quantity>0)||!!reward.petDrops?.length||!!reward.companionUnlocks?.length;
}

/** Settle a persisted idle activity once on cold startup without consuming a partial zero-action cycle. */
export function settleStartupActivity(state:GameState,nowMs:number):{state:GameState;reward:RewardBundle|null;activity:ActiveActivity|null}{
  if(!state.character)return {state,reward:null,activity:null};
  const activity=state.activity,claimed=claimActivity(state,nowMs);
  if(!activity&&!state.character.classTraining)return {state:claimed.state,reward:null,activity:null};
  if(state.character.classTraining)return {state:claimed.state,reward:rewardHasProgress(claimed.reward)?claimed.reward:null,activity:null};
  return rewardHasProgress(claimed.reward)?{state:claimed.state,reward:claimed.reward,activity}:{state:settleOutOfCombatRecovery(state,nowMs),reward:null,activity:null};
}

/** Reuse the pure craft operation so UI checks include bank use and output capacity. */
export function recipeAvailability(state:GameState,recipeId:string){
  if(isWinterHearthLightRecipe(recipeId))return processingAvailability(state,recipeId,1,true);
  const recipe=recipeDef(recipeId);
  if(!recipe)return {ready:false,reason:recipeId.startsWith('CRAFT_NOVICE_')?'Legacy novice equipment can no longer be crafted. Use the Equipment Workshop.':'Unknown recipe',inputs:[]};
  const learned=!recipe.requiredKnowledgeId||(state.account.unlockedKnowledgeIds??[]).includes(recipe.requiredKnowledgeId);
  const sourceInputs=learned||!recipe.knowledgeItemId?recipe.inputs:[{itemId:recipe.knowledgeItemId,quantity:1},...recipe.inputs];
  const inputs=sourceInputs.map(input=>({ ...input,
    inventory:state.inventory.stacks.find(stack=>stack.itemId===input.itemId)?.quantity??0,
    bank:state.bank.stacks.find(stack=>stack.itemId===input.itemId)?.quantity??0,
  }));
  const tool=gatheringToolDef(recipe.output.itemId);
  if(tool){
    const skill=state.skills.find(row=>row.skillId===tool.skillId);
    if((skill?.level??0)<tool.unlockLevel)return {ready:false,reason:`Requires ${tool.skillId} level ${tool.unlockLevel}`,inputs};
  }
  // Timed tools reserve materials at the Forge; a full Inventory at start is
  // not a blocker when the finished physical copy can be claimed later.
  if(tool){const availability=equipmentCraftAvailability(state,recipeId);return {...availability,inputs};}
  try{craftRecipe(state,recipeId);return {ready:true,reason:'Ready to craft',inputs}}
  catch(error){return {ready:false,reason:error instanceof Error?error.message:'Cannot craft yet',inputs}}
}
