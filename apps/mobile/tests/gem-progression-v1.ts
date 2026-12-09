import {GEM_FAMILIES_V2} from '../src/content/gems-v2';
import {MERGED_GEM_FORGE_RELEASE_ENABLED,mixedEffectSocketConflictV2,previewGemRefineRecipeV2,previewGemCombineRecipeV2,mergedGemRecipeKnowledgeIdV2,isMergedGemRecipeUnlockedV2,gemRefineRecipeV1,gemCombineRecipeV1,GEM_COMBINE_COSTS_V1} from '../src/core/gem-progression-v1';
import {upgradeGuideText} from '../src/i18n/upgrade-guide';
import {createCharacter,newGame} from '../src/core/game';
import {MERGED_GEM_SOCKET_RELEASE_ENABLED,gemSocketKind,equippedCanonicalStatGemBonusesV1,equippedGemBonuses,equippedEffectGemBonuses,gearEnhancement,normalizeEnhancementGemSlots,replaceGem,socketGem,unsocketGem} from '../src/core/equipment-enhancement';
import {startGemCombine,startGemRefinement,claimForgeJob,cancelEquipmentCraft,equipmentCraftQueueModel,normalizeEquipmentCraftingQueue} from '../src/core/equipment-crafting-queue';
import {availableGemCombinesV1,availableGemRefinementsV1,availableGemResearchV1,claimResonanceCacheV1,dismantleGemV1,gemCodexRowsV1,gemCombineRecipeIdV1,gemCombineSuccessPercentV1,gemCombineSucceededV1,gemRefineRecipeIdV1,GEM_REFINE_COSTS_V1,formatGemValueV1,recommendedEffectFamiliesV1,researchEffectGemV1,resonanceCacheStatusV1,resonanceForFamilyV1} from '../src/core/gem-progression-v1';
import {V33_EQUIPMENT_RECIPES} from '../src/content/equipment-recipes-v33';
import {itemDef,ITEMS,isMergedGemItemId} from '../src/content/items';
import {gemRollPercentFromUnitV1,gemRolledValueV1,gemValueRangeV1} from '../src/content/gems-v1';
import {executeGameCommand} from '../src/core/game-commands';
import {totalXpAtLevel} from '../src/core/progression';
import {RECIPES} from '../src/content/skills';
import {MONSTERS} from '../src/content/monsters';
import {gemPouch,gemStorageQuantity,isGemPouchItemId,normalizeGemPouch,storePouchGem,consumeGemFromStorage} from '../src/core/gem-pouch';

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
for(const [grade,xp] of [[1,110],[2,260],[3,720],[4,1620],[5,3620]] as const){
 ok(GEM_REFINE_COSTS_V1[grade].xp===xp,`Refining Grade ${grade} gems should grant the previous reward plus 20 XP`);
}
const enchantingBeforeRefine=state.skills.find(row=>row.skillId==='enchanting')!.xp;
// Duplicate historical stack rows must not multiply a cancelled reservation.
const cancelRaw='raw_gem:stat_vitality:g1';
const cancelFixture={...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks.filter(row=>row.itemId!==cancelRaw&&row.itemId!=='WISP_DUST'),{itemId:cancelRaw,quantity:3},{itemId:cancelRaw,quantity:4},{itemId:'WISP_DUST',quantity:3},{itemId:'WISP_DUST',quantity:4}]}};
const cancelJob=startGemRefinement(cancelFixture,gemRefineRecipeIdV1('stat_vitality',1),500);
const cancelled=cancelEquipmentCraft(cancelJob.state,cancelJob.job.id,500);
for(const id of [cancelRaw,'WISP_DUST'])ok(gemStorageQuantity(cancelled.state,id)===gemStorageQuantity(cancelFixture,id),'Cancelled gem production returns each reserved material exactly once: '+id);
const refineStarted=startGemRefinement(state,gemRefineRecipeIdV1('stat_vitality',1),500);
const refineClaimed=claimForgeJob(refineStarted.state,refineStarted.job.id,refineStarted.job.completesAtMs);
state=refineClaimed.state;
ok(gemPouch(state).stacks.some(row=>row.itemId==='gem:stat_vitality:g1'),'Refinement should create the socketable gem of the same family and grade');
ok(!state.inventory.stacks.some(row=>row.itemId==='raw_gem:stat_vitality:g1'),'Refinement should consume the unrefined gem');
ok(state.skills.find(row=>row.skillId==='enchanting')!.xp===enchantingBeforeRefine+110,'Gem refinement should award 20 extra Enchanting XP on completion');
// Check the recipe gate while a loose Grade I Effect Gem still exists.
const lockedEffect=availableGemCombinesV1(state).find(row=>row.recipe.familyId==='effect_bulwark'&&row.recipe.fromGrade===1);
ok(Boolean(lockedEffect&&!lockedEffect.recipeReady),'Effect Gem combining must remain locked until its recipe is discovered');

const duplicateDustState={...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks.filter(row=>row.itemId!=='GEM_DUST'),{itemId:'GEM_DUST',quantity:2},{itemId:'GEM_DUST',quantity:3}]}};
const duplicateDustAfter=dismantleGemV1(duplicateDustState,'gem:effect_bulwark:g1',1);
ok(gemStorageQuantity(duplicateDustAfter,'GEM_DUST')===gemStorageQuantity(duplicateDustState,'GEM_DUST')+1,'Dismantling must grant dust once, even with duplicate historical material stacks');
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
ok(ordinaryLegacyShardDrops.length>0&&ordinaryLegacyShardDrops.every(d=>d.chance<=.001*.95+1e-12&&d.min===1&&d.max===1),'Legacy shard drops must not bypass the ordinary gem supply reduction');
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
ok(gemPouch(claimed.state).stacks.some(row=>row.itemId==='gem:stat_might:g2'),'Claiming a gem forge job should award the upgraded gem');
ok(claimed.state.skills.find(row=>row.skillId==='enchanting')!.xp===enchantingBeforeCombine+140,'Gem combining should award Enchanting XP');
ok(claimed.kind==='gem'&&claimed.gemSucceeded,'A low trusted roll should succeed');
const failedStart=startGemCombine(state,recipeId,2000);
const failed=claimForgeJob(failedStart.state,failedStart.job.id,failedStart.job.completesAtMs,.999);
ok(failed.kind==='gem'&&!failed.gemSucceeded,'A high trusted roll should fail a 90% merge');
ok(gemPouch(failed.state).stacks.find(row=>row.itemId==='gem:stat_might:g1')?.quantity===2,'Failed merge must return two gems, consuming one');
ok(!gemPouch(failed.state).stacks.some(row=>row.itemId==='gem:stat_might:g2'),'Failed merge must not mint the upgraded gem');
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


ok(MERGED_GEM_FORGE_RELEASE_ENABLED===false,'Do not start new forge jobs until cutover validation');
for(const family of GEM_FAMILIES_V2){
 for(const grade of [1,2,3,4,5] as const){
  const id='gem_refine:'+family.familyId+':g'+grade;
  const recipe=previewGemRefineRecipeV2(id)!;
  const cost=GEM_REFINE_COSTS_V1[grade];
  ok(recipe.inputs[0].itemId==='raw_gem:'+family.familyId+':g'+grade&&recipe.inputs[0].quantity===1,'Refine exact new family only');
  ok(recipe.output.itemId==='gem:'+family.familyId+':g'+grade&&recipe.output.quantity===1,'Refine preserves grade and quantity');
  ok(recipe.gold===cost.gold&&recipe.seconds===cost.seconds&&recipe.level===cost.level&&recipe.xp===cost.xp,'Refine economy matches V1');
  ok(JSON.stringify(recipe.inputs.slice(1))===JSON.stringify(cost.reagents),'Refine reagents match V1');
  ok(!gemRefineRecipeV1(id),'Live dispatch rejects new refine recipe while gated');
 }
 for(const grade of [1,2,3,4] as const){
  const id='gem_combine:'+family.familyId+':g'+grade;
  const recipe=previewGemCombineRecipeV2(id)!;
  const cost=GEM_COMBINE_COSTS_V1[grade];
  ok(recipe.inputs[0].itemId==='gem:'+family.familyId+':g'+grade&&recipe.inputs[0].quantity===3,'No cross-generation combine');
  ok(recipe.output.itemId==='gem:'+family.familyId+':g'+(grade+1)&&recipe.output.quantity===1,'Combine exact family and next grade');
  ok(recipe.gold===cost.gold&&recipe.seconds===cost.seconds&&recipe.xp===cost.xp&&recipe.level===cost.level,'Combine economy matches V1');
  ok(recipe.successChancePercent===gemCombineSuccessPercentV1(grade),'Combine uses trusted existing odds');
  ok(!gemCombineRecipeV1(id),'Live dispatch rejects new combine recipe while gated');
 }
 const knowledge=mergedGemRecipeKnowledgeIdV2(family.familyId);
 if(family.kind==='effect'){
  ok(knowledge==='recipe_gem_'+family.familyId,'Distinct new recipe knowledge key');
  ok(!isMergedGemRecipeUnlockedV2(family.familyId,['recipe_gem_'+family.familyId.replace(/^effect2_/,'' )]),'Legacy knowledge cannot silently unlock merged recipe');
  ok(isMergedGemRecipeUnlockedV2(family.familyId,[knowledge!]),'Exact new recipe knowledge unlocks new family');
 }else ok(!knowledge&&isMergedGemRecipeUnlockedV2(family.familyId,[]),'Stat recipes remain available');
}
for(const id of ['gem_refine:stat_might:g1','gem_refine:stat2_missing:g1','gem_refine:stat2_might:g0','gem_refine:stat2_might:g6'])ok(!previewGemRefineRecipeV2(id),'Invalid merged refinement rejected');
for(const id of ['gem_combine:stat_might:g1','gem_combine:effect2_missing:g1','gem_combine:stat2_might:g5'])ok(!previewGemCombineRecipeV2(id),'Invalid merged combination rejected');
ok(!!gemRefineRecipeV1('gem_refine:stat_might:g1')&&!!gemCombineRecipeV1('gem_combine:stat_might:g1'),'Legacy jobs remain resolvable');
console.log('PASS: merged gem recipe candidates preserve identity, grade and cost; release gate closed');


ok(!MERGED_GEM_SOCKET_RELEASE_ENABLED,'Merged socket mutation must remain gated');
const mergedStacks=GEM_FAMILIES_V2.flatMap(family=>([1,2,3,4,5] as const).flatMap(grade=>['gem','raw_gem'].map(prefix=>({itemId:prefix+':'+family.familyId+':g'+grade,quantity:grade}))));
ok(mergedStacks.length===210,'Expected all 210 merged item variants');
for(const row of mergedStacks){
 const definition=itemDef(row.itemId);
 ok(definition.id===row.itemId&&isMergedGemItemId(row.itemId)&&isGemPouchItemId(row.itemId),'Recognize exact new gem in custody');
 ok(!ITEMS.some(item=>item.id===row.itemId),'Unreleased gem not enumerated for rewards');
 if(definition.type==='gem')ok(gemSocketKind(row.itemId)===definition.gemKind,'Recognize correct socket kind without enabling mutation');
}
const overflowPouch=normalizeGemPouch({capacity:30,stacks:[...mergedStacks,{itemId:'gem:stat_might:g5',quantity:7},...mergedStacks.slice(0,1)]});
ok(overflowPouch.stacks.length===211,'Do not truncate existing pouch stacks above capacity');
ok(overflowPouch.stacks.find(row=>row.itemId===mergedStacks[0].itemId)?.quantity===2,'Exact item stacking only');
ok(overflowPouch.stacks.find(row=>row.itemId==='gem:stat_might:g5')?.quantity===7,'Legacy ownership remains independent');
const normalizedMixed=normalizeEnhancementGemSlots({statGemId:'gem:stat2_might:g5',effectGemId:'gem:effect_mercy:g5',statGemRollPercent:120,effectGemRollPercent:115});
ok(normalizedMixed.statGemId==='gem:stat2_might:g5'&&normalizedMixed.statGemRollPercent===120&&normalizedMixed.effectGemId==='gem:effect_mercy:g5'&&normalizedMixed.effectGemRollPercent===115,'Mixed saved socket identities and rolls survive normalization');
const storageBase=createCharacter(newGame(10),'IRONWARDEN','Mixed custody','male');
const storageState={...storageBase,character:{...storageBase.character!,equipment:{...storageBase.character!.equipment,weapon:'basic_sword'}}};
const modernId='gem:stat2_might:g5',oldId='gem:stat_might:g5';
const ownedMixed=storePouchGem(storePouchGem(storageState,modernId,2),oldId,3);
const afterMixed=consumeGemFromStorage(ownedMixed,modernId,1);
ok(gemStorageQuantity(afterMixed,modernId)===1&&gemStorageQuantity(afterMixed,oldId)===3,'Consuming new gem never consumes a legacy alias');
const beforeBlocked=JSON.stringify(ownedMixed);
for(const operation of [socketGem,replaceGem]){
 let blocked=false;
 try{operation(ownedMixed,'basic_sword',modernId,.5);}catch(error){blocked=String(error).includes('New gem sockets are not available yet');}
 ok(blocked,'New socket mutation remains gated');
}
ok(JSON.stringify(ownedMixed)===beforeBlocked,'Blocked socket cannot alter ownership or equipment');
console.log('PASS: merged gem custody and socket recognition; new socket writes disabled');

 // Candidate-only modern sockets are injected into a synthetic save; no
 // release flag is enabled and no real player state is changed.
const overlapState=createCharacter(newGame(10),'IRONWARDEN','Overlap Tester','male');
const overlapGear={weapon:'basic_sword',offhand:offhandId,ring:ringId,chest:chestId};
const socketFixture=(effectGemId:string)=>({rank:0,failures:0,gemIds:[effectGemId],effectGemId,effectGemRollPercent:115});
const mixedSaved={...overlapState,character:{...overlapState.character!,equipment:overlapGear,gearEnhancements:{
 basic_sword:socketFixture('gem:effect2_momentum:g5'),
}}};
const legacyCandidate='gem:effect_critical_surge:g5',modernCandidate='gem:effect2_momentum:g5';
ok(mixedEffectSocketConflictV2(mixedSaved,offhandId,legacyCandidate)==='generation_overlap','Legacy socket must not overlap a modern channel');
ok(!mixedEffectSocketConflictV2(mixedSaved,'basic_sword',legacyCandidate),'Replacing the only conflicting piece is compatible in preview');
ok(!mixedEffectSocketConflictV2(mixedSaved,offhandId,'gem:effect_mercy:g5'),'Unrelated legacy and modern effects may coexist');
const legacySaved={...mixedSaved,character:{...mixedSaved.character!,gearEnhancements:{
 basic_sword:socketFixture('gem:effect_critical_surge:g5'),
 [offhandId]:socketFixture('gem:effect_momentum:g5'),
}}};
ok(mixedEffectSocketConflictV2(legacySaved,'basic_sword',modernCandidate)==='generation_overlap','Replacing one alias must not hide another legacy channel');
ok(!mixedEffectSocketConflictV2(legacySaved,ringId,legacyCandidate),'Existing distinct legacy effect families remain independent');
const cappedSaved={...mixedSaved,character:{...mixedSaved.character!,gearEnhancements:{
 basic_sword:socketFixture(modernCandidate),[offhandId]:socketFixture(modernCandidate),[ringId]:socketFixture(modernCandidate),
}}};
ok(mixedEffectSocketConflictV2(cappedSaved,chestId,modernCandidate)==='family_cap','Fourth modern effect copy is incompatible');
ok(!mixedEffectSocketConflictV2(cappedSaved,ringId,modernCandidate),'Replacing a modern copy at cap does not add a fourth copy');
let protectedMixed=storePouchGem(mixedSaved,legacyCandidate,2);
const beforeOverlap=JSON.stringify(protectedMixed);
let overlapRejected=false;
try{socketGem(protectedMixed,offhandId,legacyCandidate,.5)}catch(error){overlapRejected=String(error).includes('same effect is already equipped')}
ok(overlapRejected&&JSON.stringify(protectedMixed)===beforeOverlap&&gemStorageQuantity(protectedMixed,legacyCandidate)===2,'Rejected overlap cannot consume an owned gem or change sockets');
protectedMixed={...protectedMixed,character:{...protectedMixed.character!,gearEnhancements:{
 ...protectedMixed.character!.gearEnhancements,[offhandId]:socketFixture('gem:effect_mercy:g5'),
}}};
const beforeReplacement=JSON.stringify(protectedMixed);
overlapRejected=false;
try{replaceGem(protectedMixed,offhandId,legacyCandidate,.5)}catch(error){overlapRejected=String(error).includes('same effect is already equipped')}
ok(overlapRejected&&JSON.stringify(protectedMixed)===beforeReplacement&&gemStorageQuantity(protectedMixed,legacyCandidate)===2,'Rejected replacement preserves both the prior installed gem and the candidate');
console.log('PASS: mixed generation socket compatibility and rejected custody operations; release remains disabled');
