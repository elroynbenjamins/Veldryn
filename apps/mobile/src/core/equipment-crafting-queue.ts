import {isRetiredStandardOffhandId} from '../content/equipment-v2-shared-offhand-contract';
import {frostfallRedeemFactor} from './winter-hearth-bonus-windows';
import {captureSkillAffinity,normalizeSkillAffinitySnapshot,affinityXpRemainderKey,settleAffinitySkillXp} from './class-skill-affinities';
import {professionActionPace} from './profession-action-pace';
import {forgeLevel,forgeRarityBonusPercent,forgeXpForRecipe} from './forge-mastery';
import {eventCandyWindow} from './live-events';
import {candyXpAtCompletion,seasonalActionXpFactor} from './seasonal-action-xp';
import {RECIPES,recipeDef,type Recipe} from '../content/skills';
import {itemDef} from '../content/items';
import {gatheringToolDef} from '../content/gathering-tools';
import {mintGatheringTool} from './gathering-tool-rolls';
import {unlockedCharacterSlots,accountSkillLevel} from './account-roster';
import {characterPermanentMultipliers} from './permanent-boosts';
import {levelFromXp,totalXpAtLevel} from './progression';
import {accountEnchantingProgress,assertAccountEnchantingOwnership,creditAccountEnchantingXp,enchantingSkillView,isEnchantingCraftJob,nextEnchantingJobLevel,normalizeEnchantingJobLevel} from './account-enchanting-progress';
import type {EquipmentCraftJob,GameState,ItemStack,SkillState} from './types';
import {craftClaimSubRoll,craftedInstanceResult,createCraftedGearInstance,draftCraftedGearInstance,craftedGearCopyCapacity,craftedGearInstances} from './crafted-gear-instances';
import {auditCraftedGearOwnership,disposeCraftedGearInstance} from './crafted-gear-ownership';
import {proposeCraftedGearSettlement} from './crafted-gear-settlement';
import type {CraftedGearRetentionEntry} from './crafted-gear-retention';
import {GEM_TRANSITION_ENABLED_V2,type GemMergeOutputVersion} from '../content/gem-transition-v2';
import {gemCombineRecipeV1,gemRefineRecipeV1,isGemFamilyRecipeUnlockedV1} from './gem-progression-v1';
import {consumeGemFromStorage,gemStorageQuantity,isGemPouchItemId,storePouchGem,tryStoreGemInPouch} from './gem-pouch';
import {professionMasteryMultipliers} from './profession-mastery-v40';
import {applyTrustedLongTermProgression} from './long-term-progression-runtime';
import {accountEntitlementBenefits,entitlementStorageCapacity} from './account-entitlements';
import {tryStoreEquipmentInPouch,equipmentPouchForCharacter} from './equipment-pouch';
import {activeDailySupplyBoosts,commitDailySupplyTimedBoost,dailySupplyCurrentBonus,dailySupplyNextBoundary,migrateLegacyDailySupplies} from './daily-supplies';

export const BASE_EQUIPMENT_CRAFT_SLOTS=3;
export const MAX_EQUIPMENT_CRAFT_SLOTS=7;
export const MAX_WAITING_EQUIPMENT_CRAFTS=5;
export const MAX_READY_EQUIPMENT_CRAFTS=20;

export interface EquipmentCraftSlotSource{
  id:'base'|'supporter'|'vip_plus'|'character_2'|'account_skill_1050';
  label:string;
  earned:boolean;
  slots:number;
}

function entitlement(state:GameState,...keys:string[]){
  const entitlements=state.account.entitlements??{};
  return keys.some(key=>entitlements[key]===true);
}

export function equipmentCraftSlotBreakdown(state:GameState){
  const unlocked=unlockedCharacterSlots(state);
  const sources:EquipmentCraftSlotSource[]=[
    {id:'base',label:'Base crafting slots',earned:true,slots:BASE_EQUIPMENT_CRAFT_SLOTS},
    {id:'supporter',label:'Supporter',earned:accountEntitlementBenefits(state).supporter,slots:1},
    {id:'vip_plus',label:'VIP+',earned:accountEntitlementBenefits(state).vipPlus,slots:1},
    {id:'character_2',label:'Unlock character slot #2',earned:unlocked>=2,slots:1},
    {id:'account_skill_1050',label:'Reach 1,050 account skill levels',earned:accountSkillLevel(state)>=1050||state.account.forgeMastery1050Earned===true||Number(state.account.unlockedCharacterSlots??0)>=4,slots:1},
  ];
  const raw=sources.filter(row=>row.earned).reduce((sum,row)=>sum+row.slots,0);
  return {base:BASE_EQUIPMENT_CRAFT_SLOTS,max:MAX_EQUIPMENT_CRAFT_SLOTS,capacity:Math.min(MAX_EQUIPMENT_CRAFT_SLOTS,raw),raw,sources};
}

export function normalizeEquipmentCraftingQueue(raw:unknown):EquipmentCraftJob[]{
  if(!Array.isArray(raw))return [];
  return raw.filter((row:any)=>row&&typeof row==='object'&&typeof row.id==='string'&&typeof row.recipeId==='string'&&typeof row.ownerCharacterId==='string')
    .map((row:any)=>({
      id:String(row.id).slice(0,160),
      recipeId:String(row.recipeId).slice(0,120),
      ownerCharacterId:String(row.ownerCharacterId).slice(0,120),
      startedAtMs:Math.max(0,Math.floor(Number(row.startedAtMs)||0)),
      completesAtMs:Math.max(0,Math.floor(Number(row.completesAtMs)||0)),
      xpPerCraft:typeof row.xpPerCraft==='number'&&Number.isFinite(row.xpPerCraft)&&row.xpPerCraft>=0&&row.xpPerCraft<=1000000?row.xpPerCraft:undefined,
      seasonalSkillXpBps:Number.isSafeInteger(row.seasonalSkillXpBps)&&row.seasonalSkillXpBps>=0&&row.seasonalSkillXpBps<=10000?row.seasonalSkillXpBps:undefined,
      skillAffinity:normalizeSkillAffinitySnapshot(row.skillAffinity),
       forgeRarityBonusPercent:([0,5,10,15] as const).find(value=>value===row.forgeRarityBonusPercent),
      enchantingLevel:normalizeEnchantingJobLevel(row.enchantingLevel),
      reservedGold:Number.isFinite(Number(row.reservedGold))?Math.max(0,Math.floor(Number(row.reservedGold))):undefined,
      reservedInputs:Array.isArray(row.reservedInputs)?row.reservedInputs.filter((stack:any)=>stack&&typeof stack.itemId==='string'&&Number.isFinite(Number(stack.quantity))&&Number(stack.quantity)>0).map((stack:any)=>({itemId:String(stack.itemId).slice(0,120),quantity:Math.max(1,Math.floor(Number(stack.quantity)))})).slice(0,12):undefined,
      // A malformed odds field must not become a guaranteed legacy claim.
      // Only jobs with no odds field at all retain the old 100% outcome.
      gemMergeOutputVersion:row.gemMergeOutputVersion===2?2 as const:undefined,
      combineSuccessChancePercent:row.combineSuccessChancePercent===undefined?undefined:
        Number.isInteger(row.combineSuccessChancePercent)&&row.combineSuccessChancePercent>=1&&row.combineSuccessChancePercent<=100
          ?row.combineSuccessChancePercent:gemCombineRecipeV1(String(row.recipeId).slice(0,120))?.successChancePercent,
    }))
    .filter(row=>row.completesAtMs>=row.startedAtMs)
    .slice(-(MAX_READY_EQUIPMENT_CRAFTS+MAX_EQUIPMENT_CRAFT_SLOTS+MAX_WAITING_EQUIPMENT_CRAFTS));
}

export function equipmentCraftingQueue(state:GameState){return normalizeEquipmentCraftingQueue(state.account.equipmentCraftingQueue);}

export function isTimedEquipmentRecipe(recipe:Recipe){
  const output=itemDef(recipe.output.itemId);
  return (output.type==='gear'&&!recipe.noviceSetId)||output.type==='tool';
}

export function timedEquipmentRecipe(recipeId:string){
  const recipe=recipeDef(recipeId);
  return recipe&&isTimedEquipmentRecipe(recipe)?recipe:undefined;
}

function quantity(stacks:ItemStack[],itemId:string){return stacks.filter(row=>row.itemId===itemId).reduce((sum,row)=>sum+row.quantity,0);}
function combinedQuantity(state:GameState,itemId:string){return gemStorageQuantity(state,itemId);}
function consume(stacks:ItemStack[],itemId:string,amount:number){
  let left=amount;
  const next=stacks.map(row=>{
    if(row.itemId!==itemId||left<=0||row.instanceId!==undefined)return row;
    const used=Math.min(left,row.quantity);left-=used;return {...row,quantity:row.quantity-used};
  }).filter(row=>row.quantity>0);
  return {stacks:next,used:amount-left};
}
function consumeAcross(state:GameState,itemId:string,amount:number){
  if(isGemPouchItemId(itemId))return consumeGemFromStorage(state,itemId,amount);
  if(combinedQuantity(state,itemId)<amount)throw new Error(`Need ${amount} ${itemDef(itemId).name}`);
  const inv=consume(state.inventory.stacks,itemId,amount);
  const bank=consume(state.bank.stacks,itemId,amount-inv.used);
  return {...state,inventory:{...state.inventory,stacks:inv.stacks},bank:{...state.bank,stacks:bank.stacks}};
}

/** Enchanting reads the shared account ledger when it is active; every other
 * profession keeps its character-local row. */
function skillRowFor(state:GameState,skillId:string):SkillState|undefined{
  return skillId==='enchanting'?enchantingSkillView(state):state.skills.find(row=>row.skillId===skillId);
}
function validateStart(state:GameState,recipe:Recipe){
  if(!state.character)throw new Error('Create a character first');
  if(!isTimedEquipmentRecipe(recipe))throw new Error('This recipe does not use the equipment crafting queue');
  // Recipe classId identifies who can equip the finished piece, not who can forge it.
  if(state.character.level<(recipe.characterLevel??1))throw new Error(`Requires character level ${recipe.characterLevel}`);
  const tool=gatheringToolDef(recipe.output.itemId);
  if(tool){
    const gathering=state.skills.find(row=>row.skillId===tool.skillId);
    if(!gathering||gathering.level<tool.unlockLevel)throw new Error(`Requires ${tool.skillId} level ${tool.unlockLevel}`);
  }
  // Tool and Equipment 2.0 blueprints: known recipes need nothing; otherwise one blueprint copy must be owned.
  if(recipe.requiredKnowledgeId&&recipe.knowledgeItemId&&!(state.account.unlockedKnowledgeIds??[]).includes(recipe.requiredKnowledgeId)
     &&combinedQuantity(state,recipe.knowledgeItemId)<1)throw new Error(`Requires ${itemDef(recipe.knowledgeItemId).name}`);
  const skill=skillRowFor(state,recipe.skillId);
  if(!skill||skill.level<recipe.level)throw new Error(`Requires ${recipe.skillId} level ${recipe.level}`);
  if(recipe.skillId==='enchanting')assertAccountEnchantingOwnership(state,state.character.id);
  if(state.character.gold<recipe.gold)throw new Error(`Need ${recipe.gold} gold`);
  for(const input of recipe.inputs)if(combinedQuantity(state,input.itemId)<input.quantity)throw new Error(`Need ${input.quantity} ${itemDef(input.itemId).name}`);
}
function validateGemCombineStart(state:GameState,recipeId:string,outputVersion:GemMergeOutputVersion){
  if(!state.character)throw new Error('Create a character first');
  const recipe=gemCombineRecipeV1(recipeId,outputVersion);if(!recipe)throw new Error('Unknown gem combination');
  const sourceGemId=recipe.inputs[0].itemId;
  if(state.settings.favoriteItemIds?.includes(sourceGemId)||state.settings.lockedItemIds?.includes(sourceGemId))
    throw new Error('Unfavorite and unlock this gem before merging');
  if(!isGemFamilyRecipeUnlockedV1(state,recipe.familyId))throw new Error('Discover this Effect Gem recipe first');
  const skill=skillRowFor(state,'enchanting');if(!skill||skill.level<recipe.level)throw new Error(`Requires enchanting level ${recipe.level}`);
  assertAccountEnchantingOwnership(state,state.character.id);
  if(state.character.gold<recipe.gold)throw new Error(`Need ${recipe.gold} gold`);
  for(const input of recipe.inputs)if(combinedQuantity(state,input.itemId)<input.quantity)throw new Error(`Need ${input.quantity} ${itemDef(input.itemId).name}`);
  return recipe;
}
function validateGemRefineStart(state:GameState,recipeId:string){
  if(!state.character)throw new Error('Create a character first');
  const recipe=gemRefineRecipeV1(recipeId);if(!recipe)throw new Error('Unknown gem refinement');
  const skill=skillRowFor(state,'enchanting');if(!skill||skill.level<recipe.level)throw new Error(`Requires enchanting level ${recipe.level}`);
  assertAccountEnchantingOwnership(state,state.character.id);
  if(state.character.gold<recipe.gold)throw new Error(`Need ${recipe.gold} gold`);
  for(const input of recipe.inputs)if(combinedQuantity(state,input.itemId)<input.quantity)throw new Error(`Need ${input.quantity} ${itemDef(input.itemId).name}`);
  return recipe;
}

const jobDurationMs=(job:EquipmentCraftJob)=>Math.max(1000,job.completesAtMs-job.startedAtMs);
const isReady=(job:EquipmentCraftJob,nowMs:number)=>job.completesAtMs<=nowMs;
const isWaiting=(job:EquipmentCraftJob,nowMs:number)=>job.startedAtMs>nowMs;
const isActive=(job:EquipmentCraftJob,nowMs:number)=>job.startedAtMs<=nowMs&&job.completesAtMs>nowMs;

function scheduleWaiting(queue:EquipmentCraftJob[],capacity:number,nowMs:number,waitingOrder?:string[]){
  const ready=queue.filter(job=>isReady(job,nowMs)).sort((a,b)=>a.completesAtMs-b.completesAtMs);
  const active=queue.filter(job=>isActive(job,nowMs)).sort((a,b)=>a.completesAtMs-b.completesAtMs);
  let waiting=queue.filter(job=>isWaiting(job,nowMs));
  if(waitingOrder){
    const order=new Map(waitingOrder.map((id,index)=>[id,index]));
    waiting=waiting.slice().sort((a,b)=>(order.get(a.id)??999)-(order.get(b.id)??999));
  }
  const activeEnds=active.map(job=>job.completesAtMs).sort((a,b)=>a-b);
  const slotTimes=activeEnds.length>=capacity
    ?activeEnds.slice(activeEnds.length-capacity)
    :[...activeEnds,...Array(Math.max(0,capacity-activeEnds.length)).fill(nowMs)];
  slotTimes.sort((a,b)=>a-b);
  const scheduled=waiting.map(job=>{
    const duration=jobDurationMs(job),start=slotTimes[0]??nowMs,completes=start+duration;
    slotTimes[0]=completes;slotTimes.sort((a,b)=>a-b);
    return {...job,startedAtMs:start,completesAtMs:completes};
  });
  return [...ready,...active,...scheduled];
}

/**
 * Advances the shared Forge clock using server-provided UTC time.
 *
 * A Supply charge is spent once per wall-clock second with at least one active
 * Forge job, regardless of the number of parallel slots. Ready jobs stop
 * consuming time. Queued jobs start at the actual completion event, not at the
 * time the player happens to reopen the Forge.
 *
 * Timed alchemy/processing take priority when simultaneously active: they
 * consume their one shared Crafting Speed charge through the activity ledger.
 * Forge jobs continue normally during these sessions so time is never debited
 * to the same account twice.
 */
export function advanceForgeSupply(state:GameState,nowMs:number):GameState{
  if(!Number.isSafeInteger(nowMs)||nowMs<0)throw new Error('invalid_forge_clock');
  let current=migrateLegacyDailySupplies(state);
  const supply=current.account.dailySupplies!,previous=supply.forgeSettledAtMs;
  if(previous!==undefined&&nowMs<previous)return current; // Never rewind a trusted timestamp.
  const start=previous??nowMs,capacity=equipmentCraftSlotBreakdown(current).capacity;
  let clock=start,queue=scheduleWaiting(equipmentCraftingQueue(current),capacity,clock);
  let steps=0;
  const primaryCrafting=current.activity?.kind==='alchemy'||current.activity?.kind==='processing';
  while(clock<nowMs){
    if(++steps>1024)throw new Error('forge_progress_iteration_limit');
    queue=scheduleWaiting(queue,capacity,clock);
    const running=queue.filter(job=>isActive(job,clock));
    if(!running.length){
      // No running work means there is no qualifying Forge time.
      // scheduleWaiting has already filled all available slots.
      break;
    }
    const supplyBoost=primaryCrafting?undefined:activeDailySupplyBoosts(current).crafting_speed;
    const bonus=supplyBoost?dailySupplyCurrentBonus(current,'crafting_speed'):0,speed=1+bonus;
    const timeUntilCompletion=Math.max(1,Math.ceil(Math.min(...running.map(job=>(job.completesAtMs-clock)/speed))));
    const chargeMs=supplyBoost?Math.max(1,Math.ceil(dailySupplyNextBoundary(current,'crafting_speed')*1000)):Infinity;
    const delta=Math.min(nowMs-clock,timeUntilCompletion,chargeMs);
    if(delta<=0||!Number.isFinite(delta))throw new Error('invalid_forge_progress_delta');
    const runningIds=new Set(running.map(job=>job.id));
    const end=clock+delta;
    // Ordinary time passing moves the clock itself; subtract only extra work.
    queue=queue.map(job=>runningIds.has(job.id)&&bonus>0
      ?{...job,completesAtMs:Math.max(end,job.completesAtMs-delta*bonus)}
      :job);
    clock=end;
    if(supplyBoost){
      const seconds=delta/1000;
      current=commitDailySupplyTimedBoost(current,{consumedSeconds:seconds,nextRemainders:{},
        updates:{crafting_speed:{consumedSeconds:seconds,nextRemainders:supplyBoost.remainders??{}}}});
    }
  }
  // If the simulation ended with no work, record the trusted current time.
  // Future jobs must not receive the preceding idle interval as a speed credit.
  queue=scheduleWaiting(queue,capacity,nowMs);
  // Freeze completed jobs at their actual completion, not the later claim time.
  queue=queue.map(job=>{
   if(job.completesAtMs>nowMs||job.seasonalSkillXpBps!==undefined)return job;
   const owner=current.character?.id===job.ownerCharacterId?current.character:current.otherCharacters?.find(row=>row.character.id===job.ownerCharacterId)?.character;
   const ownerState={...current,character:owner??null};
   const factor=seasonalActionXpFactor(ownerState,job.completesAtMs,'skill',candyXpAtCompletion(eventCandyWindow(ownerState,'skill'),job.completesAtMs));
   return {...job,seasonalSkillXpBps:Math.round((factor-1)*10000)};
  });
  return {...current,account:{...current.account,equipmentCraftingQueue:queue,
    dailySupplies:{...current.account.dailySupplies!,forgeSettledAtMs:nowMs}}};
}
export function projectedEquipmentCraftingQueue(state:GameState,nowMs:number){
  return equipmentCraftingQueue(withProjectedQueue(state,nowMs));
}
function withProjectedQueue(state:GameState,nowMs:number){
  return advanceForgeSupply(state,nowMs);
}


export function equipmentCraftDurationSeconds(state:GameState,recipeId:string){
  const recipe=timedEquipmentRecipe(recipeId);if(!recipe)throw new Error('Unknown timed equipment recipe');
  return professionActionPace(state,recipe,'forge').cycleSeconds;
}

export function startEquipmentCraft(state:GameState,recipeId:string,nowMs:number){
  const recipe=timedEquipmentRecipe(recipeId);if(!recipe)throw new Error('Unknown timed equipment recipe');
  if(isRetiredStandardOffhandId(recipe.output.itemId))throw new Error('This legacy offhand is no longer craftable. Use the Equipment Workshop.');
  let projected=withProjectedQueue(state,nowMs);
  validateStart(projected,recipe);
  const slots=equipmentCraftSlotBreakdown(projected),queue=equipmentCraftingQueue(projected);
  const active=queue.filter(job=>isActive(job,nowMs)),waiting=queue.filter(job=>isWaiting(job,nowMs)),ready=queue.filter(job=>isReady(job,nowMs));
  if(ready.length>=MAX_READY_EQUIPMENT_CRAFTS)throw new Error('Claim finished equipment before starting more crafts');
  if(active.length>=slots.capacity&&waiting.length>=MAX_WAITING_EQUIPMENT_CRAFTS)throw new Error(`Equipment crafting backlog is full (${MAX_WAITING_EQUIPMENT_CRAFTS}/${MAX_WAITING_EQUIPMENT_CRAFTS})`);
  projected={...projected,character:{...projected.character!,gold:projected.character!.gold-recipe.gold}};
  // Tool blueprints unlock the knowledge permanently on the first reserved craft.
  // Reservation is atomic: an unsuccessful start spends nothing.
  const knowledgeId=recipe.requiredKnowledgeId,blueprintItemId=recipe.knowledgeItemId;
  if(knowledgeId&&blueprintItemId&&!(projected.account.unlockedKnowledgeIds??[]).includes(knowledgeId)){
    projected=consumeAcross(projected,blueprintItemId,1);
    projected={...projected,account:{...projected.account,
      unlockedKnowledgeIds:[...new Set([...(projected.account.unlockedKnowledgeIds??[]),knowledgeId])]}};
  }
  for(const input of recipe.inputs)projected=consumeAcross(projected,input.itemId,input.quantity);
  const seconds=equipmentCraftDurationSeconds(projected,recipeId),durationMs=seconds*1000;
  const existingQueue=equipmentCraftingQueue(projected);
  const startsNow=active.length<slots.capacity&&waiting.length===0;
  const job:EquipmentCraftJob={
    id:`eqcraft:${projected.character!.id}:${recipeId}:${nowMs}:${existingQueue.length}`,
    recipeId,ownerCharacterId:projected.character!.id,
    startedAtMs:startsNow?nowMs:nowMs+1,completesAtMs:(startsNow?nowMs:nowMs+1)+durationMs,
    reservedGold:recipe.gold,reservedInputs:recipe.inputs.map(input=>({...input})),
    forgeRarityBonusPercent:forgeRarityBonusPercent(forgeLevel(projected)),
    xpPerCraft:professionActionPace(projected,recipe,'forge').xpPerAction,skillAffinity:captureSkillAffinity(projected,recipe.skillId),
    ...(recipe.skillId==='enchanting'?{enchantingLevel:nextEnchantingJobLevel(projected)}:{}),
  };
  const scheduled=scheduleWaiting([...existingQueue,job],slots.capacity,nowMs);
  projected={...projected,account:{...projected.account,equipmentCraftingQueue:scheduled}};
  const finalJob=scheduled.find(row=>row.id===job.id)!;
  return {state:projected,job:finalJob,seconds,waiting:finalJob.startedAtMs>nowMs};
}
export function startGemCombine(state:GameState,recipeId:string,nowMs:number,outputVersion:GemMergeOutputVersion=GEM_TRANSITION_ENABLED_V2?2:1){
  let projected=withProjectedQueue(state,nowMs);
  const recipe=validateGemCombineStart(projected,recipeId,outputVersion);
  const slots=equipmentCraftSlotBreakdown(projected),queue=equipmentCraftingQueue(projected);
  const active=queue.filter(job=>isActive(job,nowMs)),waiting=queue.filter(job=>isWaiting(job,nowMs)),ready=queue.filter(job=>isReady(job,nowMs));
  if(ready.length>=MAX_READY_EQUIPMENT_CRAFTS)throw new Error('Claim finished forge jobs before starting more crafts');
  if(active.length>=slots.capacity&&waiting.length>=MAX_WAITING_EQUIPMENT_CRAFTS)throw new Error(`Forge backlog is full (${MAX_WAITING_EQUIPMENT_CRAFTS}/${MAX_WAITING_EQUIPMENT_CRAFTS})`);
  projected={...projected,character:{...projected.character!,gold:projected.character!.gold-recipe.gold}};
  for(const input of recipe.inputs)projected=consumeAcross(projected,input.itemId,input.quantity);
  const seconds=professionActionPace(projected,recipe,'forge').cycleSeconds,durationMs=seconds*1000;
  const existingQueue=equipmentCraftingQueue(projected),startsNow=active.length<slots.capacity&&waiting.length===0;
  const job:EquipmentCraftJob={
    id:`gemcraft:${projected.character!.id}:${recipeId}:${nowMs}:${existingQueue.length}`,
    recipeId,ownerCharacterId:projected.character!.id,combineSuccessChancePercent:recipe.successChancePercent,
    ...(outputVersion===2?{gemMergeOutputVersion:2 as const}:{}),
    startedAtMs:startsNow?nowMs:nowMs+1,completesAtMs:(startsNow?nowMs:nowMs+1)+durationMs,
    reservedGold:recipe.gold,reservedInputs:recipe.inputs.map(input=>({...input})),
    xpPerCraft:professionActionPace(projected,recipe,'forge').xpPerAction,skillAffinity:captureSkillAffinity(projected,recipe.skillId),
    ...(recipe.skillId==='enchanting'?{enchantingLevel:nextEnchantingJobLevel(projected)}:{}),
  };
  const scheduled=scheduleWaiting([...existingQueue,job],slots.capacity,nowMs);
  projected={...projected,account:{...projected.account,equipmentCraftingQueue:scheduled}};
  const finalJob=scheduled.find(row=>row.id===job.id)!;
  return {state:projected,job:finalJob,seconds,waiting:finalJob.startedAtMs>nowMs,recipe};
}
export function startGemRefinement(state:GameState,recipeId:string,nowMs:number){
  let projected=withProjectedQueue(state,nowMs);
  const recipe=validateGemRefineStart(projected,recipeId);
  const slots=equipmentCraftSlotBreakdown(projected),queue=equipmentCraftingQueue(projected);
  const active=queue.filter(job=>isActive(job,nowMs)),waiting=queue.filter(job=>isWaiting(job,nowMs)),ready=queue.filter(job=>isReady(job,nowMs));
  if(ready.length>=MAX_READY_EQUIPMENT_CRAFTS)throw new Error('Claim finished forge jobs before starting more crafts');
  if(active.length>=slots.capacity&&waiting.length>=MAX_WAITING_EQUIPMENT_CRAFTS)throw new Error(`Forge backlog is full (${MAX_WAITING_EQUIPMENT_CRAFTS}/${MAX_WAITING_EQUIPMENT_CRAFTS})`);
  projected={...projected,character:{...projected.character!,gold:projected.character!.gold-recipe.gold}};
  for(const input of recipe.inputs)projected=consumeAcross(projected,input.itemId,input.quantity);
  const seconds=professionActionPace(projected,recipe,'forge').cycleSeconds,durationMs=seconds*1000;
  const existingQueue=equipmentCraftingQueue(projected),startsNow=active.length<slots.capacity&&waiting.length===0;
  const job:EquipmentCraftJob={
    id:`gemrefine:${projected.character!.id}:${recipeId}:${nowMs}:${existingQueue.length}`,
    recipeId,ownerCharacterId:projected.character!.id,
    startedAtMs:startsNow?nowMs:nowMs+1,completesAtMs:(startsNow?nowMs:nowMs+1)+durationMs,
    reservedGold:recipe.gold,reservedInputs:recipe.inputs.map(input=>({...input})),
    xpPerCraft:professionActionPace(projected,recipe,'forge').xpPerAction,skillAffinity:captureSkillAffinity(projected,recipe.skillId),
    ...(recipe.skillId==='enchanting'?{enchantingLevel:nextEnchantingJobLevel(projected)}:{}),
  };
  const scheduled=scheduleWaiting([...existingQueue,job],slots.capacity,nowMs);
  projected={...projected,account:{...projected.account,equipmentCraftingQueue:scheduled}};
  const finalJob=scheduled.find(row=>row.id===job.id)!;
  return {state:projected,job:finalJob,seconds,waiting:finalJob.startedAtMs>nowMs,recipe};
}

function addOutput(stacks:ItemStack[],capacity:number,itemId:string,quantityToAdd:number){
  let remaining=quantityToAdd,next=stacks.map(row=>({...row}));
  while(remaining>0&&next.filter(row=>row.quantity>0).length<capacity){next.push({itemId,quantity:1});remaining--;}
  return {stacks:next,remaining};
}

function grantCraftOutput(state:GameState,recipe:{output:{itemId:string;quantity:number}},ownerCharacterId:string){
  if(isGemPouchItemId(recipe.output.itemId))return storePouchGem(state,recipe.output.itemId,recipe.output.quantity);
  if(state.character?.id!==ownerCharacterId){
    const bank=addOutput(state.bank.stacks,state.bank.capacity,recipe.output.itemId,recipe.output.quantity);
    if(bank.remaining>0)throw new Error('Bank is full; free Bank space before claiming this character\'s equipment');
    return {...state,bank:{...state.bank,stacks:bank.stacks}};
  }
  const inv=addOutput(state.inventory.stacks,state.inventory.capacity,recipe.output.itemId,recipe.output.quantity);
  const bank=addOutput(state.bank.stacks,state.bank.capacity,recipe.output.itemId,inv.remaining);
  if(bank.remaining>0)throw new Error('Inventory and Bank are full');
  return {...state,inventory:{...state.inventory,stacks:inv.stacks},bank:{...state.bank,stacks:bank.stacks}};
}

function forgeOwnedCopyLocations(state:GameState,itemId:string):CraftedGearRetentionEntry[]|null{
  const audit=auditCraftedGearOwnership(state);
  const records=craftedGearInstances(state).filter(row=>row.itemId===itemId);
  const physical=craftGearPhysicalCopies(state,itemId);
  if(audit.problems.length||audit.unmarkedPhysicalCopies>0||records.length!==physical)return null;
  const characters=[state.character,...(state.otherCharacters??[]).map(entry=>entry.character)].filter(Boolean);
  const rows=records.map(instance=>{
    const loc=audit.linked.find(row=>row.instanceId===instance.id);
    if(!loc)return null;
    const savedLoadout=characters.some(c=>c?.savedLoadouts?.some(p=>
      Object.values(p.equipmentInstanceIds??{}).includes(instance.id)
      ||Object.entries(p.equipment).some(([slot,id])=>id===itemId&&!p.equipmentInstanceIds?.[slot as import('./types').GearSlot])));
    const legacyEnhanced=characters.some(c=>{
      const value=c?.gearEnhancements?.[itemId];
      return !!value&&(value.rank>0||!!value.statGemId||!!value.effectGemId||(value.gemIds?.length??0)>0);
    });
    const accessible=loc.place==='bank'||['inventory','equipment_pouch'].includes(loc.place)&&loc.holderCharacterId===state.character?.id;
    return {
      instance,location:loc.place==='overflow'?'unknown':loc.place,
      holderCharacterId:loc.holderCharacterId,
      ownershipVerified:true,protectionsVerified:accessible&&!legacyEnhanced,
      locked:instance.locked===true,
      favorite:state.settings.favoriteItemIds?.includes(itemId)===true,
      savedLoadout,
    } as CraftedGearRetentionEntry;
  });
  return rows.every(Boolean)?rows as CraftedGearRetentionEntry[]:null;
}
function craftGearPhysicalCopies(state:GameState,itemId:string){
  const count=(rows:ItemStack[])=>rows.reduce((n,row)=>n+(row.itemId===itemId?row.quantity:0),0);
  const equipped=(equipment:Record<string,string|undefined>)=>Object.values(equipment).filter(id=>id===itemId).length;
  return count(state.inventory.stacks)+count(state.bank.stacks)+count(state.overflow.stacks)+count(state.character?.equipmentPouch?.stacks??[])
    +equipped(state.character?.equipment??{})
    +(state.otherCharacters??[]).reduce((n,row)=>n+count(row.inventory.stacks)+count(row.overflow.stacks)+count(row.character.equipmentPouch?.stacks??[])+equipped(row.character.equipment),0);
}
function deliverExactForgeCopy(state:GameState,itemId:string,instanceId:string,ownerId:string){
  const stack:ItemStack={itemId,quantity:1,instanceId};
  const stored=tryStoreEquipmentInPouch(state,stack,ownerId);
  if(stored)return stored;
  const invAllowed=state.character?.id===ownerId&&state.inventory.stacks.length<state.inventory.capacity;
  if(invAllowed)return {...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,stack]}} as GameState;
  if(state.bank.stacks.length<state.bank.capacity)
    return {...state,bank:{...state.bank,stacks:[...state.bank.stacks,stack]}} as GameState;
  throw new Error(state.character?.id===ownerId?'Equipment Pouch, Inventory and Bank are full':'Equipment Pouch and Bank are full; free space before claiming this character\'s equipment');
}
/** Tool copies remain individually tracked, even after an offline claim or character switch. */
function deliverExactToolCopy(state:GameState,itemId:string,instanceId:string,ownerId:string):GameState{
  const stack:ItemStack={itemId,quantity:1,instanceId};
  if(state.character?.id===ownerId&&state.inventory.stacks.length<entitlementStorageCapacity(state,'inventory'))
    return {...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,stack]}};
  if(state.bank.stacks.length<entitlementStorageCapacity(state,'bank'))
    return {...state,bank:{...state.bank,stacks:[...state.bank.stacks,stack]}};
  throw new Error(state.character?.id===ownerId?'Inventory and Bank are full':'Bank is full; free Bank space before claiming this character\'s tool');
}
/** Predict where a newly crafted copy would settle for exact owner-correct auto-sale proceeds. */
function forgeIncomingDelivery(state:GameState,ownerId:string){
  const active=state.character?.id===ownerId;
  const owner=active?state.character:state.otherCharacters?.find(entry=>entry.character.id===ownerId)?.character;
  if(!owner)throw new Error('Crafting owner is no longer available');
  const pouch=equipmentPouchForCharacter(owner);
  if(pouch.stacks.length<pouch.capacity)
    return {incomingStorage:'equipment_pouch' as const,incomingHolderCharacterId:ownerId};
  if(active&&state.inventory.stacks.length<state.inventory.capacity)
    return {incomingStorage:'inventory' as const,incomingHolderCharacterId:ownerId};
  return {incomingStorage:'bank' as const,incomingHolderCharacterId:undefined};
}
function applyForgeSaleCredit(state:GameState,amount:number,destination:'bank'|'character',holder?:string):GameState{
  if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Invalid Forge sale proceeds');
  if(destination==='bank'){
    const gold=(state.bank.gold??0)+amount;if(!Number.isSafeInteger(gold))throw new Error('Bank Gold exceeds supported limit');
    return {...state,bank:{...state.bank,gold}};
  }
  if(!holder)throw new Error('Sale owner is missing');
  if(state.character?.id===holder){
    const gold=state.character.gold+amount;if(!Number.isSafeInteger(gold))throw new Error('Carried Gold exceeds supported limit');
    return {...state,character:{...state.character,gold}};
  }
  const entry=state.otherCharacters?.find(row=>row.character.id===holder);
  if(!entry)throw new Error('Sale owner no longer has a character on this account');
  const gold=entry.character.gold+amount;if(!Number.isSafeInteger(gold))throw new Error('Character Gold exceeds supported limit');
  return {...state,otherCharacters:state.otherCharacters!.map(row=>row.character.id===holder?{...row,character:{...row.character,gold}}:row)};
}

function awardOwnerSkillXp(state:GameState,ownerCharacterId:string,recipe:Pick<Recipe,'id'|'skillId'|'xp'>,job:EquipmentCraftJob){
  const ownerSkills=state.character?.id===ownerCharacterId?state.skills:state.otherCharacters?.find(entry=>entry.character.id===ownerCharacterId)?.skills;
  if(!ownerSkills)throw new Error('Crafting owner is no longer available');
  // Shared Enchanting: the account ledger is the authority; legacy mirrors stay frozen.
  const sharedEnchanting=recipe.skillId==='enchanting'?accountEnchantingProgress(state):undefined;
  const skill=sharedEnchanting?{skillId:'enchanting' as const,xp:sharedEnchanting.xp,level:levelFromXp(sharedEnchanting.xp)}:ownerSkills.find(row=>row.skillId===recipe.skillId);
  if(!skill)throw new Error('Crafting owner skill is missing');
  const mastery=professionMasteryMultipliers(recipe.id,state.account.professionMasteryByAction?.[recipe.id]);
  const rawXp=(job.xpPerCraft??Math.max(1,Math.floor(recipe.xp*mastery.xp)))*(1+(job.seasonalSkillXpBps??0)/10000);
  const key=affinityXpRemainderKey(ownerCharacterId,recipe.skillId),gain=settleAffinitySkillXp(rawXp,state.rewardRemainders?.[key],totalXpAtLevel(100)-skill.xp);
  const next={...state,rewardRemainders:{...(state.rewardRemainders??{}),[key]:gain.remainder}};
  if(sharedEnchanting)return {...next,account:{...next.account,enchantingProgress:creditAccountEnchantingXp(sharedEnchanting,gain.xp,totalXpAtLevel(100)).progress}};
  const award=(skills:SkillState[])=>skills.map(row=>{if(row.skillId!==recipe.skillId)return row;const xp=row.xp+gain.xp;return {...row,xp,level:levelFromXp(xp)};});
  if(state.character?.id===ownerCharacterId)return {...next,skills:award(state.skills)};
  return {...next,otherCharacters:(state.otherCharacters??[]).map(entry=>entry.character.id===ownerCharacterId?{...entry,skills:award(entry.skills)}:entry)};
}

/** Forge progression is granted only once, after successful equipment settlement. */
function awardOwnerForgeXp(state:GameState,ownerCharacterId:string,recipeXp:number,job:EquipmentCraftJob):GameState{
 const ownerSkills=state.character?.id===ownerCharacterId?state.skills:state.otherCharacters?.find(row=>row.character.id===ownerCharacterId)?.skills;
 const key=affinityXpRemainderKey(ownerCharacterId,'forge'),gainResult=settleAffinitySkillXp(forgeXpForRecipe(recipeXp)*(1+(job.seasonalSkillXpBps??0)/10000),state.rewardRemainders?.[key],totalXpAtLevel(100)-(ownerSkills?.find(row=>row.skillId==='forge')?.xp??0));
 const gain=gainResult.xp;
 state={...state,rewardRemainders:{...(state.rewardRemainders??{}),[key]:gainResult.remainder}};
 const add=(skills:SkillState[]):SkillState[]=>{
  const current=skills.find(row=>row.skillId==='forge');
  const xp=Math.min(totalXpAtLevel(100),(current?.xp??0)+gain);
  const entry:SkillState={skillId:'forge',xp,level:levelFromXp(xp)};
  return current?skills.map(row=>row.skillId==='forge'?entry:row):[...skills,entry];
 };
 if(state.character?.id===ownerCharacterId)return {...state,skills:add(state.skills)};
 return {...state,otherCharacters:(state.otherCharacters??[]).map(row=>row.character.id===ownerCharacterId?{...row,skills:add(row.skills)}:row)};
}

export function claimForgeJob(state:GameState,jobId:string,nowMs:number,rarityRoll=Math.random()){
  const projected=withProjectedQueue(state,nowMs),queue=equipmentCraftingQueue(projected),job=queue.find(row=>row.id===jobId);
  if(!job)throw new Error('Crafting job not found');
  if(job.completesAtMs>nowMs)throw new Error(job.startedAtMs>nowMs?'This forge job is still waiting for a slot':'This forge job is still in progress');
  const equipmentRecipe=timedEquipmentRecipe(job.recipeId),gemCombineRecipe=gemCombineRecipeV1(job.recipeId,job.gemMergeOutputVersion??1),gemRefineRecipe=gemRefineRecipeV1(job.recipeId),gemRecipe=gemCombineRecipe??gemRefineRecipe,recipe=equipmentRecipe??gemRecipe;
  if(!recipe)throw new Error('Crafting recipe is no longer available');
  let next=projected;
  if(equipmentRecipe&&itemDef(equipmentRecipe.output.itemId).type==='tool'){
    const tool=mintGatheringTool(equipmentRecipe.output.itemId,job.ownerCharacterId,job.id,nowMs);
    // No physical copy or immutable roll is persisted until delivery succeeds.
    next=deliverExactToolCopy(next,tool.itemId,tool.id,job.ownerCharacterId);
    next={...next,account:{...next.account,craftedGatheringToolInstances:[
      ...(next.account.craftedGatheringToolInstances??[]),tool]}};
    next=awardOwnerSkillXp(next,job.ownerCharacterId,equipmentRecipe,job);
    next={...next,account:{...next.account,equipmentCraftingQueue:queue.filter(row=>row.id!==jobId)}};
    next=applyTrustedLongTermProgression(next,[{kind:'crafting',contentId:equipmentRecipe.id,units:1,startedAtMs:job.startedAtMs}],undefined,nowMs,
      {accountId:next.account.longTermAccountScopeId??`local-account:${next.createdAtMs}`,eventId:`forge:${job.id}:${nowMs}`}).state;
    return {state:next,recipe:equipmentRecipe,job,kind:'tool' as const,tool};
  }
  if(equipmentRecipe){
    const itemId=equipmentRecipe.output.itemId,args={itemId,ownerCharacterId:job.ownerCharacterId,jobId:job.id,createdAtMs:nowMs,roll:rarityRoll,forgeRarityBonusPercent:job.forgeRarityBonusPercent};
    const draft=draftCraftedGearInstance(args),capacity=craftedGearCopyCapacity(next,itemId),mode=next.account.craftedGearAutoSellMode??'off';
    let saleGold=0,autoSold:'incoming'|'existing'|undefined;
    if(capacity.count>=capacity.limit){
      if(mode!=='keep_best_seven')throw new Error(`Equipment copy limit reached (${capacity.count}/${capacity.limit}); enable Keep Best ${capacity.limit} or manage copies`);
      const entries=forgeOwnedCopyLocations(next,itemId);
      if(!entries)throw new Error('Equipment copy ownership requires manual review before auto-selling');
      const delivery=forgeIncomingDelivery(next,job.ownerCharacterId);
      const proposed=proposeCraftedGearSettlement({
        existing:entries,incoming:draft,...delivery,
        mode,committedReceiptKeys:[],
      });
      if(proposed.status==='blocked')throw new Error(proposed.retention.reason==='weapon_bonus_choice'
        ?'Bonus stat rolls need your choice: copy limit reached. Review and sell or salvage a spare copy manually; your finished Forge job is safe.'
        :'Equipment requires manual review: '+proposed.retention.reason);
      if(proposed.receipt.action==='sell_incoming'){
        const credit=proposed.receipt.credit!;
        next=applyForgeSaleCredit(next,credit.amount,credit.destination,credit.characterId);
        saleGold=credit.amount;autoSold='incoming';
      }else if(proposed.receipt.action==='sell_existing'){
        const victim=proposed.receipt.soldInstanceId!;
        next=disposeCraftedGearInstance(next,victim,'sell');
        saleGold=proposed.receipt.credit?.amount??0;autoSold='existing';
      }
    }
    if(autoSold!=='incoming'){
      next=deliverExactForgeCopy(next,itemId,draft.id,job.ownerCharacterId);
      next=createCraftedGearInstance(next,args).state;
    }
    next=awardOwnerForgeXp(awardOwnerSkillXp(next,job.ownerCharacterId,equipmentRecipe,job),job.ownerCharacterId,equipmentRecipe.xp,job);
    next={...next,account:{...next.account,equipmentCraftingQueue:queue.filter(row=>row.id!==jobId)}};
    next=applyTrustedLongTermProgression(next,[{kind:'crafting',contentId:equipmentRecipe.id,units:1,startedAtMs:job.startedAtMs}],undefined,nowMs,{accountId:next.account.longTermAccountScopeId??`local-account:${next.createdAtMs}`,eventId:`forge:${job.id}:${nowMs}`}).state;
    return {state:next,recipe:equipmentRecipe,job,kind:'equipment' as const,instance:draft,
      result:{...craftedInstanceResult(next,draft),autoSold,saleGold}};
  }
  // Version-2 output is only valid for a job reserving exactly the identical
  // source family and grade. Never treat a mixed or corrupted reservation as
  // authorization to grant a native successor.
  if(job.gemMergeOutputVersion===2){
    if(!gemCombineRecipe||!job.reservedInputs)throw Error('Invalid gem merge reservation');
    const expected=gemCombineRecipe.inputs[0];
    const reservedGems=job.reservedInputs.filter(row=>isGemPouchItemId(row.itemId));
    // Reagents/costs are frozen at reservation, not revalidated against a
    // potentially rebalanced recipe. Only the exact three gem inputs matter.
    if(reservedGems.length!==1||reservedGems[0].itemId!==expected.itemId||reservedGems[0].quantity!==3)
      throw Error('Invalid gem merge reservation');
  }
  // Legacy queued combines have no odds snapshot: honor their original 100% promise.
  // All new rolls are supplied by the authoritative claim command.
  const gemSucceeded=!gemCombineRecipe||job.combineSuccessChancePercent===undefined
    ?true:(()=>{
      if(!Number.isFinite(rarityRoll)||rarityRoll<0||rarityRoll>=1)throw new Error('Invalid trusted gem combination roll');
      return rarityRoll<job.combineSuccessChancePercent!/100;
    })();
  if(gemCombineRecipe&&!gemSucceeded){
    // Three matching gems were reserved when started; on failure, only one
    // is destroyed. Return the other two to account-wide shared storage.
    const inputId=gemCombineRecipe.inputs[0].itemId;
    next=storePouchGem(next,inputId,gemCombineRecipe.inputs[0].quantity-1);
  }else next=grantCraftOutput(next,recipe,job.ownerCharacterId);
  next=awardOwnerSkillXp(next,job.ownerCharacterId,gemRecipe!,job);
  next={...next,account:{...next.account,equipmentCraftingQueue:queue.filter(row=>row.id!==jobId)}};
  next=applyTrustedLongTermProgression(next,[{kind:'crafting',contentId:gemRecipe!.id,units:1,startedAtMs:job.startedAtMs}],undefined,nowMs,{accountId:next.account.longTermAccountScopeId??`local-account:${next.createdAtMs}`,eventId:`forge:${job.id}:${nowMs}`}).state;
  return {state:next,recipe:gemRecipe!,job,kind:'gem' as const,gemSucceeded,gemAction:gemRefineRecipe?'refine' as const:'combine' as const};
}

export function claimEquipmentCraft(state:GameState,jobId:string,nowMs:number,rarityRoll=Math.random()){
  const result=claimForgeJob(state,jobId,nowMs,rarityRoll);
  if(result.kind!=='equipment')throw new Error('not_equipment_craft');
  return result;
}

/** Settle independently claimable jobs without losing successful claims to one blocked job.
 * Unexpected errors still abort the command so the authoritative transaction rolls back. */
export function claimAllReadyEquipmentCrafts(state:GameState,nowMs:number,trustedRoll=Math.random()){
  let next=withProjectedQueue(state,nowMs),claimed:string[]=[],results:ReturnType<typeof craftedInstanceResult>[]=[],gemClaims=0,gemFailed=0,toolClaims=0;
  const blocked:{jobId:string;reason:string}[]=[];
  for(const job of equipmentCraftingQueue(next).filter(row=>isReady(row,nowMs))){
    try{
      const result=claimForgeJob(next,job.id,nowMs,craftClaimSubRoll(trustedRoll,job.id));next=result.state;claimed.push(job.id);
      if(result.kind==='equipment')results.push(result.result);
      else if(result.kind==='tool')toolClaims++;
      else {gemClaims++;if(!result.gemSucceeded)gemFailed++;}
    }catch(error){
      const reason=error instanceof Error?error.message:'';
      // Keep unclaimable jobs in the queue. They can be claimed after storage is freed
      // or after an obsolete recipe is repaired; never silently delete their rewards.
      if(reason==='Gem Pouch, Inventory and Bank are full'||reason==='Equipment Pouch, Inventory and Bank are full'||reason.startsWith('Equipment Pouch and Bank are full')||reason==='Inventory and Bank are full'||reason.startsWith('Bank is full')||reason==='Crafting recipe is no longer available'||reason.startsWith('Crafted equipment storage is full')||reason.startsWith('Equipment copy limit reached')||reason.startsWith('Equipment copy ownership requires manual review')||reason.startsWith('Equipment requires manual review')||reason.startsWith('Weapon bonus rolls need your choice')){
        blocked.push({jobId:job.id,reason});
        continue;
      }
      throw error;
    }
  }
  return {state:next,claimed,results,gemClaims,gemFailed,toolClaims,blocked};
}

export const EQUIPMENT_CRAFT_CANCEL_GOLD_REFUND=0;

function addStackable(stacks:ItemStack[],capacity:number,itemId:string,quantityToAdd:number){
  // A cancellation refunds one reservation, not one refund per duplicate row.
  // Never merge stackable refunds into an individually owned equipment copy.
  const index=stacks.findIndex(row=>row.itemId===itemId&&row.instanceId===undefined);
  if(index>=0){
    const quantity=stacks[index].quantity+quantityToAdd;
    if(!Number.isSafeInteger(quantity))throw new Error('Refund stack quantity is too large');
    return {stacks:stacks.map((row,i)=>i===index?{...row,quantity}:row),remaining:0};
  }
  if(stacks.filter(row=>row.quantity>0).length>=capacity)return {stacks,remaining:quantityToAdd};
  return {stacks:[...stacks,{itemId,quantity:quantityToAdd}],remaining:0};
}
function refundOwnerGold(state:GameState,ownerCharacterId:string,gold:number){
  if(gold<=0)return state;
  if(state.character?.id===ownerCharacterId)return {...state,character:{...state.character,gold:state.character.gold+gold}};
  return {...state,otherCharacters:(state.otherCharacters??[]).map(entry=>entry.character.id===ownerCharacterId?{...entry,character:{...entry.character,gold:entry.character.gold+gold}}:entry)};
}
function refundMaterialToOwner(state:GameState,ownerCharacterId:string,input:ItemStack){
  // Both generations use the account-wide Gem Pouch. If it is full, fall
  // back to the original owner's Inventory, then Bank; never another
  // character's Inventory just because they are active at cancellation.
  if(isGemPouchItemId(input.itemId)){
    const pouch=tryStoreGemInPouch(state,input.itemId,input.quantity);
    if(pouch)return pouch;
  }
  if(state.character?.id===ownerCharacterId){
    const inv=addStackable(state.inventory.stacks,state.inventory.capacity,input.itemId,input.quantity);
    if(inv.remaining===0)return {...state,inventory:{...state.inventory,stacks:inv.stacks}};
  }else{
    const index=(state.otherCharacters??[]).findIndex(entry=>entry.character.id===ownerCharacterId);
    if(index>=0){
      const target=state.otherCharacters![index],inv=addStackable(target.inventory.stacks,target.inventory.capacity,input.itemId,input.quantity);
      if(inv.remaining===0){
        const others=state.otherCharacters!.slice();others[index]={...target,inventory:{...target.inventory,stacks:inv.stacks}};
        return {...state,otherCharacters:others};
      }
    }
  }
  const bank=addStackable(state.bank.stacks,state.bank.capacity,input.itemId,input.quantity);
  if(bank.remaining>0)throw new Error('Free Inventory or Bank space before cancelling this craft');
  return {...state,bank:{...state.bank,stacks:bank.stacks}};
}

export function cancelEquipmentCraft(state:GameState,jobId:string,nowMs:number){
  const projected=withProjectedQueue(state,nowMs),queue=equipmentCraftingQueue(projected),job=queue.find(row=>row.id===jobId);
  if(!job)throw new Error('Crafting job not found');
  if(job.completesAtMs<=nowMs)throw new Error('Finished equipment must be claimed instead of cancelled');
  const recipe=timedEquipmentRecipe(job.recipeId)??gemCombineRecipeV1(job.recipeId,job.gemMergeOutputVersion??1)??gemRefineRecipeV1(job.recipeId);if(!recipe)throw new Error('Crafting recipe is no longer available');
  const reservedInputs=job.reservedInputs?.length?job.reservedInputs:recipe.inputs,reservedGold=job.reservedGold??recipe.gold;
  const waiting=job.startedAtMs>nowMs;
  const refundGold=Math.floor(reservedGold*EQUIPMENT_CRAFT_CANCEL_GOLD_REFUND);
  let next=refundOwnerGold(projected,job.ownerCharacterId,refundGold);
  for(const input of reservedInputs)next=refundMaterialToOwner(next,job.ownerCharacterId,input);
  const remaining=queue.filter(row=>row.id!==jobId);
  next={...next,account:{...next.account,equipmentCraftingQueue:scheduleWaiting(remaining,equipmentCraftSlotBreakdown(next).capacity,nowMs)}};
  return {state:next,job,waiting,refundGold,feeGold:reservedGold-refundGold,refundedInputs:reservedInputs.map(row=>({...row}))};
}

export function moveWaitingEquipmentCraft(state:GameState,jobId:string,direction:'up'|'down',nowMs:number){
  const projected=withProjectedQueue(state,nowMs),queue=equipmentCraftingQueue(projected),waiting=queue.filter(row=>isWaiting(row,nowMs));
  const index=waiting.findIndex(row=>row.id===jobId);if(index<0)throw new Error('Only waiting equipment crafts can be reordered');
  const target=direction==='up'?index-1:index+1;if(target<0||target>=waiting.length)return projected;
  const reordered=waiting.slice(),temp=reordered[index];reordered[index]=reordered[target];reordered[target]=temp;
  const scheduled=scheduleWaiting(queue,equipmentCraftSlotBreakdown(projected).capacity,nowMs,reordered.map(row=>row.id));
  return {...projected,account:{...projected.account,equipmentCraftingQueue:scheduled}};
}

export function equipmentCraftQueueModel(state:GameState,nowMs:number){
  const projected=withProjectedQueue(state,nowMs),slotInfo=equipmentCraftSlotBreakdown(projected),queue=equipmentCraftingQueue(projected);
  // Forecast on an isolated copy. A UI refresh never spends the real charge.
  const speed=activeDailySupplyBoosts(projected).crafting_speed;
  const forgeEligible=projected.activity?.kind!=='alchemy'&&projected.activity?.kind!=='processing';
  const horizon=Math.ceil(Math.max(nowMs,...queue.map(job=>job.completesAtMs))+1000);
  const forecast=speed&&forgeEligible&&queue.some(row=>row.completesAtMs>nowMs)
    ?equipmentCraftingQueue(advanceForgeSupply(projected,horizon))
    :queue;
  const etaById=new Map(forecast.map(row=>[row.id,row]));
  const waitingIds=queue.filter(row=>isWaiting(row,nowMs)).map(row=>row.id);
  const jobs=queue.map(job=>{
    const recipe=recipeDef(job.recipeId),gemRecipe=gemCombineRecipeV1(job.recipeId,job.gemMergeOutputVersion??1)??gemRefineRecipeV1(job.recipeId),ready=isReady(job,nowMs),waiting=isWaiting(job,nowMs),active=isActive(job,nowMs);
    const eta=etaById.get(job.id)??job;
    const durationSeconds=Math.ceil(jobDurationMs(eta)/1000);
    const outputItemId=recipe?.output.itemId??gemRecipe?.output.itemId;
    return {...job,startedAtMs:eta.startedAtMs,completesAtMs:eta.completesAtMs,name:recipe?itemDef(recipe.output.itemId).name:gemRecipe?.name??job.recipeId,outputItemId,forgeKind:gemRecipe?'gem' as const:recipe&&itemDef(recipe.output.itemId).type==='tool'?'tool' as const:'equipment' as const,status:ready?'ready' as const:waiting?'waiting' as const:'active' as const,
      ready,waiting,active,durationSeconds,remainingSeconds:ready?0:Math.max(0,Math.ceil((eta.completesAtMs-nowMs)/1000)),
      startInSeconds:waiting?Math.max(1,Math.ceil((eta.startedAtMs-nowMs)/1000)):0,
      waitingPosition:waiting?waitingIds.indexOf(job.id)+1:0};
  });
  const active=jobs.filter(row=>row.active).length,waiting=jobs.filter(row=>row.waiting).length,ready=jobs.filter(row=>row.ready).length;
  return {slotInfo,jobs,active,waiting,ready,freeSlots:Math.max(0,slotInfo.capacity-active),waitingCapacity:MAX_WAITING_EQUIPMENT_CRAFTS,freeWaiting:Math.max(0,MAX_WAITING_EQUIPMENT_CRAFTS-waiting)};
}

export function equipmentCraftAvailability(state:GameState,recipeId:string,nowMs=Date.now()){
  const recipe=timedEquipmentRecipe(recipeId),inputs=(recipe?.inputs??[]).map(input=>({...input,inventory:quantity(state.inventory.stacks,input.itemId),bank:quantity(state.bank.stacks,input.itemId)}));
  if(!recipe)return {ready:false,reason:'This recipe does not use the equipment crafting queue.',inputs,recipe:undefined};
  try{validateStart(state,recipe);}catch(error){return {ready:false,reason:error instanceof Error?error.message:'Cannot start this equipment craft.',inputs,recipe};}
  const model=equipmentCraftQueueModel(state,nowMs);
  if(model.ready>=MAX_READY_EQUIPMENT_CRAFTS)return {ready:false,reason:'Claim finished equipment before starting more crafts.',inputs,recipe};
  if(model.freeSlots<=0&&model.freeWaiting<=0)return {ready:false,reason:`Equipment crafting backlog is full (${MAX_WAITING_EQUIPMENT_CRAFTS}/${MAX_WAITING_EQUIPMENT_CRAFTS})`,inputs,recipe};
  return {ready:true,reason:model.freeSlots>0?'Ready to reserve and start.':'Ready to reserve and join the waiting backlog.',inputs,recipe};
}

/** The most gem jobs one batch command may carry; the reducer rejects more. */
export const MAX_GEM_BATCH=99;
/** How many copies of one gem job can be queued right now.
 *
 * A batch command starts its jobs one at a time and fails as a whole if any one
 * of them cannot start, so the screen must never offer more than this. It is
 * measured by running the same start function the command runs, so it accounts
 * for gems, Gold, reagents, free Forge slots and the waiting backlog together
 * and cannot drift from those rules. */
export function gemBatchCapacity(state:GameState,recipeId:string,kind:'refine'|'combine',nowMs:number):number{
  let next=state,count=0;
  try{
    while(count<MAX_GEM_BATCH){
      next=(kind==='refine'?startGemRefinement(next,recipeId,nowMs):startGemCombine(next,recipeId,nowMs)).state;
      count++;
    }
  }catch{/* the first job that cannot start ends the batch */}
  return count;
}
