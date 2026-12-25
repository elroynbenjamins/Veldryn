import {EQUIPMENT_CRAFT_GOLD_MULTIPLIER,V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {NOVICE_RECIPES} from '../src/content/novice-sets';
import {EQUIPMENT_CRAFT_GOLD_REDUCTION} from '../src/content/crafting-gold-cost';
import {itemDef} from '../src/content/items';
import {equipmentCraftingPath} from '../src/core/equipment-crafting-path';
import {createCharacter,newGame} from '../src/core/game';
import {totalXpAtLevel} from '../src/core/progression';
import {combatCompanionDef} from '../src/content/combat-companions';
import {refreshCompanions} from '../src/core/companion-runtime';
import {RECIPES} from '../src/content/skills';
import {executeGameCommand,validateGameCommand} from '../src/core/game-commands';
import {equipmentCraftAvailability,equipmentCraftQueueModel,equipmentCraftSlotBreakdown,equipmentCraftingQueue,MAX_WAITING_EQUIPMENT_CRAFTS,startEquipmentCraft,claimEquipmentCraft} from '../src/core/equipment-crafting-queue';
import {normalizeSave} from '../src/core/save-normalization';
import {recordAccountProgress,accountSkillLevel} from '../src/core/account-roster';
import {accountBonusOverview} from '../src/core/account-bonuses';
import type {GameState} from '../src/core/types';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
const recipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33SetId==='T1_001'&&row.output.itemId==='T1P_001')!;
const forgeAutomatonRequirements=combatCompanionDef('UNIT_010')!.unlockRequirements;
ok(forgeAutomatonRequirements.some(req=>req.target==='EQUIPMENT_CRAFTS'&&req.amount===500)&&forgeAutomatonRequirements.some(req=>req.type==='skill_level'&&req.target==='smithing'&&req.amount===30),'Forge Automaton must require 500 equipment claims and Smithing 30');
const tailoringRecipe=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier==='T1'&&row.skillId==='tailoring'&&row.classId==='WAYFINDER')!;
ok(EQUIPMENT_CRAFT_GOLD_MULTIPLIER===3,'Standard forged equipment Gold costs must use the 3x balancing multiplier');
ok(EQUIPMENT_CRAFT_GOLD_REDUCTION===400,'Finished equipment receives the approved base 400 Gold post-rounding reduction');
for(const sample of [{tier:'T1',slot:'helmet',expectedGold:300},{tier:'T1',slot:'weapon',expectedGold:500},{tier:'T9',slot:'weapon',expectedGold:242600}]){
 const crafted=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===sample.tier&&itemDef(row.output.itemId).slot===sample.slot);
 ok(crafted?.gold===sample.expectedGold,`${sample.tier} ${sample.slot} Gold cost must match the revised tier/slot curve`);
}
ok(V33_EQUIPMENT_RECIPES.length===1620&&V33_EQUIPMENT_RECIPES.every(row=>row.gold>=100&&Number.isSafeInteger(row.gold)&&row.gold%100===0),'All 1,620 tiered equipment recipes must have the increased Gold costs');
ok(NOVICE_RECIPES.filter(row=>row.output.itemId.endsWith('_WEAPON')).every(row=>row.gold===100),'Starter tutorial weapons must use the shared 3x equipment Gold multiplier');

function prepared(){
 let state=createCharacter(newGame(0),'IRONWARDEN','Queue Tester','male');
 state={...state,character:{...state.character!,level:recipe.characterLevel,gold:500000,equipmentPouch:{capacity:30,stacks:Array.from({length:30},()=>({itemId:V33_EQUIPMENT_RECIPES.find(row=>row.output.itemId!==recipe.output.itemId)!.output.itemId,quantity:1}))}},skills:state.skills.map(row=>row.skillId==='smithing'?{...row,level:Math.max(recipe.level,10),xp:0}:row),inventory:{...state.inventory,capacity:60,stacks:recipe.inputs.map(input=>({itemId:input.itemId,quantity:input.quantity*12}))},bank:{...state.bank,capacity:200,stacks:[]}};
 return state;
}

let state=prepared();
ok(equipmentCraftAvailability(state,recipe.id,999).ready,'Forge availability must recognize a valid timed equipment recipe before queueing');
ok(equipmentCraftingPath(state,recipe.output.itemId)?.gold===recipe.gold,'Displayed equipment crafting path must use the authoritative tripled Gold cost');
const almostEnough={...state,character:{...state.character!,gold:recipe.gold-1}};
const priceBlock=equipmentCraftAvailability(almostEnough,recipe.id,999);
ok(!priceBlock.ready&&priceBlock.reason===`Need ${recipe.gold} gold`,'Forge affordability must use the tripled price, with clear feedback');
let rejectedUnderfunded=false;try{startEquipmentCraft(almostEnough,recipe.id,999)}catch(error){rejectedUnderfunded=error instanceof Error&&error.message===`Need ${recipe.gold} gold`}
ok(rejectedUnderfunded,'Authoritative forge command must reject Gold balances below the tripled equipment price');
const notEnoughGold={...state,character:{...state.character!,gold:recipe.gold-1}};
const insufficient=equipmentCraftAvailability(notEnoughGold,recipe.id,999);
ok(!insufficient.ready&&insufficient.reason.includes(String(recipe.gold)),'Forge must reject one gold short of the increased recipe cost');
let insufficientCommandError='';
try{executeGameCommand(notEnoughGold,{type:'craft',args:{id:recipe.id}},999)}catch(error){insufficientCommandError=error instanceof Error?error.message:'';}
ok(insufficientCommandError.includes('Legacy equipment can no longer be crafted'),'Retired recipes must be rejected even when underfunded');
const exactBudget={...state,character:{...state.character!,gold:recipe.gold}};
ok(equipmentCraftAvailability(exactBudget,recipe.id,999).ready,'Forge must accept exactly the increased gold price');
const exactStart=startEquipmentCraft(exactBudget,recipe.id,999);
ok(exactStart.state.character!.gold===0&&equipmentCraftingQueue(exactStart.state)[0].reservedGold===recipe.gold,'Forge must deduct and snapshot precisely the higher gold cost');
let slots=equipmentCraftSlotBreakdown(state);
ok(slots.capacity===3&&slots.base===3&&slots.max===7,'Fresh account must start with 3 equipment crafting slots and cap at 7');

slots=equipmentCraftSlotBreakdown({...state,account:{...state.account,entitlements:{supporter:true}}});
ok(slots.capacity===4,'Supporter must add one crafting slot');
ok(accountBonusOverview({...state,account:{...state.account,entitlements:{supporter:true}}}).sources.some(row=>row.id==='equipment-craft-slot:supporter'),'Supporter crafting-slot benefit must appear in Account Bonuses');
slots=equipmentCraftSlotBreakdown({...state,account:{...state.account,entitlements:{vip_plus:true}}});
ok(slots.capacity===4,'VIP+ must add one crafting slot');
slots=equipmentCraftSlotBreakdown({...state,account:{...state.account,unlockedCharacterSlots:2}});
ok(slots.capacity===4,'Unlocking character slot #2 must add one crafting slot');
slots=equipmentCraftSlotBreakdown({...state,account:{...state.account,unlockedCharacterSlots:4}});
ok(slots.capacity===5,'Legacy fourth-slot Forge perk must remain earned after roster cap reduction');
slots=equipmentCraftSlotBreakdown({...state,account:{...state.account,unlockedCharacterSlots:4,entitlements:{supporter:true,vip_plus:true}}});
ok(slots.capacity===7&&slots.raw===7,'Progression + VIP+ + Supporter should stack to seven active Forge slots');
const skillMastery=recordAccountProgress({...state,skills:state.skills.map(row=>({...row,xp:totalXpAtLevel(100),level:100}))});
ok(accountSkillLevel(skillMastery)>=1050,'the independent Forge milestone can be earned without a fourth character');
ok(equipmentCraftSlotBreakdown(skillMastery).sources.some(source=>source.id==='account_skill_1050'&&source.earned&&source.slots===1),'1,050 account-skill progression must independently unlock the Forge slot');
const masteredBacktracked={...skillMastery,skills:state.skills,account:{...skillMastery.account,unlockedCharacterSlots:3}};
ok(equipmentCraftSlotBreakdown(masteredBacktracked).capacity===5,'earned 1,050 Forge slot survives reduced skill total and the three-character cap');
ok(equipmentCraftSlotBreakdown(normalizeSave(JSON.parse(JSON.stringify(masteredBacktracked)))).capacity===5,'earned Forge milestone must survive save normalization');


const startingGold=state.character!.gold;
const started1=startEquipmentCraft(state,recipe.id,1000);
ok(started1.job.reservedGold===recipe.gold&&started1.state.character!.gold===startingGold-recipe.gold,'Forge start must deduct and reserve exactly the new 3x Gold cost');
state=started1.state;
const started2=startEquipmentCraft(state,recipe.id,1001);state=started2.state;
const started3=startEquipmentCraft(state,recipe.id,1002);state=started3.state;
const baseActiveState=state;
ok(equipmentCraftingQueue(state).length===3,'Three base slots should allow three parallel equipment crafts');
ok(new Set(equipmentCraftingQueue(state).map(row=>row.id)).size===3,'Parallel identical recipes need unique job IDs');
const fourth=startEquipmentCraft(state,recipe.id,1003);state=fourth.state;
ok(fourth.waiting&&equipmentCraftQueueModel(state,1003).waiting===1,'Fourth base-account craft should reserve and enter the waiting backlog');
for(let i=1;i<MAX_WAITING_EQUIPMENT_CRAFTS;i++)state=startEquipmentCraft(state,recipe.id,1003+i).state;
ok(equipmentCraftQueueModel(state,1010).waiting===MAX_WAITING_EQUIPMENT_CRAFTS,'Base account should support five reserved waiting crafts behind three active slots');
let ninthBlocked=false;try{startEquipmentCraft(state,recipe.id,1010)}catch(error){ninthBlocked=error instanceof Error&&error.message.includes('backlog is full')}
ok(ninthBlocked,'Ninth craft must be blocked when 3 active + 5 waiting positions are occupied');
const fullAvailability=equipmentCraftAvailability(state,recipe.id,1010);
ok(!fullAvailability.ready&&fullAvailability.reason.includes('backlog is full'),'Forge availability must mirror the real full-backlog blocker used by execution');

const supporterState={...prepared(),account:{...prepared().account,entitlements:{supporter:true}}};
let supporterQueue:GameState=supporterState;
for(let i=0;i<4;i++)supporterQueue=startEquipmentCraft(supporterQueue,recipe.id,2000+i).state;
ok(equipmentCraftQueueModel(supporterQueue,2005).active===4,'Supporter account should run four crafts concurrently');

const doneAt=Math.max(...equipmentCraftingQueue(baseActiveState).map(row=>row.completesAtMs));
const finishedModel=equipmentCraftQueueModel(baseActiveState,doneAt);
ok(finishedModel.active===0&&finishedModel.ready===3&&finishedModel.freeSlots===3,'Finished unclaimed jobs must free their active slots');
const fourthAfterFinish=startEquipmentCraft(baseActiveState,recipe.id,doneAt).state;
ok(equipmentCraftQueueModel(fourthAfterFinish,doneAt).active===1,'A new craft may start as soon as earlier jobs finish even before they are claimed');

let earlyClaimBlocked=false;try{claimEquipmentCraft(baseActiveState,equipmentCraftingQueue(baseActiveState)[0].id,1001)}catch(error){earlyClaimBlocked=error instanceof Error&&error.message.includes('still in progress')}
ok(earlyClaimBlocked,'Equipment cannot be claimed before its timer ends');
const smithBefore=baseActiveState.skills.find(row=>row.skillId==='smithing')!.xp;
const claimed=claimEquipmentCraft(baseActiveState,equipmentCraftingQueue(baseActiveState)[0].id,doneAt);
ok(claimed.state.inventory.stacks.some(row=>row.itemId===recipe.output.itemId),'Claiming a finished craft must grant the equipment');
ok(claimed.state.skills.find(row=>row.skillId==='smithing')!.xp===smithBefore+Math.floor(recipe.xp*1.05+1e-9),'Ironwarden Smithing XP, including its 5% affinity, must be awarded on completion, not on reservation');

// Regression: the online bulk command must actually settle multiple ready jobs,
// award every result exactly once, and leave no duplicate claimable rewards.
const bulkClaim=executeGameCommand(baseActiveState,{type:'craft_claim_all'},doneAt,{randomRoll:.5});
ok(bulkClaim.forgeResults?.length===3,'Claim All must return each of three finished equipment results');
ok(equipmentCraftingQueue(bulkClaim.state).length===0,'Claim All must remove only claimed ready jobs');
ok(bulkClaim.contributions.filter(row=>row.kind==='crafting').length===3,'Bulk claim must credit each verified craft');
ok(bulkClaim.state.account.companionUnlockProgress?.EQUIPMENT_CRAFTS===3,'Claim All must count each completed equipment piece toward Forge Automaton');
const bulkRepeat=executeGameCommand(bulkClaim.state,{type:'craft_claim_all'},doneAt,{randomRoll:.5});
ok(bulkRepeat.forgeResults?.length===0&&bulkRepeat.message==='No finished forge jobs','Repeating Claim All must not duplicate rewards');
ok(bulkRepeat.state.account.companionUnlockProgress?.EQUIPMENT_CRAFTS===3,'Repeated Claim All must not duplicate companion crafting progress');

// A full bank must not cause an entire batch to fail and roll back earlier rewards.
const constrained:GameState={...baseActiveState,inventory:{...baseActiveState.inventory,capacity:0},bank:{...baseActiveState.bank,capacity:1}};
const partial=executeGameCommand(constrained,{type:'craft_claim_all'},doneAt,{randomRoll:.5});
ok(partial.forgeResults?.length===1,'Bulk claim should keep the first storable equipment result');
ok(partial.state.account.companionUnlockProgress?.EQUIPMENT_CRAFTS===1,'Blocked forge jobs must not count toward companion recruitment');
ok(equipmentCraftingQueue(partial.state).length===2,'Blocked jobs must remain in the queue');
ok(partial.message?.includes('2 still waiting')===true,'Partial claims must explain how many jobs were blocked');
const recovered=executeGameCommand({...partial.state,bank:{...partial.state.bank,capacity:8}},{type:'craft_claim_all'},doneAt+1,{randomRoll:.5});
ok(recovered.forgeResults?.length===2&&equipmentCraftingQueue(recovered.state).length===0,'Blocked jobs must be claimable after storage is freed');
ok(recovered.state.account.companionUnlockProgress?.EQUIPMENT_CRAFTS===3,'Recovering blocked forge jobs counts the remaining two equipment pieces once');

ok(validateGameCommand({type:'craft_claim',args:{id:'job'}}).type==='craft_claim','Online command validator must accept equipment craft claims');
ok(validateGameCommand({type:'craft_claim_all'}).type==='craft_claim_all','Online command validator must accept claim-all');
let online=prepared();
// Model a previously reserved legacy job, then test authoritative settlement.
const commandStart=startEquipmentCraft(online,recipe.id,3000);
online=commandStart.state;
ok(online.character!.gold===500000-recipe.gold,'Authoritative craft command must charge the same increased gold as the UI');
ok(equipmentCraftingQueue(online).length===1&&!online.inventory.stacks.some(row=>row.itemId===recipe.output.itemId),'Authoritative craft command must reserve equipment instead of granting it instantly');
const commandJob=equipmentCraftingQueue(online)[0];
const commandClaim=executeGameCommand(online,{type:'craft_claim',args:{id:commandJob.id}},commandJob.completesAtMs,{randomRoll:.5});
ok(commandClaim.state.inventory.stacks.some(row=>row.itemId===recipe.output.itemId),'Authoritative claim command must grant finished equipment');
ok(commandClaim.contributions.some(row=>row.kind==='crafting'&&row.contentId===recipe.id),'Verified crafting contribution must occur on completion');
ok(commandClaim.state.account.companionUnlockProgress?.EQUIPMENT_CRAFTS===1,'Claiming one completed equipment craft must advance Forge Automaton recruitment');
const nearAutomaton={...online,skills:online.skills.map(row=>row.skillId==='smithing'?{...row,level:30,xp:totalXpAtLevel(30)}:row),account:{...online.account,companionUnlockProgress:{...online.account.companionUnlockProgress,EQUIPMENT_CRAFTS:499}}};
ok(!nearAutomaton.account.unlockedCombatCompanionIds?.includes('UNIT_010'),'Forge Automaton remains locked before the final equipment craft');
const automatonClaim=executeGameCommand(nearAutomaton,{type:'craft_claim',args:{id:commandJob.id}},commandJob.completesAtMs,{randomRoll:.5});
ok(automatonClaim.state.account.companionUnlockProgress?.EQUIPMENT_CRAFTS===500,'The 500th equipment claim reaches the exact recruitment threshold');
ok(automatonClaim.state.account.unlockedCombatCompanionIds?.includes('UNIT_010'),'Forge Automaton unlocks automatically after 500 equipment claims and Smithing 30');

// Existing players earned per-recipe profession mastery on their completed Forge
// claims, even when the old companion counter was not updated.
const oldHistory=prepared();
const withOldHistory={...oldHistory,skills:oldHistory.skills.map(row=>row.skillId==='smithing'?{...row,level:30,xp:totalXpAtLevel(30)}:row),account:{...oldHistory.account,professionMasteryByAction:{[recipe.id]:{actionId:recipe.id,points:500,updatedAtMs:1000}}}};
const recoveredHistory=refreshCompanions(withOldHistory,1001);
ok(recoveredHistory.account.companionUnlockProgress?.EQUIPMENT_CRAFTS===500,'Existing verified forge history must restore missed recruitment progress');
ok(recoveredHistory.account.unlockedCombatCompanionIds?.includes('UNIT_010'),'Verified historical forge crafts should unlock Forge Automaton automatically');
ok(refreshCompanions(recoveredHistory,1002).account.companionUnlockProgress?.EQUIPMENT_CRAFTS===500,'Historical recovery must be idempotent');
const nonGearRecipe=RECIPES.find(row=>itemDef(row.output.itemId).type!=='gear')!;
const withOtherHistory={...withOldHistory,account:{...withOldHistory.account,professionMasteryByAction:{[nonGearRecipe.id]:{actionId:nonGearRecipe.id,points:600,updatedAtMs:1000}}}};
const otherRecovered=refreshCompanions(withOtherHistory,1001);
ok((otherRecovered.account.companionUnlockProgress?.EQUIPMENT_CRAFTS??0)===0,'Non-equipment crafting must never count toward Forge Automaton');
ok(!otherRecovered.account.unlockedCombatCompanionIds?.includes('UNIT_010'),'Non-equipment crafting alone must not recruit Forge Automaton');

let tailor=createCharacter(newGame(0),tailoringRecipe.classId,'Tailor Queue','male');
tailor={...tailor,character:{...tailor.character!,level:tailoringRecipe.characterLevel,gold:500000},skills:tailor.skills.map(row=>row.skillId==='tailoring'?{...row,level:tailoringRecipe.level,xp:0}:row),inventory:{...tailor.inventory,capacity:60,stacks:tailoringRecipe.inputs.map(input=>({...input,quantity:input.quantity*2}))},bank:{...tailor.bank,capacity:200,stacks:[]}};
const tailorBefore=tailor.skills.find(row=>row.skillId==='tailoring')!.xp,smithBeforeTailor=tailor.skills.find(row=>row.skillId==='smithing')!.xp;
const tailorStarted=startEquipmentCraft(tailor,tailoringRecipe.id,4000);
const tailorClaimed=claimEquipmentCraft(tailorStarted.state,tailorStarted.job.id,tailorStarted.job.completesAtMs,.5);
ok(tailorClaimed.state.skills.find(row=>row.skillId==='tailoring')!.xp===tailorBefore+tailoringRecipe.xp,'Tailoring V33 craft must award Tailoring XP');
ok(tailorClaimed.state.skills.find(row=>row.skillId==='smithing')!.xp===smithBeforeTailor,'Tailoring V33 craft must not award Smithing XP');

const save:any={...supporterQueue,version:6};
const normalized=normalizeSave(save);
ok(normalized.account.entitlements?.supporter===true,'Save normalization must preserve Supporter entitlement');
ok(normalized.account.equipmentCraftingQueue?.length===4,'Save normalization must preserve valid timed crafting jobs');

console.log('PASS: timed equipment crafting uses 3–7 active slots plus a five-job waiting backlog, authoritative timers and completion claims');
// A UI forecast is tied to one immutable state/time and can be reused by its
// recipe availability checks; reservation reducers still validate their own state.
const sharedState=prepared(),sharedNow=999,sharedQueue=equipmentCraftQueueModel(sharedState,sharedNow);let forecasts=0;
const provider=()=>{forecasts++;return sharedQueue;};
ok(JSON.stringify(equipmentCraftAvailability(sharedState,recipe.id,sharedNow,provider))===JSON.stringify(equipmentCraftAvailability(sharedState,recipe.id,sharedNow)),'Shared forge forecast does not change availability');
ok(forecasts===1,'Affordability-ready check uses one forecast');
ok(!equipmentCraftAvailability({...sharedState,character:{...sharedState.character!,gold:0}},recipe.id,sharedNow,provider).ready&&forecasts===1,'Unaffordable recipe does not build a queue forecast');
