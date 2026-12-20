import {createNativeSustenanceV2} from '../src/core/native-solo-sustenance-v2';
import {createNativeSoloSupportV2} from '../src/core/native-solo-support-v2';
import {createNativeSoloDefenseV2,nativeWardDamageRatioV2} from '../src/core/native-solo-defense-v2';
import {createNativeSoloOffenseV2,nativeSoloNegativeCategoriesV2,nativeDebuffIdsV2,freshNativeDebuffApplicationV2,extendNativeDebuffV2} from '../src/core/native-solo-offense-v2';
import {regionalHuntPlan} from '../src/core/ordinary-hunt';
import {nextHuntGemRewardVersionV2,GEM_TRANSITION_ENABLED_V2} from '../src/content/gem-transition-v2';
import {upgradeGuideText} from '../src/i18n/upgrade-guide';
import {createCharacter,newGame} from '../src/core/game';
import {draftCraftedGearInstance} from '../src/core/crafted-gear-instances';
import {equippedCanonicalSocketsV1} from '../src/core/gem-progression-v1';
import {equippedCanonicalStatGemBonusesV1,equippedGemBonuses,equippedEffectGemBonuses,gearEnhancement,normalizeEnhancementGemSlots,replaceGem,socketGem,unsocketGem} from '../src/core/equipment-enhancement';
import {startGemCombine,startGemRefinement,claimForgeJob,equipmentCraftQueueModel,normalizeEquipmentCraftingQueue,gemBatchCapacity} from '../src/core/equipment-crafting-queue';
import {availableGemCombinesV1,availableGemRefinementsV1,availableGemResearchV1,claimResonanceCacheV1,dismantleGemV1,gemCodexRowsV1,gemCombineRecipeIdV1,gemCombineSuccessPercentV1,gemCombineSucceededV1,gemRefineRecipeIdV1,GEM_REFINE_COSTS_V1,formatGemValueV1,recommendedEffectFamiliesV1,researchEffectGemV1,resonanceCacheStatusV1,resonanceForFamilyV1} from '../src/core/gem-progression-v1';
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {itemDef} from '../src/content/items';
import {gemRollPercentFromUnitV1,gemRolledValueV1,gemValueRangeV1} from '../src/content/gems-v1';
import {executeGameCommand} from '../src/core/game-commands';
import {totalXpAtLevel} from '../src/core/progression';
import {RECIPES} from '../src/content/skills';
import {MONSTERS,nativeMonsterRewardPreviewV2,monsterRewardDisplayV2} from '../src/content/monsters';
import {nativeGemRewardItemIdV2,settleHuntGemRewardRowsV2,nativeGemDropDisplayRowsV2} from '../src/content/gem-reward-identities-v2';
import {gemPouch,gemStorageQuantity} from '../src/core/gem-pouch';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
const t1Ironwarden=V33_EQUIPMENT_RECIPES.filter(row=>row.classId==='IRONWARDEN'&&row.v33EquipmentTier==='T1');
const gearFor=(slot:string)=>t1Ironwarden.find(row=>itemDef(row.output.itemId).slot===slot)!.output.itemId;
const offhandId=gearFor('offhand'),ringId=gearFor('ring'),chestId=gearFor('chest');
let state=createCharacter(newGame(1),'IRONWARDEN','Gem Tester','male');
state={...state,character:{...state.character!,gold:250000,equipment:{...state.character!.equipment,weapon:'basic_sword',offhand:offhandId,ring:ringId,chest:chestId},gearEnhancements:{}},inventory:{...state.inventory,capacity:80,stacks:[
 ...state.inventory.stacks,
 {itemId:'gem:effect_bulwark:g1',quantity:5},
 {itemId:'gem:effect_retaliation:g1',quantity:1},
 {itemId:'gem:stat_might:g1',quantity:3},
 {itemId:'raw_gem:stat_vitality:g1',quantity:1},
 {itemId:'raw_gem:effect_flow:g2',quantity:1},
 {itemId:'WISP_DUST',quantity:10},
 {itemId:'GEM_DUST',quantity:100},
 {itemId:'REGIONAL_CATALYST',quantity:2},
 {itemId:'RADIANT_CATALYST',quantity:1},
]}};

state=socketGem(state,'basic_sword','gem:effect_bulwark:g1');
state=socketGem(state,offhandId,'gem:effect_bulwark:g1');
state=socketGem(state,ringId,'gem:effect_bulwark:g1');
ok(resonanceForFamilyV1(state,'effect_bulwark').resonance===3,'Three matching Effect Gems should reach Resonance III');
let capBlocked=false;try{socketGem(state,chestId,'gem:effect_bulwark:g1')}catch{capBlocked=true}
ok(capBlocked,'A fourth matching Effect Gem must be rejected across equipped gear');

const oldBulwarkCount=gemStorageQuantity(state,'gem:effect_bulwark:g1');
state=replaceGem(state,'basic_sword','gem:effect_retaliation:g1');
ok(gearEnhancement(state,'basic_sword').effectGemId==='gem:effect_retaliation:g1','Replace should atomically swap the Effect Gem');
const returnedBulwark=gemStorageQuantity(state,'gem:effect_bulwark:g1');
ok(returnedBulwark===oldBulwarkCount,'Replacing a gem destroys the previous gem without returning it to storage');
ok(resonanceForFamilyV1(state,'effect_bulwark').resonance===2,'Replacing one copy should reduce Resonance');

const recs=recommendedEffectFamiliesV1(state,'IRONWARDEN');
ok(recs.some(row=>row.family.familyId==='effect_bulwark'&&row.score>0),'Ironwarden recommendations should include Bulwark');
const codex=gemCodexRowsV1(state);
ok(codex.length===32,'Codex should expose all 32 canonical gem families');
ok(codex.find(row=>row.family.familyId==='stat_vitality')?.raw.some(row=>row.grade===1&&row.quantity===1),'Codex should expose owned unrefined gems separately from socketable gems');
let rawSocketBlocked=false;try{socketGem(state,'basic_sword','raw_gem:stat_vitality:g1')}catch{rawSocketBlocked=true}
ok(rawSocketBlocked,'Unrefined gems must never be socketable');
const refinement=availableGemRefinementsV1(state).find(row=>row.recipe.familyId==='stat_vitality'&&row.recipe.grade===1);
ok(Boolean(refinement?.ready),'Owned Grade I raw gem with reagents should be refinement-ready at Enchanting level 1');
// A batch command fails as a whole when any one job cannot start, so the batch
// size a screen offers must be exactly what the start rules accept.
{
 const recipe=refinement!.recipe,refineArgs=(quantity:number)=>({type:'gem_refine',args:{familyId:recipe.familyId,grade:recipe.grade,quantity}});
 ok(gemBatchCapacity(state,recipe.id,'refine',500)===1,'One unrefined gem allows a batch of exactly one');
 const stocked={...state,character:{...state.character!,gold:state.character!.gold+recipe.gold*40},
  inventory:{...state.inventory,stacks:[...state.inventory.stacks,...recipe.inputs.map(input=>({itemId:input.itemId,quantity:input.quantity*40}))]}};
 const capacity=gemBatchCapacity(stocked,recipe.id,'refine',500);
 ok(capacity>1&&capacity<40,'With ample gems, Gold and reagents the Forge slots and backlog set the limit, got '+capacity);
 ok(executeGameCommand(stocked,refineArgs(capacity),500).state.account.equipmentCraftingQueue!.length===capacity,'A batch at the reported limit queues every job');
 let overLimitRejected=false;try{executeGameCommand(stocked,refineArgs(capacity+1),500)}catch{overLimitRejected=true}
 ok(overLimitRejected,'One more than the reported limit is rejected as a whole');
 const twoJobsOfGold={...stocked,character:{...stocked.character!,gold:recipe.gold*2}};
 ok(gemBatchCapacity(twoJobsOfGold,recipe.id,'refine',500)===Math.min(2,capacity),'Gold for two jobs limits the batch to two');
}
for(const [grade,xp] of [[1,110],[2,260],[3,720],[4,1620],[5,3620]] as const){
 ok(GEM_REFINE_COSTS_V1[grade].xp===xp,`Refining Grade ${grade} gems should grant the previous reward plus 20 XP`);
}
const enchantingBeforeRefine=state.skills.find(row=>row.skillId==='enchanting')!.xp;
const refineStarted=startGemRefinement(state,gemRefineRecipeIdV1('stat_vitality',1),500);
const refineClaimed=claimForgeJob(refineStarted.state,refineStarted.job.id,refineStarted.job.completesAtMs);
state=refineClaimed.state;
ok(gemPouch(state).stacks.some(row=>row.itemId==='gem:stat_vitality:g1'),'Refinement should create the socketable gem of the same family and grade');
ok(!state.inventory.stacks.some(row=>row.itemId==='raw_gem:stat_vitality:g1'),'Refinement should consume the unrefined gem');
ok(state.skills.find(row=>row.skillId==='enchanting')!.xp===enchantingBeforeRefine+110,'Gem refinement should award 20 extra Enchanting XP on completion');
// Check the recipe gate while a loose Grade I Effect Gem still exists.
const lockedEffect=availableGemCombinesV1(state).find(row=>row.recipe.familyId==='effect_bulwark'&&row.recipe.fromGrade===1);
ok(Boolean(lockedEffect&&!lockedEffect.recipeReady),'Effect Gem combining must remain locked until its recipe is discovered');

const dustBefore=state.inventory.stacks.filter(row=>row.itemId==='GEM_DUST').reduce((sum,row)=>sum+row.quantity,0);
state=dismantleGemV1(state,'gem:effect_bulwark:g1',1);
const dustAfter=state.inventory.stacks.filter(row=>row.itemId==='GEM_DUST').reduce((sum,row)=>sum+row.quantity,0);
ok(dustAfter===dustBefore+1,'Dismantling a Cut gem should return exactly 1 Gem Dust');
// Dismantling must never bypass the recipe unlock, even when an entry is still visible.
ok(!availableGemCombinesV1(state).some(row=>row.recipe.familyId==='effect_bulwark'&&row.recipe.fromGrade===1&&row.ready),'Dismantling must not unlock Effect Gem combining');
ok(MONSTERS.some(monster=>monster.level>=4&&monster.level<=25&&monster.drops.some(drop=>drop.itemId.startsWith('raw_gem:')&&drop.itemId.endsWith(':g1'))),'Asterfall combat should provide an early unrefined Grade I gem path');
// Assert final normalized hunt rates (raw gems are materials; legacy shards are gems).
const ordinaryRawGemDrops=MONSTERS.filter(m=>!m.boss).flatMap(m=>m.drops.filter(d=>d.itemId.startsWith('raw_gem:')&&d.itemId.endsWith(':g1')));
ok(ordinaryRawGemDrops.length>0&&ordinaryRawGemDrops.every(d=>d.chance>0&&d.chance<=.0015*.5*.95+1e-12&&d.min===1&&d.max===1),'Ordinary raw Grade I gems must stay within the reduced normalized base drop envelope');
const legacyShardIds=new Set(['EMBER_SHARD','WARD_SHARD','VITALITY_SHARD']);
const ordinaryLegacyShardDrops=MONSTERS.filter(m=>!m.boss).flatMap(m=>m.drops.filter(d=>legacyShardIds.has(d.itemId)));
ok(ordinaryLegacyShardDrops.every(d=>d.chance<=.001*.95+1e-12&&d.min===1&&d.max===1),'Legacy shard drops must not bypass the ordinary gem supply reduction');
let researchState={...state,skills:state.skills.map(row=>row.skillId==='enchanting'?{...row,level:25,xp:totalXpAtLevel(25)}:row)};
const researchBeforeDust=researchState.inventory.stacks.find(row=>row.itemId==='GEM_DUST')?.quantity??0,researchBeforeGold=researchState.character!.gold,researchBeforeXp=researchState.skills.find(row=>row.skillId==='enchanting')!.xp;
ok(availableGemResearchV1(researchState).some(row=>row.family?.familyId==='effect_flow'&&row.ready),'Found Effect Gem family should become researchable at Enchanting 25');
researchState=researchEffectGemV1(researchState,'effect_flow');
ok(researchState.account.unlockedKnowledgeIds?.includes('recipe_gem_flow'),'Research should permanently unlock the Effect Gem combine recipe');
ok(!researchState.inventory.stacks.some(row=>row.itemId==='raw_gem:effect_flow:g2'),'Research should consume the lowest-grade owned unrefined family gem');
ok((researchState.inventory.stacks.find(row=>row.itemId==='GEM_DUST')?.quantity??0)===researchBeforeDust-10,'Research should consume 10 Gem Dust');
ok(researchState.character!.gold===researchBeforeGold-2500,'Research should consume 2,500 Gold');
ok(researchState.skills.find(row=>row.skillId==='enchanting')!.xp===researchBeforeXp+600,'Research should grant one-time Enchanting XP');
ok(formatGemValueV1('stat_vitality',4).includes('3.75%'),'V2 Flawless Vitality displays the exact 3.75% bonus');
ok(formatGemValueV1('stat_might',1).includes('1% Attack'),'V2 Cut Might displays +1% Attack');
ok(formatGemValueV1('stat_precision',2).includes('0.55 pp'),'Precision uses percentage points, not percentage multipliers');
const regionalCatalystRecipe=RECIPES.find(row=>row.id==='ENCHANT_REGIONAL_CATALYST'),radiantCatalystRecipe=RECIPES.find(row=>row.id==='ENCHANT_RADIANT_CATALYST');
ok(regionalCatalystRecipe?.level===70&&regionalCatalystRecipe.inputs.some(row=>row.itemId==='FROSTMARCH_BOTANICAL_ESSENCE'),'Enchanting 70 should synthesize Regional Catalysts from Frostmarch botanical essence');
ok(radiantCatalystRecipe?.level===90&&radiantCatalystRecipe.inputs.some(row=>row.itemId==='ASHLANDS_BOTANICAL_ESSENCE'),'Enchanting 90 should synthesize Radiant Catalysts from Ashlands botanical essence');
state={...state,account:{...state.account,unlockedKnowledgeIds:[...(state.account.unlockedKnowledgeIds??[]),'recipe_gem_bulwark']}};
ok(availableGemCombinesV1(state).some(row=>row.recipe.familyId==='effect_bulwark'&&row.recipe.fromGrade===1&&row.recipeReady),'Discovered Effect Gem recipe should unlock the forge family account-wide');
const recipeId=gemCombineRecipeIdV1('stat_might',1);
for(const [grade,expected] of [[1,90],[2,80],[3,70],[4,60],[5,55],[6,50],[7,45],[14,10]] as const)
 ok(gemCombineSuccessPercentV1(grade)===expected,'Combine success progression must match declared odds for grade '+grade);
ok(gemCombineSucceededV1(1,.899999)&&!gemCombineSucceededV1(1,.9),'Gem rolls must honor exact odds boundaries');
ok(availableGemCombinesV1(state).some(row=>row.recipe.id===recipeId&&!row.skillReady),'Gem combining should expose its Enchanting level requirement');
state={...state,skills:state.skills.map(row=>row.skillId==='enchanting'?{...row,level:60,xp:totalXpAtLevel(60)}:row)};
ok(availableGemCombinesV1(state).some(row=>row.recipe.id===recipeId&&row.ready),'Owned three Cut Might Gems should be combine-ready once the Enchanting gate is met');
const enchantingBeforeCombine=state.skills.find(row=>row.skillId==='enchanting')!.xp;
const started=startGemCombine(state,recipeId,1000);
ok(started.recipe.successChancePercent===90&&started.job.combineSuccessChancePercent===90,'New G1 merge jobs must freeze 90% odds at enqueue');
ok(started.seconds===300,'Cut to Polished base combine should take five minutes without speed modifiers');
ok(equipmentCraftQueueModel(started.state,1000).jobs.some(job=>job.id===started.job.id),'Gem combine must occupy the shared equipment forge queue');
const claimed=claimForgeJob(started.state,started.job.id,started.job.completesAtMs,.1);
ok(gemPouch(claimed.state).stacks.some(row=>row.itemId===(GEM_TRANSITION_ENABLED_V2?'gem:stat2_might:g2':'gem:stat_might:g2')),'Claiming a gem forge job should award the upgraded gem');
ok(claimed.state.skills.find(row=>row.skillId==='enchanting')!.xp===enchantingBeforeCombine+140,'Gem combining should award Enchanting XP');
ok(claimed.kind==='gem'&&claimed.gemSucceeded,'A low trusted roll should succeed');
const failedStart=startGemCombine(state,recipeId,2000);
const failed=claimForgeJob(failedStart.state,failedStart.job.id,failedStart.job.completesAtMs,.999);
ok(failed.kind==='gem'&&!failed.gemSucceeded,'A high trusted roll should fail a 90% merge');
ok(gemPouch(failed.state).stacks.find(row=>row.itemId==='gem:stat_might:g1')?.quantity===2,'Failed merge must return two gems, consuming one');
ok(!gemPouch(failed.state).stacks.some(row=>row.itemId===(GEM_TRANSITION_ENABLED_V2?'gem:stat2_might:g2':'gem:stat_might:g2')),'Failed merge must not mint the upgraded gem');
ok(failed.state.character!.gold===state.character!.gold-failedStart.recipe.gold,'Failed merge must still charge Gold');
ok(equipmentCraftQueueModel(failed.state,failedStart.job.completesAtMs).jobs.every(row=>row.id!==failedStart.job.id),'Failed merge must settle and leave the queue');
const legacyStart=startGemCombine(state,recipeId,3000);
const legacyMergeState={...legacyStart.state,account:{...legacyStart.state.account,equipmentCraftingQueue:[{...legacyStart.job,combineSuccessChancePercent:undefined}]}};
const legacyClaim=claimForgeJob(legacyMergeState,legacyStart.job.id,legacyStart.job.completesAtMs,.999);
ok(legacyClaim.kind==='gem'&&legacyClaim.gemSucceeded,'Already queued pre-change merges must remain guaranteed');
const badSnapshot={...legacyStart.job,combineSuccessChancePercent:-20};
ok(normalizeEquipmentCraftingQueue([badSnapshot])[0]?.combineSuccessChancePercent===90,'A damaged odds snapshot must fall back to configured odds, not legacy guaranteed success');
let rejectedInvalidMergeRoll=false;
try{claimForgeJob(failedStart.state,failedStart.job.id,failedStart.job.completesAtMs,1)}catch{rejectedInvalidMergeRoll=true}
ok(rejectedInvalidMergeRoll,'Invalid server-provided merge rolls must be rejected before settlement');

const cacheNow=Date.UTC(2026,8,21,12),cacheWeek='2026-09-21';
const cacheReadyState={...claimed.state,account:{...claimed.state.account,resonanceCache:{weekKey:cacheWeek,liveClears:3,claimed:false,effectChoices:['effect_bulwark','effect_mercy','effect_flow'],dustReward:31,regionalCatalysts:1,radiantCatalysts:1}}};
ok(resonanceCacheStatusV1(cacheReadyState,cacheNow).ready,'Three Live clears with server-authored choices should make the weekly cache ready');
const cacheDustBefore=cacheReadyState.inventory.stacks.filter(row=>row.itemId==='GEM_DUST').reduce((sum,row)=>sum+row.quantity,0)+cacheReadyState.bank.stacks.filter(row=>row.itemId==='GEM_DUST').reduce((sum,row)=>sum+row.quantity,0);
const cacheState=claimResonanceCacheV1(cacheReadyState,'effect_bulwark',cacheNow);
ok(gemPouch(cacheState).stacks.some(row=>row.itemId==='raw_gem:effect_bulwark:g3'),'Resonance Cache choice should settle an unrefined Grade III Effect Gem');
const cacheDustAfter=cacheState.inventory.stacks.filter(row=>row.itemId==='GEM_DUST').reduce((sum,row)=>sum+row.quantity,0)+cacheState.bank.stacks.filter(row=>row.itemId==='GEM_DUST').reduce((sum,row)=>sum+row.quantity,0);
ok(cacheDustAfter===cacheDustBefore+31,'Resonance Cache should settle its pre-rolled Gem Dust');
let doubleClaimBlocked=false;try{claimResonanceCacheV1(cacheState,'effect_mercy',cacheNow)}catch{doubleClaimBlocked=true}ok(doubleClaimBlocked,'Resonance Cache must be single-claim per UTC week');

// Grindstone-style values: trusted roll, durable socket state, best-of reapply,
// backward-compatible gems, and gameplay modifiers share one authored value.
const might='gem:stat_might:g1';
const range=gemValueRangeV1('stat_might',1);
ok(Math.abs(range.min-.008)<1e-10&&Math.abs(range.max-.012)<1e-10,'V2 Cut Might rolls from +0.8% to +1.2% Attack');
ok(gemRollPercentFromUnitV1(0)===80&&gemRollPercentFromUnitV1(.999999)===120&&gemRollPercentFromUnitV1(.5)===100,'Nine roll outcomes cover minimum, midpoint and maximum inclusively');
ok(Math.abs(gemRolledValueV1('stat_might',1,120)-.012)<1e-10,'Rolled Attack uses the actual grade value and multiplier');
let rollState=createCharacter(newGame(1),'IRONWARDEN','Roll Tester','male');
rollState={...rollState,character:{...rollState.character!,equipment:{...rollState.character!.equipment,weapon:'basic_sword'},gold:10000,gearEnhancements:{}},inventory:{...rollState.inventory,stacks:[{itemId:might,quantity:5}]}};
const minSocket=socketGem(rollState,'basic_sword',might,0);
ok(gearEnhancement(minSocket,'basic_sword').statGemRollPercent===80,'First socket persists its own actual minimum roll');
ok(Math.abs((equippedCanonicalStatGemBonusesV1(minSocket).statPercent.attack??0)-.008)<1e-10,'Combat stats use the saved roll, not the old fixed grade value');
const improved=replaceGem(minSocket,'basic_sword',might,.85);
ok(gearEnhancement(improved,'basic_sword').statGemRollPercent===115,'A duplicate gem reroll can improve a low roll');
ok(gemStorageQuantity(improved,might)===3,'A reroll consumes exactly one duplicate without returning the previously socketed gem');
const noDowngrade=replaceGem(improved,'basic_sword',might,0);
ok(gearEnhancement(noDowngrade,'basic_sword').statGemRollPercent===115,'Bad rerolls consume the copy but never lower a high roll');
ok(gemStorageQuantity(noDowngrade,might)===2,'Failed improvement still spends exactly one gem');
const perfected=replaceGem(noDowngrade,'basic_sword',might,.999999);
ok(gearEnhancement(perfected,'basic_sword').statGemRollPercent===120,'A final reroll can perfect the socket');
const countAtMax=gemStorageQuantity(perfected,might);
let maxBlocked=false;try{replaceGem(perfected,'basic_sword',might,0)}catch(error){maxBlocked=String(error).includes('maximum roll')}
ok(maxBlocked&&gemStorageQuantity(perfected,might)===countAtMax,'A perfected socket cannot waste another gem on a pointless reroll');
let blockedExtraction=false;
try{unsocketGem(perfected,'basic_sword',0)}catch(error){blockedExtraction=String(error).includes('cannot be extracted')}
ok(blockedExtraction,'Installed gems can never be extracted');
ok(gemStorageQuantity(perfected,might)===countAtMax&&gearEnhancement(perfected,'basic_sword').statGemRollPercent===120,'Rejected extraction preserves the installed gem and its roll');
const incompatibleLegacy=normalizeEnhancementGemSlots({rank:0,failures:0,gemIds:[might],statGemRollPercent:120});
ok(incompatibleLegacy.statGemId===might&&incompatibleLegacy.statGemRollPercent===undefined,'A legacy gemIds fallback must not inherit a roll from an unrelated former socket');
const compatibleLegacy=normalizeEnhancementGemSlots({rank:0,failures:0,statGemId:might,statGemRollPercent:110,gemIds:[]});
ok(compatibleLegacy.statGemRollPercent===110,'A valid existing named socket retains its saved roll');
const legacyState={...rollState,character:{...rollState.character!,gearEnhancements:{basic_sword:{rank:0,failures:0,statGemId:might,gemIds:[]}}}};
ok(Math.abs((equippedCanonicalStatGemBonusesV1(legacyState).statPercent.attack??0)-.01)<1e-10,'Existing unrolled Might sockets default to 100% of the V2 Attack grade');

const legacyRollBase={...rollState,inventory:{...rollState.inventory,stacks:[{itemId:'EMBER_SHARD',quantity:5},{itemId:'SWIFT_SIGIL',quantity:4}]}};
const legacyLow=socketGem(legacyRollBase,'basic_sword','EMBER_SHARD',0);
ok(gearEnhancement(legacyLow,'basic_sword').statGemRollPercent===80,'Legacy shard sockets now store the 80% minimum roll');
ok(Math.abs(equippedGemBonuses(legacyLow).attack-.016)<1e-10,'Legacy Ember Shard applies +1.6% Attack at an 80% roll');
const legacyHigh=replaceGem(legacyLow,'basic_sword','EMBER_SHARD',.999999);
ok(gearEnhancement(legacyHigh,'basic_sword').statGemRollPercent===120,'Legacy duplicate shards can reroll up to 120%');
ok(Math.abs(equippedGemBonuses(legacyHigh).attack-.024)<1e-10,'Legacy Ember Shard applies +2.4% Attack at a 120% roll');

const legacyEffectLow=socketGem(legacyHigh,'basic_sword','SWIFT_SIGIL',0);
ok(gearEnhancement(legacyEffectLow,'basic_sword').effectGemRollPercent===80,'Legacy Effect Sigil stores its own roll');
ok(Math.abs(equippedEffectGemBonuses(legacyEffectLow).combat_speed-.016)<1e-10,'Legacy Swift Sigil applies +1.6% Combat Speed at an 80% roll');
const legacyEffectImproved=replaceGem(legacyEffectLow,'basic_sword','SWIFT_SIGIL',.999999);
ok(Math.abs(equippedEffectGemBonuses(legacyEffectImproved).combat_speed-.024)<1e-10,'Legacy effect reroll improves the active combat modifier to +2.4%');
const legacyExisting={...legacyRollBase,character:{...legacyRollBase.character!,gearEnhancements:{
 basic_sword:{rank:0,failures:0,statGemId:'EMBER_SHARD',effectGemId:'SWIFT_SIGIL',gemIds:[]},
}}};
ok(Math.abs(equippedGemBonuses(legacyExisting).attack-.02)<1e-10,'Existing socketed legacy shards retain original 100% bonuses');
ok(Math.abs(equippedEffectGemBonuses(legacyExisting).combat_speed-.02)<1e-10,'Existing socketed legacy sigils retain original 100% effects');
const trustedLegacy=executeGameCommand(legacyRollBase,{type:'socket',args:{id:'basic_sword',gemId:'EMBER_SHARD'}},1000,{randomRoll:0}).state;
ok(gearEnhancement(trustedLegacy,'basic_sword').statGemRollPercent===80,'Authoritative legacy sockets persist the trusted server roll');

let untrusted=false;try{executeGameCommand(rollState,{type:'socket',args:{id:'basic_sword',gemId:might}},1000)}catch(error){untrusted=String(error).includes('trusted_random_required')}
ok(untrusted,'Online authoritative socket commands must reject a missing server random roll');
const serverSocket=executeGameCommand(rollState,{type:'socket',args:{id:'basic_sword',gemId:might}},1000,{randomRoll:1/9-1e-9}).state;
ok(gearEnhancement(serverSocket,'basic_sword').statGemRollPercent===80,'Trusted server command snapshots the exact roll');
const serverImprove=executeGameCommand(serverSocket,{type:'replace_socket',args:{id:'basic_sword',gemId:might}},1000,{randomRoll:.999999}).state;
ok(gearEnhancement(serverImprove,'basic_sword').statGemRollPercent===120,'Authoritative duplicate-gem command honors best-of improvement');

console.log('PASS: Enchanting refinement, research, permanent sockets, catalyst synthesis, Resonance Cache and shared forge queue');

for(const language of ['en','de','es','nl','it','fr','ru','tr'] as const){
 const copy=upgradeGuideText(language,'Merge success: {chance}% · Failure: 1 gem lost, 2 returned. Gold and reagents spent.',{chance:gemCombineSuccessPercentV1(1)});
 ok(copy.includes('90')&&!copy.includes('{chance}'),'localized merge risk uses actual recipe odds: '+language);
 const context=upgradeGuideText(language,'Faith Lv. {level} · {water} Holy Water · {selected}/{total} blessings equipped',{level:10,water:17,selected:2,total:4});
 ok(context.includes('17')&&context.includes('2/4')&&!context.includes('{level}'),'Faith guide interpolation: '+language);
}

for(const monster of MONSTERS){
 const preview=nativeMonsterRewardPreviewV2(monster);
 ok(preview.length===monster.drops.length,'Every independent monster drop ticket is retained');
 preview.forEach((row,i)=>{const old=monster.drops[i];ok(row.chance===old.chance&&row.min===old.min&&row.max===old.max,'Monster gem migration must not change quantity or odds');ok(row.itemId===nativeGemRewardItemIdV2(old.itemId),'Preview item identity must be canonical');});
}
ok(nativeGemRewardItemIdV2('EMBER_SHARD')==='raw_gem:stat2_might:g1','Shard successor is Grade I raw');
ok(nativeGemRewardItemIdV2('WARDHEART_GEM')==='raw_gem:stat2_fortitude:g3','Heart successor is Grade III raw');
ok(nativeGemRewardItemIdV2('OATHGLASS_SHARD')==='OATHGLASS_SHARD','Unrelated materials are not gem rewards');
const nativeCacheReady={...cacheReadyState,account:{...cacheReadyState.account,resonanceCache:{...cacheReadyState.account.resonanceCache,effectChoices:['effect2_bulwark','effect2_mercy','effect2_cadence']}}};
ok(resonanceCacheStatusV1(nativeCacheReady,cacheNow).ready,'Native server-issued cache remains claimable');
const nativeCacheClaim=claimResonanceCacheV1(nativeCacheReady,'effect2_bulwark',cacheNow);
ok(gemStorageQuantity(nativeCacheClaim,'raw_gem:effect2_bulwark:g3')===gemStorageQuantity(nativeCacheReady,'raw_gem:effect2_bulwark:g3')+1,'Native cache pays the exact stored choice');
ok(gemStorageQuantity(nativeCacheClaim,'raw_gem:effect_bulwark:g3')===gemStorageQuantity(nativeCacheReady,'raw_gem:effect_bulwark:g3'),'Native cache never converts old holdings');
let nativeReplayBlocked=false;try{claimResonanceCacheV1(nativeCacheClaim,'effect2_mercy',cacheNow)}catch{nativeReplayBlocked=true}ok(nativeReplayBlocked,'Native cache remains single-claim');

// Retire obsolete socket sigils, without touching unrelated crafting items.
ok(nativeGemRewardItemIdV2('SWIFT_SIGIL')==='raw_gem:effect2_cadence:g1','Swift Sigil keeps historical Flow/Cadence effect lineage');
ok(nativeGemRewardItemIdV2('BOSSBANE_SIGIL')==='raw_gem:effect2_predator:g1','Bossbane maps to Predator');
ok(nativeGemRewardItemIdV2('BULWARK_SIGIL')==='raw_gem:effect2_bulwark:g1','Bulwark maps to Bulwark');
ok(nativeGemRewardItemIdV2('REGENT_SIGIL')==='REGENT_SIGIL','Unrelated Regent Sigil remains a material');

// Versioned post-roll projection must preserve existing reservations and all
// independent ticket quantities even when two predecessor families merge.
const gemTickets=[{itemId:'WARD_SHARD',quantity:1},{itemId:'raw_gem:stat_iron:g1',quantity:2},{itemId:'RENEWAL_SIGIL',quantity:1},{itemId:'OATHGLASS_SHARD',quantity:4}];
const gemTicketsBefore=JSON.stringify(gemTickets);
ok(JSON.stringify(settleHuntGemRewardRowsV2(gemTickets,undefined))===gemTicketsBefore,'Unversioned old hunt settles original IDs');
ok(JSON.stringify(settleHuntGemRewardRowsV2(gemTickets,1))===gemTicketsBefore,'Frozen legacy hunt remains legacy');
const newGemTickets=settleHuntGemRewardRowsV2(gemTickets,2);
ok(newGemTickets[0].itemId==='raw_gem:stat2_fortitude:g1'&&newGemTickets[1].itemId===newGemTickets[0].itemId&&newGemTickets[1].quantity===2,'Merged tickets retain independent original amounts');
ok(newGemTickets[2].itemId==='raw_gem:effect2_mercy:g1'&&newGemTickets[3].itemId==='OATHGLASS_SHARD','Retired sigil is mapped, ordinary materials unchanged');
ok(JSON.stringify(gemTickets)===gemTicketsBefore,'Settlement projection cannot mutate prior reward rows');

ok(nextHuntGemRewardVersionV2(undefined,1000,2000,2)===2,'An old continuing hunt adopts native rewards after its original pending interval settles');
ok(nextHuntGemRewardVersionV2(1,1000,1000,2)===1,'Zero-time claim cannot advance reward version');
ok(nextHuntGemRewardVersionV2(2,1000,2000,1,false)===2,'Soft pause retains native continuing hunts');
ok(nextHuntGemRewardVersionV2(2,1000,1000,1,true)===2,'Explicit pause cannot reclassify a zero-time claim');
ok(nextHuntGemRewardVersionV2(2,1000,999,1,true)===2,'Explicit pause cannot reclassify a backwards cursor');
ok(nextHuntGemRewardVersionV2(2,1000,2000,1,true)===1,'Explicit pause selects legacy only for the next unsettled interval');
ok(nextHuntGemRewardVersionV2(2,1000,2000,2,true)===1,'Explicit pause overrides new native generation');
ok(nextHuntGemRewardVersionV2(undefined,1000,2000,1,true)===undefined,'Unversioned legacy interval is not rewritten during pause');
ok(nextHuntGemRewardVersionV2(1,2000,2000,2,false)===1,'Resume cannot reclassify a zero-time claim');
ok(nextHuntGemRewardVersionV2(1,2000,3000,2,false)===2,'Resume selects native only after the prior legacy interval settles');

// Solo damage families: encounter-clock and real HP thresholds, not a
// permanent character stat bonus. Rank III opening refreshes only once.
const eq=(a:number,b:number,msg:string)=>ok(Math.abs(a-b)<1e-9,msg);
const execGem=createNativeSoloOffenseV2({execution:{rank:3,value:.054}},0,'normal');
eq(execGem.multiplier(1000,35,100),1,'Execution strict threshold');
eq(execGem.multiplier(1000,34,100),1.054,'Execution rank II threshold');
eq(execGem.multiplier(1000,14,100),1.0675,'Execution rank III low HP gain');
const predGem=createNativeSoloOffenseV2({predator:{rank:3,value:.039,openingValue:.036}},2000,'boss');
eq(predGem.multiplier(2000,100,100),1.075,'Predator opening plus boss damage');
predGem.directHit(3000);eq(predGem.multiplier(3000,90,100),1.0828,'First-hit boost applies to subsequent damage');
eq(predGem.multiplier(12000,60,100),1.039,'Opening and first-hit boost expire');
predGem.bossPhase(15000);eq(predGem.multiplier(15000,60,100),1.075,'Phase refresh once');
predGem.bossPhase(26000);eq(predGem.multiplier(26000,20,100),1.039,'Second phase cannot refresh');
const predNormal=createNativeSoloOffenseV2({predator:{rank:1,value:.013,openingValue:.012}},0,'normal');
eq(predNormal.multiplier(1000,100,100),1.012,'Opening applies to normal enemies');
eq(predNormal.multiplier(8000,100,100),1,'Normal enemies receive no permanent Predator damage');
const soloGemPlan={zone:'Greenfields',monsterHp:1000,playerHit:50,hitChance:.95,critChance:0,critMultiplier:1.5,haste:0,tempo:1,enemyHaste:0,environmentTimeMultiplier:1,seed:'native-solo-offense-test'};
const soloBase=regionalHuntPlan(soloGemPlan),soloNative=regionalHuntPlan({...soloGemPlan,nativeSoloOffense:{execution:{rank:3,value:.054}}});
ok(soloNative.strikes.filter(x=>x.actor==='player').reduce((n,x)=>n+x.damage,0)===1000,'Native damage cannot overkill or invent HP');
ok(soloNative.cycleSeconds<=soloBase.cycleSeconds,'Execution must not slow the deterministic encounter');
ok(JSON.stringify(soloNative)===JSON.stringify(regionalHuntPlan({...soloGemPlan,nativeSoloOffense:{execution:{rank:3,value:.054}}})),'Native hunt replay deterministic');

// Momentum only grows on real primary direct hits, not periodic or secondary damage.
const momentum=createNativeSoloOffenseV2({momentum:{rank:3,value:.0099,hasteValue:.009}},0,'normal');
momentum.directHit(1000,true);momentum.directHit(1100,true);momentum.directHit(1300,true,false);
eq(momentum.multiplier(1300,100,100),1.0099,'Momentum cooldown and secondary exclusion');
eq(momentum.haste(1300),.009,'Critical Surge cooldown');
eq(momentum.multiplier(1300,100,100,true),1,'Momentum not applied to periodic damage');
momentum.directHit(2000,true);eq(momentum.multiplier(2000,100,100),1.0198,'Momentum second stack');
eq(momentum.multiplier(6000,100,100),1.0099,'Rank III damage stacks expire individually');
eq(momentum.haste(7000),.009,'Rank III critical haste stacks expire individually');
eq(momentum.haste(9000),0,'Momentum haste fully expires');
const ruin=createNativeSoloOffenseV2({ruin:{rank:2,value:.01}},0,'normal');
const negativeRows=[{subject:'enemy',tag:'damage_taken',value:.1,startsAtMs:1000,endsAtMs:4000},{subject:'enemy',tag:'damage_taken',value:.2,startsAtMs:1000,endsAtMs:5000},{subject:'enemy',tag:'damage_done',value:-.1,startsAtMs:1000,endsAtMs:2000},{subject:'self',tag:'damage_taken',value:-.1,startsAtMs:1000,endsAtMs:5000}];
eq(ruin.multiplier(1500,100,100,false,nativeSoloNegativeCategoriesV2(negativeRows,[{endAtMs:2000}],1500)),1.03,'Ruin counts distinct live enemy effects, not self buffs');
eq(ruin.multiplier(3000,100,100,false,nativeSoloNegativeCategoriesV2(negativeRows,[],3000)),1.01,'Ruin expires with the actual debuff clock');
const momentumPlan=regionalHuntPlan({...soloGemPlan,critChance:.65,nativeSoloOffense:{momentum:{rank:3,value:.0099,hasteValue:.009}}});
ok(momentumPlan.strikes.filter(x=>x.actor==='player').reduce((n,x)=>n+x.damage,0)===1000,'Momentum actual hunt damage conserves HP');
ok(JSON.stringify(momentumPlan)===JSON.stringify(regionalHuntPlan({...soloGemPlan,critChance:.65,nativeSoloOffense:{momentum:{rank:3,value:.0099,hasteValue:.009}}})),'Momentum replay stable');

const defensiveSnapshot={bulwark:{rank:3 as const,value:.033,armorValue:.009},lastStand:{rank:3 as const,value:.096},retaliation:{rank:3 as const,value:.096}};
const defense=createNativeSoloDefenseV2(defensiveSnapshot);
defense.damageTaken(1000,40,29,100);eq(defense.reduction(1000),.096,'Last Stand on surviving threshold crossing');eq(defense.armor(1000),.009,'Unyielding on actual HP damage');
defense.defensive(1100,'block');eq(defense.reduction(1100),.129,'Bulwark adds distinct mitigation');
defense.defensive(2000,'block');eq(defense.reduction(6500),.129,'Rank III block refresh');
eq(defense.retaliationBonus(2000,false),0,'Basic hits cannot consume Retaliation');eq(defense.retaliationBonus(2000,true),.096,'Authored damage ability gets Retaliation');
eq(defense.consumeRetaliation(2000,29,100,true),1,'Rank III restores real HP');eq(defense.retaliationBonus(2001,true),0,'Retaliation consumed once');
const resumedDefense=createNativeSoloDefenseV2(defensiveSnapshot,defense.checkpoint(),2000);eq(resumedDefense.reduction(6500),defense.reduction(6500),'Defense state survives partial claim');
eq(defense.reduction(9000),0,'All defense windows expire');defense.damageTaken(10000,40,29,100);eq(defense.reduction(10000),0,'Last Stand once per enemy');defense.reset();defense.damageTaken(10000,40,29,100);eq(defense.reduction(10000),.096,'New encounter resets Last Stand');
const lethalDefense=createNativeSoloDefenseV2(defensiveSnapshot);lethalDefense.damageTaken(1000,40,0,100);eq(lethalDefense.reduction(1000),0,'Last Stand does not rescue lethal hits');eq(lethalDefense.armor(1000),0,'Lethal hits do not grant stacks');
eq(nativeWardDamageRatioV2(.5,.2),1,'Ward floor preserved');

const supportGem=createNativeSoloSupportV2({aegis:{rank:3,value:.06},mercy:{rank:3,value:.225,renewalValue:.06},benediction:{rank:3,value:.042}});
eq(supportGem.output(0).shieldScale,1.06,'Aegis multiplies authored shields');eq(supportGem.output(0).shieldCapFraction,.3675,'Aegis relative capacity gain');
eq(supportGem.output(0).directHealScale,1,'Benediction not free before first cast');supportGem.completeAction(1000,true,true);eq(supportGem.output(1100).directHealScale,1.042,'Benediction charge empowers next cast');supportGem.completeAction(1100,true,true);eq(supportGem.haste(1100),.02,'Rank III Haste on consumption');eq(supportGem.haste(5100),0,'Benediction Haste expires');
eq(supportGem.directHeal(2000,30,10,100,0).barrier,4,'Mercy caps only new overheal barrier');eq(supportGem.directHeal(2001,20,0,100,10).barrier,0,'Mercy cannot shrink existing shields');
eq(supportGem.absorb(2100,3).blocked,3,'Mercy absorbs real damage');eq(supportGem.barrierTotal(2100),1,'Unused Mercy remains');eq(supportGem.barrierTotal(12000),0,'Mercy expires');
eq(supportGem.nextTick(),4000,'Renewal schedules real ticks');eq(supportGem.tick(4000,90,100),.24,'Renewal rank II extra healing');eq(supportGem.tick(4000,90,100),0,'Renewal tick cannot replay');eq(supportGem.tick(8000,100,100),0,'Renewal does not exceed max HP');

const shieldRoomGem=createNativeSoloSupportV2({mercy:{rank:1,value:.075,renewalValue:.01875}});
shieldRoomGem.directHeal(1000,30,0,100,0);eq(shieldRoomGem.authoredStorageCap(1000,100),.3275,'Existing Mercy counts toward authored shield storage cap');
eq(shieldRoomGem.authoredStorageCap(9000,100),.35,'Expired Mercy restores available shield capacity');

const hybrid=createNativeSoloOffenseV2({cadence:{rank:3,value:.027,hasteValue:.007},opportunist:{rank:3,value:.045}},0,'normal');
hybrid.completeAbility(1000,'A','offense',true);eq(hybrid.cadenceBonus(2000,'support'),.027,'Cadence opposite category');eq(hybrid.cadenceBonus(2000,'offense'),0,'Cadence same category excluded');hybrid.completeAbility(2000,'B','support',true);eq(hybrid.haste(2000),.027,'Cadence varied ability and alternation Haste');eq(hybrid.cadenceBonus(3000,'offense'),0,'Cadence alternation cooldown');
hybrid.freshDebuff(3000,'first');hybrid.freshDebuff(3100,'second');eq(hybrid.opportunistBonus(3200),.045,'Opportunist armed once');let extended='';hybrid.consumeOpportunist(3200,true,(id,ms)=>{extended=id+':'+ms;});ok(extended==='first:1000','Only triggering debuff extended');eq(hybrid.opportunistBonus(3201),0,'Opportunist consumed once');hybrid.freshDebuff(4000,'third');eq(hybrid.opportunistBonus(4100),0,'Opportunist target cooldown');hybrid.freshDebuff(6000,'third');eq(hybrid.opportunistBonus(10000),0,'Opportunist window expires');

const sustain=createNativeSustenanceV2({rank:3,value:.0105});
eq(sustain.kill(1000,90,100,false).heal,1.05,'Sustenance normal kill healing');eq(sustain.kill(3999,90,100,true).heal,0,'Sustenance cooldown crosses encounters');
const sustainElite=sustain.kill(4000,99,100,true);eq(sustainElite.heal,1,'Elite heal capped at missing HP');eq(sustainElite.barrier,.5375,'Rank III elite overflow shield');
const sustainResume=createNativeSustenanceV2({rank:3,value:.0105},sustain.checkpoint(),4000);eq(sustainResume.absorb(.25,100).blocked,.25,'Sustenance shield survives partial settlement');eq(sustainResume.kill(7000,0,100,true).heal,0,'No posthumous healing');

// Support checkpoint: immutable copy, pending renewal and barrier survive a partial claim.
const healSpec={mercy:{rank:3 as const,value:.225,renewalValue:.06},benediction:{rank:3 as const,value:.042}};
const checkpointSupport=createNativeSoloSupportV2(healSpec);
checkpointSupport.completeAction(1000,true,true);checkpointSupport.directHeal(1000,30,10,100,0);
const savedSupport=checkpointSupport.checkpoint();const resumedSupport=createNativeSoloSupportV2(healSpec,savedSupport,2000);
eq(resumedSupport.output(2000).directHealScale,1.042,'Benediction charge survives partial claim');eq(resumedSupport.barrierTotal(2000),4,'Mercy barrier survives partial claim');
eq(resumedSupport.tick(3000,90,100),.24,'Renewal pending tick survives partial claim');eq(resumedSupport.tick(3000,90,100),0,'Resumed Renewal never ticks twice');eq(savedSupport.renewals[0].nextAt,3000,'Original checkpoint remains immutable');
resumedSupport.reset();eq(resumedSupport.barrierTotal(3000),0,'Encounter reset drops temporary Mercy');ok(resumedSupport.nextTick()===Infinity,'Encounter reset drops pending Renewal');eq(resumedSupport.output(3000).directHealScale,1,'Encounter reset drops Benediction');

// Keep new-hunt presentation in the same generation as fresh settlement,
// without changing old drop tickets or independent RNG streams.
const previewTickets=[{itemId:'WARD_SHARD',chance:.1,min:1,max:2},{itemId:'raw_gem:stat_iron:g1',chance:.2,min:2,max:3},{itemId:'OATHGLASS_SHARD',chance:.3,min:1,max:1}];
const mergedPreview=nativeGemDropDisplayRowsV2(previewTickets);ok(mergedPreview.length===2,'Merged successor displayed once');eq(mergedPreview[0].chance,.28,'Independent ticket union probability, not summed chance');ok(mergedPreview[0].itemId==='raw_gem:stat2_fortitude:g1'&&mergedPreview[0].min===1&&mergedPreview[0].max===5,'Merged conditional quantity bounds');ok(JSON.stringify(mergedPreview[1])===JSON.stringify(previewTickets[2]),'Unrelated material unchanged');
const guaranteedPreview=nativeGemDropDisplayRowsV2([{...previewTickets[0],chance:1,min:2,max:2},{...previewTickets[1],chance:1,min:3,max:3}]);ok(guaranteedPreview[0].chance===1&&guaranteedPreview[0].min===5&&guaranteedPreview[0].max===5,'Guaranteed ticket minimum conserved');
for(const monster of MONSTERS){const before=JSON.stringify(monster.drops),legacy=monsterRewardDisplayV2(monster,1),native=monsterRewardDisplayV2(monster,2);ok(JSON.stringify(legacy)===before,'Old display preserved before cutover');ok(native.every(row=>nativeGemRewardItemIdV2(row.itemId)===row.itemId),'No legacy gem IDs in new hunt display');ok(JSON.stringify(monster.drops)===before,'Display never mutates authored settlement table');}

// Account-shared Forge gear may have been crafted by another character.
// The current exact equipment marker owns its sockets, not the original crafter.
const sharedGemGear=draftCraftedGearInstance({itemId:chestId,ownerCharacterId:'original-crafter',jobId:'gem-shared-copy',createdAtMs:1,roll:.5});
const sharedGemReceipt={...sharedGemGear,enhancement:{rank:0,failures:0,gemIds:['gem:stat_might:g2','gem:effect_bulwark:g1'],statGemId:'gem:stat_might:g2',effectGemId:'gem:effect_bulwark:g1',statGemRollPercent:85,effectGemRollPercent:115}};
const sharedGemState={...state,character:{...state.character!,equipment:{...state.character!.equipment,chest:chestId},equipmentInstanceIds:{...state.character!.equipmentInstanceIds,chest:sharedGemReceipt.id}},account:{...state.account,craftedGearInstances:[sharedGemReceipt]}};
const sharedSocket=equippedCanonicalSocketsV1(sharedGemState).find(row=>row.equipmentItemId===chestId);
ok(sharedSocket?.statGemId==='gem:stat_might:g2'&&sharedSocket.effectGemId==='gem:effect_bulwark:g1'&&sharedSocket.statGemRollPercent===85&&sharedSocket.effectGemRollPercent===115,'Current marked copy retains original socket rolls after character transfer');

// Reviewed Mark provenance: an authored enemy damage_taken modifier is the
// full-engine Mark category. Strict four-second freshness, same-category
// deduplication and rank cap must hold in the compact lane too.
const markRows=[{subject:'enemy',tag:'damage_taken',value:.05,startsAtMs:1000,endsAtMs:9000},{subject:'enemy',tag:'damage_taken',value:.07,startsAtMs:1500,endsAtMs:9000},{subject:'self',tag:'damage_taken',value:-.05,startsAtMs:3000,endsAtMs:9000}];
const ruinMark=createNativeSoloOffenseV2({ruin:{rank:3,value:.015}},0,'normal');
eq(ruinMark.multiplier(5499,100,100,false,nativeSoloNegativeCategoriesV2(markRows,[],5499,true)),1.03,'Rank III fresh Mark adds one category, not one per application');
eq(ruinMark.multiplier(5500,100,100,false,nativeSoloNegativeCategoriesV2(markRows,[],5500,true)),1.015,'Rank III Mark bonus expires at exactly four seconds');
eq(ruinMark.multiplier(2000,100,100,false,nativeSoloNegativeCategoriesV2(markRows,[{endAtMs:9000}],2000,true)),1.045,'Rank III fresh Mark and periodic damage obey three category cap');
eq(ruinMark.multiplier(2000,100,100,false,nativeSoloNegativeCategoriesV2(markRows,[],2000)),1.015,'Earlier resonance does not receive fresh Mark bonus');
eq(ruinMark.multiplier(9000,100,100,false,nativeSoloNegativeCategoriesV2(markRows,[],9000,true)),1,'Expired Mark and self buffs excluded');

const duplicatedSharedGemState={...sharedGemState,bank:{...sharedGemState.bank,stacks:[...sharedGemState.bank.stacks,{itemId:chestId,quantity:1,instanceId:sharedGemReceipt.id}]}};
ok(!equippedCanonicalSocketsV1(duplicatedSharedGemState).find(row=>row.equipmentItemId===chestId)?.statGemId,'Shared exact gem copy cannot also exist in bank');

// Opportunist identity is distinct from the logical refresh key.
const originalMark={id:'cast:mark',index:0,subject:'enemy',tag:'damage_taken',value:.05,startsAtMs:1000,endsAtMs:3000};
const markIdentity=freshNativeDebuffApplicationV2([],[originalMark],[],1000)!;
const refreshedMark={...originalMark,startsAtMs:2000,endsAtMs:4000};
ok(!freshNativeDebuffApplicationV2(nativeDebuffIdsV2([originalMark],[],2000),[refreshedMark],[],2000),'Refreshing a live Mark does not rearm Opportunist');
extendNativeDebuffV2(markIdentity,1000,2100,[refreshedMark],[]);eq(refreshedMark.endsAtMs,4000,'Refreshed Mark is not the triggering application');
extendNativeDebuffV2(markIdentity,1000,2100,[originalMark],[]);eq(originalMark.endsAtMs,4000,'Original live Mark extends exactly once per consuming hit');
const oldDot={id:'cast:dot',index:1,appliedAtMs:1000,endAtMs:2500};const dotIdentity=freshNativeDebuffApplicationV2([],[],[oldDot],1000)!;
const newDot={...oldDot,appliedAtMs:2600,endAtMs:4600};
ok(freshNativeDebuffApplicationV2(nativeDebuffIdsV2([],[oldDot],2600),[],[newDot],2600)!==dotIdentity,'Expired and reapplied DoT has distinct identity');
extendNativeDebuffV2(dotIdentity,1000,2700,[],[newDot]);eq(newDot.endAtMs,4600,'Expired trigger cannot extend a later application');
extendNativeDebuffV2(dotIdentity,1000,2000,[],[oldDot]);eq(oldDot.endAtMs,3500,'Still-active triggering DoT extends');
