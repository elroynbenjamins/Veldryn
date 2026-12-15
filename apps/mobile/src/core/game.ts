import {isRetiredStandardOffhandId,sharedOffhandCandidateById} from '../content/equipment-v2-shared-offhand-contract';
import {equipmentClassCompatible} from './equipment-class-compatibility';
import {accountExplorationProgress,gatheringActivityKind,nextExplorationGatheringLevel} from './account-exploration-progress';
import {itemVendorSellGold} from './equipment-vendor-value';
import {ensurePersonalSeasonalState,updatePersonalSeasonalState} from './personal-seasonal-state';
import {creditMonthlyQuestMilestone} from './monthly-quest-milestones';
import {hasFrozenLegacySeasonalGrant} from './legacy-seasonal-claim';
import {projectConfirmedTreeEffectsV2,treeRetaliationDamageV2,type TreeRetaliationEntryV2,treeHuntOutputMultiplierV2,treeResistanceMultiplierV2,treeSpeedDeltaV2,freezeSoloHuntTreeV2,soloHuntTreeEffectsV2,confirmedTreeDisplayEffectsV2,type ConfirmedTreeEffectsV2,type SoloHuntTreeContextV2} from './stat-tree-stat-projection-v2';
import {assertCompactRuntimeSupportV2,projectCompactRuntimeSupportV2,assertCompactSkillsV2,compactSupportCooldownsV2,compactDirectSelfHealV2,resolveCompactSupportV2,compactTimedSupportStateV2,compactAdvanceSupportV2,compactScheduleSupportCastV2,compactAbsorbShieldsV2,compactStoreSupportV2,compactGrantShieldV2,compactShieldReflectionV2,compactGuardSupportTimelineV2,compactIronDefensiveHuntV2,compactIronHuntIncomingV2,compactIronHuntAfterDamageV2,compactHuntResourceV2,compactGainResourceV2,compactSpendResourceV2,compactResetResourceV2,type CompactTimedSupportStateV2,type CompactSupportCooldownsV2,type CompactSkillProfileV2} from './compact-skill-runtime-v2';
import {classScaledOffense,classScaledPower,classWeightedGearStats} from './class-stat-identity';
import {combatTimeline,iterateCombatTimeline,iteratePartyHuntFrozenTimeline23,type CombatTimelineInput} from './combat-timing';
import {huntBasePlayerHit,huntHitEvents,huntHitsBetween,huntEnemyHpAt,regionalHuntHits} from './combat-hit-timeline';
import {HUNT_CLASS_TECHNIQUES,huntActiveDamageEvents,huntSupportHealEvents,huntTankGuardEvents} from './hunt-active-abilities';
import {huntClassSurvivalEvents} from './hunt-class-identity';
import {ordinaryHuntProgressionModifiers,regionalHuntPlan,regionalHuntSetPlanReview23,usesDamageDrivenHunts} from './ordinary-hunt';
import {freshHuntOffensiveCheckpoint23,type HuntOffensiveSet23,type HuntSetProc23,type HuntOffensiveCheckpoint23,type HuntOffensiveCastReview23} from './party-hunt-reactive-review-23';
import {beginHuntSessionReview23,advanceHuntSessionReview23,summarizeHuntSessionReview23} from './party-hunt-session-review-23';
import {freshHuntRuneboundCheckpoint23,advanceHuntRuneboundReview23,resolveHuntRuneboundHitReview23,type HuntRuneboundCheckpoint23} from './party-hunt-barrier-review-23';
import {createGuardEncounterV2,advanceGuardWallClockV2,guardReviewClockV2,guardReviewAnchoredClockV2,type GuardEncounterInputV2,type GuardEncounterStateV2,type GuardReviewCandyV2} from './compact-guard-encounter-v2';
import {balanceZone} from './balance-zone';
import {characterCombatXpScale} from './combat-progression-pacing';
import {eventCandyWindow} from './live-events';
import {candyXpAtCompletion,seasonalActionXpFactor,seasonalActionXpAverage} from './seasonal-action-xp';
import {WINTER_HEARTH_GUILD_RELEASED} from './release-flags';
import {winterHearthLightRecipeAvailable,isWinterHearthLightRecipe,winterHearthCraftSettlementWindow,WINTER_HEARTH_2026_ID,winterHearthCraftWeekEndMs,winterHearthCompletedBatchAllowance,recordWinterHearthCompletedBatches} from './winter-hearth-2026';
import {winterHearthGatheringTimeline,winterHearthXpFactorForActionTimes} from './winter-hearth-bonus-windows';
import {professionActionPace} from './profession-action-pace';
import {captureSkillAffinity,activeSkillAffinity,affinityXpRemainderKey,settleAffinitySkillXp} from './class-skill-affinities';
import {CLASSES} from '../content/classes';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {classSkillsFor} from '../content/class-skills';
import {MONSTERS,REGIONAL_CHAPTER_NEW_MONSTER_IDS} from '../content/monsters';
import {regionalClassCounter} from './regional-class-counter';
import {MAX_RELEASED_EQUIPMENT_TIER} from '../content/equipment-release';
import {itemDef} from '../content/items';
import {equipmentSalvageReward,inventoryWithSalvageRewards} from './equipment-salvage';
import {GATHERING,recipeDef} from '../content/skills';
import {HERB_NODES,HERBALISM_ESSENCE_BY_ZONE,herbalismInsightMultiplier,herbalismMethod} from '../content/herbalism';
import {MINING_ESSENCE_BY_ZONE} from '../content/mining-essence';
import {explorationRoute,explorationScoutingSpeedMultiplier,unmetScoutingPrerequisite} from '../content/exploration';
import {QUESTS} from '../content/quests';
import {GameState,ClassId,RewardBundle,ItemStack,GearSlot,BodyPresentation,GatheringSkillId,CombatTacticId} from './types';
import {applyQueuedActivityLoadout} from './activity-loadout-switch';
import {activityQueueCapacity,activityQueueRegion,activityQueueLocationIssue,normalizeActivityQueue,activityCanAdvanceCondition,queuedActivityReadiness} from './activity-queue';
import type {ActiveActivity,GatheringToolTier} from './types';
import {combineActivityRewards} from './activity-rewards';
import {activeMealBonus,normalizeMealBuff,commitMealActivityTime,mealSpeedFactor,retimeReservedMealCraft} from './meal-buffs';
import {tickDungeonCandy} from './dungeon-candy';
import {autoEatFoodOrder,advanceAutoEatFoodSelection,queuedFoodQuantity} from './food-queue';
export {setAutoEatFoodQueue} from './food-queue';
import {characterLevelFromXp,legacyCharacterLevelFromXp,rebasedCombatLevelFromLegacyLevel,levelFromXp,totalXpAtLevel,classCombatSkillLevelFromXp} from './progression';
import {random01} from './rng';
import {characterNameError,normalizeCharacterName} from './character-creation';
import {noviceItemId,noviceSetFor} from '../content/novice-sets';
import {earlyLevelBaseStatScale} from './early-level-scaling';
import {classCombatStyle} from './class-combat';
import {captureActivityEnvironment,environmentEffectForActivity,zoneIdForTarget} from './world-weather';
import {SeasonalPeriod,seasonalQuestBoard,recordSeasonalActivity} from './seasonal-quests';
import {characterPermanentMultipliers} from './permanent-boosts';
import {gatheringEventRewards,timedEventRewards,applyEventDiscoveries,applyEventDrops,grantEventActivity,eventCandyUtilityMultiplier} from './live-events';
import {DEFAULT_QUICK_NAV_DESTINATIONS} from './quick-navigation';
import {offlineCapSeconds} from './offline-cap';
import {PARTY_INCREMENTAL_MAX_MS23,partyIncrementalKillBudget23} from './party-hunt-incremental-limits-23';
import {entitlementStorageCapacity} from './account-entitlements';
import {isGemPouchItemId,tryStoreGemInPouch,gemPouch} from './gem-pouch';
import {isEquipmentPouchItemId,tryStoreEquipmentInPouch,equipmentPouch} from './equipment-pouch';
import {auditCraftedGearOwnership} from './crafted-gear-ownership';
import {equippedGatheringTools,reservedGatheringTool,gatheringPacing,gatheringToolRarityChanceMultiplier,gatheringToolSkillXpMultiplier} from './gathering-tools';
import {mintGatheringTool,validateGatheringToolRoll} from './gathering-tool-rolls';
import {gatheringToolDef} from '../content/gathering-tools';
import {MIN_GATHERING_ACTION_SECONDS} from './gathering-tool-rolls';
import {currentRegionId} from './combat-region';
import {regionTravelAvailability,regionTravelLockReason,cumulativeMonsterUnlockIds,encounterLockRequirement} from './world-navigation';
import {WORLD_ZONES,worldZoneInDevelopment} from '../content/world-map';
import {enhancedGearStats,equippedEffectGemBonuses,equippedGemBonuses,canDisposeLegacyEquipment} from './equipment-enhancement';
import {activeEquipmentBuildStats,equipmentSetCombatModifiers} from './equipment-set-runtime';
import {addCappedNativeGemGainV2,validateNativeGemStatPreviewV2,projectWornNativeStatGemsV2,type NativeGemStatPreviewV2} from './native-gem-stat-preview-v2';
import {NATIVE_EFFECT_GEMS_ENABLED_V2,NATIVE_STAT_GEMS_ENABLED_V2,newHuntGemRewardVersionV2,nextHuntGemRewardVersionV2} from '../content/gem-transition-v2';
import {settleHuntGemRewardRowsV2} from '../content/gem-reward-identities-v2';
import {projectNativeSoloOffenseV2} from './native-solo-offense-v2';
import {projectNativeSoloSupportV2,createNativeSoloSupportV2} from './native-solo-support-v2';
import {projectNativeSustenanceV2,createNativeSustenanceV2} from './native-solo-sustenance-v2';
import {projectNativeSoloDefenseV2,createNativeSoloDefenseV2,nativeWardDamageRatioV2} from './native-solo-defense-v2';
import {companionCombatContribution,reconcileCombatCompanionUnlocks,grantCompanionEssence,grantBondstones} from './combat-companions';
import {awardCompanionRematchBondstone,companionRematchBondstoneStatus,recordCompanionActivity} from './companion-runtime';
import {monsterMasteryCombatBonuses,recordMonsterMastery} from './monster-mastery';
import {awardClassSkillXp,awardCombatClassXp,characterClassEffects,characterClassSkills,CLASS_DRILL_BASE_XP,settleClassDrills} from './class-skills';
import {reserveFaithPractice,settleFaithPractice,cancelFaithPractice,normalizeFaith,selectedFaithBlessing} from './faith';
import {FAITH_TIERS,HOLY_WATER_ID} from '../content/faith';
import {previewAlchemyReward,alchemyRefund,startAlchemyBatch,startAlchemyUntilLimited,alchemyRunCapacity,preparationEffects,spendPreparationEncounter} from './alchemy';
import {previewProcessingReward,processingRefund,startProcessingBatch,startProcessingUntilLimited,processingRunCapacity} from './processing';
import {potionDef,type PotionDefinition} from '../content/alchemy';
import {applyTrustedLongTermProgression,reconcileWeeklyOrderRollover} from './long-term-progression-runtime';
import {newJournalState} from './adventurers-journal-v42';
import {applyLocalBalanceSnapshot} from './balance-telemetry';
import {applyCorePetActivityDrops,applyCorePetCombatDrops} from './core-pet-drops';
import {evaluateIdleRuleSet,type IdleEvaluationContext,type IdleRuleSet} from './idle-rules-v40';
import {combatTactic,normalizeCombatTactic} from './combat-tactics';
import {huntGoalSnapshot,huntMomentumBonus,normalizeHuntGoalId,type HuntGoalId} from './hunt-goals';
import {CHAMPION_DAMAGE_MULTIPLIER,championBonus,isChampionEncounter} from './hunt-champions';
import {applyDailySupplyCraft,commitDailySupplyTimedBoost,dailySupplyActivityMode,previewDailySupplyTimedReward,dailySupplySpeedMultiplier,dailySupplyCraftWorkSeconds,dailySupplyAdjustTimedCraftReward,dailySupplyCraftCompletionClock} from './daily-supplies';
import {professionMasteryMultipliers} from './profession-mastery-v40';
import {regionalSecondaryExchange,regionalHuntDamageChannel} from './regional-enemy-stats';
import {classSkillDamageShare,FROST_WYRM_ENCOUNTER,SAND_TYRANT_ENCOUNTER,simulateFallenKnightStoryBattle,simulateStoryBossBattle,type FallenKnightBattleResult,type FallenKnightPlayerSnapshot,type StoryBossBattleResult} from './story-boss';
import {FALLEN_KNIGHT_CLEAR_REWARD,FALLEN_KNIGHT_WEEKLY_BOUNTY_REWARD,fallenKnightWeeklyStatus,recordFallenKnightWeeklyVictory} from './weekly-boss';
/** Optional fixed batch count; omitted counts preserve existing AFK-limited production. */
export function beginAlchemyBatch(state:GameState,recipeId:string,nowMs:number,batches?:number){
 const ready=finishClassDrills(state,nowMs);
 if(batches===undefined)return startAlchemyUntilLimited(ready,recipeId,nowMs,offlineCapSeconds(ready));
 const status=alchemyRunCapacity(ready,recipeId,offlineCapSeconds(ready));
 if(!status.ready)throw new Error(status.reason);
 if(!Number.isSafeInteger(batches)||batches<1||batches>status.availableBatches)throw new Error('Selected brew count exceeds available materials, Gold or AFK time.');
 return startAlchemyBatch(ready,recipeId,batches,nowMs);
}
export function beginProcessingBatch(state:GameState,recipeId:string,nowMs:number,batches?:number){
 const ready=finishClassDrills(state,nowMs);
 if(isWinterHearthLightRecipe(recipeId)&&!winterHearthLightRecipeAvailable(ready,nowMs))throw new Error('Winter Hearth crafting is closed.');
 if(batches===undefined)return startProcessingUntilLimited(ready,recipeId,nowMs,offlineCapSeconds(ready));
 const capacity=processingRunCapacity(ready,recipeId,offlineCapSeconds(ready),false,nowMs);
 if(!Number.isSafeInteger(batches)||batches<1||batches>capacity.availableBatches)throw new Error('Selected processing count exceeds available materials, Gold or AFK time.');
 return startProcessingBatch(ready,recipeId,batches,nowMs);
}

function longTermAccountScope(state:GameState){return state.account.longTermAccountScopeId??`local-account:${state.createdAtMs}`;}

function companionUnlocksBetween(before:GameState,after:GameState){
  const owned=new Set(before.account.unlockedCombatCompanionIds??[]);
  return (after.account.unlockedCombatCompanionIds??[]).filter(id=>!owned.has(id)).flatMap(id=>{
    const def=COMBAT_COMPANIONS.find(row=>row.id===id);
    return def?[{companionId:id,name:def.name,role:def.role,rarity:def.rarity}]:[];
  });
}
function withCompanionUnlocks(reward:RewardBundle,before:GameState,after:GameState):RewardBundle{
  const companionUnlocks=companionUnlocksBetween(before,after);
  return companionUnlocks.length?{...reward,companionUnlocks}:reward;
}

export {BASE_OFFLINE_CAP_HOURS,FREE_OFFLINE_CAP_HOURS,MAX_OFFLINE_CAP_HOURS,OFFLINE_CAP_SECONDS,offlineCapBreakdown,offlineCapSeconds} from './offline-cap';
const COMBAT_SPEED_MIN=.68;
const COMBAT_SPEED_MAX=1.3;
export const COMBAT_TIME_SCALE=1.16;
const COMBAT_EXPECTED_SCALE=1.3;
const COMBAT_MONSTER_DAMAGE_SCALE=1.13;
// Give combat 30% more passive Exploration XP. Store tenths to avoid losing bonuses on frequent claims.
const COMBAT_PASSIVE_EXPLORATION_XP_TENTHS=13;
/** Ordinary regional combat should consume some food for a reasonably prepared player. */
export const REGIONAL_COMBAT_PRESSURE:Readonly<Record<string,number>>={Greenfields:1.00,Silverbrook:1.04,'Ironwood Forest':1.08,'Old Mines':1.12,"King's Road":1.16,Sunscar:1.20,Frostmarch:1.25,Ashlands:1.30};
/** Starter hunts resolve much faster than late hunts. These ordinary-hunt
 * factors keep regional food demand within its authored provisioning budget. */
export const REGIONAL_HUNT_DAMAGE_TUNING:Readonly<Record<string,number>>={Greenfields:.36,Silverbrook:.25,'Ironwood Forest':.40,'Old Mines':.55,"King's Road":.42,Ashlands:.40};
export type RegionalMonsterPressureBand='entry'|'standard'|'hard';
export const REGIONAL_MONSTER_PRESSURE_MULTIPLIER:Readonly<Record<RegionalMonsterPressureBand,number>>={entry:.92,standard:1,hard:1.10};
/** Provisioning targets scale with the 15% lower food heals; monster damage is unchanged. */
export const REGIONAL_FOOD_SUSTAIN_TARGETS:Readonly<Record<string,{foodPerHourMin:number;foodPerHourMax:number}>>={Greenfields:{foodPerHourMin:3.5,foodPerHourMax:5.9},Silverbrook:{foodPerHourMin:4.7,foodPerHourMax:9.4},'Ironwood Forest':{foodPerHourMin:5.9,foodPerHourMax:10.6},'Old Mines':{foodPerHourMin:4.7,foodPerHourMax:9.4},"King's Road":{foodPerHourMin:4.7,foodPerHourMax:11.8},Sunscar:{foodPerHourMin:5.9,foodPerHourMax:12.9},Frostmarch:{foodPerHourMin:7.1,foodPerHourMax:15.3},Ashlands:{foodPerHourMin:9.4,foodPerHourMax:20}};
/** Minimum incoming pressure is applied before healing. Even overgeared hunts
 * drain unhealed players; a sufficiently strong healer can sustain easy enemies. */
export const REGIONAL_MIN_ATTRITION_HP_PER_HOUR:Readonly<Record<string,number>>={Greenfields:80,Silverbrook:120,'Ironwood Forest':240,'Old Mines':280,"King's Road":420,Sunscar:780,Frostmarch:1450,Ashlands:2150};
/** Missing entire gear tiers must increase food use even when encounter damage
 * would otherwise be hidden by the hourly attrition floor. */
export const MISSING_GEAR_HUNT_ATTRITION_PER_TIER=.62;
export const MIN_UNHEALED_HP_FRACTION_PER_HOUR=.08;
/** Slow recovery between activities keeps food valuable while preventing a defeated run from becoming a hard lockout. */
export const OUT_OF_COMBAT_REGEN_INTERVAL_MS=5*60*1000;
export const OUT_OF_COMBAT_REGEN_FRACTION=.02;
export const OUT_OF_COMBAT_REGEN_FRACTION_PER_MINUTE=OUT_OF_COMBAT_REGEN_FRACTION/5;
export const GATHER_TIME_SCALE=1.25;



export function newGame(nowMs:number):GameState{return {
  version:6,createdAtMs:nowMs,character:null,inventory:{stacks:[],capacity:30},bank:{stacks:[],capacity:120},overflow:{stacks:[],expiresAtMs:null},activity:null,currentRegionId:'GREENFIELDS',
  quests:QUESTS.map((q,i)=>({questId:q.id,status:i===0?'active':'locked',progress:0 as number})) as any,
  unlockedMonsterIds:['MOSS_RAT'],exploredRouteIds:[],defeatedBossIds:[],
  skills:['mining','woodcutting','fishing','smithing','cooking','herbalism','alchemy','exploration','tailoring','enchanting','faith','forge'].map(skillId=>({skillId:skillId as any,xp:0,level:1})),
  account:{gemPouch:{stacks:[],capacity:30},gemPouchMigrationDone:true,createdCharacterCount:1,unlockedCharacterSlots:1,guildMember:false,patronTier:'none',guildBannerId:'world_tree_green',guildProfileFrameId:'classic',guildNameplateId:'classic',guildMotto:'Stronger together.',guildContribution:0,guildProjectProgress:0,guildBossHp:100000,guildProjectClaimed:false,guildJoinPolicy:'open',guildMinimumLevel:7,guildApplicationStatus:'none',seasonalContractClaimIds:[]},
  settings:{language:'en',uiTheme:'obsidian',numberMode:'abbreviated',reduceMotion:false,textScale:1,autoEatThresholdPct:40,stopCombatWhenOutOfFood:true,autoTravelQueuedActivities:false,autoJoinWorldChat:true,defaultWorldChat:1,chatDockLines:1,chatEmoteTrayIds:[],quickNavDestinations:[...DEFAULT_QUICK_NAV_DESTINATIONS],favoriteItemIds:[],lockedItemIds:[],seenItemIds:[]}
}}

export function createCharacter(state:GameState,classId:ClassId,name='Adventurer',bodyPresentation:BodyPresentation='male'):GameState{
  const c=CLASSES.find(x=>x.id===classId);if(!c)throw new Error('Unknown class');
  if(state.character)throw new Error('A character already exists in this save');
  if(bodyPresentation!=='male'&&bodyPresentation!=='female')throw new Error('Invalid body presentation');
  const normalizedName=normalizeCharacterName(name||'Adventurer');
  const nameError=characterNameError(normalizedName||'Adventurer');
  if(nameError)throw new Error(nameError);
  const equipment={weapon:c.starterEquipment.weapon};
  let maxHp=Math.ceil(c.hp*earlyLevelBaseStatScale(1));
  for(const id of Object.values(equipment) as string[]){const d=itemDef(id);maxHp+=d.hp||0;}
  return {...state,character:{id:'LOCAL_CHAR_1',name:normalizedName||'Adventurer',classId,bodyPresentation,classSkills:classSkillsFor(classId).map(skill=>({skillId:skill.id,xp:0,level:1})),trainingFocus:'balanced',profileTitle:'New Adventurer',profileBackgroundId:'asterfall-night',ownedPetIds:[],ownedBoostIds:[],profileIconId:'class:'+classId,faith:{favoriteBlessingIds:[],hideWeakerBlessings:true},level:1,xp:0,gold:100,hp:c.hp,currentHp:maxHp,attack:c.attack,defense:c.defense,equipment,equipmentPouch:{capacity:30,stacks:[]},equippedFoodId:'TRAVEL_RATION',starterFoodTutorial:true},
    inventory:{...state.inventory,stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]},settings:{...state.settings,seenItemIds:[...new Set([...(state.settings.seenItemIds??[]),'TRAVEL_RATION'])]}}
}

export function effectiveStats(state:GameState,confirmedTree?:ConfirmedTreeEffectsV2,compactProfile?:CompactSkillProfileV2,nativeGemPreview?:NativeGemStatPreviewV2,partyEventReview23=false){
  const native=validateNativeGemStatPreviewV2(nativeGemPreview??(NATIVE_STAT_GEMS_ENABLED_V2?projectWornNativeStatGemsV2(state):undefined));
  // Empty allocations are exactly equivalent to the legacy baseline.
  if(confirmedTree!==undefined){projectConfirmedTreeEffectsV2(confirmedTree);if(Object.values(confirmedTree).every(value=>value===0))confirmedTree=undefined;}
  const c=state.character;if(!c)return {hp:0,attack:0,defense:0,power:0,offense:0,critChance:0,critMultiplier:1.5,accuracy:.84,evasion:.04,haste:.05,armor:0,ward:0,tenacity:0,potency:0,penetration:0,classHealing:1,abilityDamage:0,healingPower:0};
  const baseScale=earlyLevelBaseStatScale(c.level);
  let hp=c.hp*baseScale,attack=c.attack*baseScale,defense=c.defense*baseScale;
  let gearAttack=0,gearDefense=0;
  for(const id of Object.values(c.equipment)){if(!id)continue;const stats=enhancedGearStats(state,id);hp+=stats.hp;gearAttack+=stats.attack;gearDefense+=stats.defense;}
  const novice=noviceSetFor(c.classId),noviceComplete=novice.slots.every(slot=>c.equipment[slot]===noviceItemId(c.classId,slot));
  if(noviceComplete){hp+=novice.setBonus.hp;gearAttack+=novice.setBonus.attack;gearDefense+=novice.setBonus.defense;}
  // Convert only the shared flat gear budget; player base stats and intentional
  // gem/set/mastery specializations remain separately meaningful.
  const classGear=classWeightedGearStats(c.classId,gearAttack,gearDefense);
  attack+=classGear.attack;defense+=classGear.defense;
  // Preserve fractional equipment improvements until display/combat use. Rounding
  // each stage used to erase small upgrades, Iron gem Defense and class scaling.
  const setStats=activeEquipmentBuildStats(state,partyEventReview23);
  // V2 Might Gems increase Attack exactly once; they never multiply derived Power.
  attack*= (1+setStats.attack)*(1+(native.attack_pct??0));
  hp=Math.ceil(hp*(1+setStats.maxHp)*(1+(native.max_hp_pct??0)));
  defense*= (1+setStats.armor)*(1+(native.defense_pct??0));
  // Legacy gems keep their original primary-stat behavior; canonical Stat Gems
  // are already included in activeEquipmentBuildStats above.
  const gems=equippedGemBonuses(state);hp=Math.ceil(hp*(1+gems.hp));attack*=1+gems.attack;defense*=1+gems.defense;
  const mastery=characterClassEffects(c);hp=Math.ceil(hp*mastery.hp);attack*=mastery.attack;defense*=mastery.defense;
  const permanent=characterPermanentMultipliers(state);attack*=permanent.combatPowerMultiplier;
  // Wellspring and its upgrades increase actual maximum HP, not attack power.
  // This applies consistently to combat, healing caps and character stat displays.
  const faithBlessing=selectedFaithBlessing(state,'combat');
  if(faithBlessing?.family==='hp')hp=Math.ceil(hp*(1+faithBlessing.bonus));
  const prep=c.preparation?preparationEffects(c.preparation):undefined;if(prep)attack*=prep.attack;
  const tree=projectConfirmedTreeEffectsV2(confirmedTree);
  if(confirmedTree){hp=Math.max(1,Math.ceil((hp+tree.hp)*tree.hpMultiplier));attack=Math.max(0,attack+tree.attack);defense=Math.max(0,(defense+tree.defense)*tree.defenseMultiplier);}
  const skillBonus=compactProfile?assertCompactSkillsV2(compactProfile,c.classId).statBonus:undefined;
  if(skillBonus){hp=Math.max(1,Math.ceil(hp*(1+skillBonus.hp)));attack=Math.max(0,attack*(1+skillBonus.attack));defense=Math.max(0,defense*(1+skillBonus.defense));}
  // Compute the old tree/skill marginal first, then the native marginal
  // on the SAME nominal curve. Never re-cap unrelated legacy statistics.
  const baseNominalSpeed=tree.nominalSpeed+(skillBonus?.speed??0);
  const treeSpeed=confirmedTree||skillBonus?treeSpeedDeltaV2(setStats.haste+mastery.haste,baseNominalSpeed):0;
  const nativeSpeed=native.speed_pp?Math.max(0,treeSpeedDeltaV2(setStats.haste+mastery.haste,baseNominalSpeed+native.speed_pp)-treeSpeed):0;
  const abilityDamage=addCappedNativeGemGainV2(confirmedTree?Math.max(0,Math.min(.5,setStats.abilityDamage+tree.abilityPower)):setStats.abilityDamage,native.ability_power_pct??0,.5);
  const healingPower=addCappedNativeGemGainV2(confirmedTree?Math.max(0,Math.min(.5,setStats.healingPower+tree.abilityPower)):setStats.healingPower,native.ability_power_pct??0,.5);
  const role=CLASSES.find(def=>def.id===c.classId)?.role,baseCritChance=role==='Damage'?.10:.05,baseEvasion=role==='Damage'?.07:.04;
  const baselineCritChance=confirmedTree||skillBonus?Math.max(0,Math.min(.75,baseCritChance+setStats.critRate+tree.critChance+(skillBonus?.critChance??0))):Math.min(.75,baseCritChance+setStats.critRate);
  const baselineCritMultiplier=confirmedTree||skillBonus?Math.max(1,Math.min(3,1.5+setStats.critDamage+tree.critDamage+(skillBonus?.critMultiplier??0))):1.5+setStats.critDamage;
  const baselineAccuracy=confirmedTree||skillBonus?Math.max(0,Math.min(.99,.84+setStats.accuracy+mastery.accuracy+tree.accuracy+(skillBonus?.accuracy??0))):Math.min(.99,.84+setStats.accuracy+mastery.accuracy);
  const baselineEvasion=confirmedTree||skillBonus?Math.max(0,Math.min(.50,baseEvasion+setStats.evasion+mastery.evasion+treeSpeed*.25)):Math.min(.50,baseEvasion+setStats.evasion+mastery.evasion);
  const baselineWard=confirmedTree?Math.max(0,Math.min(1,1-(1-setStats.ward)*(1-mastery.ward)+tree.ward)):1-(1-setStats.ward)*(1-mastery.ward);
  const baselinePenetration=confirmedTree?Math.max(0,Math.min(1,setStats.penetration+mastery.penetration+tree.penetration)):setStats.penetration+mastery.penetration;
  // Power and offense are scaled by this class's own stat vector, so Tanks
  // convert Defense and HP into throughput instead of reading Attack alone.
  // See CLASS_COMBAT_SCALING: at role-typical gear these match the old values.
  const basePower=Math.round(classScaledPower(c.classId,attack,defense,hp)+legacyCharacterLevelFromXp(c.xp)*2.5);
  return {
    hp,attack,defense,power:Math.round(basePower*(1+setStats.power)),
    // Attack-scale throughput: equals Attack for Damage/Support classes.
    offense:classScaledOffense(c.classId,attack,defense,hp),
    critChance:addCappedNativeGemGainV2(baselineCritChance,native.crit_rate_pp??0,.75),
    critMultiplier:addCappedNativeGemGainV2(baselineCritMultiplier,native.crit_damage_pct?Math.max(0,baselineCritMultiplier)*native.crit_damage_pct:0,3),
    accuracy:addCappedNativeGemGainV2(baselineAccuracy,native.accuracy_pp??0,.99),
    evasion:addCappedNativeGemGainV2(baselineEvasion,nativeSpeed*.25,.50),
    haste:.05+setStats.haste+mastery.haste+treeSpeed+nativeSpeed,
    armor:native.defense_pct?(1+setStats.armor)*(1+native.defense_pct)-1:setStats.armor,
    // Stack equipment and class wards multiplicatively.
    ward:addCappedNativeGemGainV2(baselineWard,native.ward_pp??0,1),
    tenacity:setStats.tenacity,potency:setStats.potency+mastery.potency,
    penetration:addCappedNativeGemGainV2(baselinePenetration,native.penetration_pp??0,1),
     classHealing:mastery.classHealing*(1+(skillBonus?.healing??0))*(1+healingPower),
     abilityDamage,healingPower,
  }
}

/** Only the active solo hunt uses its frozen allocation. Other modes keep their own stat authority. */
/** Only ordinary hunts may carry a pending tree. Preserve the frozen skill
 * profile and absolute cooldowns; never heal when max HP changes. */
function applyPendingSoloHuntTreeV2(state:GameState):GameState{
 const a=state.activity,p=a?.pendingSoloHuntTreeV2,c=state.character;
 if(!p||!c||a?.kind!=='combat'||a.guardCheckpointReviewV2||!MONSTERS.some(m=>m.id===a.targetId&&!m.boss))return state;
 if(p.accountId!==state.account.longTermAccountScopeId||p.characterId!==c.id||!Number.isSafeInteger(p.buildRevision)||p.buildRevision<1||p.buildRevision<=(a.soloHuntTreeV2?.buildRevision??0))throw Error('invalid_pending_solo_tree_scope');
 projectConfirmedTreeEffectsV2(p.effects);
 const next:GameState={...state,activity:{...a,soloHuntTreeV2:{...a.soloHuntTreeV2,...p},pendingSoloHuntTreeV2:undefined}};
 return {...next,character:{...c,currentHp:Math.max(1,Math.min(c.currentHp,soloHuntEffectiveStats(next).hp))}};
}
function sameTreeEffectsV2(a:ConfirmedTreeEffectsV2|undefined,b:ConfirmedTreeEffectsV2){
 return [...new Set([...Object.keys(a??{}),...Object.keys(b)])].every(k=>(a?.[k]??0)===(b[k]??0));
}
/** Observe only after the old interval has been settled. A delayed or retried
 * client cannot retroactively upgrade time before the confirmed server read. */
function observeSoloHuntTreeV2(state:GameState,nowMs:number,context?:SoloHuntTreeContextV2):GameState{
 const a=state.activity,c=state.character;
 if(!c||a?.kind!=='combat'||a.guardCheckpointReviewV2||!context||!('projection' in context)||!context.liveStatRefresh||a.startedAtMs<context.activeFromMs||nowMs<context.activeFromMs||!MONSTERS.some(m=>m.id===a.targetId&&!m.boss))return state;
 const p=context.projection,effects=confirmedTreeDisplayEffectsV2(p,{accountId:state.account.longTermAccountScopeId,characterId:c.id,gameRevision:p.gameRevision});
 if(!effects)throw Error('invalid_pending_solo_tree_scope');
 if(p.buildRevision<Math.max(a.soloHuntTreeV2?.buildRevision??0,a.pendingSoloHuntTreeV2?.buildRevision??0))return state;
 if(sameTreeEffectsV2(a.soloHuntTreeV2?.effects,effects)){
  const current=a.soloHuntTreeV2;
  if(!a.pendingSoloHuntTreeV2&&(!current||current.buildRevision===p.buildRevision))return state;
  // A newer revision can cancel the pending change by restoring the currently
  // applied effects. Acknowledge it so a stale read cannot requeue old stats.
  return {...state,activity:{...a,soloHuntTreeV2:{...current,accountId:p.accountId,characterId:p.characterId,buildRevision:p.buildRevision,effects},pendingSoloHuntTreeV2:undefined}};
 }
 if(p.buildRevision<=(a.soloHuntTreeV2?.buildRevision??0))return state;
 if(a.pendingSoloHuntTreeV2?.buildRevision===p.buildRevision&&sameTreeEffectsV2(a.pendingSoloHuntTreeV2.effects,effects))return state;
 const next:GameState={...state,activity:{...a,pendingSoloHuntTreeV2:{accountId:p.accountId,characterId:p.characterId,buildRevision:p.buildRevision,effects}}};
 return (a.progressFraction??0)===0?applyPendingSoloHuntTreeV2(next):next;
}
export function soloHuntEffectiveStats(state:GameState,targetId=state.activity?.targetId){
 const active=state.activity?.kind==='combat'&&state.activity.targetId===targetId;
 return effectiveStats(state,active?soloHuntTreeEffectsV2(state):undefined,active?state.activity?.soloHuntTreeV2?.compactSkills:undefined);
}

export function settleOutOfCombatRecovery(state:GameState,nowMs:number):GameState{
  if(!state.character||state.activity?.kind==='combat'||!Number.isFinite(nowMs))return state;
  const maxHp=effectiveStats(state).hp,currentHp=Math.max(1,Math.min(maxHp,state.character.currentHp));
  // Do not bank recovery at full HP, or apply an idle interval to later damage.
  if(currentHp>=maxHp){
    if(state.character.currentHp===currentHp&&state.outOfCombatSinceMs===undefined&&state.outOfCombatRegenRemainder===undefined)return state;
    return {...state,character:{...state.character,currentHp},outOfCombatSinceMs:undefined,outOfCombatRegenRemainder:undefined};
  }
  // Legacy non-combat activities have a trusted settlement timestamp. For an
  // idle legacy save without a timestamp, begin at the first observation.
  const stored=state.outOfCombatSinceMs;
  const since=typeof stored==='number'&&Number.isFinite(stored)?stored:Math.min(nowMs,state.activity?.lastClaimAtMs??state.character.classTraining?.lastClaimAtMs??nowMs);
  if(nowMs<since)return state;
  const ticks=Math.min(50,Math.floor((nowMs-since)/OUT_OF_COMBAT_REGEN_INTERVAL_MS));
  if(ticks<=0)return stored===since?state:{...state,outOfCombatSinceMs:since};
  // Keep hundredths of HP so frequent claims and small max-HP pools do not
  // change the rate. Advance the cursor exactly once per complete interval.
  const carry=state.outOfCombatRegenRemainder;
  // Universal recovery is a fixed percentage; no gem, gear or entitlement multiplier.
  const units=Math.round(maxHp*100*OUT_OF_COMBAT_REGEN_FRACTION)*ticks+(typeof carry==='number'&&Number.isFinite(carry)?Math.max(0,Math.min(99,carry)):0);
  const gained=Math.floor(units/100),nextHp=Math.min(maxHp,currentHp+gained);
  return {...state,character:{...state.character,currentHp:nextHp},outOfCombatSinceMs:nextHp>=maxHp?undefined:since+ticks*OUT_OF_COMBAT_REGEN_INTERVAL_MS,outOfCombatRegenRemainder:nextHp>=maxHp?undefined:units-gained*100};
}

export function startCombat(state:GameState,monsterId:string,nowMs:number,combatTacticId:CombatTacticId='balanced',huntGoalId:HuntGoalId='open',soloTree?:SoloHuntTreeContextV2):GameState{
  state=settleOutOfCombatRecovery(finishClassDrills(state,nowMs),nowMs);
  if(!state.character)throw new Error('Create a character first');
  const m=MONSTERS.find(x=>x.id===monsterId);if(!m)throw new Error('Unknown monster');
  // Newly authored chapter encounters have hard level/area gates even if a
  // saved unlock ID was granted before the regional rescale. Older monsters
  // intentionally retain their original cumulative unlock behavior.
  if(REGIONAL_CHAPTER_NEW_MONSTER_IDS.has(monsterId)&&encounterLockRequirement(state,m))
    throw new Error('Monster is locked by regional progression');
  if(state.character.currentHp<=1)throw new Error('Too injured to fight. Eat food or recover health before starting combat.');
  if(!cumulativeMonsterUnlockIds(state).includes(monsterId))throw new Error('Monster not unlocked');
  if(m.boss)throw new Error('Bosses use challengeFallenKnight');
  if(zoneIdForTarget(monsterId)!==currentRegionId(state))throw new Error(`Travel to ${m.zone} before fighting ${m.name}`);
  let frozenTree=freezeSoloHuntTreeV2(state,nowMs,soloTree);
  // Refuse an unsupported new profile before it becomes an activity that
  // cannot be previewed, claimed or stopped. Queue handoffs keep their entry.
  // This account-scoped internal candidate is not wired to Edge configuration.
  // Never infer its activation from a client command or an existing build.
  const guardCandidate=!!frozenTree?.compactSkills?.guardTauntTimeline&&!!soloTree&&'projection' in soloTree&&soloTree.guardCheckpointReview===true;
  if(guardCandidate&&projectConfirmedTreeEffectsV2(frozenTree!.effects).retaliation>0)throw Error('guard_review_tree_retaliation_not_supported');
  // A legally saved build never loses the player their encounter. The shape
  // check stays a hard failure, then the lane's executable subset is frozen in
  // place of the whole profile, so every engine downstream still receives a
  // profile it fully supports and keeps asserting exactly that.
  // The Guard checkpoint candidate is an internal reviewed path with its own
  // stricter input contract, so it is asserted rather than reduced: degrading
  // into it would hand it a profile its own rules exist to refuse.
  if(frozenTree?.compactSkills){
   assertCompactSkillsV2(frozenTree.compactSkills,state.character.classId);
   if(guardCandidate)assertCompactRuntimeSupportV2(frozenTree.compactSkills,'story');
   else{
    const projected=projectCompactRuntimeSupportV2(frozenTree.compactSkills,'hunt');
    frozenTree={...frozenTree,compactSkills:projected.profile,
     ...(projected.omitted.length?{omittedEffects:projected.omitted}:{})};
   }
  }
  const next:GameState={...state,outOfCombatSinceMs:undefined,outOfCombatRegenRemainder:undefined,character:{...state.character,activityQueuePausedReason:undefined},activity:{kind:'combat',gemRewardVersion:newHuntGemRewardVersionV2(),...(frozenTree?{soloHuntTreeV2:frozenTree}:{}),...(guardCandidate?{guardCheckpointReviewV2:{engine:'guard-checkpoint-review-v1' as const}}:{}),targetId:monsterId,combatTacticId:normalizeCombatTactic(combatTacticId),...(huntGoalSnapshot(normalizeHuntGoalId(huntGoalId))?{huntGoal:huntGoalSnapshot(normalizeHuntGoalId(huntGoalId))}:{}),sessionKills:0,sessionChampions:0,startedAtMs:nowMs,lastClaimAtMs:nowMs,classFocus:'balanced',classTrainingSnapshot:{faithBlessingId:selectedFaithBlessing(state,'combat')?.id},environment:captureActivityEnvironment(monsterId,nowMs)}};
  if(guardCandidate){const input=guardHuntReviewInputV2(next,monsterId,nowMs);createGuardEncounterV2(input,Math.min(next.character!.currentHp,input.maxHp));}
  return next;
}

/** Average missing tier across all 10 gear slots, including empty/novice slots.
 * One high-tier item must not bypass the entire regional readiness check. */
function regionalEquippedTierGap(state:GameState,expectedTier:number,tierOf?:(itemId:string)=>number){
  if(!state.character||expectedTier<=0)return 0;
  const items=Object.values(state.character.equipment).filter((id):id is string=>typeof id==='string'&&id.length>0);
  const gap=items.reduce((total,id)=>{
    const match=/^T([1-9])P_/.exec(id),tier=tierOf?tierOf(id):match?Number(match[1]):0;
    return total+Math.max(0,expectedTier-tier);
  },0);
  // Tier-aware callers do not count an empty offhand as missing: two-handed classes have none.
  const filled=tierOf?items.length-(state.character.equipment.offhand?1:0):items.length;
  return (gap+Math.max(0,(tierOf?9:10)-filled)*expectedTier)/10;
}

/** Nonpersisted internal review hook. Existing runtime callers omit it. */
export type QueueBoundaryReview=(settled:GameState,entry:import('./types').QueuedActivity,nowMs:number,previousKind?:ActiveActivity['kind'])=>GameState;
function tryStartNextQueuedActivity(state:GameState,nowMs:number,throwOnFailure=false,index=0,allowAutoTravel=true,boundaryReview?:QueueBoundaryReview,previousKind?:ActiveActivity['kind'],soloTree?:SoloHuntTreeContextV2):GameState{
 state=recoverOrphanedFaithPractice(state,nowMs);
 if(!state.character)throw new Error('Create a character first.');
 if(state.activity)throw new Error('Stop the current activity before starting the queue.');
 state=settleOutOfCombatRecovery(state,nowMs);
 const settledCharacter=state.character;
 if(!settledCharacter)throw new Error('Create a character first.');
 const queue=normalizeActivityQueue(settledCharacter.activityQueue,activityQueueCapacity(state)),next=queue[index];
 if(!next)throw new Error('Action queue is empty.');
 try{
  const prepared=boundaryReview?boundaryReview(JSON.parse(JSON.stringify(state)),{...next},nowMs,previousKind):state;
  if(boundaryReview&&(prepared.activity||prepared.character?.id!==settledCharacter.id||prepared.character?.classTraining))throw Error('queue_boundary_invalid_candidate');
  const readiness=queuedActivityReadiness(prepared,next,allowAutoTravel,nowMs);
  if(!readiness.ready)throw new Error(readiness.blocker);
  const destination=activityQueueRegion(next);
  // The previous activity has already been settled before this call. Travel
  // changes location only at the actual handoff boundary, never earns extra
  // offline time, and never bypasses travel, content or entitlement gates.
  const travelled=allowAutoTravel&&destination&&destination.id!==prepared.currentRegionId
   ?{...prepared,currentRegionId:destination.id}:prepared;
  // After travel and before the activity starts, so the build bound to this
  // activity is in hand for the one the queue is actually about to run. Without
  // it the switch happened only when the player started an activity by hand,
  // which is exactly when they least need it.
  const launch=applyQueuedActivityLoadout(travelled,next);
  const started=next.kind==='combat'
   ?startCombat(launch,next.targetId,nowMs,next.combatTacticId??'balanced',next.huntGoalId??'open',soloTree)
   :next.kind==='faith'
    ?reserveFaithPractice(launch,next.targetId,next.faithPracticeCount!,nowMs)
    :next.kind==='exploration'
     ?startExploration(launch,next.targetId,nowMs)
     :next.kind==='alchemy'
      ?beginAlchemyBatch(launch,next.targetId,nowMs,next.craftBatchCount)
      :next.kind==='processing'
       ?beginProcessingBatch(launch,next.targetId,nowMs,next.craftBatchCount)
     :startGathering(launch,next.targetId,nowMs);
  if(next.kind==='combat'&&settledCharacter.activityQueueCombatRecovery){
   // The unified candidate must never enter the incompatible split-resource
   // hunt planner, including the recovery-readiness check.
   const candidate=started.activity?.guardCheckpointReviewV2;
   const firstCycle=candidate?guardHuntReviewInputV2(started,next.targetId,nowMs).searchMs/1000+5:combatRuntimeDetails(started,next.targetId).killCycleSeconds;
   const stopped=candidate?previewGuardHuntSessionReviewV2(started,nowMs+firstCycle*1000).reward.stoppedReason:simulateCombat(started,next.targetId,firstCycle).stoppedReason;
   if(stopped)throw new Error('Recover more health before resuming queued combat.');
  }
  return {...started,activity:{...started.activity!,queueManaged:true,queueGoal:next.goal},character:{...started.character!,activityQueue:queue.filter((_,i)=>i!==index),activityQueuePausedReason:undefined,activityQueueCombatRecovery:next.kind==='combat'?undefined:settledCharacter.activityQueueCombatRecovery}};
 }catch(error){
  const reason=error instanceof Error?error.message:'Queued action could not start.';
  if(throwOnFailure)throw new Error(reason);
  return {...state,character:{...settledCharacter,activityQueue:queue,activityQueuePausedReason:reason}};
 }
}
export function startNextQueuedActivity(state:GameState,nowMs:number,boundaryReview?:QueueBoundaryReview,soloTree?:SoloHuntTreeContextV2){
 const previousKind=state.activity?.kind;
 if(state.activity?.queueGoalCompletedAtMs!==undefined&&state.activity.kind!=='combat'&&state.character?.activityQueueCombatRecovery){
  const before=state.activity;
  const queuedBefore=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state)).length;
  state=claimActivity(state,nowMs,boundaryReview,undefined,soloTree).state;
  // A natural handoff must be retained for all callers, not just review hooks.
  const queuedAfter=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state)).length;
  if(queuedAfter<queuedBefore||(state.activity&&(state.activity.kind!==before.kind||state.activity.targetId!==before.targetId||state.activity.startedAtMs!==before.startedAtMs)))return state;
  state={...state,activity:null};
 }
 return tryStartNextQueuedActivity(state,nowMs,true,0,true,boundaryReview,previousKind,soloTree);
}
function continueCompletedQueueActivity(state:GameState,nowMs:number,source:ActiveActivity,reward:RewardBundle){
 return {...state,activity:{...source,lastClaimAtMs:nowMs,queueGoalCompletedAtMs:source.queueGoalCompletedAtMs??nowMs,progressFraction:reward.nextProgressFraction,sessionKills:(source.sessionKills??0)+(source.kind==='combat'?reward.kills:0),sessionChampions:(source.sessionChampions??0)+(reward.championEncounters?.count??0)}};
}
function autoAdvanceActivityQueue(state:GameState,nowMs:number,source:ActiveActivity,reward:RewardBundle,boundaryReview?:QueueBoundaryReview,soloTree?:SoloHuntTreeContextV2){
 if(!state.character)return state;
 if(!normalizeActivityQueue(state.character.activityQueue,activityQueueCapacity(state)).length){
  // A completed review hunt stops if the queue is empty. Do not copy a
  // spent encounter cursor into a new continuation of the old source.
  if(!source.queueManaged||source.guardCheckpointReviewV2)return state;
  return continueCompletedQueueActivity(state,nowMs,source,reward);
 }
 const next=tryStartNextQueuedActivity(state,nowMs,false,0,true,boundaryReview,source.kind,soloTree);
 if(next.activity||!state.character.activityQueueCombatRecovery)return next;
 const safeIndex=state.character.activityQueue?.findIndex(entry=>entry.kind!=='combat'&&queuedActivityReadiness(state,entry,false,nowMs).ready)??-1;
 if(safeIndex>=0)return tryStartNextQueuedActivity(state,nowMs,false,safeIndex,false,boundaryReview,source.kind,soloTree);
 return source.kind!=='combat'?continueCompletedQueueActivity(next,nowMs,source,reward):next;
}
/** Timed, finite queue entries end cleanly when their work is spent. */
function startFinishedQueuedActivity(state:GameState,nowMs:number,boundaryReview?:QueueBoundaryReview,previousKind?:ActiveActivity['kind'],soloTree?:SoloHuntTreeContextV2){
 if(!state.character?.activityQueue?.length)return state;
 return tryStartNextQueuedActivity(state,nowMs,false,0,true,boundaryReview,previousKind,soloTree);
}
function recoverCombatQueue(state:GameState,nowMs:number,reason:string,boundaryReview?:QueueBoundaryReview,soloTree?:SoloHuntTreeContextV2){
 if(!state.character)return state;
 const rule=activeIdleRuleForState(state);
 const minimumFood=Math.max(state.settings.stopCombatWhenOutOfFood||rule?.stopIfOutOfFood?1:0,...(rule?.conditions.filter(row=>row.enabled&&row.kind==='food_below').map(row=>row.value+1)??[]));
 state={...state,character:{...state.character,activityQueueCombatRecovery:{needsHealing:reason.toLowerCase().includes('injured'),minimumFood}}};
 const queue=normalizeActivityQueue(state.character!.activityQueue,activityQueueCapacity(state));
 const safeIndex=queue.findIndex(entry=>entry.kind!=='combat'&&queuedActivityReadiness(state,entry,false,nowMs).ready);
 return safeIndex>=0?tryStartNextQueuedActivity(state,nowMs,false,safeIndex,false,boundaryReview,'combat',soloTree):pauseActivityQueue(state,reason);
}
function pauseActivityQueue(state:GameState,reason:string){
 if(!state.character||!normalizeActivityQueue(state.character.activityQueue,activityQueueCapacity(state)).length)return state;
 return {...state,character:{...state.character,activityQueuePausedReason:reason}};
}

/** Travel settles earned work, but preserves region-independent tasks and their reservations. */
export function travelToRegion(state:GameState,regionId:string,nowMs:number){
  const zone=WORLD_ZONES.find(entry=>entry.id===regionId);
  if(!zone)throw new Error('Unknown region');
  if(worldZoneInDevelopment(zone))throw new Error(`${zone.name} is still in development`);
  if(!state.character||regionTravelAvailability(state,zone)!=='available')throw new Error(regionTravelLockReason(state,zone)??`Cannot travel to ${zone.name} yet`);
  if(currentRegionId(state)===zone.id&&state.currentRegionId===zone.id)return {state,reward:{xp:0,gold:0,items:[],kills:0,elapsedSeconds:0} as RewardBundle};
  const settled=claimActivity(state,nowMs);
  // Cooking, smithing, enchanting, alchemy and Faith do not depend on location.
  // Keep their already-paid batches running instead of discarding the escrow.
  const portable=['processing','alchemy','faith'].includes(settled.state.activity?.kind??'')
    || (!settled.state.activity && !!settled.state.character?.classTraining);
  // Regional activities must stop; use the ordinary stop path to return any
  // unfinished reservation instead of clearing activity and losing materials.
  const stopped=portable?settled.state:stopActivity(settled.state,nowMs);
  const travelled={...stopped,currentRegionId:zone.id};
  const next=normalizeActivityQueue(travelled.character?.activityQueue,activityQueueCapacity(travelled))[0];
  const locationIssue=next?activityQueueLocationIssue(travelled,next):undefined;
  // Travel never deletes queue entries or silently restarts them. Flag pending work
  // that belongs to the previous region, and clear obsolete location-only warnings.
  const previousPause=travelled.character?.activityQueuePausedReason;
  const pause=locationIssue??(previousPause?.startsWith('Travel to ')?undefined:previousPause);
  return {state:travelled.character?{...travelled,character:{...travelled.character,activityQueuePausedReason:pause}}:travelled,reward:settled.reward};
}

export function stackItems(existing:ItemStack[],incoming:ItemStack[]):ItemStack[]{
  const quantities=new Map<string,number>(),individual:ItemStack[]=[],seen=new Set<string>();
  for(const row of [...existing,...incoming]){
    if(row.instanceId!==undefined){
      if(typeof row.instanceId!=='string'||!row.instanceId||row.quantity!==1||seen.has(row.instanceId))
        throw new Error('Duplicate or invalid unique equipment copy');
      seen.add(row.instanceId);individual.push({...row});
    }else quantities.set(row.itemId,(quantities.get(row.itemId)??0)+row.quantity);
  }
  return [...quantities.entries()].filter(([,q])=>q>0).map(([itemId,quantity])=>({itemId,quantity})).concat(individual);
}

export function usedSlots(stacks:ItemStack[]){return stacks.filter(s=>s.quantity>0).length;}
function itemStackCap(itemId:string){const d=itemDef(itemId);return d.type==='gear'||d.type==='tool'?1:d.type==='material'?99999:9999;}
function addBounded(stacks:ItemStack[],capacity:number,incoming:ItemStack[]){
  let next=stacks.map(s=>({...s}));const overflow:ItemStack[]=[];
  for(const inc of incoming){
    if(inc.instanceId!==undefined){
      if(inc.quantity!==1||!inc.instanceId||next.some(s=>s.instanceId===inc.instanceId))
        throw new Error('Duplicate or invalid unique equipment copy');
      if(usedSlots(next)<capacity)next.push({...inc});
      else overflow.push({...inc});
      continue;
    }
    let remaining=inc.quantity;
    const cap=itemStackCap(inc.itemId);
    let existing=next.find(s=>s.itemId===inc.itemId&&s.instanceId===undefined);
    if(existing){
      const room=Math.max(0,cap-existing.quantity);const add=Math.min(room,remaining);existing.quantity+=add;remaining-=add;
    }
    while(remaining>0 && usedSlots(next)<capacity){
      const add=Math.min(cap,remaining);next.push({itemId:inc.itemId,quantity:add});remaining-=add;
      // Current prototype identifies stacks by itemId, so equipment duplicates are routed to overflow rather than pretending they are one stack.
      if(cap===1)break;
    }
    if(remaining>0)overflow.push({itemId:inc.itemId,quantity:remaining});
  }
  return {stacks:next,overflow};
}
export function routeRewards(state:GameState,incoming:ItemStack[],nowMs:number){
  // Pouches are first-class destinations at reward settlement, not just manual deposit targets.
  // Keep every displaced reward in the old Inventory -> Bank -> Overflow path if a pouch is full.
  let stored=state;
  const remaining:ItemStack[]=[];
  for(const reward of incoming){
    if(!reward||!Number.isSafeInteger(reward.quantity)||reward.quantity<1){remaining.push(reward);continue;}
    if(!reward.instanceId&&isGemPouchItemId(reward.itemId)){
      const placed=tryStoreGemInPouch(stored,reward.itemId,reward.quantity);
      if(placed){stored=placed;continue;}
    }
    if(isEquipmentPouchItemId(reward.itemId)){
      let left=reward.quantity;
      while(left>0){
        const placed=tryStoreEquipmentInPouch(stored,{itemId:reward.itemId,quantity:1,...(reward.instanceId?{instanceId:reward.instanceId}:{})});
        if(!placed)break;
        stored=placed;left--;
      }
      if(left>0)remaining.push({...reward,quantity:left});
      continue;
    }
    remaining.push(reward);
  }
  const inv=addBounded(stored.inventory.stacks,entitlementStorageCapacity(stored,'inventory'),remaining);
  const bank=addBounded(stored.bank.stacks,entitlementStorageCapacity(stored,'bank'),inv.overflow);
  const overflow=stackItems(stored.overflow.stacks,bank.overflow);
  return {
    inventory:{...stored.inventory,stacks:inv.stacks},
    bank:{...stored.bank,stacks:bank.stacks},
    overflow:{stacks:overflow,expiresAtMs:overflow.length?Math.max(stored.overflow.expiresAtMs||0,nowMs+72*60*60*1000):null},
    ...(stored.account!==state.account?{account:stored.account}:{}),
    ...(stored.character!==state.character?{character:stored.character}:{}),
  };
}

function consume(stacks:ItemStack[],itemId:string,quantity:number){
  if(!Number.isSafeInteger(quantity)||quantity<=0)throw new Error('Invalid item quantity');
  let remaining=quantity;
  const next=stacks.map(row=>{
    if(row.itemId!==itemId||row.instanceId!==undefined||remaining<=0)return row;
    const taken=Math.min(remaining,row.quantity);remaining-=taken;
    return {...row,quantity:row.quantity-taken};
  }).filter(row=>row.quantity>0);
  if(remaining>0){
    if(stacks.some(row=>row.itemId===itemId&&row.instanceId!==undefined))
      throw new Error('Choose an individual equipment copy; unique equipment cannot be consumed by item type');
    throw new Error('Not enough items');
  }
  return next;
}
function stackQty(stacks:ItemStack[],itemId?:string){if(!itemId)return 0;return stacks.filter(s=>s.itemId===itemId).reduce((n,s)=>n+s.quantity,0);}
/** Preserve physical copy IDs through Inventory/Bank moves. Generic consume()
 * intentionally refuses unique copies, as selling by type must not choose a
 * valuable roll without an explicit choice. */
function removeItemStacksPreservingCopies(stacks:ItemStack[],itemId:string,quantity:number){
 if(!Number.isSafeInteger(quantity)||quantity<1)throw new Error('Invalid tool quantity');
 let left=quantity;const moved:ItemStack[]=[];
 const kept=stacks.flatMap(row=>{
  if(left<=0||row.itemId!==itemId)return [row];
  const taken=Math.min(row.quantity,left);
  if(row.instanceId&&taken!==1)throw new Error('Invalid physical tool copy');
  moved.push({...row,quantity:taken});left-=taken;
  return row.quantity===taken?[]:[{...row,quantity:row.quantity-taken}];
 });
 if(left>0)throw new Error('Not enough tool copies');
 return {kept,moved};
}


export function regionalMonsterPressureBand(monsterId:string):RegionalMonsterPressureBand{
 const m=MONSTERS.find(row=>row.id===monsterId);if(!m||m.boss)return 'hard';
 const peers=MONSTERS.filter(row=>!row.boss&&balanceZone(row.zone)===balanceZone(m.zone)).sort((a,b)=>a.level-b.level||a.attack-b.attack);
 if(peers.length<=1)return 'standard';
 const index=peers.findIndex(row=>row.id===monsterId);
 if(index<=Math.floor((peers.length-1)*.25))return 'entry';
 if(index>=Math.ceil((peers.length-1)*.75))return 'hard';
 return 'standard';
}

/** Stable across claims and foreground playback. Only completed kills change the encounter seed. */
function regionalHuntSeed(state:GameState,monsterId:string,index:number){
 const activity=state.activity?.kind==='combat'&&state.activity.targetId===monsterId?state.activity:undefined;
 return `${state.character!.id}:${activity?.startedAtMs??0}:${monsterId}:${(activity?.sessionKills??0)+index}`;
}
function combatRuntimeDetails(state:GameState,monsterId:string,nowMs=Date.now(),elapsedForSupply=0,guardReview=false){
  const c=state.character!,baseMonster=MONSTERS.find(x=>x.id===monsterId)!;
  const activeTree=state.activity?.targetId===monsterId?soloHuntTreeEffectsV2(state):undefined,tree=projectConfirmedTreeEffectsV2(activeTree);
  const savedSkills=state.activity?.kind==='combat'&&state.activity.targetId===monsterId?state.activity.soloHuntTreeV2?.compactSkills:undefined;
  const compactSkills=savedSkills?assertCompactSkillsV2(savedSkills,c.classId):undefined;
  const m=baseMonster,stats=effectiveStats(state,activeTree,compactSkills),modifiers=characterPermanentMultipliers(state),companion=companionCombatContribution(state);
  // Resolve overlapping mastery once for this encounter. A family bonus
  // never leaks to a monster with a different authored enemy type.
  const masteryBonuses=monsterMasteryCombatBonuses(state,monsterId);
  const style=classCombatStyle(c.classId),tactic=combatTactic(state.activity?.kind==='combat'?state.activity.combatTacticId:undefined);
  const environment=state.activity?environmentEffectForActivity(state.activity).effect:undefined;
  const effectGems=equippedEffectGemBonuses(state),baseCritChance=CLASSES.find(def=>def.id===c.classId)?.role==='Damage'?.10:.05,setCombat=equipmentSetCombatModifiers(state,baseCritChance,.84);
  const secondary=regionalSecondaryExchange(stats,m,baseCritChance);
  const classCounter=regionalClassCounter(m.id,c.classId);
  // effectiveStats is the canonical, already-buffed character snapshot. Do not
  // apply permanent Combat Power a second time here (or turn Attack bonuses
  // into unintended Defense bonuses).
  const boostedDefense=Math.max(1,Math.round(stats.defense));
  const bossPowerMultiplier=m.boss?1+effectGems.boss_power:1;
  const boostedPower=Math.max(1,Math.round(stats.power*bossPowerMultiplier));
  const expected=(m.attack*1.2+m.defense*.8+m.level*2.2)*COMBAT_EXPECTED_SCALE;
  const skillEffects=characterClassEffects(c);
  // Hexcraft improves spell-infused attacks. On legacy timer hunts Breaking
  // is a modest tempo bonus; on damage-led hunts it reduces target armor.
  // The legacy equipment multiplier already includes gear penetration. Add only the tree's incremental contribution, respecting the canonical stat cap.
  const treePenetration=activeTree?Math.max(0,stats.penetration-effectiveStats(state).penetration):0;
  const penetrationMultiplier=setCombat.penetrationMultiplier+treePenetration;
  const setOutput=secondary.playerOutputMultiplier*penetrationMultiplier*classCounter.outputMultiplier*(1+skillEffects.potency)*
    (usesDamageDrivenHunts(m.zone)?1:1+skillEffects.penetration);
  const combatCandy=eventCandyUtilityMultiplier(state,nowMs,'combat');
  const supplyCombatSpeed=dailySupplySpeedMultiplier(state,'combat_speed',elapsedForSupply);
  // Regional elites are the first real reason to finish the current tier. A
  // player can still scout them in starter gear, but the missing tier creates
  // a clear time and sustain cost instead of making early equipment optional.
  // Gear preparation is measured over the whole loadout, not the best item.
  // Region-entry gear matters even when combat power reaches the speed cap.
  // Never require a tier before its character-level floor is attainable.
  const balance=balanceZone(m.zone);
  const regionalGearTier=balance==='Silverbrook'?(m.level>=20?2:1):
    balance==='Ironwood Forest'?(m.level>=14?2:1):
    balance==='Old Mines'?2:
    balance==="King's Road"?2:
    balance==='Sunscar'?(m.level>=42?4:3):
    balance==='Frostmarch'?(m.level>=67?6:5):
    balance==='Ashlands'?(m.level>=82?7:6):undefined;
  const expectedTier=regionalGearTier===undefined
    ?(regionalMonsterPressureBand(m.id)==='hard'?(m.level>=22?2:m.level>=10?1:0):0)
    :balance==='Frostmarch'?Math.min(MAX_RELEASED_EQUIPMENT_TIER,regionalGearTier):regionalGearTier;
  const tierGap=regionalEquippedTierGap(state,expectedTier);
  const progressionSpeedPenalty=tierGap===0?1:Math.max(.50,1-tierGap*.24);
  const progressionDamagePenalty=tierGap===0?1:1+tierGap*.20;
  const gearAttritionMultiplier=1+tierGap*MISSING_GEAR_HUNT_ATTRITION_PER_TIER;
  // Legacy preparations are inert outside dungeons; dungeon boosts use a server-owned snapshot.
  const outgoingPreparation=c.preparation?preparationEffects(c.preparation).outgoing:1;
  // Class skills deliver a share of hunt damage; gear Ability Damage scales only
  // that share, so kill rates are unchanged without it.
  const skillShare=classSkillDamageShare(c.classId);
  const skillOutput=compactSkills?1:1+skillShare*Math.max(0,Math.min(.5,stats.abilityDamage??0));
  const treeOutput=treeHuntOutputMultiplierV2(tree.elementalDamage,HUNT_CLASS_TECHNIQUES[c.classId]?.id,compactSkills?0:skillShare);
  const treeIncoming=treeResistanceMultiplierV2(tree.elementalResistance,regionalHuntDamageChannel(m));
  const speed=Math.max(COMBAT_SPEED_MIN,Math.min(COMBAT_SPEED_MAX,boostedPower/Math.max(1,expected)))*style.speedMultiplier*tactic.speedMultiplier*modifiers.combatSpeedMultiplier*companion.outputMultiplier*masteryBonuses.damageMultiplier*(1+effectGems.combat_speed)*setOutput*(combatCandy+supplyCombatSpeed-1)*progressionSpeedPenalty*outgoingPreparation;
  // Early regions resolve actual landed attacks rather than scaling an
  // authored monster timer. Crits and misses can change the number of swings;
  // the search phase limits easy-area kill rates without artificial HP.
  const huntProgression=ordinaryHuntProgressionModifiers(c.level,m.level,CLASSES.find(def=>def.id===c.classId)?.role);
  const nativeSoloOffense=NATIVE_EFFECT_GEMS_ENABLED_V2&&!guardReview?projectNativeSoloOffenseV2(state):undefined;
  const huntOptions=usesDamageDrivenHunts(m.zone)&&!m.boss?{
    zone:m.zone,monsterHp:m.hp,
    ...(nativeSoloOffense?{nativeSoloOffense,nativeChampion:state.activity?.kind==='combat'&&isChampionEncounter(c.id,state.activity.startedAtMs,monsterId,state.activity.sessionKills??0)}:{}),
    playerHit:huntBasePlayerHit(Math.round(stats.offense),m.defense,
      penetrationMultiplier*masteryBonuses.damageMultiplier*progressionSpeedPenalty*outgoingPreparation*skillOutput)*style.soloHuntDamageMultiplier*classCounter.outputMultiplier*huntProgression.damage*(compactSkills?1-skillShare:treeOutput),
    ...(compactSkills?{compactSkills,treeDamage:tree.elementalDamage,abilityPower:stats.abilityDamage,...(compactSkills.rhythmEvadeTimeline?{enemyHitChance:secondary.enemyHitChance}:{})}:{}),
    hitChance:secondary.playerHitChance,critChance:stats.critChance,critMultiplier:stats.critMultiplier,
    haste:stats.haste,enemyHaste:secondary.enemy.haste,
    // Role conversion applies only to ordinary solo-hunt strikes, never bosses or co-op.
    tempo:style.speedMultiplier*style.soloHuntTempoMultiplier*tactic.speedMultiplier*modifiers.combatSpeedMultiplier*companion.outputMultiplier*(1+effectGems.combat_speed)*supplyCombatSpeed*huntProgression.tempo,
    environmentTimeMultiplier:environment?.actionTimeMultiplier??1,
    seed:regionalHuntSeed(state,monsterId,0),
    // Starter arc only, and only for a hunt that is actually running: reward forecasts keep the normal search time.
    quickFirstSearch:c.level<10&&state.activity?.kind==='combat'&&state.activity.targetId===monsterId,
  }:undefined;
  const legacyKillCycleSeconds=m.secondsPerKill*COMBAT_TIME_SCALE*(environment?.actionTimeMultiplier??1)/(speed*skillOutput*treeOutput);
  const killCycleSeconds=huntOptions?regionalHuntPlan(guardReview?{...huntOptions,compactSkills:undefined}:huntOptions).cycleSeconds:legacyKillCycleSeconds;
  return {c,m,stats,tree,compactSkills,treeOutput,treeIncoming,modifiers,companion,style,tactic,environment,effectGems,setCombat,secondary,classCounter,boostedDefense,killCycleSeconds,legacyKillCycleSeconds,progressionDamagePenalty,gearAttritionMultiplier,huntOptions};
}

/** Nonpaying fresh encounter comparison on the current saved hunt.
 * Same seed, saved skills, stats, and preparation on both sides. No
 * continuous claim, new GameState, reward, or persisted proc state.
 * Ordinary authored targets are not treated as elite just because they
 * are difficult; elite execute remains isolated to explicit elite reviews. */
export function captureOrdinaryHuntReviewOptions23(state:GameState){
 const activity=state.activity;
 if(!state.character||activity?.kind!=='combat'||!activity.soloHuntTreeV2?.compactSkills||
  activity.guardCheckpointReviewV2||(activity.progressFraction??0)!==0||
  !Number.isSafeInteger(activity.lastClaimAtMs)||activity.lastClaimAtMs<activity.startedAtMs)
  throw Error('party_hunt_review_requires_fresh_compact_encounter');
 const m=MONSTERS.find(x=>x.id===activity.targetId);
 if(!m||m.boss||(activity.combatEnemyHp!==undefined&&activity.combatEnemyHp!==m.hp))
  throw Error('party_hunt_review_requires_ordinary_full_hp_enemy');
 const runtime=combatRuntimeDetails(state,m.id,activity.lastClaimAtMs,0);
 if(!runtime.huntOptions||!runtime.compactSkills)throw Error('party_hunt_review_missing_plan');
 return {options:runtime.huntOptions,monsterId:m.id,startMs:activity.lastClaimAtMs};
}
export function reviewOrdinaryHuntOffensiveSet23(state:GameState,setId:HuntOffensiveSet23){
 const {options,monsterId,startMs}=captureOrdinaryHuntReviewOptions23(state);
 const baseline=regionalHuntPlan(options),projected=regionalHuntSetPlanReview23(options,{setId,elite:false});
 // Freeze identical starting options for this bounded comparison.
 const throughMs=startMs+60000;
 const baseSession=advanceHuntSessionReview23(beginHuntSessionReview23(options,startMs,null),throughMs);
 const first=advanceHuntSessionReview23(beginHuntSessionReview23(options,startMs,setId),startMs+30000);
 const second=advanceHuntSessionReview23(first.cursor,throughMs);
 return {baseline,projected,monsterId,seed:options.seed,
  session:{baseline:summarizeHuntSessionReview23(baseSession.cursor),projected:summarizeHuntSessionReview23(second.cursor)},
  reviewOnly:true as const};
}

/** Shared ordinary-hunt damage; fractional HP preserves small defensive bonuses. */
function combatEncounterDamage(runtime:ReturnType<typeof combatRuntimeDetails>,champion=false,enemyAttackCount?:number,fightSeconds?:number){
 const {m,c,stats,modifiers,companion,style,tactic,effectGems,setCombat,secondary,classCounter,boostedDefense,killCycleSeconds}=runtime;
 const raw=Math.max(1,Math.round(m.attack*COMBAT_MONSTER_DAMAGE_SCALE)-Math.floor(boostedDefense*.58));
 const regionalPressure=(REGIONAL_COMBAT_PRESSURE[balanceZone(m.zone)]??1)*REGIONAL_MONSTER_PRESSURE_MULTIPLIER[regionalMonsterPressureBand(m.id)];
 const damage=Math.max(.1,(raw*.48+m.level*.16)*(REGIONAL_HUNT_DAMAGE_TUNING[balanceZone(m.zone)]??1)*regionalPressure*secondary.incomingPressureMultiplier*classCounter.incomingMultiplier*style.damageTakenMultiplier*tactic.damageTakenMultiplier*(champion?CHAMPION_DAMAGE_MULTIPLIER:1)*modifiers.incomingDamageMultiplier*companion.incomingDamageMultiplier*(1-effectGems.damage_reduction)*Math.max(.5,1-stats.ward)*(c.preparation?preparationEffects(c.preparation).damage:1)*runtime.progressionDamagePenalty*(1-Math.max(0,Math.min(.08,runtime.tree.damageReduction)))*runtime.treeIncoming);
 // Ravager's Bloodrush converts its offensive investment into modest
 // post-kill sustain. It cannot prevent a lethal hit and remains much weaker
 // when nearly all equipment slots are missing. This belongs to the same
 // encounter settlement used by online/idle previews, not UI-only feedback.
 // Regional minimum attrition must not be erased by offense-based
 // Bloodrush healing. This also keeps easy-area food use meaningful while
 // letting aggressive Ravagers counter some real, above-floor enemy hits.
 const floor=Math.max(REGIONAL_MIN_ATTRITION_HP_PER_HOUR[balanceZone(m.zone)]??0,stats.hp*MIN_UNHEALED_HP_FRACTION_PER_HOUR)*runtime.gearAttritionMultiplier*killCycleSeconds/3600;
 // Even a one-shot fight expends energy. Food still matters in starter areas
 // for overgeared players; fatigue is attributed to the fight, never search.
 const fatigue=runtime.huntOptions?Math.max(floor,Math.min(stats.hp*.0006,m.hp*.02)*runtime.gearAttritionMultiplier):0;
 const huntPlan=runtime.huntOptions&&(enemyAttackCount===undefined||fightSeconds===undefined)?regionalHuntPlan(runtime.huntOptions):undefined;
 const attackCount=enemyAttackCount??huntPlan?.enemyAttackCount??1;
 // The time spent exposed to enemy attacks, not the old fixed kill cycle,
 // determines enemy pressure. Weak gear leaves the character vulnerable longer.
 const cadenceRatio=runtime.huntOptions?Math.max(.02,Math.min(1,killCycleSeconds/Math.max(1,runtime.legacyKillCycleSeconds))):1;
 // More kills per hour must not mean proportionally more monster hits per hour.
 // Preserve authored region pressure, with a distinct fatigue floor on weak foes.
 // Normalize enemy pressure for shorter, damage-led launch-region encounters.
 const combatPressure=runtime.huntOptions?(attackCount?damage*cadenceRatio*runtime.gearAttritionMultiplier*.82:0):Math.max(floor,damage);
 const incoming=runtime.huntOptions?Math.max(fatigue,combatPressure):combatPressure;
 const monsterDamage=runtime.huntOptions?Math.max(0,incoming-fatigue):combatPressure;
 const onKillHealing=Math.min(stats.attack*(style.onKillAttackHealPct??0),Math.max(0,incoming-Math.max(floor,fatigue)));
 const rawHealing=stats.hp*companion.directHealingPctPerHour*killCycleSeconds/3600*(1+stats.healingPower)*(c.preparation?preparationEffects(c.preparation).healing:1)+onKillHealing;
 // Healers reduce attrition, but exertion always retains a small food cost.
 const healing=runtime.huntOptions?Math.min(rawHealing,monsterDamage+fatigue*.65):rawHealing;
 return {damage:incoming,monsterDamage,fatigue,healing,onKillHealing,net:incoming-healing};
}

/** Internal review adapter only. Uses the real hunt stat pipeline, with a
 * deterministic basic-attack reference cycle to break the circular dependency
 * between incoming pressure, shield-generated marks and actual kill duration.
 * No gameplay handler calls this adapter. Reference-cycle balance still needs
 * a regional comparison before it can replace existing live settlement. */
export function guardHuntReviewInputV2(state:GameState,monsterId:string,nowMs:number):GuardEncounterInputV2{
 const activity=state.activity;
 if(state.character?.classId!=='IRONWARDEN'||activity?.kind!=='combat'||activity.targetId!==monsterId||!activity.soloHuntTreeV2?.compactSkills?.guardTauntTimeline||!MONSTERS.some(m=>m.id===monsterId&&!m.boss))throw Error('guard_review_activity');
 const runtime=combatRuntimeDetails(state,monsterId,nowMs,0,true),options=runtime.huntOptions,profile=runtime.compactSkills;
 if(!options||!profile)throw Error('guard_review_hunt');
 const reference=regionalHuntPlan({...options,compactSkills:undefined});
 const champion=isChampionEncounter(runtime.c.id,activity.startedAtMs,monsterId,activity.sessionKills??0);
 const exchange=combatEncounterDamage({...runtime,killCycleSeconds:reference.cycleSeconds},champion,reference.enemyAttackCount,reference.fightSeconds);
 const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
 const interval=Math.round(clamp(2.5/(clamp(options.tempo,.35,3)*clamp(1+options.haste,.65,2)),1,5)*1000);
 const enemyInterval=Math.round(clamp(3.5/clamp(1+options.enemyHaste,.65,2),2,5)*1000);
 // A reference one-shot has no incoming budget. A defensive loadout can
 // nevertheless prolong the actual encounter. Price its first possible
 // real swing instead of making that enemy harmless; fatigue stays based
 // on the reference so this does not add a second fatigue charge.
 const firstSwingCycle=reference.searchSeconds+enemyInterval/1000+.001;
 const swingReference=reference.enemyAttackCount?exchange:combatEncounterDamage({...runtime,killCycleSeconds:Math.max(reference.cycleSeconds,firstSwingCycle)},champion,1,enemyInterval/1000);
 const unit=runtime.companion.contributionPct>0?COMBAT_COMPANIONS.find(c=>c.id===runtime.c.equippedCombatCompanionId):undefined;
 const period=unit?Math.max(1000,Math.round(unit.activeAbility.cooldownSeconds*1000)):0;
 const pulse=period?Math.max(0,activity.startedAtMs+Math.ceil((nowMs-activity.startedAtMs-1e-5)/period)*period-nowMs):0;
 const guard=unit?.role==='tank'&&['shield','damage_reduction'].includes(unit.activeAbility.effect.kind)?{id:unit.activeAbility.id,firstAtMs:pulse,rate:Math.min(.025,Math.max(0,1-Math.min(1,runtime.companion.incomingDamageMultiplier))*.35)}:undefined;
 return {profile,seed:options.seed,maxHp:runtime.stats.hp,maxEnemyHp:runtime.m.hp,playerHit:options.playerHit,enemyHit:swingReference.monsterDamage/Math.max(1,reference.enemyAttackCount),playerIntervalMs:interval,enemyIntervalMs:enemyInterval,searchMs:Math.round(reference.searchSeconds*1000),hitChance:clamp(options.hitChance,.55,.99),critChance:clamp(options.critChance,0,.65),critMultiplier:clamp(options.critMultiplier,1,3),abilityPower:clamp(options.abilityPower??0,0,.5),healingBase:runtime.stats.attack*.35+runtime.tree.healingFlat,healingMultiplier:runtime.stats.classHealing,shieldMultiplier:1+runtime.stats.abilityDamage,treeDamage:options.treeDamage,settlement:{fatigue:exchange.fatigue,healing:exchange.healing,foodThreshold:clamp(state.settings.autoEatThresholdPct,10,90)/100,food:autoEatFoodOrder(runtime.c).map(id=>({id,quantity:stackQty(state.inventory.stacks,id),heal:Math.max(1,Math.ceil((itemDef(id).heal??0)*runtime.modifiers.healingEffectivenessMultiplier))})).filter(row=>row.quantity>0&&itemDef(row.id).heal!>0),...(guard?{guard}:{})}};
}

/** Review receipt stays outside ActiveActivity and the live claim handler.
 * Keep cumulative completed encounters against the same immutable source so
 * reward previews after a split use the original reward seed and remainder.
 * Production will need a compact durable cursor and authoritative CAS. */
export type GuardHuntSessionReviewV2={
 sourceKey:string;wallMs:number;encounterStartedAtMs:number;
 encounterInput?:GuardEncounterInputV2;encounterState?:GuardEncounterStateV2;
 completed:{atMs:number;candy:boolean;champion:boolean}[];
 foodSpent:Record<string,number>;preparationEncounters:number;hp:number;enemyHp:number;stoppedReason:string;
 /** Outstanding support cooldowns are absolute wall times, independent of kills. */
 supportReadyWallMs:Record<string,number>;
 candy?:GuardReviewCandyV2;
 workAnchor?:{wallMs:number;workMs:number};
};
function simulateGuardHuntSessionReviewV2(state:GameState,nowMs:number,previous?:GuardHuntSessionReviewV2){
 const activity=state.activity,c=state.character;
 if(!c||activity?.kind!=='combat'||c.classId!=='IRONWARDEN'||!activity.soloHuntTreeV2?.compactSkills?.guardTauntTimeline||(activity.progressFraction??0)>0)throw Error('guard_review_session_scope');
 const m=MONSTERS.find(x=>x.id===activity.targetId&&!x.boss);if(!m)throw Error('guard_review_hunt');
 const sourceKey=JSON.stringify([activity.soloHuntTreeV2.accountId,c.id,activity.targetId,activity.startedAtMs,activity.lastClaimAtMs,activity.sessionKills??0,activity.soloHuntTreeV2.buildRevision]);
 const end=Math.min(activity.lastClaimAtMs+offlineCapSeconds(state)*1000,Math.max(activity.lastClaimAtMs,nowMs));
 const window=eventCandyWindow(state,'combat'),candy=window?{...window,speedFactor:1+.1/dailySupplySpeedMultiplier(state,'combat_speed',0)}:undefined;
 const initial=previous?undefined:guardHuntReviewInputV2(state,m.id,activity.lastClaimAtMs);
 const s:GuardHuntSessionReviewV2=previous?JSON.parse(JSON.stringify(previous)):{sourceKey,wallMs:activity.lastClaimAtMs,encounterStartedAtMs:activity.lastClaimAtMs,completed:[],foodSpent:{},supportReadyWallMs:{},preparationEncounters:0,hp:Math.min(c.currentHp??initial!.maxHp,initial!.maxHp),enemyHp:m.hp,stoppedReason:'',...(candy?{candy}:{})};
 if(s.sourceKey!==sourceKey||!Number.isFinite(end)||end<s.wallMs||JSON.stringify(s.candy)!==JSON.stringify(candy)||!s.supportReadyWallMs||Object.entries(s.supportReadyWallMs).some(([id,at])=>!activity.soloHuntTreeV2!.compactSkills!.support?.some(skill=>skill.id===id)||!Number.isFinite(at)||at<0||at>s.wallMs+60001))throw Error('guard_review_session_receipt');
 const events:ReturnType<typeof advanceGuardWallClockV2>['events']=[];
 while(s.wallMs<end&&!s.stoppedReason){
  if(s.hp<=1){s.stoppedReason='Too injured';break;}
  if(s.completed.length>30000)throw Error('guard_review_session_budget');
  if(!s.encounterInput||!s.encounterState){
   let preparation=c.preparation;
   for(let i=0;i<s.preparationEncounters&&preparation;i++)preparation=spendPreparationEncounter(preparation,preparation.itemId);
   const inventory={...state.inventory,stacks:Object.entries(s.foodSpent).reduce((rows,[id,qty])=>consume(rows,id,qty),state.inventory.stacks)};
   const projected:GameState={...state,inventory,character:{...c,...advanceAutoEatFoodSelection(c,inventory.stacks),preparation,currentHp:s.hp},activity:{...activity,sessionKills:(activity.sessionKills??0)+s.completed.length,progressFraction:0}};
   s.encounterStartedAtMs=s.wallMs;delete s.workAnchor;
   s.encounterInput=guardHuntReviewInputV2(projected,m.id,s.wallMs);
   const guard=s.encounterInput.settlement?.guard;
   if(guard)guard.firstAtMs=guardReviewClockV2(s.wallMs,candy).workAt(s.wallMs+guard.firstAtMs);
   s.encounterState=createGuardEncounterV2(s.encounterInput,Math.min(s.hp,s.encounterInput.maxHp));
   // Like the current authoritative support lane, support cooldowns carry
   // between enemies. Resource stacks and shields remain encounter-local.
   const clock=guardReviewClockV2(s.wallMs,candy);
   s.encounterState.supportReady=Object.fromEntries(Object.entries(s.supportReadyWallMs).filter(([,at])=>at>s.wallMs).map(([id,at])=>[id,clock.workAt(at)]));
   s.supportReadyWallMs=Object.fromEntries(Object.entries(s.supportReadyWallMs).filter(([,at])=>at>s.wallMs));
  }
  const input=s.encounterInput,before=s.encounterState;
  const result=advanceGuardWallClockV2(input,before,s.encounterStartedAtMs,end,candy,s.workAnchor);
  for(const [id,count] of Object.entries(result.state.foodSpent??{})){
   const delta=count-(before.foodSpent?.[id]??0);
   if(delta<0)throw Error('guard_review_food_regression');
   if(delta>0)s.foodSpent[id]=(s.foodSpent[id]??0)+delta;
  }
  events.push(...result.events);s.encounterState=result.state;s.wallMs=result.wallMs;s.hp=result.state.playerHp;s.enemyHp=result.state.enemyHp;
  if(result.state.outcome==='too_injured'){s.stoppedReason=autoEatFoodOrder(c).length&&state.settings.stopCombatWhenOutOfFood?'Out of food / too injured':'Too injured';s.hp=1;break;}
  if(result.state.outcome!=='completed')break;
  const clock=guardReviewAnchoredClockV2(s.encounterStartedAtMs,candy,s.workAnchor);
  s.supportReadyWallMs=Object.fromEntries(Object.entries(result.state.supportReady).map(([id,at])=>[id,clock.wallAt(at)]).filter(([,at])=>(at as number)>s.wallMs));
  const champion=isChampionEncounter(c.id,activity.startedAtMs,m.id,(activity.sessionKills??0)+s.completed.length);
  s.completed.push({atMs:s.wallMs,candy:!!candy&&s.wallMs>=candy.startsAtMs&&s.wallMs<candy.endsAtMs,champion});
  if(s.preparationEncounters<(c.preparation?.remainingEncounters??0))s.preparationEncounters++;
  delete s.encounterInput;delete s.encounterState;delete s.workAnchor;s.enemyHp=m.hp;
 }
 const elapsed=(end-activity.lastClaimAtMs)/1000;
 const foodConsumedById=Object.entries(s.foodSpent).map(([itemId,quantity])=>({itemId,quantity}));
 const sim:ReturnType<typeof simulateCombat>={kills:s.completed.length,completed:s.completed,championKills:s.completed.filter(x=>x.champion).length,foodConsumed:foodConsumedById.reduce((n,x)=>n+x.quantity,0),foodConsumedById,endHp:s.hp,enemyHp:s.enemyHp,stoppedReason:s.stoppedReason,qualifyingActivitySeconds:(s.wallMs-activity.lastClaimAtMs)/1000,nextProgressFraction:0,preparationEncounters:s.preparationEncounters,retaliationHistory:undefined,nativeDefenseCheckpoint:undefined,nativeSustenanceCheckpoint:undefined,nativeSupportCheckpoint:undefined,supportReady:undefined,timedSupport:undefined,lastHit:undefined,lastSkillEffect:undefined,lastSkillEffects:[],offensiveSettlementReview:undefined};
 // Intentionally cumulative preview only. Never hand this review result to
 // claimActivity: it lacks a durable server cursor and inventory CAS.
 return {receipt:s,events,sim,elapsed:Math.floor(elapsed),monster:m};
}
export function previewGuardHuntSessionReviewV2(state:GameState,nowMs:number,previous?:GuardHuntSessionReviewV2){
 const {receipt,events,sim,elapsed,monster}=simulateGuardHuntSessionReviewV2(state,nowMs,previous);
 const raw=combatRewardFromSimulationV2(state,monster,sim,elapsed);
 const supply=previewDailySupplyTimedReward(state,raw,'combat');
 return {receipt,events,reward:supply.reward,supply};
}

/** Stable forecasting uses a sample of real deterministic encounters so a
 * single random crit or miss cannot misrepresent eight hours of food demand. */
function averagedRegionalHunt(state:GameState,monsterId:string,runtime:ReturnType<typeof combatRuntimeDetails>){
 if(!runtime.huntOptions)return undefined;
 const count=48;
 let seconds=0,damage=0,healing=0,onKillHealing=0;
 const sessionStart=state.activity?.kind==='combat'&&state.activity.targetId===monsterId
  ?state.activity.startedAtMs??0:0;
 let encounterStart=sessionStart;
 const classSkillLevel=characterClassSkills(runtime.c)[0]?.level??1;
 // Forecast is a sampled sustain estimate, not the authoritative settlement.
 // Carry the support cooldowns across samples on the same simulated clock.
 const forecastSupportReady:CompactSupportCooldownsV2={};
 const equippedGuardCompanion=runtime.companion.contributionPct>0
  ?COMBAT_COMPANIONS.find(unit=>unit.id===runtime.c.equippedCombatCompanionId):undefined;
 for(let index=0;index<count;index++){
   // Forecast rolls are independent of session start, claims and kill count.
   // Actual settlement continues to use regionalHuntSeed unchanged.
   const plan=regionalHuntPlan({...runtime.huntOptions,seed:`hunt-forecast-v1:${monsterId}:${index}`,quickFirstSearch:false,...(runtime.huntOptions.nativeSoloOffense?{nativeChampion:false}:{})});
   const exchange=combatEncounterDamage({...runtime,killCycleSeconds:plan.cycleSeconds},false,plan.enemyAttackCount,plan.fightSeconds);
   // Forecast actual companion and class protection from the same original
   // session clock as settlement. Never adjust enemy HP, XP, Gold or fatigue.
   const timing={combatStartedAtMs:sessionStart,encounterStartedAtMs:encounterStart,cycleSeconds:plan.cycleSeconds};
   const hits=regionalHuntHits(plan,{
    monsterDamage:exchange.monsterDamage,fatigueDamage:exchange.fatigue,healingPerEncounter:exchange.healing,
   });
   // The retaliation forecast uses the actual offensive budget and guard
   // order, but assumes a surviving character, as all sustain forecasts do.
   const offensive=runtime.tree.retaliation>0&&!runtime.compactSkills?huntActiveDamageEvents(hits,{...timing,classId:runtime.c.classId,classSkillLevel,abilityDamageBonus:runtime.stats.abilityDamage}):hits;
   const guarded=huntTankGuardEvents(offensive,{...timing,companion:equippedGuardCompanion?{
    id:equippedGuardCompanion.id,name:equippedGuardCompanion.name,
    abilityId:equippedGuardCompanion.activeAbility.id,abilityName:equippedGuardCompanion.activeAbility.name,
    role:equippedGuardCompanion.role,activeKind:equippedGuardCompanion.activeAbility.effect.kind,
    cooldownSeconds:equippedGuardCompanion.activeAbility.cooldownSeconds,
    incomingDamageMultiplier:runtime.companion.incomingDamageMultiplier,
   }:undefined});
   const cast=runtime.compactSkills?guarded:huntClassSurvivalEvents(guarded,{classId:runtime.c.classId,classSkillLevel,...timing,classHealingMultiplier:runtime.stats.classHealing});
   seconds+=plan.cycleSeconds;
   if(runtime.tree.retaliation>0||runtime.compactSkills?.support?.length||runtime.compactSkills?.direct.some(skill=>skill.selfHealCoeff||skill.selfShieldCoeff)||compactIronDefensiveHuntV2(runtime.compactSkills)){
    let targetHp=runtime.m.hp,forecastHp=Math.max(1,Math.min(runtime.stats.hp,runtime.c.currentHp??runtime.stats.hp));
    const history:TreeRetaliationEntryV2[]=[];
    const forecastTimed:CompactTimedSupportStateV2={shields:[],hots:[],resource:compactHuntResourceV2(runtime.compactSkills,'support')};
    for(const hit of cast){
     const hitClock=encounterStart+hit.fraction*plan.cycleSeconds*1000;
     if(targetHp>0&&runtime.compactSkills){
      const advanced=compactAdvanceSupportV2(runtime.compactSkills,forecastTimed,hitClock,{hp:forecastHp,maxHp:runtime.stats.hp,healingBase:runtime.stats.attack*.35+runtime.tree.healingFlat,healingMultiplier:runtime.stats.classHealing,shieldBase:runtime.stats.hp*.04,shieldMultiplier:1+runtime.stats.abilityDamage});
      forecastHp=advanced.hp;healing+=advanced.healing;
     }
     if(hit.actor!=='fatigue'&&targetHp<=0)continue;
     if(hit.actor==='player'){
      targetHp=Math.max(0,targetHp-hit.damage);
      if(targetHp>0&&forecastHp>0&&hit.selfShield)compactGrantShieldV2(forecastTimed,hit.selfShield,runtime.stats.hp*.04*hit.selfShield.coeff*(1+runtime.stats.abilityDamage),runtime.stats.hp);
      if(forecastHp>0&&hit.selfHeal){const restored=compactDirectSelfHealV2(hit.selfHeal.coeff,{hp:forecastHp,maxHp:runtime.stats.hp,healingBase:runtime.stats.attack*.35+runtime.tree.healingFlat,healingMultiplier:runtime.stats.classHealing});forecastHp+=restored;healing+=restored;}
      continue;
     }
     if(runtime.compactSkills&&hit.actor==='enemy'&&!hit.missed&&hit.damage>0){
      if(hit.ironWardSum!==undefined)hit.damage*=compactIronHuntIncomingV2(runtime.compactSkills,forecastTimed,hitClock,hit.ironWardSum);
      const absorbed=runtime.compactSkills.timedSupport?compactAbsorbShieldsV2(forecastTimed,hit.damage,runtime.stats.hp):undefined;
      if(absorbed){hit.damage=absorbed.damage;if(absorbed.blocked.length)compactGainResourceV2(forecastTimed.resource,'shield_absorb',hitClock,'ENEMY_SWING');if(compactGuardSupportTimelineV2(runtime.compactSkills))targetHp=Math.max(0,targetHp-absorbed.blocked.reduce((n,b)=>n+compactShieldReflectionV2(runtime.compactSkills,b.id,b.amount),0));}
      const candidate=forecastTimed.pendingCast||targetHp<=0?undefined:resolveCompactSupportV2(runtime.compactSkills,forecastSupportReady,{atMs:encounterStart+hit.fraction*plan.cycleSeconds*1000,hp:forecastHp,maxHp:runtime.stats.hp,incoming:hit.damage,baseHealing:hit.healing,healingBase:runtime.stats.attack*.35+runtime.tree.healingFlat,healingMultiplier:runtime.stats.classHealing,shieldBase:runtime.stats.hp*.04,shieldMultiplier:1+runtime.stats.abilityDamage,resourceStacks:forecastTimed.resource?.stacks});
      const delayed=candidate&&(candidate.skill.castTimeMs??0)>0?candidate:undefined;
      if(delayed&&forecastHp>hit.damage)compactScheduleSupportCastV2(forecastTimed,forecastSupportReady,delayed.skill,hitClock);
      const response=delayed?undefined:candidate;
      if(response){compactSpendResourceV2(forecastTimed.resource,response.skill.resourceSpend);forecastSupportReady[response.skill.id]=response.readyAtMs;hit.damage=response.damage;hit.healing+=response.healing;const stored=runtime.compactSkills.timedSupport?compactStoreSupportV2(forecastTimed,response,runtime.stats.hp):0;if(response.blocked+stored>0)compactGainResourceV2(forecastTimed.resource,'shield_granted',hitClock,response.skill.id);if(response.blocked>0){compactGainResourceV2(forecastTimed.resource,'shield_absorb',hitClock,'ENEMY_SWING');if(compactGuardSupportTimelineV2(runtime.compactSkills))targetHp=Math.max(0,targetHp-compactShieldReflectionV2(runtime.compactSkills,response.skill.id,response.blocked));}if(response.healing>0)compactGainResourceV2(forecastTimed.resource,'effective_heal',hitClock,response.skill.id);}
     }
     const lost=Math.min(forecastHp,hit.damage);
     if(hit.actor==='enemy'&&!hit.missed)compactIronHuntAfterDamageV2(runtime.compactSkills,forecastTimed,hitClock,forecastHp-hit.damage,runtime.stats.hp,lost);
     const survived=forecastHp>hit.damage;
     forecastHp=survived?Math.min(runtime.stats.hp,forecastHp-hit.damage+hit.healing):1;
     damage+=hit.damage;healing+=hit.healing;
     if(!survived||hit.actor!=='enemy'||hit.missed||hit.damage<=0)continue;
     const atMs=hit.fraction*plan.cycleSeconds*1000;
     while(history.length&&atMs-history[0].atMs>=5000)history.shift();
     const reflected=treeRetaliationDamageV2({fraction:runtime.tree.retaliation,actualHpLost:lost,defenderMaxHp:runtime.stats.hp,attackerMaxHp:runtime.m.hp,attackerHp:targetHp,atMs,history});
     if(reflected>0){targetHp=Math.max(0,targetHp-reflected);history.push({atMs,amount:reflected});}
    }
   }else{
    damage+=cast.filter(hit=>hit.actor!=='player').reduce((sum,hit)=>sum+hit.damage,0);
    healing+=cast.filter(hit=>hit.actor!=='player').reduce((sum,hit)=>sum+hit.healing,0);
   }
   onKillHealing+=exchange.onKillHealing;
   encounterStart+=plan.cycleSeconds*1000;
 }
 const killCycleSeconds=seconds/count;
 return {killCycleSeconds,damage:damage/count,healing:healing/count,onKillHealing:onKillHealing/count,net:(damage-healing)/count};
}
/** A bounded read-only sample of the actual unified engine. Report active
 * throughput and effective HP loss, rather than asking the legacy planner
 * to compile a mixed-resource build. Never apply loot or XP in a forecast.
 * The sample includes a partial encounter and may stop early on low HP. */
function averagedGuardHuntReviewV2(state:GameState,runtime:ReturnType<typeof combatRuntimeDetails>){
 const a=state.activity!,checkpoint=a.guardCheckpointReviewV2?.checkpoint;
 const prior=restoreGuardHuntCheckpointReviewV2(state,checkpoint);
 const {receipt,events}=simulateGuardHuntSessionReviewV2(state,a.lastClaimAtMs+Math.min(300,offlineCapSeconds(state))*1000,prior);
 const count=receipt.completed.length,seconds=Math.max(.1,(receipt.wallMs-a.lastClaimAtMs)/1000);
 const damage=events.filter(e=>e.kind==='incoming'||e.kind==='fatigue').reduce((n,e)=>n+(e.amount??0),0);
 const healing=events.filter(e=>e.kind==='heal').reduce((n,e)=>n+(e.amount??0),0);
 const onKillHealing=events.filter(e=>e.kind==='heal'&&e.id==='BASE_RECOVERY').reduce((n,e)=>n+(e.amount??0),0);
 const divisor=Math.max(1,count),killCycleSeconds=count?seconds/count:Math.max(300,runtime.killCycleSeconds);
 return {killCycleSeconds,damage:damage/divisor,healing:healing/divisor,onKillHealing:onKillHealing/divisor,net:(damage-healing)/divisor};
}

export function combatSustainProjection(state:GameState,monsterId:string,hours=1,options?:{tacticId?:CombatTacticId;nowMs?:number;freshHunt?:boolean}){
 const nowMs=options?.nowMs??Date.now();
 // Keep the actual hunt snapshot when active; otherwise forecast a new hunt
 // against this target, never borrowing weather or tactics from another activity.
 if(options?.freshHunt||state.activity?.kind!=='combat'||state.activity.targetId!==monsterId){
   state={...state,activity:{kind:'combat',gemRewardVersion:newHuntGemRewardVersionV2(),targetId:monsterId,combatTacticId:normalizeCombatTactic(options?.tacticId??'balanced'),sessionKills:0,sessionChampions:0,startedAtMs:nowMs,lastClaimAtMs:nowMs,environment:captureActivityEnvironment(monsterId,nowMs)}};
 }
 if(!state.character)return undefined;
 const guard=state.activity?.targetId===monsterId&&!!state.activity.guardCheckpointReviewV2;
 // Hourly estimates describe future encounters, not a partially completed enemy.
 state=applyPendingSoloHuntTreeV2(state);
 if(!state.character)return undefined;
 const runtime=combatRuntimeDetails(state,monsterId,nowMs,0,guard),foodId=autoEatFoodOrder(state.character).find(id=>stackQty(state.inventory.stacks,id)>0)??state.character.equippedFoodId,food=foodId?itemDef(foodId):undefined;
 const average=guard?averagedGuardHuntReviewV2(state,runtime):averagedRegionalHunt(state,monsterId,runtime),exchange=average??combatEncounterDamage(runtime),damagePerKill=exchange.damage;
 const killCycleSeconds=average?.killCycleSeconds??runtime.killCycleSeconds;
 const killsPerHour=3600/Math.max(.1,killCycleSeconds),companionHealingPerHour=runtime.stats.hp*runtime.companion.directHealingPctPerHour*(1+runtime.stats.healingPower);
 const recoveryPerKill=exchange.onKillHealing,netDamagePerKill=exchange.net;
 const effect=state.activity?.kind==='combat'&&state.activity.targetId===monsterId?runtime.environment:undefined;
 const xpPerHour=killsPerHour*runtime.m.xp*characterCombatXpScale(runtime.m.level,runtime.m.boss)*(effect?.xpMultiplier??1)*runtime.modifiers.characterXpMultiplier;
 const goldPerHour=killsPerHour*runtime.m.gold*(effect?.goldMultiplier??1)*runtime.modifiers.goldMultiplier;
 const healingPerFood=food?.heal?Math.max(1,Math.ceil(food.heal*runtime.modifiers.healingEffectivenessMultiplier)):0;
 const netHpLossPerHour=netDamagePerKill*killsPerHour;
 const foodPerHour=healingPerFood>0?Math.max(0,netHpLossPerHour)/healingPerFood:netDamagePerKill>0?Infinity:0;
 const target=REGIONAL_FOOD_SUSTAIN_TARGETS[balanceZone(runtime.m.zone)];
 return {monsterId,region:runtime.m.zone,killCycleSeconds,killsPerHour,xpPerHour,goldPerHour,damagePerKill,recoveryPerKill,companionHealingPerHour,netDamagePerKill,netHpLossPerHour,estimatedUnfedHours:netHpLossPerHour>0?Math.max(0,Math.min(runtime.stats.hp,state.character.currentHp))/netHpLossPerHour:Infinity,foodId,healingPerFood,foodPerHour,projectedFood:foodPerHour*hours,target};
}

export function activeCombatRuntimeProjection(state:GameState){
  if(!state.character||state.activity?.kind!=='combat')return undefined;
  state=applyPendingSoloHuntTreeV2(state);
  if(!state.activity||!state.character)return undefined;
  const guard=!!state.activity.guardCheckpointReviewV2;
  const runtime=combatRuntimeDetails(state,state.activity.targetId,Date.now(),0,guard);
  const effect=runtime.environment;
  // A first-encounter crit/miss is not a representative hourly hunt rate.
  // Share the same deterministic sample as food forecasting and the HUD.
  const meanCycleSeconds=(guard?averagedGuardHuntReviewV2(state,runtime):averagedRegionalHunt(state,state.activity.targetId,runtime))?.killCycleSeconds??runtime.killCycleSeconds;
  const killsPerHour=3600/Math.max(.1,meanCycleSeconds);
  const xpPerKill=runtime.m.xp*characterCombatXpScale(runtime.m.level,runtime.m.boss)*(effect?.xpMultiplier??1)*runtime.modifiers.characterXpMultiplier;
  const goldPerKill=runtime.m.gold*(effect?.goldMultiplier??1)*runtime.modifiers.goldMultiplier;
  return {
    killCycleSeconds:meanCycleSeconds,
    killsPerHour,
    xpPerHour:killsPerHour*xpPerKill,
    goldPerHour:killsPerHour*goldPerKill,
    enemySecondary:runtime.secondary.enemy,
    playerHitChance:runtime.secondary.playerHitChance,
    enemyHitChance:runtime.secondary.enemyHitChance,
    incomingPressureMultiplier:runtime.secondary.incomingPressureMultiplier,
  };
}

export interface ActiveHuntSkillEffect {atMs:number;name:string;kind:'recovery'|'damage'|'heal'|'shield';amount?:number;source?:'class'|'companion'}
/** Internal frozen-clock review channel. Never an ActiveActivity field. */
type PartyHuntPartial23={startMs:number;cycleMs:number;wallCycleMs:number;prepared:boolean;executedCasts:number};
type PartyHuntBoundaryChannel23={
 source:GameState;
 priorOffensive?:HuntOffensiveCheckpoint23;
 partial?:PartyHuntPartial23;
 throughMs:number;
 nextOffensive?:HuntOffensiveCheckpoint23;
 nextPartial?:PartyHuntPartial23;
};
function simulateCombat(state:GameState,monsterId:string,elapsed:number,nowMs=Date.now(),runeboundReview?:HuntRuneboundCheckpoint23,reviewSupplyHorizonSeconds?:number,offensiveReview?:HuntOffensiveSet23,boundaryReview?:PartyHuntBoundaryChannel23){
 const c=state.character!,activity=state.activity!,startsAtMs=activity?.lastClaimAtMs??nowMs-elapsed*1000;
 const supplyHorizon=reviewSupplyHorizonSeconds??elapsed;
 const frozenSource=boundaryReview?.source??state;
 const runtimeAtMs=boundaryReview?frozenSource.activity!.lastClaimAtMs:startsAtMs;
 const unprepared={...frozenSource,character:{...frozenSource.character!,preparation:undefined}},plain=combatRuntimeDetails(unprepared,monsterId,runtimeAtMs,supplyHorizon),prepared=combatRuntimeDetails(frozenSource,monsterId,runtimeAtMs,supplyHorizon);
 const supplySpeed=dailySupplySpeedMultiplier(frozenSource,'combat_speed',supplyHorizon),startCandy=1+(eventCandyUtilityMultiplier(state,startsAtMs,'combat')-1)/supplySpeed;
 const seedFor=(index:number)=>regionalHuntSeed(state,monsterId,index);
 const dynamic=!!plain.huntOptions;
 const refreshed=applyPendingSoloHuntTreeV2(state),hasRefresh=refreshed!==state;
 const nextPlain=hasRefresh?combatRuntimeDetails({...refreshed,character:{...refreshed.character!,preparation:undefined}},monsterId,startsAtMs,elapsed):plain;
 const nextPrepared=hasRefresh?combatRuntimeDetails(refreshed,monsterId,startsAtMs,elapsed):prepared;
 const runtimeFor=(index:number,isPrepared:boolean)=>index>0?(isPrepared?nextPrepared:nextPlain):(isPrepared?prepared:plain);
 const nativeSustenance=NATIVE_EFFECT_GEMS_ENABLED_V2&&dynamic?projectNativeSustenanceV2(state):undefined;
 const sustainGem=createNativeSustenanceV2(nativeSustenance,activity.nativeSustenanceCheckpointV2,startsAtMs);
 const nativeSupport=NATIVE_EFFECT_GEMS_ENABLED_V2&&dynamic?projectNativeSoloSupportV2(state):undefined;
 const supportGem=createNativeSoloSupportV2(nativeSupport,activity.nativeSoloSupportCheckpointV2,startsAtMs);
 const nativeDefense=NATIVE_EFFECT_GEMS_ENABLED_V2&&dynamic?projectNativeSoloDefenseV2(state):undefined;
 // Retaliation's outgoing ability must be integrated with the hunt planner
 // before it can change hunt damage or the reward clock. Defense only here.
 const defenseGems=createNativeSoloDefenseV2(nativeDefense?{bulwark:nativeDefense.bulwark,lastStand:nativeDefense.lastStand}:undefined,nativeDefense?activity.nativeSoloDefenseCheckpointV2:undefined,startsAtMs);
 // Build each deterministic hunt only once per settlement. The timeline,
 // hit replay and partial-claim handling must use the same rolls.
 // Offensive plans are speculative until replay reaches their lethal boundary.
 // No checkpoint is returned or persisted. The review consumes segments
 // lazily so retaliation/reflection can trim casts before the next plan.
 const candy=eventCandyWindow(frozenSource,'combat'),candySpeedFactor=1+.1/supplySpeed;
 const boundaryClock=(origin:number)=>guardReviewClockV2(origin,candy?{...candy,speedFactor:candySpeedFactor}:undefined);
 if(offensiveReview){
  if(runeboundReview||!dynamic||!plain.compactSkills||!prepared.compactSkills||
   ((activity.progressFraction??0)!==0&&!boundaryReview?.partial))
   throw Error('party_offensive_unsupported_hunt_clock');
 }
 let offensiveCheckpoint=offensiveReview?(boundaryReview?.priorOffensive??freshHuntOffensiveCheckpoint23(offensiveReview,startsAtMs)):undefined;
 if(offensiveCheckpoint&&(offensiveCheckpoint.throughMs!==(boundaryReview?.partial?.startMs??startsAtMs)||offensiveCheckpoint.setId!==offensiveReview))
  throw Error('party_offensive_boundary_scope');
 let nextOffensiveIndex=0;
 const offensivePlans=new Map<number,{startMs:number;prior:HuntOffensiveCheckpoint23;end:HuntOffensiveCheckpoint23;procs:readonly HuntSetProc23[];casts:readonly HuntOffensiveCastReview23[]}>();
 let executedOffensiveCasts=boundaryReview?.partial?.executedCasts??offensiveCheckpoint?.castCount??0,reviewProgress=activity.progressFraction??0,skippedOffensiveCasts=0,trimmedOffensiveEncounters=0;
 let completedOffensiveEncounters=0,completedOffensiveCasts=offensiveCheckpoint?.castCount??0,completedOffensiveProcs=0,completedOffensiveLastProcMs:number|null=offensiveCheckpoint?.lastProcAtMs??null;
 const offensiveResult=()=>offensiveReview?{
  offensiveSettlementReview:{setId:offensiveReview,completedEncounters:completedOffensiveEncounters,
   completedCasts:completedOffensiveCasts,completedProcs:completedOffensiveProcs,lastCompletedProcAtMs:completedOffensiveLastProcMs,
   skippedCasts:skippedOffensiveCasts,trimmedEncounters:trimmedOffensiveEncounters}
 }:{offensiveSettlementReview:undefined};
 const huntPlans=new Map<string,ReturnType<typeof regionalHuntPlan>>();
 const planFor=(index:number,isPrepared:boolean,wallOffsetMs?:number)=>{
   const key=(isPrepared?'prepared:':'plain:')+index;
   let plan=huntPlans.get(key);
   if(!plan){
     const options={...runtimeFor(index,isPrepared).huntOptions!,seed:seedFor(index)};
     if(offensiveReview){
      if(!offensiveCheckpoint||index!==nextOffensiveIndex||wallOffsetMs===undefined||
       !Number.isFinite(wallOffsetMs)||(wallOffsetMs<0&&!(boundaryReview?.partial&&index===0)))throw Error('party_offensive_plan_order');
      // Match the timeline's relative millisecond origin, including candy
      // starts/ends INSIDE a fight. Round only the final absolute proc time,
      // not the accumulated encounter lengths.
      const clock=guardReviewClockV2(wallOffsetMs,candy?{
       startsAtMs:candy.startsAtMs-startsAtMs,endsAtMs:candy.endsAtMs-startsAtMs,speedFactor:candySpeedFactor
      }:undefined);
      const absoluteClock=boundaryReview?boundaryClock(startsAtMs+wallOffsetMs):undefined;
      const wallAtWorkMs=(workMs:number)=>Math.round(absoluteClock?absoluteClock.wallAt(workMs):startsAtMs+clock.wallAt(workMs));
      const startMs=wallAtWorkMs(0);
      if(offensiveCheckpoint.throughMs!==startMs)throw Error('party_offensive_clock_boundary_mismatch');
      // Plan against the last committed prefix, not future casts. Actual
      // rewards and the next cursor depend on surviving chronological replay.
      const review=regionalHuntSetPlanReview23(options,{setId:offensiveReview,elite:false},
       {startMs,checkpoint:offensiveCheckpoint,wallAtWorkMs,captureCastMarkers:true});
      offensivePlans.set(index,{startMs,prior:offensiveCheckpoint,end:review.nextCheckpoint,procs:review.procs,casts:review.casts});
      plan=review.plan;nextOffensiveIndex++;
     }else plan=regionalHuntPlan({...options,...(options.nativeSoloOffense?{nativeChampion:isChampionEncounter(c.id,activity?.startedAtMs??startsAtMs,monsterId,(activity?.sessionKills??0)+index)}:{})});
     huntPlans.set(key,plan);
   }
   return plan;
 };
 const timelineInput:CombatTimelineInput={startsAtMs,elapsedSeconds:elapsed,progressFraction:activity?.progressFraction??0,preparationEncounters:c.preparation?.remainingEncounters??0,
   cycleSeconds:plain.killCycleSeconds*(dynamic?1:startCandy),preparedCycleSeconds:prepared.killCycleSeconds*(dynamic?1:startCandy),
   cycleSecondsForEncounter:dynamic?(index,isPrepared,wallOffsetMs)=>planFor(index,isPrepared,wallOffsetMs).cycleSeconds:hasRefresh?(index,isPrepared)=>runtimeFor(index,isPrepared).killCycleSeconds*startCandy:undefined,
   candy,candySpeedFactor,trackSegments:true};
 const timeline=offensiveReview||boundaryReview?undefined:combatTimeline(timelineInput);
 const segments=boundaryReview?iteratePartyHuntFrozenTimeline23({
  startsAtMs,endsAtMs:nowMs,encounterStartedAtMs:boundaryReview.partial?.startMs??startsAtMs,
  preparationEncounters:c.preparation?.remainingEncounters??0,candy,candySpeedFactor,clockFor:boundaryClock,
  cycleMsForEncounter:(index,origin,isPrepared)=>{
   const claimRelativeIndex=(activity.sessionKills??0)-(boundaryReview.source.activity?.sessionKills??0)+index;
   if(claimRelativeIndex<0||claimRelativeIndex>=partyIncrementalKillBudget23(supplyHorizon*1000))throw Error('party_incremental_encounter_budget');
   const cycleMs=Math.round(planFor(index,isPrepared,origin-startsAtMs).cycleSeconds*1000);
   if(index===0&&boundaryReview.partial&&(cycleMs!==boundaryReview.partial.cycleMs||
    isPrepared!==boundaryReview.partial.prepared||
    Math.round(boundaryClock(origin).wallAt(cycleMs))-origin!==boundaryReview.partial.wallCycleMs))
    throw Error('party_partial_plan_diverged');
   return cycleMs;
  }
 }):timeline?.segments??iterateCombatTimeline(timelineInput);
 const foodOrder=autoEatFoodOrder(c).map(id=>({id,heal:itemDef(id).heal??0})),threshold=Math.max(10,Math.min(90,state.settings.autoEatThresholdPct))/100;
 const foodLeft=new Map<string,number>(foodOrder.map(row=>[row.id,stackQty(state.inventory.stacks,row.id)] as const)),foodSpent=new Map<string,number>();
 let foodConsumed=0,hp=Math.min(c.currentHp??prepared.stats.hp,prepared.stats.hp),championKills=0,stoppedReason='',preparationEncounters=0,qualifyingActivitySeconds=elapsed;
 const completed:Array<{atMs:number;candy:boolean;champion:boolean}>=[];
 let activeEncounterIndex=0,enemyHp:number|undefined=activity?.combatEnemyHp;
 let barrierCheckpoint=runeboundReview,barrierAbsorbed=0,barrierGranted=0;
 if(barrierCheckpoint&&barrierCheckpoint.atMs!==Math.round(startsAtMs))throw Error('party_hunt_barrier_cursor_mismatch');
 const barrierResult=():{runeboundReview?:{checkpoint:HuntRuneboundCheckpoint23;absorbed:number;granted:number}}=>barrierCheckpoint?{runeboundReview:{checkpoint:barrierCheckpoint,absorbed:barrierAbsorbed,granted:barrierGranted}}:{};
 const advanceBarrier=(atMs:number,ended=false)=>{
  if(barrierCheckpoint)barrierCheckpoint=advanceHuntRuneboundReview23(barrierCheckpoint,Math.round(atMs),ended);
 };
 let retaliationEnabled=dynamic&&plain.tree.retaliation>0;
 const shieldReflectionEnabled=dynamic&&compactGuardSupportTimelineV2(plain.compactSkills)&&plain.compactSkills?.support?.some(s=>s.effects.some(e=>e.reflectPct));
 const supportReady=plain.compactSkills?compactSupportCooldownsV2(plain.compactSkills,activity?.compactSupportCooldownsV2,startsAtMs):undefined;
 const timedSupport=plain.compactSkills&&(plain.compactSkills.timedSupport||compactIronDefensiveHuntV2(plain.compactSkills))?compactTimedSupportStateV2(plain.compactSkills,activity?.compactTimedSupportV2,startsAtMs):undefined;
 // Only an authoritative active hunt can carry this rolling budget. Copy it
 // rather than mutating the saved state during a preview or foreground frame.
 let retaliationHistory:TreeRetaliationEntryV2[]=retaliationEnabled?(activity.soloHuntRetaliationV2??[]).map(row=>({...row})):[];
 if(retaliationHistory.length>8||retaliationHistory.some((row,index)=>!Number.isFinite(row.atMs)||!Number.isFinite(row.amount)||row.amount<=0||row.atMs<activity.startedAtMs-1||row.atMs>startsAtMs+1||(index>0&&row.atMs<retaliationHistory[index-1].atMs)))throw Error('invalid_solo_retaliation_history');
 let lastHit:undefined|{atMs:number;actor:'player'|'enemy';damage:number;critical:boolean;missed?:boolean};
 // Only report a completed, genuinely applied recovery benefit; ordinary
 // class training and companion stat multipliers are not active casts.
 let lastSkillEffect:ActiveHuntSkillEffect|undefined;
 const lastSkillEffects:ActiveHuntSkillEffect[]=[];
 const recordSkillEffect=(effect:ActiveHuntSkillEffect)=>{
  lastSkillEffect=effect;lastSkillEffects.push(effect);
  if(lastSkillEffects.length>4)lastSkillEffects.shift();
 };
 const supportOutput=(at:number)=>nativeSupport?supportGem.output(at):undefined;
 const authoredCap=(at:number,maxHp:number)=>nativeSupport||nativeSustenance?supportGem.authoredStorageCap(at,maxHp,sustainGem.shieldTotal(maxHp)):undefined;
 const externalShield=(maxHp:number)=>(timedSupport?.shields.reduce((n,s)=>n+s.remaining,0)??0)+sustainGem.shieldTotal(maxHp);
 const applyGemHeal=(at:number,attempted:number,actual:number,maxHp:number)=>{if(!nativeSupport)return;const result=supportGem.directHeal(at,attempted,actual,maxHp,externalShield(maxHp));if(result.barrier>0)recordSkillEffect({atMs:at,name:'Mercy',kind:'shield',amount:result.barrier});};
 const advanceSupport=(throughMs:number,runtime:typeof plain)=>{
  if(hp<=1||enemyHp!==undefined&&enemyHp<=0)return;
  if(!timedSupport||!runtime.compactSkills){if(nativeSupport){const healed=supportGem.tick(throughMs,hp,runtime.stats.hp);hp+=healed;if(healed>0)recordSkillEffect({atMs:throughMs,name:'Mercy: Renewal',kind:'heal',amount:healed});}return;}
  hp=compactAdvanceSupportV2(runtime.compactSkills,timedSupport,throughMs,{hp,maxHp:runtime.stats.hp,healingBase:runtime.stats.attack*.35+runtime.tree.healingFlat,healingMultiplier:runtime.stats.classHealing,shieldBase:runtime.stats.hp*.04,shieldMultiplier:1+runtime.stats.abilityDamage},event=>recordSkillEffect({atMs:event.atMs,name:event.name,kind:'heal',amount:event.amount,source:'class'}),nativeSupport?{nextTick:supportGem.nextTick,tick:supportGem.tick,output:supportGem.output,storageCap:(at,maxHp)=>authoredCap(at,maxHp)!,complete:event=>{applyGemHeal(event.atMs,event.attempted,event.actual,runtime.stats.hp);supportGem.completeAction(event.atMs,true,event.attempted>0||event.stored>0);if(event.defensive)defenseGems.defensive(event.atMs,'ability');},onGemHeal:event=>recordSkillEffect({atMs:event.atMs,name:'Mercy: Renewal',kind:'heal',amount:event.amount})}:undefined).hp;
 };
 const resetTimedSupport=()=>{supportGem.reset();if(timedSupport){timedSupport.shields=[];timedSupport.hots=[];timedSupport.pendingCast=undefined;timedSupport.ironLastBastionAtMs=undefined;compactResetResourceV2(timedSupport.resource);}};
 const equippedAbilityCompanion=prepared.companion.contributionPct>0
  ?COMBAT_COMPANIONS.find(def=>def.id===c.equippedCombatCompanionId):undefined;
 const classTechniqueInput={classId:c.classId,classSkillLevel:characterClassSkills(c)[0]?.level??1};
 const commonCompanion=equippedAbilityCompanion?{
  id:equippedAbilityCompanion.id,name:equippedAbilityCompanion.name,
  abilityId:equippedAbilityCompanion.activeAbility.id,abilityName:equippedAbilityCompanion.activeAbility.name,
  role:equippedAbilityCompanion.role,activeKind:equippedAbilityCompanion.activeAbility.effect.kind,
  cooldownSeconds:equippedAbilityCompanion.activeAbility.cooldownSeconds}:undefined;
 const hitsFor=(runtime:ReturnType<typeof combatRuntimeDetails>,index:number,champion:boolean,attackCadenceSeconds=runtime.killCycleSeconds,isPrepared=false,encounterStartedAtMs=startsAtMs,workToWallFraction?:(fraction:number)=>number)=>{
   let hits;
   if(runtime.huntOptions){
     const plan=planFor(index,isPrepared);
     // For a frozen compact build, pressure belongs to its exact planned
     // encounter, not the current candy-scaled segment or first encounter.
     const exchange=combatEncounterDamage(runtime.compactSkills?{...runtime,killCycleSeconds:plan.cycleSeconds}:runtime,champion,plan.enemyAttackCount,plan.fightSeconds);
     hits=regionalHuntHits(plan,{monsterDamage:exchange.monsterDamage,fatigueDamage:exchange.fatigue,healingPerEncounter:exchange.healing});
   }else{
     const exchange=combatEncounterDamage(runtime,champion);
     hits=huntHitEvents({monsterHp:runtime.m.hp,basePlayerHit:huntBasePlayerHit(runtime.stats.offense,runtime.m.defense,runtime.secondary.playerOutputMultiplier*runtime.treeOutput),incomingDamage:exchange.damage,healingPerEncounter:exchange.healing,cycleSeconds:attackCadenceSeconds,critChance:runtime.stats.critChance,seed:seedFor(index)});
   }
   if(workToWallFraction)hits=hits.map(hit=>({...hit,fraction:workToWallFraction(hit.fraction)}));
   const cooldownTiming={combatStartedAtMs:activity.startedAtMs??startsAtMs,encounterStartedAtMs,cycleSeconds:runtime.killCycleSeconds};
   const offensive=huntActiveDamageEvents(hits,{...classTechniqueInput,...cooldownTiming,abilityDamageBonus:runtime.stats.abilityDamage,skipLegacyClass:!!runtime.compactSkills,
     companion:commonCompanion?{...commonCompanion,contributionPct:Math.max(0,1-1/runtime.companion.outputMultiplier)}:undefined});
   const heals=huntSupportHealEvents(offensive,{...cooldownTiming,
     companion:commonCompanion?{...commonCompanion,healingPctPerHour:runtime.companion.directHealingPctPerHour}:undefined});
   const guarded=huntTankGuardEvents(heals,{...cooldownTiming,
     companion:commonCompanion?{...commonCompanion,incomingDamageMultiplier:runtime.companion.incomingDamageMultiplier}:undefined});
   return runtime.compactSkills?guarded:huntClassSurvivalEvents(guarded,{...classTechniqueInput,...cooldownTiming,classHealingMultiplier:runtime.stats.classHealing});
 };
 if((offensiveReview||boundaryReview)&&!boundaryReview?.partial)enemyHp=prepared.m.hp;
 if(enemyHp===undefined||!Number.isFinite(enemyHp)){
   const champion=isChampionEncounter(c.id,activity?.startedAtMs??startsAtMs,monsterId,activity?.sessionKills??0);
   const firstPrepared=!!c.preparation?.remainingEncounters;
   enemyHp=huntEnemyHpAt(prepared.m.hp,hitsFor(firstPrepared?prepared:plain,0,champion,undefined,firstPrepared),activity?.progressFraction??0);
 }
 enemyHp=Math.max(0,Math.min(prepared.m.hp,enemyHp));
 if(hp<=1)return {kills:0,completed,championKills:0,foodConsumed:0,foodConsumedById:[] as ItemStack[],endHp:1,enemyHp,stoppedReason:'Too injured',qualifyingActivitySeconds:0,nextProgressFraction:0,preparationEncounters:0,retaliationHistory:retaliationEnabled?[]:undefined,nativeDefenseCheckpoint:nativeDefense?defenseGems.checkpoint():undefined,nativeSustenanceCheckpoint:nativeSustenance?sustainGem.checkpoint():undefined,nativeSupportCheckpoint:nativeSupport?supportGem.checkpoint():undefined,supportReady,timedSupport,lastHit,lastSkillEffect,lastSkillEffects,...barrierResult(),...offensiveResult()};
 for(const segment of segments){
   reviewProgress=segment.toFraction===1?0:segment.toFraction;
   const authored=runtimeFor(segment.encounterIndex,segment.prepared);
   const runtime={...authored,killCycleSeconds:segment.cycleSeconds};
   retaliationEnabled=dynamic&&runtime.tree.retaliation>0;
   if(segment.encounterIndex!==activeEncounterIndex){enemyHp=runtime.m.hp;retaliationHistory=[];resetTimedSupport();defenseGems.reset();activeEncounterIndex=segment.encounterIndex;}
   const encounterNumber=(activity?.sessionKills??0)+segment.encounterIndex;
   const champion=isChampionEncounter(c.id,activity?.startedAtMs??startsAtMs,monsterId,encounterNumber);
   // Candy accelerates the clock, but cannot rearrange attack indices mid-fight.
   const encounterStartedAtMs='encounterStartedAtMs' in segment&&typeof segment.encounterStartedAtMs==='number'
    ?segment.encounterStartedAtMs:segment.startsAtMs-segment.fromFraction*segment.cycleSeconds*1000;
   const workCycleMs='workCycleMs' in segment&&typeof segment.workCycleMs==='number'?segment.workCycleMs:undefined;
   const wallCycleMs=Math.round(segment.cycleSeconds*1000);
   const clock=boundaryReview?boundaryClock(encounterStartedAtMs):undefined;
   if(boundaryReview&&workCycleMs===undefined)throw Error('party_review_missing_work_clock');
   // Map the authored attack work to actual wall fractions before companion
   // cooldown attribution, then resolve only absolute due events.
   const mapFraction=clock&&workCycleMs!==undefined?(fraction:number)=>
    Math.max(0,Math.min(1,(Math.round(clock.wallAt(fraction*workCycleMs))-encounterStartedAtMs)/wallCycleMs)):undefined;
   const hits=hitsFor(runtime,segment.encounterIndex,champion,authored.killCycleSeconds,segment.prepared,encounterStartedAtMs,mapFraction);
   if(boundaryReview&&hits.some((hit,i)=>!Number.isFinite(hit.fraction)||hit.fraction<0||hit.fraction>1||i>0&&hit.fraction<hits[i-1].fraction))
    throw Error('party_review_invalid_hit_order');
   const fixedHitTime=(hit:typeof hits[number])=>Math.round(encounterStartedAtMs+hit.fraction*wallCycleMs);
   if(boundaryReview?.partial&&segment.encounterIndex===0&&offensiveReview){
    const audit=offensivePlans.get(0);
    if(!audit)throw Error('party_partial_missing_plan');
    const elapsedCasts=hits.filter(hit=>hit.partyReviewCastCount!==undefined&&fixedHitTime(hit)<=segment.startsAtMs);
    const possible=elapsedCasts[elapsedCasts.length-1]?.partyReviewCastCount??audit.prior.castCount;
    if(executedOffensiveCasts>possible||(enemyHp>0&&executedOffensiveCasts!==possible))
     throw Error('party_partial_cast_prefix_mismatch');
   }
   const due=boundaryReview?hits.filter(hit=>fixedHitTime(hit)>segment.startsAtMs&&fixedHitTime(hit)<=segment.endsAtMs):
    huntHitsBetween(hits,segment.fromFraction,segment.toFraction);
   for(const hit of due){
     const hitAtMs=boundaryReview?fixedHitTime(hit):segment.startsAtMs+(hit.fraction-segment.fromFraction)*segment.cycleSeconds*1000;
     advanceSupport(hitAtMs,runtime);
     advanceBarrier(hitAtMs);
     // A retaliation kill stops further strikes against this monster, but
     // does not skip the existing fatigue cost or accelerate the reward clock.
     if((retaliationEnabled||shieldReflectionEnabled)&&enemyHp<=0&&hit.actor!=='fatigue')continue;
     if(hit.actor==='player'){
       if(offensiveReview&&hit.partyReviewCastCount!==undefined){
        if(hit.partyReviewCastCount!==executedOffensiveCasts+1)throw Error('party_offensive_cast_prefix_order');
        executedOffensiveCasts=hit.partyReviewCastCount;
       }
       enemyHp=Math.max(0,enemyHp-hit.damage);
       // This class technique actually concentrates the damage of a landed
       // strike. Companion damage shares the same resolved strike budget.
       // Preserve both casts when they share one landed strike, rather than
       // hiding the companion behind the character's class technique.
       for(const effect of [hit.companionAssist,hit.activeAbility])if(effect)
         recordSkillEffect({atMs:hitAtMs,name:effect.name,kind:'damage',amount:effect.amount,source:effect.source});
       if(hit.selfShield&&enemyHp>0)defenseGems.defensive(hitAtMs,'ability');
       const gemOutput=supportOutput(hitAtMs);
       let supportQualified=false;
       if(timedSupport&&hit.selfShield&&enemyHp>0){const grant=compactGrantShieldV2(timedSupport,hit.selfShield,runtime.stats.hp*.04*hit.selfShield.coeff*(1+runtime.stats.abilityDamage)*(gemOutput?.shieldScale??1),runtime.stats.hp,authoredCap(hitAtMs,runtime.stats.hp));supportQualified=grant>0;}
       if(hit.selfHeal){
         const healingInput={hp,maxHp:runtime.stats.hp,healingBase:runtime.stats.attack*.35+runtime.tree.healingFlat,healingMultiplier:runtime.stats.classHealing*(gemOutput?.directHealScale??1)};
         const restored=compactDirectSelfHealV2(hit.selfHeal.coeff,healingInput);
         const attempted=Math.min(runtime.stats.hp*.35,Math.max(0,healingInput.healingBase)*healingInput.healingMultiplier*hit.selfHeal.coeff);
         supportQualified=supportQualified||attempted>0;
         if(hp>1)applyGemHeal(hitAtMs,attempted,restored,runtime.stats.hp);
         hp+=restored;
         if(restored>0)recordSkillEffect({atMs:hitAtMs,name:hit.selfHeal.name,kind:'heal',amount:restored,source:'class'});
       }
       if(nativeSupport&&(hit.selfShield||hit.selfHeal))supportGem.completeAction(hitAtMs,true,supportQualified);
     }else{
       // Incoming damage is applied on the strike, not at the kill/claim boundary.
       // Healing cannot retroactively prevent a lethal hit.
       const reflectShield=(id:string,amount:number)=>{
         if(!shieldReflectionEnabled||enemyHp===undefined||enemyHp<=0)return;
         const reflected=Math.min(enemyHp,compactShieldReflectionV2(runtime.compactSkills,id,amount));
         if(reflected>0){enemyHp=Math.max(0,enemyHp-reflected);recordSkillEffect({atMs:hitAtMs,name:'Reflective Oath',kind:'damage',amount:reflected,source:'class'});}
       };
       if(nativeDefense&&hit.actor==='enemy'&&!hit.missed&&hit.damage>0){
         const armor=defenseGems.armor(hitAtMs),baseAttack=Math.round(runtime.m.attack*COMBAT_MONSTER_DAMAGE_SCALE);
         const raw=Math.max(1,baseAttack-Math.floor(runtime.boostedDefense*.58)),boosted=Math.max(1,baseAttack-Math.floor(runtime.boostedDefense*(1+armor)*.58));
         hit.damage*=((boosted*.48+runtime.m.level*.16)/(raw*.48+runtime.m.level*.16))*nativeWardDamageRatioV2(runtime.stats.ward,armor)*(1-defenseGems.reduction(hitAtMs));
       }
       let nativeSupportCast:{attempted:number;qualifying:boolean}|undefined;
       // Gem layers absorb once before a reactive skill can answer damage.
       const absorbGemLayers=()=>{
         if(nativeSupport){const absorbed=supportGem.absorb(hitAtMs,hit.damage);hit.damage=absorbed.damage;if(absorbed.blocked>0)recordSkillEffect({atMs:hitAtMs,name:'Mercy',kind:'shield',amount:absorbed.blocked});}
         if(nativeSustenance){const absorbed=sustainGem.absorb(hit.damage,runtime.stats.hp);hit.damage=absorbed.damage;if(absorbed.blocked>0)recordSkillEffect({atMs:hitAtMs,name:'Sustenance',kind:'shield',amount:absorbed.blocked});}
       };
       if(supportReady&&runtime.compactSkills&&hit.actor==='enemy'&&!hit.missed&&hit.damage>0){
         if(hit.ironWardSum!==undefined)hit.damage*=compactIronHuntIncomingV2(runtime.compactSkills,timedSupport,hitAtMs,hit.ironWardSum);
         if(timedSupport){const absorbed=compactAbsorbShieldsV2(timedSupport,hit.damage,runtime.stats.hp,authoredCap(hitAtMs,runtime.stats.hp));hit.damage=absorbed.damage;if(absorbed.blocked.length){compactGainResourceV2(timedSupport.resource,'shield_absorb',hitAtMs,'ENEMY_SWING');defenseGems.defensive(hitAtMs,'block');}for(const block of absorbed.blocked){recordSkillEffect({atMs:hitAtMs,name:block.name,kind:'shield',amount:block.amount,source:'class'});reflectShield(block.id,block.amount);}}
         absorbGemLayers();
         const candidate=timedSupport?.pendingCast||enemyHp<=0?undefined:resolveCompactSupportV2(runtime.compactSkills,supportReady,{atMs:hitAtMs,hp,maxHp:runtime.stats.hp,incoming:hit.damage,baseHealing:hit.healing,healingBase:runtime.stats.attack*.35+runtime.tree.healingFlat,healingMultiplier:runtime.stats.classHealing,shieldBase:runtime.stats.hp*.04,shieldMultiplier:1+runtime.stats.abilityDamage,resourceStacks:timedSupport?.resource?.stacks,nativeSupport:supportOutput(hitAtMs)});
         const delayed=candidate&&(candidate.skill.castTimeMs??0)>0?candidate:undefined;
         if(delayed&&timedSupport&&hp>hit.damage)compactScheduleSupportCastV2(timedSupport,supportReady,delayed.skill,hitAtMs);
         const response=delayed?undefined:candidate;
         if(response){
           compactSpendResourceV2(timedSupport?.resource,response.skill.resourceSpend);
           supportReady[response.skill.id]=response.readyAtMs;
           const stored=timedSupport?compactStoreSupportV2(timedSupport,response,runtime.stats.hp,authoredCap(hitAtMs,runtime.stats.hp)):0;
           if(nativeSupport)nativeSupportCast={attempted:response.attemptedHealing??response.healing,qualifying:(response.attemptedHealing??response.healing)>0||response.blocked+stored>0};
           if(response.blocked+stored>0)compactGainResourceV2(timedSupport?.resource,'shield_granted',hitAtMs,response.skill.id);
           if(response.skill.effects.some(e=>e.kind==='shield'))defenseGems.defensive(hitAtMs,'ability');
           if(response.blocked>0){compactGainResourceV2(timedSupport?.resource,'shield_absorb',hitAtMs,'ENEMY_SWING');reflectShield(response.skill.id,response.blocked);}
           hit.damage=response.damage;
           if(response.blocked>0)hit.classGuardAbility={id:response.skill.id,name:response.skill.name,source:'class',kind:'shield',amount:response.blocked};
           if(response.healing>0){hit.healing+=response.healing;hit.classHealingBudget=response.healing;hit.classHealAbility={id:response.skill.id,name:response.skill.name,source:'class',kind:'heal',amount:response.healing};}
         }
       }else if(hit.actor==='enemy'&&!hit.missed&&hit.damage>0)absorbGemLayers();
       // Nonpaying Runebound review: use the actual mitigated enemy hit,
       // after ordinary shields, before HP loss and food/heal.
       // Do not feed owned set absorption into class shield reflection.
       if(barrierCheckpoint&&hit.actor==='enemy'&&!hit.missed&&hit.damage>0&&hp>0){
        const result=resolveHuntRuneboundHitReview23(barrierCheckpoint,{atMs:Math.round(hitAtMs),hp,maxHp:runtime.stats.hp,incomingDamage:hit.damage,kind:'enemy_direct'});
        barrierCheckpoint=result.checkpoint;barrierAbsorbed+=result.absorbed;barrierGranted+=result.granted;
        hit.damage=result.remainingDamage;
       }
       const hpAfterDamage=hp-hit.damage;
       if(hit.actor==='enemy'&&!hit.missed){defenseGems.damageTaken(hitAtMs,hp,Math.max(0,hpAfterDamage),runtime.stats.hp);if(hit.classGuardAbility)defenseGems.defensive(hitAtMs,'block');}
       const actualHpLost=Math.min(hp,Math.max(0,hit.damage));
       if(hit.actor==='enemy'&&!hit.missed)compactIronHuntAfterDamageV2(runtime.compactSkills,timedSupport,hitAtMs,hpAfterDamage,runtime.stats.hp,actualHpLost);
       if(hit.guardAbility)recordSkillEffect({atMs:hitAtMs,name:hit.guardAbility.name,kind:'shield',amount:hit.guardAbility.amount,source:'companion'});
       if(hit.classGuardAbility)recordSkillEffect({atMs:hitAtMs,name:hit.classGuardAbility.name,kind:'shield',amount:hit.classGuardAbility.amount,source:'class'});
       const appliedHealing=hpAfterDamage>0?Math.min(hit.healing,Math.max(0,runtime.stats.hp-hpAfterDamage)):0;
       // Base restorative effects apply before this class's extra healing;
       // each source is only credited for the HP it actually restores.
       const classBudget=Math.max(0,hit.classHealingBudget??0);
       const appliedBaseHealing=Math.min(appliedHealing,Math.max(0,hit.healing-classBudget));
       const appliedClassHealing=Math.max(0,appliedHealing-appliedBaseHealing);
       hp=hpAfterDamage<=0?0:Math.min(runtime.stats.hp,hpAfterDamage+hit.healing);
       if(nativeSupportCast&&hp>1){applyGemHeal(hitAtMs,nativeSupportCast.attempted,appliedClassHealing,runtime.stats.hp);supportGem.completeAction(hitAtMs,true,nativeSupportCast.qualifying);}
       if(hit.classHealAbility&&appliedClassHealing>1e-5){
         compactGainResourceV2(timedSupport?.resource,'effective_heal',hitAtMs,hit.classHealAbility.id);
         recordSkillEffect({atMs:hitAtMs,name:hit.classHealAbility.name,kind:'heal',amount:appliedClassHealing,source:'class'});
       }
       // Bloodrush recovery was already included in the resolved healing of
       // this hit. Only credit the class for the proportion actually restored.
       if(hit.actor==='fatigue'&&appliedBaseHealing>0&&runtime.style.onKillAttackHealPct){
         const companionBase=runtime.stats.hp*runtime.companion.directHealingPctPerHour*runtime.killCycleSeconds/3600*(runtime.c.preparation?preparationEffects(runtime.c.preparation).healing:1);
         const classBase=runtime.stats.attack*runtime.style.onKillAttackHealPct;
         const classPortion=appliedBaseHealing*classBase/(companionBase+classBase||1);
         if(classPortion>1e-5)recordSkillEffect({atMs:hitAtMs,name:runtime.style.name,kind:'recovery',amount:classPortion,source:'class'});
       }
       if(appliedBaseHealing>0&&hit.supportAbility){
         const companionHeal=runtime.stats.hp*runtime.companion.directHealingPctPerHour*runtime.killCycleSeconds/3600;
         const classHeal=runtime.stats.attack*(runtime.style.onKillAttackHealPct??0);
         const share=companionHeal/(companionHeal+classHeal||1);
         const credited=Math.min(appliedBaseHealing,appliedBaseHealing*share);
         if(credited>0.00001)recordSkillEffect({atMs:hitAtMs,name:hit.supportAbility.name,kind:'heal',amount:credited,source:'companion'});
       }
       // Retaliate only to a real enemy hit the character survived. Food,
       // fatigue, missed attacks and fully prevented damage cannot trigger it.
       if(retaliationEnabled&&hit.actor==='enemy'&&!hit.missed&&hpAfterDamage>0&&actualHpLost>0&&enemyHp>0){
         retaliationHistory=retaliationHistory.filter(row=>hitAtMs-row.atMs<5000);
         const reflected=treeRetaliationDamageV2({fraction:runtime.tree.retaliation,actualHpLost,defenderMaxHp:runtime.stats.hp,attackerMaxHp:runtime.m.hp,attackerHp:enemyHp,atMs:hitAtMs,history:retaliationHistory});
         if(reflected>0){
           enemyHp=Math.max(0,enemyHp-reflected);
           retaliationHistory.push({atMs:hitAtMs,amount:reflected});
           recordSkillEffect({atMs:hitAtMs,name:'Damage Retaliation',kind:'damage',amount:reflected});
         }
       }
       while(hp>0&&hp/runtime.stats.hp<=threshold){
         const nextFood=foodOrder.find(row=>row.heal>0&&(foodLeft.get(row.id)??0)>0);
         if(!nextFood)break;
         hp=Math.min(runtime.stats.hp,hp+Math.max(1,Math.ceil(nextFood.heal*runtime.modifiers.healingEffectivenessMultiplier)));
         foodLeft.set(nextFood.id,(foodLeft.get(nextFood.id)??0)-1);
         foodSpent.set(nextFood.id,(foodSpent.get(nextFood.id)??0)+1);
         foodConsumed++;
       }
     }
     if(boundaryReview&&enemyHp<=0)resetTimedSupport();
     if(hit.actor!=='fatigue')lastHit={atMs:hitAtMs,actor:hit.actor,damage:hit.damage,critical:hit.critical,...(hit.missed?{missed:true}:{})};
     if(hp<=1){
       hp=1;stoppedReason=foodOrder.length&&state.settings.stopCombatWhenOutOfFood?'Out of food / too injured':'Too injured';
       qualifyingActivitySeconds=Math.max(0,(hitAtMs-startsAtMs)/1000);
       if(boundaryReview){boundaryReview.throughMs=Math.round(hitAtMs);boundaryReview.nextPartial=undefined;}
       break;
     }
   }
   if(stoppedReason)break;
   advanceSupport(segment.endsAtMs,runtime);
   // The frozen timeline marks only the rounded encounter boundary as 1.
   // Do not let the live timeline's floating-point tolerance prematurely
   // promote a partial checkpoint (and its rewards) to a completed kill.
   const encounterCompleted=boundaryReview?segment.toFraction===1:segment.toFraction>=1-1e-9;
   advanceBarrier(segment.endsAtMs,encounterCompleted);
   if(encounterCompleted){
     // Retaliation can remove the last HP earlier, but awards still occur
     // at the original encounter boundary after surviving fatigue.
     if((retaliationEnabled||shieldReflectionEnabled)&&enemyHp>1e-6)throw Error('solo_retaliation_incomplete_encounter');
     if(nativeSustenance&&enemyHp<=1e-6&&hp>1){const sustained=sustainGem.kill(segment.endsAtMs,hp,runtime.stats.hp,champion,(timedSupport?.shields.reduce((n,s)=>n+s.remaining,0)??0)+supportGem.barrierTotal(segment.endsAtMs));hp+=sustained.heal;if(sustained.heal>0)recordSkillEffect({atMs:segment.endsAtMs,name:'Sustenance',kind:'recovery',amount:sustained.heal});}
     if(offensiveReview){
      const audit=offensivePlans.get(segment.encounterIndex),endMs=Math.round(segment.endsAtMs);
      // Preserve the established reward clock/fatigue even when reflection
      // kills earlier. Skipped authored casts cannot advance set ICD/RNG.
      if(!audit||!offensiveCheckpoint||audit.prior!==offensiveCheckpoint||enemyHp>1e-6||
       segment.encounterIndex!==completedOffensiveEncounters||audit.end.throughMs!==endMs||
       executedOffensiveCasts<completedOffensiveCasts||executedOffensiveCasts>audit.end.castCount||
       audit.prior.castCount!==completedOffensiveCasts||
       audit.casts.length!==audit.end.castCount-audit.prior.castCount||
       audit.procs.some(p=>p.atMs<audit.startMs||p.atMs>endMs))
       throw Error('party_offensive_incomplete_reward_boundary');
      const prefixLength=executedOffensiveCasts-audit.prior.castCount;
      if(audit.casts.some((cast,i)=>cast.castCount!==audit.prior.castCount+i+1||
       cast.atMs<audit.startMs||cast.atMs>endMs||(i>0&&cast.atMs<audit.casts[i-1].atMs)||
       !Number.isSafeInteger(cast.procCount)||cast.procCount<(i?audit.casts[i-1].procCount:0)||
       cast.procCount>(i?audit.casts[i-1].procCount:0)+1||
       cast.procCount>audit.procs.length||cast.lastProcAtMs!==(cast.procCount?audit.procs[cast.procCount-1].atMs:audit.prior.lastProcAtMs)))
       throw Error('party_offensive_invalid_cast_history');
      const prefix=prefixLength?audit.casts[prefixLength-1]:undefined;
      if(prefixLength&&(!prefix||prefix.castCount!==executedOffensiveCasts||prefix.atMs>endMs||
       prefix.procCount<0||prefix.procCount>audit.procs.length))throw Error('party_offensive_invalid_cast_prefix');
      if(executedOffensiveCasts!==audit.end.castCount&&!retaliationEnabled&&!shieldReflectionEnabled)
       throw Error('party_offensive_unexpected_skipped_cast');
      const skipped=audit.end.castCount-executedOffensiveCasts;
      if(skipped){skippedOffensiveCasts+=skipped;trimmedOffensiveEncounters++;}
      offensiveCheckpoint={...audit.prior,throughMs:endMs,castCount:executedOffensiveCasts,
       lastProcAtMs:prefix?prefix.lastProcAtMs:audit.prior.lastProcAtMs};
      completedOffensiveEncounters++;
      completedOffensiveCasts=executedOffensiveCasts;
      completedOffensiveProcs+=prefix?.procCount??0;
      completedOffensiveLastProcMs=offensiveCheckpoint.lastProcAtMs;
     }
     completed.push({atMs:segment.endsAtMs,candy:segment.candy,champion});
     if(segment.prepared)preparationEncounters++;
     if(champion)championKills++;
     enemyHp=runtime.m.hp;
     retaliationHistory=[];
     resetTimedSupport();defenseGems.reset();
     activeEncounterIndex=segment.encounterIndex+1;
     // A pending tree changes the next enemy, not the completed one or the gem reward version.
     if(hasRefresh&&segment.encounterIndex===0){
       hp=Math.min(hp,runtimeFor(1,!!(c.preparation&&(c.preparation.remainingEncounters-preparationEncounters)>0)).stats.hp);
       retaliationEnabled=dynamic&&nextPlain.tree.retaliation>0;
     }
     if(boundaryReview){
      boundaryReview.throughMs=segment.endsAtMs;
      boundaryReview.nextOffensive=offensiveCheckpoint;
      boundaryReview.nextPartial=undefined;
      // Do not retain earlier encounter plans in an incremental replay.
      huntPlans.delete((segment.prepared?'prepared:':'plain:')+segment.encounterIndex);
      offensivePlans.delete(segment.encounterIndex);
     }
   }else if(boundaryReview){
    // Retain the encounter-start signature checkpoint, not a speculative
    // end checkpoint. The actual cast prefix is tracked separately.
    boundaryReview.throughMs=segment.endsAtMs;
    boundaryReview.nextOffensive=offensiveCheckpoint;
    if(workCycleMs===undefined)throw Error('party_review_missing_work_clock');
    boundaryReview.nextPartial={startMs:encounterStartedAtMs,cycleMs:workCycleMs,wallCycleMs,prepared:segment.prepared,executedCasts:executedOffensiveCasts};
    // Inert support state was cleared at the actual lethal hit, independent
    // of whether a checkpoint was requested after that hit.
   }
 }
 if(boundaryReview)qualifyingActivitySeconds=Math.max(0,(boundaryReview.throughMs-startsAtMs)/1000);
 return {kills:completed.length,completed,championKills,foodConsumed,foodConsumedById:[...foodSpent].map(([itemId,quantity])=>({itemId,quantity})),endHp:hp,enemyHp,stoppedReason,qualifyingActivitySeconds,nextProgressFraction:stoppedReason?0:(timeline?.nextProgressFraction??reviewProgress),preparationEncounters,retaliationHistory:retaliationEnabled||(hasRefresh&&completed.length>0)?retaliationHistory:undefined,nativeDefenseCheckpoint:nativeDefense?defenseGems.checkpoint():undefined,nativeSustenanceCheckpoint:nativeSustenance?sustainGem.checkpoint():undefined,nativeSupportCheckpoint:nativeSupport?supportGem.checkpoint():undefined,supportReady,timedSupport,lastHit,lastSkillEffect,lastSkillEffects,...barrierResult(),...offensiveResult()};
}

/** Private comparison using the existing HP, support and food settlement
 * in both lanes. No claim or GameState is returned. The defensive review
 * is one bounded continuous window (not a durable claim cursor). */
export function reviewOrdinaryHuntRunebound23(state:GameState,elapsedMs=60000,horizonMs=elapsedMs){
 if(!Number.isSafeInteger(elapsedMs)||!Number.isSafeInteger(horizonMs)||elapsedMs<0||elapsedMs>horizonMs||horizonMs>300000)throw Error('party_hunt_barrier_invalid_review_window');
 const activity=state.activity;
 if(!state.character||activity?.kind!=='combat'||activity.guardCheckpointReviewV2||
  !activity.soloHuntTreeV2?.compactSkills||(activity.progressFraction??0)!==0||
  !Number.isSafeInteger(activity.lastClaimAtMs))throw Error('party_hunt_barrier_requires_fresh_hunt');
 const m=MONSTERS.find(x=>x.id===activity.targetId);
 if(!m||m.boss||(activity.combatEnemyHp!==undefined&&activity.combatEnemyHp!==m.hp))
  throw Error('party_hunt_barrier_requires_full_hp_enemy');
 const start=activity.lastClaimAtMs,elapsed=elapsedMs/1000,end=start+elapsedMs;
 // Defensive review checkpoints replay a bounded prefix from the exact
 // locked original save. Freeze the supply horizon so shorter prefixes
 // do not select a different pressure/tempo projection.
 const baseline=simulateCombat(state,m.id,elapsed,end,undefined,horizonMs/1000);
 const projected=simulateCombat(state,m.id,elapsed,end,freshHuntRuneboundCheckpoint23(start),horizonMs/1000);
 const summarize=(v:ReturnType<typeof simulateCombat>)=>({kills:v.kills,hp:v.endHp,enemyHp:v.enemyHp,
  foodConsumed:v.foodConsumed,foodConsumedById:v.foodConsumedById,stoppedReason:v.stoppedReason,
  progressFraction:v.nextProgressFraction,preparationEncounters:v.preparationEncounters});
 if(!projected.runeboundReview)throw Error('party_hunt_barrier_missing_review_checkpoint');
 return {startMs:start,throughMs:end,baseline:summarize(baseline),projected:summarize(projected),barrier:projected.runeboundReview,reviewOnly:true as const};
}

/** A UI-only replay cursor. The underlying saved GameState remains unchanged;
 * callers discard this whenever a new authoritative state arrives. */
export interface ActiveCombatHitCursor{
 source:GameState;
 projected:GameState;
 atMs:number;
 stoppedReason:string;
 lastHit?:{atMs:number;actor:'player'|'enemy';damage:number;critical:boolean;missed?:boolean};
 lastSkillEffect?:ActiveHuntSkillEffect;
 lastSkillEffects?:ActiveHuntSkillEffect[];
 /** Read-only incremental replay for the isolated Guard encounter lane. */
 guardReviewReceipt?:GuardHuntSessionReviewV2;
}
/** Exact hit projection, with optional incremental replay so a foreground clock
 * never recalculates a full 24-hour AFK backlog every animation tick. */
export function activeCombatHitProjection(state:GameState,nowMs:number,previous?:ActiveCombatHitCursor){
 if(!state.character||state.activity?.kind!=='combat')return undefined;
 if(state.activity.guardCheckpointReviewV2)return activeGuardHuntHitProjectionV2(state,nowMs,previous);
 const original=state.activity;
 const maxAtMs=original.lastClaimAtMs+offlineCapSeconds(state)*1000;
 const atMs=Math.min(maxAtMs,Math.max(original.lastClaimAtMs,nowMs));
 const usable=previous?.source===state&&atMs>=previous.atMs;
 const source=usable?previous.projected:state;
 const runtime=combatRuntimeDetails(source,original.targetId);
 if(usable&&previous.stoppedReason){
   return {searching:false,playerHp:source.character!.currentHp,playerMaxHp:runtime.stats.hp,enemyHp:source.activity!.combatEnemyHp??runtime.m.hp,enemyMaxHp:runtime.m.hp,
     progressFraction:source.activity!.progressFraction??0,stoppedReason:previous.stoppedReason,lastHit:previous.lastHit,lastSkillEffect:previous.lastSkillEffect,lastSkillEffects:previous.lastSkillEffects??[],cursor:previous};
 }
 const elapsed=Math.max(0,(atMs-source.activity!.lastClaimAtMs)/1000);
 const current=simulateCombat(source,original.targetId,elapsed,atMs);
 const lastHit=current.lastHit??(usable?previous.lastHit:undefined);
 const allSkillEffects=[...(usable?previous.lastSkillEffects??[]:[]),...current.lastSkillEffects];
 const lastSkillEffects=allSkillEffects.filter((effect,index)=>allSkillEffects.findIndex(item=>Math.round(item.atMs)===Math.round(effect.atMs)&&item.name===effect.name&&item.kind===effect.kind)===index).slice(-4);
 const lastSkillEffect=lastSkillEffects[lastSkillEffects.length-1]??(usable?previous.lastSkillEffect:undefined);
 const sourceCharacter=source.character!;
 let preparation=sourceCharacter.preparation;
 for(let i=0;i<current.preparationEncounters&&preparation;i++)preparation=spendPreparationEncounter(preparation,preparation.itemId);
 const consumedFood=current.foodConsumedById??[];
 const inventory=consumedFood.length
   ?{...source.inventory,stacks:consumedFood.reduce((stacks,row)=>consume(stacks,row.itemId,row.quantity),source.inventory.stacks)}
   :source.inventory;
 const nextFood=advanceAutoEatFoodSelection(sourceCharacter,inventory.stacks);
 let projected:GameState={
   ...source,inventory,
   character:{...sourceCharacter,...nextFood,currentHp:current.endHp,preparation},
   activity:{...source.activity!,lastClaimAtMs:atMs,progressFraction:current.nextProgressFraction,
     combatEnemyHp:current.enemyHp,nativeSustenanceCheckpointV2:current.nativeSustenanceCheckpoint,nativeSoloSupportCheckpointV2:current.nativeSupportCheckpoint,...(current.nativeDefenseCheckpoint?{nativeSoloDefenseCheckpointV2:current.nativeDefenseCheckpoint}:{}),...(current.retaliationHistory!==undefined?{soloHuntRetaliationV2:current.retaliationHistory}:{}),...(current.supportReady?{compactSupportCooldownsV2:current.supportReady}:{}),...(current.timedSupport?{compactTimedSupportV2:current.timedSupport}:{}),sessionKills:(source.activity!.sessionKills??0)+current.kills},
 };
 if(current.kills>0)projected=applyPendingSoloHuntTreeV2(projected);
 const nextRuntime=combatRuntimeDetails(projected,original.targetId);
 const nextPlan=nextRuntime.huntOptions?regionalHuntPlan(nextRuntime.huntOptions):undefined;
 const searching=!!nextPlan&&current.nextProgressFraction<nextPlan.searchSeconds/nextPlan.cycleSeconds;
 // A previously defeated monster's final strike is still present in the replay
 // cursor until another strike lands. Never present it as the new monster's
 // opening hit, including when the next search lasts less than the HUD fade.
 const encounterStartedAtMs=nextPlan?atMs-current.nextProgressFraction*nextPlan.cycleSeconds*1000:undefined;
 const visibleHit=nextPlan
   ?(!searching&&lastHit&&lastHit.atMs>=(encounterStartedAtMs??atMs)-1?lastHit:undefined)
   :lastHit;
 const cursor:ActiveCombatHitCursor={source:state,projected,atMs,stoppedReason:current.stoppedReason,lastHit:visibleHit,lastSkillEffect,lastSkillEffects};
 return {searching,playerHp:projected.character!.currentHp,playerMaxHp:nextRuntime.stats.hp,enemyHp:current.enemyHp,enemyMaxHp:nextRuntime.m.hp,
   progressFraction:current.nextProgressFraction,stoppedReason:current.stoppedReason,lastHit:visibleHit,lastSkillEffect,lastSkillEffects,cursor};
}

/** Feed the existing hunt renderer from actual chronological events. Never
 * use the old split-resource plan or apply rewards in a foreground tick.
 * A new server snapshot invalidates the incremental cursor automatically. */
function activeGuardHuntHitProjectionV2(state:GameState,nowMs:number,previous?:ActiveCombatHitCursor){
 const a=state.activity!,c=state.character!,marker=a.guardCheckpointReviewV2!;
 const atMs=Math.min(a.lastClaimAtMs+offlineCapSeconds(state)*1000,Math.max(a.lastClaimAtMs,Math.floor(nowMs)));
 const usable=previous?.source===state&&!!previous.guardReviewReceipt&&atMs>=previous.atMs;
 const prior=usable?previous.guardReviewReceipt:restoreGuardHuntCheckpointReviewV2(state,marker.checkpoint);
 const configured=!!(a.huntGoal||a.queueGoal||a.queueManaged||c.activeIdleRuleIdV40||c.activityQueue?.length);
 const base=()=>restoreGuardHuntCheckpointReviewV2(state,marker.checkpoint);
 const priorAt=(time:number)=>prior&&time>=prior.wallMs?prior:base();
 const window=configured&&!prior?.stoppedReason?idleRuleSettlementWindow(state,atMs,undefined,time=>previewGuardHuntSessionReviewV2(state,time,priorAt(time)).supply):undefined;
 const through=prior?.stoppedReason?prior.wallMs:window?.settleAtMs??atMs;
 const {receipt,events}=simulateGuardHuntSessionReviewV2(state,through,priorAt(through));
 if(window?.shouldStop&&!receipt.stoppedReason)receipt.stoppedReason=window.reason??'Configured stop target reached.';
 const current=receipt.encounterState,input=receipt.encounterInput;
 const profile=a.soloHuntTreeV2!.compactSkills!;
 const names=new Map([...profile.direct,...(profile.support??[])].map(skill=>[skill.id,skill.name]));
 names.set('V2_CAPSTONE:runic_retribution','Runic Retribution');
 const latestBoundary=receipt.completed[receipt.completed.length-1]?.atMs??receipt.encounterStartedAtMs;
 const searching=!receipt.stoppedReason&&(!current||current.clockMs<(input?.searchMs??0));
 const hits:NonNullable<ActiveCombatHitCursor['lastHit']>[]=[];
 for(const event of events){
  if(event.kind!=='damage'&&event.kind!=='reflect'&&event.kind!=='incoming'&&event.kind!=='miss')continue;
  hits.push({atMs:event.atMs,actor:event.kind==='incoming'?'enemy':'player',damage:event.amount??0,critical:!!event.critical,...(event.kind==='miss'?{missed:true}:{})});
 }
 const lastHit=hits[hits.length-1]??(usable?previous.lastHit:undefined);
 const visibleHit=!receipt.stoppedReason&&!searching&&lastHit&&lastHit.atMs>latestBoundary&&lastHit.atMs<=receipt.wallMs?lastHit:undefined;
 const effects:ActiveHuntSkillEffect[]=[...(usable?previous.lastSkillEffects??[]:[])].filter(effect=>effect.atMs<=receipt.wallMs);
 for(const event of events){
  const name=names.get(event.id);
  if(event.amount===undefined||event.amount<=0)continue;
  if(name&&(event.kind==='damage'||event.kind==='reflect'||event.kind==='heal'||event.kind==='shield'))effects.push({atMs:event.atMs,name:event.kind==='reflect'?name+' Reflection':name,kind:event.kind==='reflect'?'damage':event.kind,amount:event.amount,source:'class'});
  else if(event.kind==='companion_guard')effects.push({atMs:event.atMs,name:'Companion Guard',kind:'shield',amount:event.amount,source:'companion'});
 }
 const lastSkillEffects=effects.filter((effect,index)=>effects.findIndex(x=>Math.round(x.atMs)===Math.round(effect.atMs)&&x.name===effect.name&&x.kind===effect.kind)===index).slice(-4);
 const lastSkillEffect=lastSkillEffects[lastSkillEffects.length-1];
 const playerMaxHp=input?.maxHp??effectiveStats(state,soloHuntTreeEffectsV2(state),profile).hp;
 const enemyMaxHp=input?.maxEnemyHp??MONSTERS.find(m=>m.id===a.targetId)!.hp;
 const cursor:ActiveCombatHitCursor={source:state,projected:state,atMs,stoppedReason:receipt.stoppedReason,lastHit:visibleHit,lastSkillEffect,lastSkillEffects,guardReviewReceipt:receipt};
 return {searching,playerHp:receipt.hp,playerMaxHp,enemyHp:receipt.enemyHp,enemyMaxHp,progressFraction:searching?0:Math.min(.999999999,Math.max(0,1-receipt.enemyHp/enemyMaxHp)),stoppedReason:receipt.stoppedReason,lastHit:visibleHit,lastSkillEffect,lastSkillEffects,cursor};
}

/** Nonpersisted gathering rate review; ordinary callers omit it. */
export type GatheringRateReview=(state:GameState)=>{rateMultiplier:number;xpMultiplier:number;rareChanceMultiplier:number;toolEffects?:{timeMultiplier:number;skillXpMultiplier:number;rarityChanceMultiplier:number}};
function previewStandardActivityRewardRaw(state:GameState,effectiveNowMs:number,rateReview?:GatheringRateReview):RewardBundle{
  if(!state.activity||!state.character)return {xp:0,gold:0,items:[],kills:0,elapsedSeconds:0};
  const elapsed=Math.min(offlineCapSeconds(state),Math.max(0,Math.floor((effectiveNowMs-state.activity.lastClaimAtMs)/1000)));
  const multipliers=characterPermanentMultipliers(state);
  if(state.activity.kind!=='combat'){
    if(state.activity.kind==='exploration'){
      const route=explorationRoute(state.activity.targetId);if(!route)return {xp:0,gold:0,items:[],kills:0,elapsedSeconds:elapsed};
      const candy=eventCandyWindow(state,'skill');
      const explorationLevel=state.skills.find(skill=>skill.skillId==='exploration')?.level??1;
      const routeSeconds=route.seconds/(mealSpeedFactor(state.character,'noncombat')*explorationScoutingSpeedMultiplier(explorationLevel));
      const bankedSeconds=(state.activity.progressFraction??0)*routeSeconds;
      const totalSeconds=bankedSeconds+elapsed;
      const actions=Math.floor(totalSeconds/routeSeconds);
      const nextProgressFraction=actions>0?(totalSeconds%routeSeconds)/routeSeconds:(totalSeconds/routeSeconds);
      let weightedActions=0,baseActions=0;for(let i=1;i<=actions;i++){const at=state.activity.lastClaimAtMs+(i*routeSeconds-bankedSeconds)*1000;weightedActions+=seasonalActionXpFactor(state,at,'skill',candyXpAtCompletion(candy,at));baseActions+=seasonalActionXpFactor(state,at,'skill',1);}
      return {supplyXpBase:baseActions*route.xp*characterPermanentMultipliers(state).skillXpMultiplier,xp:Math.floor(weightedActions*route.xp*characterPermanentMultipliers(state).skillXpMultiplier),gold:0,items:[],kills:actions,elapsedSeconds:elapsed,nextProgressFraction,explorationDiscoveries:actions&&route.unlockMonsterId?[route.unlockMonsterId]:[]};
    }
    const g=[...GATHERING,...HERB_NODES].find(x=>x.id===state.activity!.targetId);if(!g)return {xp:0,gold:0,items:[],kills:0,elapsedSeconds:elapsed};
    const effect=environmentEffectForActivity(state.activity).effect;
    const pacing=gatheringPacing(state,g),mastery=professionMasteryMultipliers(g.id,state.account.professionMasteryByAction?.[g.id]),affinity=activeSkillAffinity(state,g.skillId);
    const herbLevel=state.skills.find(row=>row.skillId==='herbalism')?.level??1,method=g.skillId==='herbalism'?herbalismMethod(state.activity.herbalismMethodId??state.character.herbalismMethodId,herbLevel):undefined;
    const specialtySpeed=g.skillId==='fishing'?multipliers.fishingSpeedMultiplier:g.skillId==='herbalism'?multipliers.herbalismSpeedMultiplier:1;
    const gear=rateReview?rateReview(state):{rateMultiplier:1,xpMultiplier:1,rareChanceMultiplier:1,toolEffects:undefined};
    const validGearMultiplier=(value:number,max:number)=>Number.isFinite(value)&&value>=1&&value<=max+1e-9;
    if(!gear||!validGearMultiplier(gear.rateMultiplier,6.75)||!validGearMultiplier(gear.xpMultiplier,1.48)||!validGearMultiplier(gear.rareChanceMultiplier,1.925))throw Error('gathering_review_invalid_multiplier');
    if(g.skillId==='herbalism'&&(gear.rateMultiplier!==1||gear.xpMultiplier!==1||gear.rareChanceMultiplier!==1))throw Error('gathering_review_herbalism_not_authored');
    const tools=gear.toolEffects;
    if(tools&&(g.skillId==='herbalism'||!Number.isFinite(tools.timeMultiplier)||tools.timeMultiplier<0||tools.timeMultiplier>1.15+1e-9||!validGearMultiplier(tools.skillXpMultiplier,1.6)||!validGearMultiplier(tools.rarityChanceMultiplier,1.25)))throw Error('gathering_review_invalid_tool_effects');
    const toolPacing=tools?g.difficultyMultiplier*tools.timeMultiplier:pacing.timeMultiplier;
    const supplyGatherSpeed=dailySupplySpeedMultiplier(state,'gathering_speed',elapsed);
    const effectiveActionSeconds=g.seconds*GATHER_TIME_SCALE*toolPacing*effect.actionTimeMultiplier*(method?.actionTimeMultiplier??1)/(multipliers.gatheringSpeedMultiplier*specialtySpeed*mastery.speed*affinity.speedMultiplier*gear.rateMultiplier*supplyGatherSpeed);
    const elapsedMs=Math.min(offlineCapSeconds(state)*1000,Math.max(0,effectiveNowMs-state.activity.lastClaimAtMs));
    const timeline=(WINTER_HEARTH_GUILD_RELEASED&&state.winterHearthBonusWindows?.length)||state.frostfallRedeemWindow
      ?winterHearthGatheringTimeline({startsAtMs:state.activity.lastClaimAtMs,elapsedSeconds:elapsedMs/1000,
        progressFraction:state.activity.progressFraction??0,cycleSeconds:effectiveActionSeconds,minCycleSeconds:MIN_GATHERING_ACTION_SECONDS,
        candy:eventCandyWindow(state,'skill'),candySpeedFactor:1+.1/supplyGatherSpeed},WINTER_HEARTH_GUILD_RELEASED?state.winterHearthBonusWindows??[]:[],state.frostfallRedeemWindow)
      :combatTimeline({startsAtMs:state.activity.lastClaimAtMs,elapsedSeconds:elapsedMs/1000,
        progressFraction:state.activity.progressFraction??0,preparationEncounters:0,
        cycleSeconds:effectiveActionSeconds,preparedCycleSeconds:effectiveActionSeconds,minCycleSeconds:MIN_GATHERING_ACTION_SECONDS,
        candy:eventCandyWindow(state,'skill'),candySpeedFactor:1+.1/supplyGatherSpeed});
    const actions=timeline.encounters.length,seasonalXpMultiplier=seasonalActionXpAverage(state,timeline.encounters,'skill');
    const seed=`${state.character.id}:${state.activity.lastClaimAtMs}:${g.id}:yield`;
    let baseQuantity=0;
    for(let i=0;i<actions;i++)baseQuantity+=g.min+Math.floor(random01(seed,i)*(g.max-g.min+1));
    const quantityFloat=baseQuantity*effect.itemMultiplier*(method?.yieldMultiplier??1)*multipliers.gatheringYieldMultiplier*mastery.yield+(state.rewardRemainders?.[g.itemId]??0);
    const quantity=Math.floor(quantityFloat);
    const skill=state.skills.find(x=>x.skillId===g.skillId);
    const xpKey=affinityXpRemainderKey(state.character.id,g.skillId);
    const toolXpMultiplier=tools?.skillXpMultiplier??gatheringToolSkillXpMultiplier(state,g.skillId);
    const gain=settleAffinitySkillXp(actions*g.xp*effect.xpMultiplier*(method?.xpMultiplier??1)*multipliers.skillXpMultiplier*mastery.xp*affinity.xpMultiplier*seasonalXpMultiplier*gear.xpMultiplier*toolXpMultiplier,state.rewardRemainders?.[xpKey],totalXpAtLevel(100)-(skill?.xp??0));
    const xp=gain.xp;
    const supplyXpBase=actions*g.xp*effect.xpMultiplier*(method?.xpMultiplier??1)*multipliers.skillXpMultiplier*mastery.xp*affinity.xpMultiplier*seasonalActionXpAverage(state,timeline.encounters.map(row=>({...row,candy:false})),'skill')*gear.xpMultiplier*toolXpMultiplier;
    const items:ItemStack[]=quantity?[{itemId:g.itemId,quantity}]:[];
    if(g.skillId==='mining'){
      const essence=MINING_ESSENCE_BY_ZONE[g.zoneId];
      if(essence&&actions>0){
        const toolRarityMultiplier=tools?.rarityChanceMultiplier??gatheringToolRarityChanceMultiplier(state,'mining');
        const rareChance=Math.min(1,essence.baseChance*effect.dropChanceMultiplier*multipliers.dropChanceMultiplier*gear.rareChanceMultiplier*toolRarityMultiplier);
        const rareSeed=`${state.character.id}:${state.activity.lastClaimAtMs}:${g.id}:mineral-essence`;
        let rareQuantity=0;
        for(let i=0;i<actions;i++)if(random01(rareSeed,i)<rareChance)rareQuantity++;
        if(rareQuantity)items.push({itemId:essence.itemId,quantity:rareQuantity});
      }
    }
    if(g.skillId==='herbalism'){
      const essence=HERBALISM_ESSENCE_BY_ZONE[g.zoneId];
      if(essence&&actions>0){
        const rareChance=Math.min(1,essence.baseChance*(method?.rareFindMultiplier??1)*herbalismInsightMultiplier(herbLevel)*effect.dropChanceMultiplier*multipliers.dropChanceMultiplier);
        const rareSeed=`${state.character.id}:${state.activity.lastClaimAtMs}:${g.id}:botanical-essence`;
        let rareQuantity=0;for(let i=0;i<actions;i++)if(random01(rareSeed,i)<rareChance)rareQuantity++;
        if(rareQuantity)items.push({itemId:essence.itemId,quantity:rareQuantity});
      }
    }
    const reward:RewardBundle={xp,supplyXpBase,gold:0,items,kills:actions,elapsedSeconds:elapsed,nextProgressFraction:timeline.nextProgressFraction,nextRewardRemainders:{...(state.rewardRemainders??{}),[xpKey]:gain.remainder,[g.itemId]:Math.max(0,quantityFloat-quantity)}};
    return {...reward,...gatheringEventRewards(state,reward.elapsedSeconds)};
  }
  const m=MONSTERS.find(x=>x.id===state.activity!.targetId);if(!m)throw new Error('Unknown monster');
  if(m.boss)return {xp:0,gold:0,items:[],kills:0,elapsedSeconds:elapsed};
  const combatElapsed=Math.min(offlineCapSeconds(state),Math.max(0,(effectiveNowMs-state.activity.lastClaimAtMs)/1000)),sim=simulateCombat(state,m.id,combatElapsed,effectiveNowMs);
  return combatRewardFromSimulationV2(state,m,sim,elapsed);
}
function combatRewardFromSimulationV2(state:GameState,m:typeof MONSTERS[number],sim:ReturnType<typeof simulateCombat>,elapsed:number,partitionMealReview23=false):RewardBundle{
  if(!state.character||state.activity?.kind!=='combat'||state.activity.targetId!==m.id)throw Error('invalid_combat_reward_scope');
  const multipliers=characterPermanentMultipliers(state),items:ItemStack[]=[];
  const effect=environmentEffectForActivity(state.activity).effect;
  for(const drop of m.drops){const dropDef=itemDef(drop.itemId),blueprintKnowledge=dropDef.knowledgeUnlockId;if(blueprintKnowledge&&((state.account.unlockedKnowledgeIds??[]).includes(blueprintKnowledge)||combinedQty(state,drop.itemId)+(state.overflow.stacks.find(stack=>stack.itemId===drop.itemId)?.quantity??0)>0))continue;let qty=0;const chance=Math.min(1,drop.chance*effect.dropChanceMultiplier*multipliers.dropChanceMultiplier);const seed=`${state.character.id}:${state.activity.lastClaimAtMs}:${m.id}:${drop.itemId}`;for(let i=0;i<sim.kills;i++){if(random01(seed,i)>=chance)continue;qty+=drop.min+Math.floor(random01(seed,i+50000)*(drop.max-drop.min+1));if(blueprintKnowledge){qty=1;break;}}if(qty>0)items.push({itemId:drop.itemId,quantity:qty});}
  const candyKills=sim.completed.filter(row=>row.candy).length,combatCandy=sim.kills?1+.1*candyKills/sim.kills:1;
  const classGain=awardCombatClassXp(state.character,sim.kills,m.xp*effect.xpMultiplier*multipliers.skillXpMultiplier*combatCandy);
  const mastery=monsterMasteryCombatBonuses(state,m.id),materialRemainders={...state.account.masteryMaterialRemainders};
  if(mastery.materialBonus)for(const item of items){if(itemDef(item.itemId).type!=='material')continue;const extra=item.quantity*mastery.materialBonus+(materialRemainders[item.itemId]??0),whole=Math.floor(extra+1e-9);item.quantity+=whole;materialRemainders[item.itemId]=Math.max(0,extra-whole);}
  const combatXpScale=characterCombatXpScale(m.level,m.boss);
  const rewardItems=settleHuntGemRewardRowsV2(items,state.activity.gemRewardVersion),championBaseXp=Math.floor(m.xp*combatXpScale*effect.xpMultiplier*multipliers.characterXpMultiplier),champion=championBonus(championBaseXp,Math.floor(m.gold*effect.goldMultiplier*multipliers.goldMultiplier),sim.championKills);
  // Review only: a combat-XP meal affects character XP, not combat timing,
  // class XP, drops, gold or the encounter seed. Partition XP by completion
  // time while retaining one uninterrupted simulation and reward history.
  const meal=partitionMealReview23?normalizeMealBuff(state.character.activeMealBuff):undefined;
  const mealDef=meal?activeMealBonus(state.character):undefined;
  const mealEnd=meal&&mealDef?.kind==='combat_xp'?state.activity.lastClaimAtMs+meal.remainingSeconds*1000:Infinity;
  const firstUnboosted=sim.completed.findIndex(row=>row.atMs>mealEnd);
  const splitXp=firstUnboosted>=0;
  const unboostedMultiplier=splitXp?characterPermanentMultipliers({...state,character:{...state.character,activeMealBuff:undefined}}).characterXpMultiplier:multipliers.characterXpMultiplier;
  const xpMultiplierAt=(index:number)=>splitXp&&index>=firstUnboosted?unboostedMultiplier:multipliers.characterXpMultiplier;
  const boostedChampions=sim.completed.filter(row=>row.candy&&row.champion).length;
  champion.xp+=Math.floor(championBonus(championBaseXp,0,boostedChampions).xp*.1+1e-9);
  let partitionChampionSupplyXp=0;
  if(splitXp){
   champion.xp=0;
   for(const [from,to] of [[0,firstUnboosted],[firstUnboosted,sim.completed.length]]){
    const group=sim.completed.slice(from,to),base=Math.floor(m.xp*combatXpScale*effect.xpMultiplier*xpMultiplierAt(from));
    const ordinary=championBonus(base,0,group.filter(row=>row.champion).length).xp;
    champion.xp+=ordinary+Math.floor(championBonus(base,0,group.filter(row=>row.champion&&row.candy).length).xp*.1+1e-9);
    partitionChampionSupplyXp+=ordinary;
   }
  }
  const seasonalCombatXp=seasonalActionXpAverage(state,sim.completed,'combat');
  const baseXpPerKill=m.xp*combatXpScale*effect.xpMultiplier*multipliers.characterXpMultiplier*seasonalCombatXp,baseGoldPerKill=m.gold*effect.goldMultiplier*multipliers.goldMultiplier,sessionKills=state.activity.sessionKills??0;
  // Carry fractional per-kill rewards across claims of the same hunt clock.
  // Without this, two offline claims can floor the same earned XP/Gold twice.
  const xpFractionKey='combat:base-xp-fraction',goldFractionKey='combat:base-gold-fraction';
  const storedFraction=(key:string)=>{const value=state.rewardRemainders?.[key];return typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(.999999999,value)):0;};
  const partitionBaseXp=splitXp?sim.completed.reduce((sum,row,index)=>sum+m.xp*combatXpScale*effect.xpMultiplier*xpMultiplierAt(index)*seasonalActionXpFactor(state,row.atMs,'combat',row.candy?1.1:1),0):sim.kills*baseXpPerKill;
  const rawBaseXp=partitionBaseXp+storedFraction(xpFractionKey),rawBaseGold=sim.kills*baseGoldPerKill+storedFraction(goldFractionKey);
  const earnedBaseXp=Math.floor(rawBaseXp+1e-9),earnedBaseGold=Math.floor(rawBaseGold+1e-9);
  const nextXpFraction=Math.max(0,Math.min(.999999999,rawBaseXp-earnedBaseXp)),nextGoldFraction=Math.max(0,Math.min(.999999999,rawBaseGold-earnedBaseGold));
  const explorationSkill=state.skills.find(skill=>skill.skillId==='exploration');
  const explorationRaw=sim.kills*Math.max(1,Math.ceil(m.level/12));
  const explorationRemainderKey='combat:passive-exploration-xp-tenths';
  const explorationTenths=explorationRaw*COMBAT_PASSIVE_EXPLORATION_XP_TENTHS+Math.max(0,Math.floor(state.rewardRemainders?.[explorationRemainderKey]??0));
  const explorationCap=Math.max(0,totalXpAtLevel(100)-(explorationSkill?.xp??0));
  const explorationXp=Math.min(explorationCap,Math.floor(explorationTenths/10));
  const explorationRemainder=explorationXp>=explorationCap?0:explorationTenths%10;
  let momentumXp=0;
  for(let start=0;start<sim.completed.length;){let end=start+1;while(end<sim.completed.length&&sim.completed[end].candy===sim.completed[start].candy&&(!splitXp||end!==firstUnboosted))end++;momentumXp+=huntMomentumBonus(m.xp*combatXpScale*effect.xpMultiplier*xpMultiplierAt(start)*(sim.completed[start].candy?1.1:1),sessionKills+start,end-start);start=end;}
  const momentumGold=huntMomentumBonus(baseGoldPerKill,sessionKills,sim.kills);
  const supplyXpBase=splitXp?sim.completed.reduce((sum,row,index)=>sum+m.xp*combatXpScale*effect.xpMultiplier*xpMultiplierAt(index)*seasonalActionXpFactor(state,row.atMs,'combat'),0)+
   huntMomentumBonus(m.xp*combatXpScale*effect.xpMultiplier*multipliers.characterXpMultiplier,sessionKills,firstUnboosted)+
   huntMomentumBonus(m.xp*combatXpScale*effect.xpMultiplier*unboostedMultiplier,sessionKills+firstUnboosted,sim.kills-firstUnboosted)+partitionChampionSupplyXp:
   sim.kills*m.xp*combatXpScale*effect.xpMultiplier*multipliers.characterXpMultiplier*seasonalActionXpAverage(state,sim.completed.map(row=>({...row,candy:false})),'combat')+huntMomentumBonus(m.xp*combatXpScale*effect.xpMultiplier*multipliers.characterXpMultiplier,sessionKills,sim.kills)+championBonus(championBaseXp,0,sim.championKills).xp;
  const reward:RewardBundle={supplyXpBase,nextRewardRemainders:{...(state.rewardRemainders??{}),[explorationRemainderKey]:explorationRemainder,[xpFractionKey]:nextXpFraction,[goldFractionKey]:nextGoldFraction},combatEffort:{startsAtMs:state.activity.lastClaimAtMs,endsAtMs:state.activity.lastClaimAtMs+sim.qualifyingActivitySeconds*1000},classSkillXp:classGain.awards,nextCombatClassSkillRemainders:classGain.character.classSkillRemainders,explorationXp,xp:earnedBaseXp+momentumXp+champion.xp,gold:earnedBaseGold+momentumGold+champion.gold,items:rewardItems,kills:sim.kills,elapsedSeconds:elapsed,qualifyingActivitySeconds:sim.qualifyingActivitySeconds,preparationEncounters:sim.preparationEncounters,foodConsumed:sim.foodConsumed,foodConsumedById:sim.foodConsumedById,endHp:sim.endHp,nextCombatEnemyHp:sim.enemyHp,nextNativeSustenanceCheckpointV2:sim.nativeSustenanceCheckpoint,nextNativeSoloSupportCheckpointV2:sim.nativeSupportCheckpoint,...(sim.nativeDefenseCheckpoint?{nextNativeSoloDefenseCheckpointV2:sim.nativeDefenseCheckpoint}:{}),...(sim.retaliationHistory!==undefined?{nextSoloHuntRetaliationV2:sim.retaliationHistory}:{}),...(sim.supportReady?{nextCompactSupportCooldownsV2:sim.supportReady}:{}),...(sim.timedSupport?{nextCompactTimedSupportV2:sim.timedSupport}:{}),stoppedReason:sim.stoppedReason,nextProgressFraction:sim.nextProgressFraction,...(sim.championKills>0?{championEncounters:{count:sim.championKills,bonusXp:champion.xp,bonusGold:champion.gold}}:{})};
  return {...reward,masteryMaterialRemainders:materialRemainders,...timedEventRewards(state,'combat',sim.completed.map(row=>row.atMs),m.level)};
}
function previewStandardActivityRewardWithSupplies(state:GameState,effectiveNowMs:number,rateReview?:GatheringRateReview){
  const base=previewStandardActivityRewardRaw(state,effectiveNowMs,rateReview),mode=dailySupplyActivityMode(state.activity);
  return mode?previewDailySupplyTimedReward(state,base,mode):{reward:base,consumedSeconds:0,nextRemainders:{}};
}

function activeIdleRuleForState(state:GameState):IdleRuleSet|undefined{
  const character=state.character;if(!character?.activeIdleRuleIdV40)return undefined;
  let rule=character.idleRulesV40?.find(rule=>rule.id===character.activeIdleRuleIdV40);
  if(rule&&state.activity?.queueManaged&&state.activity.kind!=='combat')rule={...rule,stopIfOutOfFood:false,conditions:rule.conditions.filter(row=>row.kind!=='food_below')};
  if(rule&&(state.activity?.queueGoal||state.activity?.queueGoalCompletedAtMs!==undefined))return {...rule,conditions:rule.conditions.filter(row=>row.kind==='food_below'||row.kind==='free_slots_below')};
  if(rule&&state.activity?.queueManaged)return {...rule,conditions:rule.conditions.filter(row=>row.kind==='food_below'||row.kind==='free_slots_below'||activityCanAdvanceCondition(state,row))};
  return rule;
}
function projectedStoredQuantities(state:GameState,reward:RewardBundle){
  const quantities:Record<string,number>={};
  for(const stack of [...state.inventory.stacks,...state.bank.stacks,...state.overflow.stacks,...gemPouch(state).stacks,...(state.character?.equipmentPouch?.stacks??[])])quantities[stack.itemId]=(quantities[stack.itemId]??0)+stack.quantity;
  for(const stack of reward.items)quantities[stack.itemId]=(quantities[stack.itemId]??0)+stack.quantity;
  for(const stack of reward.foodConsumedById??[])quantities[stack.itemId]=Math.max(0,(quantities[stack.itemId]??0)-stack.quantity);
  return quantities;
}
function projectedIdleContext(state:GameState,reward:RewardBundle,settleAtMs:number):IdleEvaluationContext{
  const activity=state.activity!;
  const skillLevels=Object.fromEntries(state.skills.map(row=>[row.skillId,row.level])) as Record<string,number>;
  if(activity.kind!=='combat'&&activity.kind!=='exploration'){
    const gathering=[...GATHERING,...HERB_NODES].find(row=>row.id===activity.targetId);
    const skillId=gathering?.skillId??activity.kind;
    const skill=state.skills.find(row=>row.skillId===skillId);
    if(skill)skillLevels[skillId]=levelFromXp(skill.xp+reward.xp);
  }else if(activity.kind==='exploration'){
    const skill=state.skills.find(row=>row.skillId==='exploration');if(skill)skillLevels.exploration=levelFromXp(skill.xp+reward.xp);
  }
  if(activity.kind==='combat')skillLevels.__character_level=characterLevelFromXp((state.character?.xp??0)+reward.xp);
  const monsterKills={...(state.account.monsterMasteryPoints??{})};
  if(activity.kind==='combat')monsterKills[activity.targetId]=(monsterKills[activity.targetId]??0)+reward.kills;
  const weeklyOrderProgress:Record<string,number>={},activityRegionId=zoneIdForTarget(activity.targetId);
  for(const order of state.account.weeklyOrders?.orders??[]){
    let progress=order.progress;
    const expectedKind=activity.kind==='combat'?'hunt':'profession',direct=order.kind===expectedKind&&order.targetId===activity.targetId;
    const regional=order.kind==='regional'&&order.targetId===activityRegionId&&(activity.kind==='combat'||['mining','woodcutting','fishing','herbalism'].includes(activity.kind));
    if(direct||regional)progress=Math.min(order.target,progress+reward.kills);
    weeklyOrderProgress[order.id]=progress;
  }
  const foodRemaining=queuedFoodQuantity(state.character,state.inventory.stacks,reward.foodConsumedById??[]);
  const routed=routeRewards(state,reward.items,settleAtMs);
  const beforeOverflow=state.overflow.stacks.reduce((sum,row)=>sum+row.quantity,0),afterOverflow=routed.overflow.stacks.reduce((sum,row)=>sum+row.quantity,0);
  return {
    itemQuantities:projectedStoredQuantities(state,reward),skillLevels,monsterKills,sessionKills:activity.queueGoal?.kind==='next_cycle'?reward.kills:(activity.sessionKills??0)+(activity.kind==='combat'?reward.kills:0),championDefeats:(activity.sessionChampions??0)+(activity.kind==='combat'?(reward.championEncounters?.count??0):0),weeklyOrderProgress,foodRemaining,
    freeStorageSlots:Math.max(0,entitlementStorageCapacity(state,'inventory')-usedSlots(routed.inventory.stacks))+Math.max(0,entitlementStorageCapacity(state,'bank')-usedSlots(routed.bank.stacks)),
    elapsedSeconds:Math.max(0,Math.floor((settleAtMs-activity.startedAtMs)/1000)),projectedRewardFits:afterOverflow<=beforeOverflow
  };
}
function idleRuleSettlementWindow(state:GameState,nowMs:number,rateReview?:GatheringRateReview,previewOverride?:(time:number)=>ReturnType<typeof previewStandardActivityRewardWithSupplies>,verifiedFromMs?:number){
  const preview=previewOverride??((time:number)=>previewStandardActivityRewardWithSupplies(state,time,rateReview));
  const rule=activeIdleRuleForState(state),activity=state.activity;
  if(!activity||!state.character)return {supply:preview(nowMs),settleAtMs:nowMs,shouldStop:false as const,safety:false,combatRecovery:false};
  const node=[...GATHERING,...HERB_NODES].find(row=>row.id===activity.targetId),queueGoal=activity.queueGoal;
  const condition=queueGoal?{id:'queue-goal',kind:queueGoal.kind==='next_cycle'?'session_kills':queueGoal.kind==='character_level'?'skill_level':queueGoal.kind,targetId:queueGoal.kind==='character_level'?'__character_level':queueGoal.kind==='item_quantity'?node?.itemId:queueGoal.kind==='skill_level'?node?.skillId:undefined,value:queueGoal.value,enabled:true}:activity.kind==='combat'&&activity.huntGoal?{id:'hunt-goal-condition',kind:activity.huntGoal.kind,targetId:activity.targetId,value:activity.huntGoal.value,enabled:true}:undefined;
  const goalRule=condition&&activity.queueGoalCompletedAtMs===undefined?{id:'activity-goal',characterId:state.character.id,name:'Activity goal',conditions:[condition],stopIfOutOfFood:false,stopIfRewardsWouldOverflow:false,finishCurrentCycle:true} as IdleRuleSet:undefined;
  if(!rule&&!goalRule&&!activity.queueManaged&&!state.character.activityQueue?.length)return {supply:preview(nowMs),settleAtMs:nowMs,shouldStop:false as const,safety:false,combatRecovery:false};
  const capAtMs=activity.lastClaimAtMs+offlineCapSeconds(state)*1000,upper=Math.max(activity.lastClaimAtMs,Math.min(nowMs,capAtMs));
  const evaluateAt=(time:number)=>{
    const supply=preview(time);
    const reward=supply.reward,ctx=projectedIdleContext(state,reward,time),saved=rule?evaluateIdleRuleSet(rule,ctx):{shouldStop:false,safety:false},goal=goalRule?evaluateIdleRuleSet(goalRule,ctx):{shouldStop:false,safety:false};
    const evaluation=reward.stoppedReason?{shouldStop:true,safety:true,reason:reward.stoppedReason}:saved.safety?saved:goal.shouldStop?{...goal,reason:queueGoal?'Queue goal reached.':`Hunt goal reached: ${activity.huntGoal?.label??'target'}.`}:saved;
    const combatRecovery=activity.kind==='combat'&&(!!reward.stoppedReason?.toLowerCase().includes('injured')||saved.safety&&(saved.reason==='Food reserve is empty.'||rule?.conditions.some(row=>row.id===saved.conditionId&&row.kind==='food_below')===true));
    return {supply,evaluation,combatRecovery};
  };
  const upperResult=evaluateAt(upper);
  if(!upperResult.evaluation.shouldStop)return {supply:upperResult.supply,settleAtMs:upper,shouldStop:false as const,safety:false,combatRecovery:false};
  const lower=verifiedFromMs??activity.lastClaimAtMs;
  if(!Number.isSafeInteger(lower)||lower<activity.lastClaimAtMs||lower>upper)throw Error('idle_rule_invalid_review_boundary');
  const atStart=upper===lower?upperResult:evaluateAt(lower);
  if(atStart.evaluation.shouldStop)return {supply:atStart.supply,settleAtMs:lower,shouldStop:true as const,safety:atStart.evaluation.safety,combatRecovery:atStart.combatRecovery,reason:atStart.evaluation.reason??'Idle Rule target already reached.'};
  let low=lower,high=upper;
  let final=upperResult,below=atStart;
  while(high-low>1){
    const mid=low+Math.floor((high-low)/2),candidate=evaluateAt(mid);
    if(candidate.evaluation.shouldStop){high=mid;final=candidate;}
    else{low=mid;below=candidate;}
  }
  let settleAtMs=high,supply=final.supply;
  if(final.evaluation.safety&&final.evaluation.reason==='Storage cannot safely accept the next reward.'&&settleAtMs>lower){
    settleAtMs=Math.max(lower,settleAtMs-1);
    supply=settleAtMs===low?below.supply:preview(settleAtMs);
  }
  return {supply,settleAtMs,shouldStop:true as const,safety:final.evaluation.safety,combatRecovery:final.combatRecovery,reason:final.evaluation.reason??'Configured Idle Rule target reached.'};
}

function processingSettlementWindow(state:GameState,nowMs:number){
 const activity=state.activity!,processing=activity.processing!;
 if(!isWinterHearthLightRecipe(processing.recipeId))return {expired:false,weeklyExpired:false,elapsedSeconds:Math.min(offlineCapSeconds(state),Math.max(0,(nowMs-activity.lastClaimAtMs)/1000))};
 const runtime=state.account.liveEvent;
 const weekEnd=winterHearthCraftWeekEndMs(activity.startedAtMs);
 const window=winterHearthCraftSettlementWindow({lastClaimAtMs:activity.lastClaimAtMs,nowMs,offlineCapSeconds:offlineCapSeconds(state),savedEndMs:Math.min(processing.seasonEndsAtMs??Infinity,weekEnd),runtimeEndMs:runtime?.eventId===WINTER_HEARTH_2026_ID?runtime.endsAtMs:undefined,released:WINTER_HEARTH_GUILD_RELEASED});
 return {...window,weeklyExpired:window.expired&&nowMs>=weekEnd&&weekEnd<(runtime?.endsAtMs??Infinity)};
}
function faithSeasonalXpFactor(state:GameState,includeCandy=true){
 const candy=includeCandy?eventCandyWindow(state,'skill'):undefined;return (at:number)=>seasonalActionXpFactor(state,at,'skill',candyXpAtCompletion(candy,at));
}
function timedCraftXpFactor(state:GameState,includeCandy=true){
 const clock=dailySupplyCraftCompletionClock(state),candy=includeCandy?eventCandyWindow(state,'skill'):undefined;
 return (workAtMs:number)=>{const at=clock(workAtMs);return seasonalActionXpFactor(state,at,'skill',candyXpAtCompletion(candy,at));};
}
function alchemyTimedPreview(state:GameState,nowMs:number){
 const elapsed=Math.min(offlineCapSeconds(state),Math.max(0,(nowMs-state.activity!.lastClaimAtMs)/1000));
 const raw=dailySupplyAdjustTimedCraftReward(state,previewAlchemyReward(state,dailySupplyCraftWorkSeconds(state,elapsed),timedCraftXpFactor(state)),elapsed);
 const supplyXpBase=eventCandyWindow(state,'skill')?previewAlchemyReward(state,dailySupplyCraftWorkSeconds(state,elapsed),timedCraftXpFactor(state,false)).xp:raw.xp;
 return {...raw,supplyXpBase,...timedEventRewards(state,'crafting',raw.craftingCompletedAtMs??[])};
}
function processingTimedPreview(state:GameState,nowMs:number){
 const window=processingSettlementWindow(state,nowMs),elapsed=window.elapsedSeconds;
 const raw=dailySupplyAdjustTimedCraftReward(state,previewProcessingReward(state,dailySupplyCraftWorkSeconds(state,elapsed),timedCraftXpFactor(state)),elapsed);
 const capReached=isWinterHearthLightRecipe(state.activity!.processing!.recipeId)&&!!raw.nextProcessingRemaining&&(raw.craftingActions??0)>=winterHearthCompletedBatchAllowance(state,state.activity!.startedAtMs);
 const supplyXpBase=eventCandyWindow(state,'skill')?previewProcessingReward(state,dailySupplyCraftWorkSeconds(state,elapsed),timedCraftXpFactor(state,false)).xp:raw.xp;
 return {window:capReached?{...window,expired:true,weeklyExpired:true}:window,raw:{...raw,supplyXpBase,...timedEventRewards(state,'crafting',raw.craftingCompletedAtMs??[])}}
}
export function previewActivityReward(state:GameState,nowMs:number,rateReview?:GatheringRateReview):RewardBundle{
  if(state.activity?.guardCheckpointReviewV2)return claimActivity(state,nowMs).reward;
  if(state.character?.classTraining)return settleClassDrills(state,nowMs,offlineCapSeconds(state)).reward;
  if(state.activity?.kind==='faith'){
    const settled=settleFaithPractice(state,nowMs,offlineCapSeconds(state),faithSeasonalXpFactor(state));
    const supplyXpBase=eventCandyWindow(state,'skill')?settleFaithPractice(state,nowMs,offlineCapSeconds(state),faithSeasonalXpFactor(state,false)).reward.xp:settled.reward.xp;
    return previewDailySupplyTimedReward(state,{...settled.reward,supplyXpBase},'skill').reward;
  }
  if(state.activity?.kind==='alchemy'){
    const base=alchemyTimedPreview(state,nowMs);
    return previewDailySupplyTimedReward(state,base,'crafting').reward;
  }
  if(state.activity?.kind==='processing'){
    const {window,raw}=processingTimedPreview(state,nowMs);
    const reward=previewDailySupplyTimedReward(state,raw,'crafting').reward;
    return window.expired?{...reward,stoppedReason:window.weeklyExpired?'Winter Hearth weekly crafting reset or cap reached. Unfinished reservations are refunded.':'Winter Hearth crafting ended. Unfinished reservations are refunded.'}:reward;
  }
  if(!state.activity||!state.character)return {xp:0,gold:0,items:[],kills:0,elapsedSeconds:0};
  const idleWindow=idleRuleSettlementWindow(state,nowMs,rateReview),reward=idleWindow.supply.reward;
  return idleWindow.shouldStop&&!reward.stoppedReason?{...reward,stoppedReason:idleWindow.reason}:reward;
}

/** `lastGatherActions` counts gathering actions settled by this call; like kills, it
 * only advances an active counting objective and is never recomputed from state. */
export function refreshQuests(state:GameState,lastCombatTarget?:string,lastKills=0,lastGatherActions=0):GameState{
  const characterLevel=state.character?.level??0;
  const companionScouting=!!accountExplorationProgress(state);
  let quests=state.quests.map((quest,index)=>{
    const definition=QUESTS[index],previous=index>0?state.quests[index-1]:undefined;
    const eligible=(!previous||previous.status==='claimed')&&(companionScouting&&quest.questId==='QST_003'||!definition?.requiredCharacterLevel||characterLevel>=definition.requiredCharacterLevel);
    if(quest.status==='locked'&&eligible)return {...quest,status:'active' as const};
    if(quest.status==='active'&&!eligible)return {...quest,status:'locked' as const};
    return {...quest};
  });
  if(lastCombatTarget&&lastKills>0){quests=quests.map(q=>{const d=QUESTS.find(x=>x.id===q.questId);return q.status==='active'&&d?.kind==='kills'&&d.targetId===lastCombatTarget?{...q,progress:Math.min(d.required,q.progress+lastKills)}:q})}
  if(lastGatherActions>0){quests=quests.map(q=>{const d=QUESTS.find(x=>x.id===q.questId);return q.status==='active'&&d?.kind==='gather'?{...q,progress:Math.min(d.required,q.progress+lastGatherActions)}:q})}
  quests=quests.map(q=>{
    const d=QUESTS.find(x=>x.id===q.questId);if(!d||q.status!=='active')return q;let progress=q.progress;
    if(d.kind==='item')progress=state.inventory.stacks.find(x=>x.itemId===d.targetId)?.quantity||0;
    if(d.kind==='equip')progress=Object.values(state.character?.equipment||{}).filter(Boolean).length;
    if(d.kind==='level')progress=state.character?.level||0;
    if(d.kind==='skillLevel')progress=Math.max(...state.skills.map(x=>x.level));
    if(d.kind==='exploration')progress=(state.exploredRouteIds??[]).some(route=>route===d.targetId||(companionScouting&&d.id==='QST_003'&&route==='SCOUT_GREENFIELDS'))?1:0;
    if(d.kind==='boss')progress=state.defeatedBossIds.includes(d.targetId||'')?1:0;
    return {...q,progress:Math.min(d.required,progress),status:progress>=d.required?'complete':'active'};
  });
  return {...state,quests}
}
export function claimQuest(state:GameState,questId:string,nowMs=Date.now()):GameState{
  const q=state.quests.find(x=>x.questId===questId),d=QUESTS.find(x=>x.id===questId);
  if(!q||!d||q.status!=='complete'||!state.character)throw new Error('Quest not claimable');
  // Route quest rewards through the same capacity-safe pouch -> Inventory -> Bank
  // -> Overflow settlement as other gameplay rewards. Never lose a finale cape
  // when ordinary Inventory is full, and don't grant a second copy on retries.
  const routed=routeRewards(state,d.rewardItemId?[{itemId:d.rewardItemId,quantity:d.rewardItemQty??1}]:[],nowMs);
  // Story titles are permanent account unlocks, never an item or a free-text
  // profile change. The player chooses when to equip the title in Customize.
  const account={...state.account,...routed.account};
  if(d.rewardTitleId){
    const journal=account.journalState??newJournalState(longTermAccountScope(state));
    account.journalState={...journal,unlockedTitles:{...journal.unlockedTitles,[d.rewardTitleId]:journal.unlockedTitles[d.rewardTitleId]??nowMs}};
  }
  const next={...state,...routed,account,character:{...state.character,...(routed.character??{}),gold:state.character.gold+d.rewardGold},quests:state.quests.map(x=>x.questId===questId?{...x,status:'claimed' as const}:x)} as GameState;
  return applyLocalBalanceSnapshot(reconcileCombatCompanionUnlocks(refreshQuests(next),nowMs),nowMs)
}
/** Offline contract claims are deterministic; online mode can replace this with the same server-authoritative contract ID. */
export function claimSeasonalContract(state:GameState,period:SeasonalPeriod,contractId:string,nowMs=Date.now(),choiceId?:string):GameState{
  state=ensurePersonalSeasonalState(state);
  if(!state.character)throw new Error('Create a character first');
  const contract=seasonalQuestBoard(state,period,new Date(nowMs)).find(entry=>entry.id===contractId);
  if(!contract)throw new Error('This contract has expired.');
  if((state.character!.personalSeasonal?.claimIds??[]).includes(contract.id))throw new Error('This contract reward was already claimed.');
  const ledger=state.account.personalSeasonalClaimLedger??{},previousClaimants=ledger[contract.id]??[];
  const maximumClaims=Math.max(1,Math.min(5,Math.max(state.account.unlockedCharacterSlots??1,1+(state.otherCharacters?.length??0))));
  if(previousClaimants.includes(state.character!.id))throw new Error('This contract reward was already claimed.');
  if(previousClaimants.length>=maximumClaims)throw new Error('The account has reached its character claim limit for this objective.');
  const legacyEligible=hasFrozenLegacySeasonalGrant(state,contract.id,nowMs);
  if(contract.progress<contract.required&&!legacyEligible)throw new Error('Complete the contract before claiming its cache.');
  // Recompute the allowed rewards from authoritative character progression; never trust client amounts.
  const chosen=choiceId===undefined?contract.rewardOptions[0]:(contract.rewardOptions.find(reward=>reward.id===choiceId)??(legacyEligible?contract.rewardOptions[0]:undefined));
  if(!chosen)throw new Error('Invalid or unavailable Quest reward choice.');
  const xp=state.character.xp+contract.rewardXp,level=characterLevelFromXp(xp);
  const routed=chosen.rewardItemId&&chosen.rewardItemQty
    ?routeRewards(state,[{itemId:chosen.rewardItemId,quantity:chosen.rewardItemQty}],nowMs):state;
  const claimed=[...(state.character!.personalSeasonal?.claimIds??[]),contract.id].slice(-120);
  const previousChoices=state.character!.personalSeasonal?.rewardChoices??{};
  const recordedChoices=Object.fromEntries([...Object.entries(previousChoices),[contract.id,chosen.id]].filter(([id])=>claimed.includes(id)));
  // Only unexpired cadence IDs matter for anti-farming. Keep the monthly
  // receipt even after dozens of daily claims; never evict it by insertion order.
  const activeIds=new Set((['daily','weekly','monthly'] as const).flatMap(cadence=>seasonalQuestBoard(state,cadence,new Date(nowMs)).map(entry=>entry.id)));
  const updatedLedger=Object.fromEntries([...Object.entries(ledger).filter(([id])=>activeIds.has(id)),[contract.id,[...previousClaimants,state.character.id]]]);
  const withRewards={...state,...routed,character:{...state.character,...(routed.character??{}),xp,level,gold:state.character.gold+contract.rewardGold},account:{...state.account,...(routed.account??{}),personalSeasonalClaimLedger:updatedLedger,seasonalContractClaimIds:claimed,seasonalContractRewardChoices:recordedChoices}} as GameState;
  const withEssence=grantCompanionEssence(withRewards,chosen.rewardCompanionEssence??0);
  const withCharacterQuestReceipt=updatePersonalSeasonalState(grantBondstones(withEssence,chosen.rewardBondstones??0),{claimIds:claimed,rewardChoices:recordedChoices});
  // Keep per-character objective claims independent, but aggregate verified character/quest receipts account-wide.
  const withMilestone=creditMonthlyQuestMilestone(withCharacterQuestReceipt,period,`${state.character!.id}:${contract.id}`,nowMs);
  return applyLocalBalanceSnapshot(refreshQuests(withMilestone),nowMs);
}

/** Finite reservations hand off at the cycle boundary, not at the later login. */
function queuedReservationEnd(state:GameState):number|undefined{
 const activity=state.activity;
 if(!activity||(!activity.queueManaged&&!state.character?.activityQueue?.length))return undefined;
 if(activity.kind==='alchemy'&&activity.brew)return activity.lastClaimAtMs+Math.ceil(Math.max(0,activity.brew.remainingBatches-(activity.progressFraction??0))*activity.brew.cycleSeconds*1000);
 if(activity.kind==='processing'&&activity.processing)return activity.lastClaimAtMs+Math.ceil(Math.max(0,activity.processing.remainingBatches-(activity.progressFraction??0))*activity.processing.cycleSeconds*1000);
 if(activity.kind==='faith'){
  const practice=normalizeFaith(state.character?.faith).practice,reservation=activity.faithPractice,tier=FAITH_TIERS.find(row=>row.id===(practice?.tierId??reservation?.tierId));
  if(!tier)return undefined;
  const remaining=practice?.remaining??reservation?.remainingPractices??0,progress=practice?.progressMs??Math.floor((reservation?.progressFraction??0)*tier.seconds*1000);
  const xp=Math.max(state.character?.faith?.xp??0,state.skills.find(row=>row.skillId==='faith')?.xp??0),toMastery=Math.ceil(Math.max(0,totalXpAtLevel(100)-xp)/tier.xp);
  return (practice?.lastClaimAtMs??reservation?.lastClaimAtMs??activity.lastClaimAtMs)+Math.max(0,Math.min(remaining,toMastery)*tier.seconds*1000-progress);
 }
 return undefined;
}

/** Refund legacy Faith escrow only when no Faith activity owns it. Never settle elapsed Faith XP for an orphan. */
export function recoverOrphanedFaithPractice(state:GameState,nowMs:number):GameState{
 if(state.activity?.kind==='faith'||!state.character?.faith?.practice)return state;
 const cancelled=cancelFaithPractice(state);
 if(cancelled.refund<=0)return state;
 return {...cancelled.state,...routeRewards(cancelled.state,[{itemId:HOLY_WATER_ID,quantity:cancelled.refund}],nowMs)};
}

export function claimActivity(state:GameState,nowMs:number,boundaryReview?:QueueBoundaryReview,rateReview?:GatheringRateReview,soloTree?:SoloHuntTreeContextV2):{state:GameState;reward:RewardBundle}{
 // A claim may split an offline interval around meal expiry or queue handoffs.
 // Keep the rate frozen through every segment, and advance it only after the
 // outer claim has actually moved the settlement cursor.
 const source=state.activity,cursor=source?.lastClaimAtMs;
 const result=claimActivityWithQueue(state,nowMs,boundaryReview,rateReview,soloTree);
 result.state=observeSoloHuntTreeV2(result.state,nowMs,soloTree);
 const current=result.state.activity;
 // The whole previously earned interval belongs to its frozen generation,
 // including recursively split meal segments. Only the next external claim
 // may use the new generation. A newly started queued hunt already freezes
 // its own version in startCombat; never downgrade that reservation.
 if(source?.kind==='combat'&&current?.kind==='combat'&&cursor!==undefined&&current.lastClaimAtMs>cursor){
  const version=nextHuntGemRewardVersionV2(current.gemRewardVersion,cursor,current.lastClaimAtMs);
  if(version!==current.gemRewardVersion)result.state={...result.state,activity:{...current,gemRewardVersion:version}};
 }
 if(current&&gatheringActivityKind(current.kind)&&accountExplorationProgress(result.state)&&cursor!==undefined&&current.lastClaimAtMs>cursor){
  result.state={...result.state,activity:{...current,explorationGatheringLevel:nextExplorationGatheringLevel(result.state)}};
 }
 return result;
}
function claimActivityWithQueue(state:GameState,nowMs:number,boundaryReview?:QueueBoundaryReview,rateReview?:GatheringRateReview,soloTree?:SoloHuntTreeContextV2):{state:GameState;reward:RewardBundle}{
 state=recoverOrphanedFaithPractice(state,nowMs);
 const source=state.activity;
 if(!source||(!source.queueManaged&&!state.character?.activityQueue?.length))return claimActivitySegment(state,nowMs,boundaryReview,rateReview,soloTree);
 // All handoffs share the original offline allowance, even if progression increases it.
 const until=Math.max(source.lastClaimAtMs,Math.min(nowMs,source.lastClaimAtMs+offlineCapSeconds(state)*1000));
 const results:NonNullable<RewardBundle['activityResults']>=[];
 const limit=(state.character?.activityQueue?.length??0)+2;
 for(let index=0;index<limit&&state.activity;index++){
  const activity=state.activity,completion=queuedReservationEnd(state),segmentUntil=completion===undefined?until:Math.min(until,Math.max(activity.lastClaimAtMs,completion)),result=claimActivitySegment(state,segmentUntil,boundaryReview,rateReview,soloTree);
  if(completion!==undefined&&completion<=until&&result.state.activity!==activity&&!(result.state.activity?.kind===activity.kind&&result.state.activity.startedAtMs===activity.startedAtMs))result.reward.goalReached=true;
  results.push({activity,reward:result.reward,goalReached:!!result.reward.goalReached});
  state=result.state;
  const recoveredToGathering=activity.kind==='combat'&&state.activity&&state.activity.kind!=='combat';
  if(!state.activity||(!result.reward.goalReached&&!recoveredToGathering)||state.activity.lastClaimAtMs>=until)break;
 }
 const reward=combineActivityRewards(results);
 const guardDiscarded=!!state.activity?.guardCheckpointReviewV2&&nowMs>state.activity.lastClaimAtMs;
 if(guardDiscarded){
  // The legacy queue shifts its activity start on an offline cap. That would
  // invalidate a unified checkpoint. Terminate instead of repricing skipped work.
  state=stopActivity(state,state.activity!.lastClaimAtMs);
  reward.stoppedReason='Offline review allowance reached.';
 }
 if(state.activity){
  const continuing={kind:state.activity.kind,targetId:state.activity.targetId,queueGoalsCompleted:state.activity.queueGoalCompletedAtMs!==undefined&&!state.character?.activityQueue?.length&&!state.character?.activityQueueCombatRecovery};
  const cappedMs=Math.max(0,nowMs-until);
  // Discard ineligible time so another claim cannot collect a second offline allowance.
  state={...state,activity:{...state.activity,lastClaimAtMs:Math.max(state.activity.lastClaimAtMs,nowMs),startedAtMs:state.activity.startedAtMs+cappedMs}};
  reward.stoppedReason=undefined;
  reward.continuingActivity=continuing;
 }
 reward.offlineCapReached=nowMs>until&&(!!state.activity||guardDiscarded);
 reward.queuePausedReason=state.character?.activityQueuePausedReason;
 reward.pendingQueue=state.character?.activityQueue;
 return {state:settleOutOfCombatRecovery(state,nowMs),reward};
}

/** Respect meal duration even if an entire AFK window is claimed at once.
 * Each side of the expiry is settled with the correct bonuses and no duplicate rewards.
 */
function claimActivitySegment(state:GameState,nowMs:number,boundaryReview?:QueueBoundaryReview,rateReview?:GatheringRateReview,soloTree?:SoloHuntTreeContextV2):{state:GameState;reward:RewardBundle}{
 // Class drills have a timer but no ActiveActivity; treat their interval as eligible
 // without inventing a persisted activity or changing the class-drill save shape.
 const drill=state.character?.classTraining;
 const source=state.activity??(drill?{kind:'training' as const,targetId:'class_drills',startedAtMs:drill.lastClaimAtMs,lastClaimAtMs:drill.lastClaimAtMs}:null);
 const buff=state.character?.activeMealBuff;
 // Rewards intentionally report whole seconds in several activities. Meal
 // duration is fractional: using the rounded reward at the expiry boundary
 // can leave a subsecond meal and recursively settle thousands of tiny
 // intervals. Only use the exact clock when the same eligible activity is
 // confirmed to have continued through the segment without an early stop.
 const commitSettledMeal=(settled:{state:GameState;reward:RewardBundle},throughMs:number)=>{
  if(buff&&source&&!settled.reward.stoppedReason){
   const current=settled.state.activity;
   const drillCursor=source.kind==='training'?settled.state.character?.classTraining?.lastClaimAtMs:undefined;
   const sameActivity=current?.kind===source.kind&&current.targetId===source.targetId&&current.startedAtMs===source.startedAtMs;
   const cursor=source.kind==='training'?drillCursor:current&&sameActivity?current.lastClaimAtMs:undefined;
   const qualified=Math.min(settled.reward.elapsedSeconds,settled.reward.qualifyingActivitySeconds??settled.reward.elapsedSeconds);
   if(cursor!==undefined&&Number.isFinite(cursor)&&cursor>=throughMs&&
      (gatheringActivityKind(source.kind)||source.kind==='exploration'||source.kind==='combat'||source.kind==='training')){
    const exact=Math.max(0,Math.min(offlineCapSeconds(state),(throughMs-source.lastClaimAtMs)/1000));
    // Preserve genuinely shorter qualifying intervals. The tolerance only
    // covers the sub-microsecond precision of epoch-millisecond arithmetic.
    if(exact>=qualified-1e-6&&exact-qualified<1+1e-6){
     const seconds=Math.abs(exact-buff.remainingSeconds)<=1e-6?buff.remainingSeconds:exact;
     return commitMealActivityTime(settled.state,source,{...settled.reward,elapsedSeconds:seconds,qualifyingActivitySeconds:seconds});
    }
   }
  }
  return commitMealActivityTime(settled.state,source,settled.reward);
 };
 if(source&&buff&&buff.remainingSeconds>0&&Number.isFinite(buff.remainingSeconds)&&nowMs>source.lastClaimAtMs){
  const cappedEnd=Math.min(nowMs,source.lastClaimAtMs+offlineCapSeconds(state)*1000);
  const cut=source.lastClaimAtMs+buff.remainingSeconds*1000;
  if(cut>source.lastClaimAtMs&&cut<cappedEnd){
   const first=claimActivitySegmentRaw(state,cut,boundaryReview,rateReview,soloTree);
   const mealElapsed=commitSettledMeal(first,cut);
   const elapsedState=mealElapsed.character?{...mealElapsed,character:{...mealElapsed.character,activeDungeonCandy:tickDungeonCandy(mealElapsed.character.activeDungeonCandy,cut)}}:mealElapsed;
   const updated=retimeReservedMealCraft(elapsedState,state.character);
   if(!updated.activity&&!updated.character?.classTraining)return {state:updated,reward:first.reward};
   const nextDrill=updated.character?.classTraining;
   const nextSource=updated.activity??(nextDrill?{kind:'training' as const,targetId:'class_drills',startedAtMs:nextDrill.lastClaimAtMs,lastClaimAtMs:nextDrill.lastClaimAtMs}:source);
   const second=claimActivitySegment(updated,cappedEnd,boundaryReview,rateReview,soloTree);
   const combined=combineActivityRewards([
    {activity:source,reward:first.reward,goalReached:!!first.reward.goalReached},
    {activity:nextSource,reward:second.reward,goalReached:!!second.reward.goalReached},
   ]);
   // A capped AFK interval cannot be reclaimed simply by repeating the claim.
   const hasCappedRemainder=nowMs>cappedEnd&&!!second.state.activity;
   const final=hasCappedRemainder?(second.state.activity?.guardCheckpointReviewV2?settleOutOfCombatRecovery(stopActivity(second.state,cappedEnd),nowMs):{...second.state,activity:{...second.state.activity!,lastClaimAtMs:nowMs}}):second.state;
   return {state:final,reward:{...combined,offlineCapReached:hasCappedRemainder||combined.offlineCapReached}};
  }
 }
 const result=claimActivitySegmentRaw(state,nowMs,boundaryReview,rateReview,soloTree);
 const mealTicked=commitSettledMeal(result,nowMs);
 const candyTicked=mealTicked.character?{...mealTicked,character:{...mealTicked.character,activeDungeonCandy:tickDungeonCandy(mealTicked.character.activeDungeonCandy,nowMs)}}:mealTicked;
 return {state:candyTicked,reward:result.reward};
}
function claimActivitySegmentRaw(state:GameState,nowMs:number,boundaryReview?:QueueBoundaryReview,rateReview?:GatheringRateReview,soloTree?:SoloHuntTreeContextV2,reviewClock?:{settledAtMs:number}){
  if(reviewClock)reviewClock.settledAtMs=nowMs;

  state=reconcileWeeklyOrderRollover(state,nowMs).state;
  if(state.activity?.guardCheckpointReviewV2)return settleGuardHuntCandidateV2(state,nowMs,boundaryReview,soloTree);
  if(state.character?.classTraining||!state.activity||['faith','alchemy','processing'].includes(state.activity.kind))state=settleOutOfCombatRecovery(state,nowMs);
  if(state.character?.classTraining){const r=settleClassDrills(state,nowMs,offlineCapSeconds(state)),next=reconcileCombatCompanionUnlocks(r.state,nowMs);return {state:next,reward:withCompanionUnlocks(r.reward,state,next)};}
  if(state.activity?.kind==='faith'){
    const source=state.activity;
    const settled=settleFaithPractice(state,nowMs,offlineCapSeconds(state),faithSeasonalXpFactor(state)),supplyXpBase=eventCandyWindow(state,'skill')?settleFaithPractice(state,nowMs,offlineCapSeconds(state),faithSeasonalXpFactor(state,false)).reward.xp:settled.reward.xp,boost=previewDailySupplyTimedReward(state,{...settled.reward,supplyXpBase},'skill'),reward=boost.reward;
    const routed=settled.refund?routeRewards(state,[{itemId:HOLY_WATER_ID,quantity:settled.refund}],nowMs):{inventory:state.inventory,bank:state.bank,overflow:state.overflow};
    const faith=normalizeFaith(settled.state.character!.faith);
    const faithXp=Math.min(totalXpAtLevel(100),Math.max(
      settled.state.character!.faith?.xp??0,
      (state.skills.find(x=>x.skillId==='faith')?.xp??0)+(reward.faithXp??0),
    ));
    const skills=state.skills.map(x=>x.skillId==='faith'?{...x,xp:faithXp,level:levelFromXp(faithXp)}:x);
    const nextAccount=settled.state.account?.faithProgress?{...settled.state.account,faithProgress:{...settled.state.account.faithProgress,earnedXp:faithXp}}:settled.state.account;
    const nextBase={...settled.state,...routed,account:nextAccount,skills,character:{...settled.state.character!,faith:{...faith,xp:faithXp}},activity:faith.practice?settled.state.activity:null} as GameState;
    const next=commitDailySupplyTimedBoost(nextBase,boost),reconciled=reconcileCombatCompanionUnlocks(next,nowMs);
    // Only actually completed and settled Faith practices advance repeatable contracts.
    const credited=recordSeasonalActivity(reconciled,'faith',reward.faithActions??0,nowMs);
    const queuedState=!faith.practice&&(source.queueManaged||state.character?.activityQueue?.length)?startFinishedQueuedActivity(credited,nowMs,boundaryReview,source.kind,soloTree):credited;
    return {state:queuedState,reward:withCompanionUnlocks(reward,state,queuedState)};
  }
  if(state.activity?.kind==='alchemy'){
    const source=state.activity;
    if(nowMs<=state.activity.lastClaimAtMs)return {state,reward:previewActivityReward(state,state.activity.lastClaimAtMs)};
    const baseReward=alchemyTimedPreview(state,nowMs),boost=previewDailySupplyTimedReward(state,baseReward,'crafting'),reward=boost.reward,brew=state.activity.brew!;
    const routed=routeRewards(state,reward.items,nowMs);
    const skills=state.skills.map(x=>x.skillId==='alchemy'?{...x,xp:Math.min(totalXpAtLevel(100),x.xp+(reward.xp??0)),level:levelFromXp(Math.min(totalXpAtLevel(100),x.xp+(reward.xp??0)))}:x);
    const nextBase={...state,...routed,skills,rewardRemainders:reward.nextRewardRemainders,activity:reward.nextBrewRemaining?{...state.activity,lastClaimAtMs:nowMs,progressFraction:reward.nextProgressFraction,brew:{...brew,remainingBatches:reward.nextBrewRemaining}}:null} as GameState;
    const actions=reward.craftingActions??0,next=commitDailySupplyTimedBoost(nextBase,boost);
    const progressed=actions>0?applyTrustedLongTermProgression(next,[{kind:'crafting',contentId:brew.recipeId,units:actions,skillId:'alchemy',startedAtMs:state.activity.lastClaimAtMs}],reward,nowMs,{accountId:longTermAccountScope(state),eventId:`alchemy:${state.character?.id??'unknown'}:${brew.recipeId}:${state.activity.lastClaimAtMs}:${nowMs}`}).state:next;
    const eventApplied=applyEventDiscoveries(applyEventDrops(progressed,reward.eventDrops??[]),reward.eventDiscoveries??[]);
    const queuedState=!reward.nextBrewRemaining&&(source.queueManaged||state.character?.activityQueue?.length)?startFinishedQueuedActivity(eventApplied,nowMs,boundaryReview,source.kind,soloTree):eventApplied;
    return {state:queuedState,reward};
  }
  if(state.activity?.kind==='processing'){
    const source=state.activity;
    if(nowMs<=state.activity.lastClaimAtMs)return {state,reward:previewActivityReward(state,state.activity.lastClaimAtMs)};
    const {window,raw}=processingTimedPreview(state,nowMs),boost=previewDailySupplyTimedReward(state,raw,'crafting'),reward=window.expired?{...boost.reward,stoppedReason:window.weeklyExpired?'Winter Hearth weekly crafting reset or cap reached. Unfinished reservations are refunded.':'Winter Hearth crafting ended. Unfinished reservations are refunded.'}:boost.reward,processing=state.activity.processing!;
    const unfinished=reward.nextProcessingRemaining??0,refund=window.expired&&unfinished>0?processingRefund({...processing,remainingBatches:unfinished}):null;
    const routed=routeRewards(state,[...reward.items,...(refund?.items??[])],nowMs),nextXp=(state.skills.find(x=>x.skillId===processing.skillId)?.xp??0)+(reward.xp??0);
    const skills=state.skills.map(x=>x.skillId===processing.skillId?{...x,xp:Math.min(totalXpAtLevel(100),nextXp),level:levelFromXp(Math.min(totalXpAtLevel(100),nextXp))}:x);
    const nextBase={...state,...routed,skills,...(refund&&state.character?{character:{...state.character,gold:state.character.gold+refund.gold}}:{}),rewardRemainders:reward.nextRewardRemainders,activity:!window.expired&&reward.nextProcessingRemaining?{...state.activity,lastClaimAtMs:nowMs,progressFraction:reward.nextProgressFraction,processing:{...processing,remainingBatches:reward.nextProcessingRemaining}}:null} as GameState;
    const actions=reward.craftingActions??0,withCraftLedger=isWinterHearthLightRecipe(processing.recipeId)?recordWinterHearthCompletedBatches(nextBase,source.startedAtMs,actions):nextBase,next=commitDailySupplyTimedBoost(withCraftLedger,boost);
    let progressed=actions>0?applyTrustedLongTermProgression(next,[{kind:'crafting',contentId:processing.recipeId,units:actions,skillId:processing.skillId,startedAtMs:state.activity.lastClaimAtMs}],reward,nowMs,{accountId:longTermAccountScope(state),eventId:`processing:${state.character?.id??'unknown'}:${processing.recipeId}:${state.activity.lastClaimAtMs}:${nowMs}`}).state:next;
    progressed=applyEventDiscoveries(applyEventDrops(progressed,reward.eventDrops??[]),reward.eventDiscoveries??[]);
    progressed=refreshQuests(progressed);
    const finalState=reconcileCombatCompanionUnlocks(progressed,nowMs);
    const queuedState=(!reward.nextProcessingRemaining||window.expired)&&(source.queueManaged||state.character?.activityQueue?.length)?startFinishedQueuedActivity(finalState,nowMs,boundaryReview,source.kind,soloTree):finalState;
    return {state:queuedState,reward:withCompanionUnlocks(reward,state,queuedState)};
  }
  if(!state.character||!state.activity){const recovered=settleOutOfCombatRecovery(state,nowMs);return {state:recovered,reward:previewActivityReward(state,nowMs)};}
  const idleWindow=idleRuleSettlementWindow(state,nowMs,rateReview),settledAtMs=idleWindow.settleAtMs,idleStopReason=idleWindow.shouldStop?idleWindow.reason:undefined,supply=idleWindow.supply,boosted=supply.reward;
  if(reviewClock)reviewClock.settledAtMs=settledAtMs;
  const reward:RewardBundle=idleWindow.shouldStop&&!boosted.stoppedReason?{...boosted,stoppedReason:idleStopReason,goalReached:!idleWindow.safety}:boosted;
  if(state.activity.kind!=='combat'){
    const recovering=settleOutOfCombatRecovery(state,settledAtMs);
    const skills=state.skills.map(x=>x.skillId===state.activity!.kind?{...x,xp:x.xp+reward.xp,level:levelFromXp(x.xp+reward.xp)}:x);
    const routed=routeRewards(recovering,reward.items,settledAtMs);
    const exploredRouteIds=state.activity.kind==='exploration'&&reward.kills>0?[...new Set([...(state.exploredRouteIds??[]),state.activity.targetId])]:(state.exploredRouteIds??[]);
    const nextBase={...recovering,skills,...routed,rewardRemainders:reward.nextRewardRemainders??state.rewardRemainders,unlockedMonsterIds:[...new Set([...state.unlockedMonsterIds,...(reward.explorationDiscoveries??[])])],exploredRouteIds,activity:idleWindow.shouldStop?null:{...state.activity,lastClaimAtMs:settledAtMs,progressFraction:reward.nextProgressFraction}} as GameState;
    const next=commitDailySupplyTimedBoost(nextBase,supply);
    const progression=applyTrustedLongTermProgression(next,[{kind:'gathering',contentId:state.activity.targetId,units:reward.kills,startedAtMs:state.activity.lastClaimAtMs}],reward,settledAtMs,{accountId:longTermAccountScope(state),eventId:`activity:${state.character.id}:${state.activity.targetId}:${state.activity.lastClaimAtMs}:${settledAtMs}`}).state;
    const gatherActions=['mining','woodcutting','fishing','herbalism'].includes(state.activity.kind)?Math.max(0,Math.floor(reward.kills)):0;
    const eventApplied=refreshQuests(applyEventDiscoveries(applyEventDrops(progression,reward.eventDrops??[]),reward.eventDiscoveries??[]),undefined,0,gatherActions);
    const petSourceType=state.activity.kind==='exploration'?'exploration':'gathering';
    const petResult=applyCorePetActivityDrops(eventApplied,petSourceType,state.activity.targetId,reward.kills,`${state.character.id}:${state.activity.lastClaimAtMs}:${settledAtMs}`,undefined,(()=>{const candy=eventCandyWindow(state,'pet');return candy?{startsAtMs:candy.startsAtMs,endsAtMs:candy.endsAtMs,settlementStartsAtMs:state.activity.lastClaimAtMs,settlementEndsAtMs:settledAtMs}:undefined;})());
    const petReward:RewardBundle=petResult.drops.length?{...reward,petDrops:[...(reward.petDrops??[]),...petResult.drops]}:reward;
    const finalState=recordCompanionActivity(petResult.state,'gathering',state.activity.targetId,reward.kills,settledAtMs);
    const queuedState=idleWindow.shouldStop&&!idleWindow.safety?autoAdvanceActivityQueue(finalState,settledAtMs,state.activity,reward,boundaryReview,soloTree):idleWindow.shouldStop?pauseActivityQueue(finalState,reward.stoppedReason??idleStopReason??'Safety stop reached.'):finalState;
    const recovered=queuedState.activity?.kind==='combat'?queuedState:settleOutOfCombatRecovery(queuedState,nowMs);
    return {state:recovered,reward:withCompanionUnlocks(petReward,state,recovered)};
  }
  return applyCombatSettlementV2(state,nowMs,settledAtMs,idleWindow,supply,reward,idleStopReason,boundaryReview,soloTree);
}

/** Both live settlement and the isolated review use this exact reward
 * application. The review always terminates its activity so its result
 * cannot accidentally resume through the legacy combat engine. */
function applyCombatSettlementV2(state:GameState,nowMs:number,settledAtMs:number,idleWindow:{shouldStop:boolean;safety:boolean;combatRecovery:boolean},supply:ReturnType<typeof previewDailySupplyTimedReward>,reward:RewardBundle,idleStopReason?:string,boundaryReview?:QueueBoundaryReview,soloTree?:SoloHuntTreeContextV2,reviewTerminal=false){
  if(!state.character||state.activity?.kind!=='combat')throw Error('invalid_combat_settlement_scope');
  const xp=state.character.xp+reward.xp,level=characterLevelFromXp(xp);
  const activeRegion=currentRegionId(state);
  const unlocked=MONSTERS.filter(m=>!m.boss&&m.unlockLevel<=level&&zoneIdForTarget(m.id)===activeRegion).map(m=>m.id);
  let baseInventory=state.inventory.stacks;
  for(const row of reward.foodConsumedById??[])baseInventory=consume(baseInventory,row.itemId,row.quantity);
  const nextFood=advanceAutoEatFoodSelection(state.character,baseInventory);
  const routed=routeRewards({...state,inventory:{...state.inventory,stacks:baseInventory}} as GameState,reward.items,settledAtMs);
  const shouldStop=reviewTerminal||!!reward.stoppedReason||idleWindow.shouldStop;
  const combatStoppedAtMs=reward.stoppedReason?Math.min(settledAtMs,state.activity.lastClaimAtMs+Math.max(0,reward.qualifyingActivitySeconds??reward.elapsedSeconds)*1000):settledAtMs;
  const trained={...state.character,classSkills:characterClassSkills(state.character).map(skill=>{const xp=skill.xp+(reward.classSkillXp?.find(row=>row.skillId===skill.skillId)?.xp??0);return {...skill,xp,level:classCombatSkillLevelFromXp(xp)};}),classSkillRemainders:reward.nextCombatClassSkillRemainders??state.character.classSkillRemainders};
  const skills=state.skills.map(skill=>{
    if(skill.skillId!=='exploration'||!(reward.explorationXp??0))return skill;
    const nextXp=Math.min(totalXpAtLevel(100),skill.xp+(reward.explorationXp??0));
    return {...skill,xp:nextXp,level:levelFromXp(nextXp)};
  });
  const nextBase={...state,skills,...routed,rewardRemainders:reward.nextRewardRemainders??state.rewardRemainders,outOfCombatSinceMs:shouldStop?combatStoppedAtMs:undefined,outOfCombatRegenRemainder:undefined,character:{...state.character,...(routed.character??{}),...nextFood,xp,level,gold:state.character.gold+reward.gold,currentHp:reward.endHp??state.character.currentHp},activity:shouldStop?null:{...state.activity,lastClaimAtMs:settledAtMs,progressFraction:reward.nextProgressFraction,combatEnemyHp:reward.nextCombatEnemyHp,nativeSustenanceCheckpointV2:reward.nextNativeSustenanceCheckpointV2,nativeSoloSupportCheckpointV2:reward.nextNativeSoloSupportCheckpointV2,...(reward.nextNativeSoloDefenseCheckpointV2?{nativeSoloDefenseCheckpointV2:reward.nextNativeSoloDefenseCheckpointV2}:{}),...(reward.nextSoloHuntRetaliationV2!==undefined?{soloHuntRetaliationV2:reward.nextSoloHuntRetaliationV2}:{}),...(reward.nextCompactSupportCooldownsV2?{compactSupportCooldownsV2:reward.nextCompactSupportCooldownsV2}:{}),...(reward.nextCompactTimedSupportV2?{compactTimedSupportV2:reward.nextCompactTimedSupportV2}:{}),sessionKills:(state.activity.sessionKills??0)+reward.kills,sessionChampions:(state.activity.sessionChampions??0)+(reward.championEncounters?.count??0)},unlockedMonsterIds:[...new Set([...state.unlockedMonsterIds,...unlocked])]} as GameState;
  let next=commitDailySupplyTimedBoost(nextBase,supply);
  next.character={...next.character!,classSkills:trained.classSkills,classSkillRemainders:trained.classSkillRemainders};
  if(reward.kills>0)next=applyPendingSoloHuntTreeV2(next);
  next.account={...next.account,masteryMaterialRemainders:reward.masteryMaterialRemainders};
  if(next.character?.preparation&&(reward.preparationEncounters??reward.kills)>0){let prep=next.character.preparation;for(let i=0;i<(reward.preparationEncounters??reward.kills);i++)prep=spendPreparationEncounter(prep,prep?.itemId) as typeof prep;next.character={...next.character,preparation:prep};}
  if(next.activity&&reward.kills>0)next.activity.classFocus='balanced';
  let progressed=recordMonsterMastery(refreshQuests(applyEventDiscoveries(applyEventDrops(next,reward.eventDrops??[]),reward.eventDiscoveries??[]),state.activity.targetId,reward.kills),state.activity.targetId,reward.kills);
  progressed=applyTrustedLongTermProgression(progressed,[{kind:'combat',contentId:state.activity.targetId,units:reward.kills,startedAtMs:state.activity.lastClaimAtMs}],reward,settledAtMs,{accountId:longTermAccountScope(state),eventId:`combat:${state.character.id}:${state.activity.targetId}:${state.activity.lastClaimAtMs}:${settledAtMs}`}).state;
  const petResult=applyCorePetCombatDrops(progressed,state.activity.targetId,reward.kills,`${state.character.id}:${state.activity.lastClaimAtMs}:${settledAtMs}`,undefined,(()=>{const candy=eventCandyWindow(state,'pet');return candy?{startsAtMs:candy.startsAtMs,endsAtMs:candy.endsAtMs,settlementStartsAtMs:state.activity.lastClaimAtMs,settlementEndsAtMs:settledAtMs}:undefined;})());
  progressed=petResult.state;
  const petReward:RewardBundle=petResult.drops.length?{...reward,petDrops:petResult.drops}:reward;
  let finalState=recordCompanionActivity(progressed,'combat',state.activity.targetId,reward.kills,settledAtMs);
  // Progression, mastery or expired preparation can change the final stat cap.
  // Keep the settled HP within the new cap before a queued hunt can start.
  if(finalState.character){
    const currentHp=Math.max(1,Math.min(finalState.character.currentHp,soloHuntEffectiveStats(finalState).hp));
    if(currentHp!==finalState.character.currentHp)finalState={...finalState,character:{...finalState.character,currentHp}};
  }
  const plannedQueueAdvance=idleWindow.shouldStop&&!idleWindow.safety&&!reward.stoppedReason?.includes('injured')&&!reward.stoppedReason?.includes('Out of food');
  const queuedState=reviewTerminal?finalState:plannedQueueAdvance?autoAdvanceActivityQueue(finalState,settledAtMs,state.activity,reward,boundaryReview,soloTree):shouldStop?(idleWindow.combatRecovery?recoverCombatQueue(finalState,combatStoppedAtMs,reward.stoppedReason??idleStopReason??'Combat recovery required.',boundaryReview,soloTree):pauseActivityQueue(finalState,reward.stoppedReason??idleStopReason??'Safety stop reached.')):finalState;
  // A combat stop can occur well before the player returns. Apply the recovery
  // window from that exact stop time now, rather than requiring a second claim
  // or a new foreground action before offline healing becomes visible.
  const recovered=queuedState.activity?queuedState:settleOutOfCombatRecovery(queuedState,nowMs);
  return {state:recovered,reward:withCompanionUnlocks(petReward,state,recovered)}
}

/** Offline fixture review only: calculate the authoritative reward internally
 * and exercise inventory, character, mastery, class skill and companion
 * progression on an in-memory copy. No external receipt, reward, persistence,
 * queue advancement or production activation is accepted. */
/** Terminal disposable candidate for Party Event signatures. Exercise the SAME reward
 * calculation/application as ordinary combat, including actual HP, food,
 * drops, mastery and companion progression. This is not a live claim API.
 * Stop the activity in both lanes: no unsupported partial set cursor can
 * escape into the normal hunt engine. No queued/goal/rule transitions.
 */
export type PartyHuntSettlementSet23=HuntOffensiveSet23|'PE_RUNEBOUND_VIGIL';
export function settlePartyHuntReview23(state:GameState,nowMs:number,setId:PartyHuntSettlementSet23,horizonMs=nowMs-(state.activity?.lastClaimAtMs??nowMs)){
 if(setId!=='PE_RUNEBOUND_VIGIL'&&setId!=='PE_WAYFARERS_PACT'&&setId!=='PE_MOONFANG_PURSUIT'&&setId!=='PE_ECHOHEART_VESTMENT')
  throw Error('party_hunt_invalid_signature_set');
 const a=state.activity,c=state.character;
 if(!c||a?.kind!=='combat'||a.guardCheckpointReviewV2||!a.soloHuntTreeV2?.compactSkills||
  a.queueManaged||a.queueGoal||a.huntGoal||c.activeIdleRuleIdV40||c.activityQueue?.length||c.classTraining||
  (a.progressFraction??0)!==0||a.startedAtMs!==a.lastClaimAtMs||(a.sessionKills??0)!==0||
  !Number.isSafeInteger(a.lastClaimAtMs)||!Number.isSafeInteger(nowMs)||
  !Number.isSafeInteger(horizonMs)||nowMs-a.lastClaimAtMs<1000||nowMs-a.lastClaimAtMs>horizonMs||horizonMs>300000||
  horizonMs>offlineCapSeconds(state)*1000)throw Error('party_runebound_invalid_terminal_review');
 const m=MONSTERS.find(x=>x.id===a.targetId);
 if(!m||m.boss||(a.combatEnemyHp!==undefined&&a.combatEnemyHp!==m.hp))throw Error('party_runebound_invalid_monster');
 const elapsed=(nowMs-a.lastClaimAtMs)/1000;
 const run=(withSet:boolean)=>{
  const copy=JSON.parse(JSON.stringify(state)) as GameState;
  const barrier=withSet&&setId==='PE_RUNEBOUND_VIGIL'?freshHuntRuneboundCheckpoint23(a.lastClaimAtMs):undefined;
  const offensive=withSet&&setId!=='PE_RUNEBOUND_VIGIL'?setId:undefined;
  const sim=simulateCombat(copy,m.id,elapsed,nowMs,barrier,horizonMs/1000,offensive);
  const raw=combatRewardFromSimulationV2(copy,m,sim,Math.floor(elapsed));
  const supply=previewDailySupplyTimedReward(copy,raw,'combat');
  const settled=applyCombatSettlementV2(copy,nowMs,nowMs,{shouldStop:false,safety:false,combatRecovery:false},supply,supply.reward,undefined,undefined,undefined,true);
  if(settled.state.activity!==null)throw Error('party_runebound_nonterminal_result');
  return {...settled,barrier:sim.runeboundReview??null,offensive:sim.offensiveSettlementReview??null};
 };
 return {baseline:run(false),projected:run(true),reviewOnly:true as const};
}
export function settleRuneboundHuntReview23(state:GameState,nowMs:number){
 return settlePartyHuntReview23(state,nowMs,'PE_RUNEBOUND_VIGIL');
}

/** Nonpaying, server-internal incremental fixed-speed review.
 * No cursor is accepted by normal gameplay, and reward projection is cumulative
 * from the original frozen source (NOT a delta to add to earlier projections).
 * Candy and preparation are frozen at the original source; no queue. An unfinished encounter is
 * regenerated from its original plan inputs, never replayed from its start. */
type PartyHuntResumeBase23={startedAtMs:number;sessionKills:number;sessionChampions:number};
export type PartyHuntBoundaryCursor23={
 version:'party-hunt-boundary-23-review';characterId:string;monsterId:string;
 startMs:number;endMs:number;throughMs:number;setId:PartyHuntSettlementSet23|null;
 hp:number;completed:Array<{atMs:number;candy:boolean;champion:boolean}>;
 foodSpent:ItemStack[];stoppedReason:string;preparationEncounters:number;
 enemyHp:number;partial?:PartyHuntPartial23;retaliationHistory?:TreeRetaliationEntryV2[];
 supportReady?:CompactSupportCooldownsV2;timedSupport?:CompactTimedSupportStateV2;
 offensive?:HuntOffensiveCheckpoint23;barrier?:HuntRuneboundCheckpoint23;
 /** Private exact-encounter rebase, never a mobile-supplied activity field. */
 resumeBase?:PartyHuntResumeBase23;
};
function partyBoundarySource23(source:GameState,endMs:number,resume?:PartyHuntResumeBase23){
 const a=source.activity,c=source.character;
 if(!c||a?.kind!=='combat'||a.guardCheckpointReviewV2||!a.soloHuntTreeV2?.compactSkills||
  a.queueManaged||a.queueGoal||a.huntGoal||c.activeIdleRuleIdV40||c.activityQueue?.length||c.classTraining||
  (c.preparation&&(!Number.isSafeInteger(c.preparation.remainingEncounters)||c.preparation.remainingEncounters<1))||
  (a.progressFraction??0)!==0||
  (resume?(!Number.isSafeInteger(resume.startedAtMs)||resume.startedAtMs<0||resume.startedAtMs>=a.lastClaimAtMs||
   resume.startedAtMs!==a.startedAtMs||!Number.isSafeInteger(resume.sessionKills)||resume.sessionKills<1||resume.sessionKills!==(a.sessionKills??0)||
   !Number.isSafeInteger(resume.sessionKills+partyIncrementalKillBudget23(endMs-a.lastClaimAtMs))||
   !Number.isSafeInteger(resume.sessionChampions)||resume.sessionChampions<0||resume.sessionChampions>resume.sessionKills||resume.sessionChampions!==(a.sessionChampions??0)):
   a.startedAtMs!==a.lastClaimAtMs||(a.sessionKills??0)!==0||(a.sessionChampions??0)!==0)||
  !Number.isSafeInteger(a.lastClaimAtMs)||a.lastClaimAtMs<0||!Number.isSafeInteger(endMs)||
  endMs-a.lastClaimAtMs<1000||endMs-a.lastClaimAtMs>PARTY_INCREMENTAL_MAX_MS23||endMs>a.lastClaimAtMs+offlineCapSeconds(source)*1000)
  throw Error('party_boundary_invalid_source');
 const m=MONSTERS.find(x=>x.id===a.targetId);
 if(!m||m.boss||!usesDamageDrivenHunts(m.zone)||(a.combatEnemyHp!==undefined&&a.combatEnemyHp!==m.hp))
  throw Error('party_boundary_unsupported_hunt');
 return {a,c,m};
}
export function beginPartyHuntBoundaryReview23(source:GameState,endMs:number,setId:PartyHuntSettlementSet23|null):PartyHuntBoundaryCursor23{
 return beginPartyHuntBoundaryCursor23(source,endMs,setId);
}
function beginPartyHuntBoundaryCursor23(source:GameState,endMs:number,setId:PartyHuntSettlementSet23|null,resume?:PartyHuntResumeBase23):PartyHuntBoundaryCursor23{
 const {a,c,m}=partyBoundarySource23(source,endMs,resume),startMs=a.lastClaimAtMs;
 if(setId!==null&&setId!=='PE_RUNEBOUND_VIGIL'&&setId!=='PE_WAYFARERS_PACT'&&setId!=='PE_MOONFANG_PURSUIT'&&setId!=='PE_ECHOHEART_VESTMENT')
  throw Error('party_boundary_invalid_set');
 const maxHp=soloHuntEffectiveStats(source).hp,hp=Math.max(1,Math.min(c.currentHp??maxHp,maxHp));
 return {version:'party-hunt-boundary-23-review',characterId:c.id,monsterId:m.id,startMs,endMs,throughMs:startMs,setId,
  hp,completed:[],foodSpent:[],preparationEncounters:0,enemyHp:m.hp,stoppedReason:hp<=1?'Too injured':'',
  ...(resume?{resumeBase:{...resume}}:{}),
  ...(a.compactSupportCooldownsV2?{supportReady:JSON.parse(JSON.stringify(a.compactSupportCooldownsV2))}:{}),
  ...(a.compactTimedSupportV2?{timedSupport:JSON.parse(JSON.stringify(a.compactTimedSupportV2))}:{}),
  ...(a.soloHuntRetaliationV2?{retaliationHistory:a.soloHuntRetaliationV2.map(row=>({...row}))}:{}),
  ...(setId==='PE_RUNEBOUND_VIGIL'?{barrier:freshHuntRuneboundCheckpoint23(startMs)}:
    setId?{offensive:freshHuntOffensiveCheckpoint23(setId,startMs)}:{})};
}
function partyBoundaryProgress23(source:GameState,cursor:PartyHuntBoundaryCursor23){
 if(!cursor.partial||cursor.stoppedReason)return 0;
 const candy=eventCandyWindow(source,'combat'),speedFactor=1+.1/dailySupplySpeedMultiplier(source,'combat_speed',(cursor.endMs-cursor.startMs)/1000);
 const clock=guardReviewClockV2(cursor.partial.startMs,candy?{...candy,speedFactor}:undefined);
 return Math.max(0,Math.min(.999999999,clock.workAt(cursor.throughMs)/cursor.partial.cycleMs));
}
export function advancePartyHuntBoundaryReview23(source:GameState,previous:PartyHuntBoundaryCursor23,targetMs:number){
 const {a,c,m}=partyBoundarySource23(source,previous.endMs,previous.resumeBase);
 if(previous.version!=='party-hunt-boundary-23-review'||previous.characterId!==c.id||previous.monsterId!==m.id||
  previous.startMs!==a.lastClaimAtMs||!Number.isSafeInteger(previous.throughMs)||
  previous.throughMs<previous.startMs||previous.throughMs>previous.endMs||!Number.isSafeInteger(targetMs)||
  targetMs<previous.throughMs||targetMs>previous.endMs||previous.completed.length>partyIncrementalKillBudget23(previous.endMs-previous.startMs)||
  !Number.isFinite(previous.hp)||previous.hp<1||!Number.isFinite(previous.enemyHp)||previous.enemyHp<0||previous.enemyHp>m.hp||
  (!previous.partial&&!previous.stoppedReason&&previous.enemyHp!==m.hp))
  throw Error('party_boundary_scope');
 if(previous.stoppedReason||targetMs===previous.throughMs)return {cursor:previous,advanced:false,reviewOnly:true as const};
 if(previous.completed.some((row,i)=>!Number.isSafeInteger(row.atMs)||row.atMs<=previous.startMs||
  row.atMs>previous.throughMs||typeof row.candy!=='boolean'||typeof row.champion!=='boolean'||(i>0&&row.atMs<=previous.completed[i-1].atMs))||
  !Number.isSafeInteger(previous.preparationEncounters)||previous.preparationEncounters!==Math.min(c.preparation?.remainingEncounters??0,previous.completed.length)||
  (previous.completed[previous.completed.length-1]?.atMs??previous.startMs)!==(previous.partial?.startMs??previous.throughMs)||
  (previous.partial&&(!Number.isSafeInteger(previous.partial.startMs)||!Number.isSafeInteger(previous.partial.cycleMs)||
   previous.partial.cycleMs<=0||!Number.isSafeInteger(previous.partial.wallCycleMs)||previous.partial.wallCycleMs<=0||
   previous.partial.startMs>=previous.throughMs||previous.throughMs>=previous.partial.startMs+previous.partial.wallCycleMs||
   previous.partial.prepared!==((c.preparation?.remainingEncounters??0)>previous.preparationEncounters)||
   !Number.isSafeInteger(previous.partial.executedCasts)||previous.partial.executedCasts<(previous.offensive?.castCount??0)||
   (!previous.offensive&&previous.partial.executedCasts!==0)))||
  (previous.setId==='PE_RUNEBOUND_VIGIL'?(!previous.barrier||!!previous.offensive||previous.barrier.atMs!==previous.throughMs):
   previous.setId===null?(!!previous.barrier||!!previous.offensive):
    (!previous.offensive||!!previous.barrier||previous.offensive.setId!==previous.setId||previous.offensive.throughMs!==(previous.partial?.startMs??previous.throughMs))))
  throw Error('party_boundary_invalid_prefix');
 let stacks=source.inventory.stacks.map(row=>({...row}));const seen=new Set<string>();
 for(const row of previous.foodSpent){
  if(seen.has(row.itemId)||!autoEatFoodOrder(c).includes(row.itemId)||!Number.isSafeInteger(row.quantity)||
   row.quantity<=0||row.quantity>stackQty(stacks,row.itemId))throw Error('party_boundary_invalid_food');
  seen.add(row.itemId);stacks=consume(stacks,row.itemId,row.quantity);
 }
 let preparation=c.preparation;
 for(let i=0;i<previous.preparationEncounters&&preparation;i++)preparation=spendPreparationEncounter(preparation,preparation.itemId);
 const working:GameState={...source,inventory:{...source.inventory,stacks},
  character:{...c,currentHp:previous.hp,preparation},
  activity:{...a,lastClaimAtMs:previous.throughMs,progressFraction:partyBoundaryProgress23(source,previous),combatEnemyHp:previous.enemyHp,
   sessionKills:(previous.resumeBase?.sessionKills??0)+previous.completed.length,
   sessionChampions:(previous.resumeBase?.sessionChampions??0)+previous.completed.filter(x=>x.champion).length,
   soloHuntRetaliationV2:previous.retaliationHistory,compactSupportCooldownsV2:previous.supportReady,
   compactTimedSupportV2:previous.timedSupport}};
 const channel:PartyHuntBoundaryChannel23={source,priorOffensive:previous.offensive,partial:previous.partial,throughMs:previous.throughMs,nextOffensive:previous.offensive,nextPartial:previous.partial};
 const sim=simulateCombat(working,m.id,(targetMs-previous.throughMs)/1000,targetMs,previous.barrier,
  (previous.endMs-previous.startMs)/1000,previous.offensive?.setId,channel);
 if(channel.throughMs===previous.throughMs&&!sim.stoppedReason)return {cursor:previous,advanced:false,reviewOnly:true as const};
 const food=new Map(previous.foodSpent.map(row=>[row.itemId,row.quantity]));
 for(const row of sim.foodConsumedById)food.set(row.itemId,(food.get(row.itemId)??0)+row.quantity);
 const completed=[...previous.completed,...sim.completed.map(row=>({...row,atMs:Math.round(row.atMs)}))];
 if(completed.length>partyIncrementalKillBudget23(previous.endMs-previous.startMs))throw Error('party_incremental_completion_budget');
 const throughMs=Math.round(channel.throughMs);
 const cursor:PartyHuntBoundaryCursor23={...previous,throughMs,hp:sim.endHp,completed,
  foodSpent:[...food].map(([itemId,quantity])=>({itemId,quantity})),preparationEncounters:previous.preparationEncounters+sim.preparationEncounters,enemyHp:sim.enemyHp,
  stoppedReason:sim.stoppedReason,partial:channel.nextPartial,retaliationHistory:sim.retaliationHistory,
  supportReady:sim.supportReady?Object.fromEntries(Object.entries(sim.supportReady).filter(([,at])=>at>throughMs)):undefined,
  timedSupport:sim.timedSupport,offensive:channel.nextOffensive,barrier:sim.runeboundReview?.checkpoint};
 if(!cursor.stoppedReason&&((!cursor.partial&&cursor.enemyHp!==m.hp)||
  (completed[completed.length-1]?.atMs??cursor.startMs)!==(cursor.partial?.startMs??throughMs)||
  (cursor.offensive&&cursor.offensive.throughMs!==(cursor.partial?.startMs??throughMs))||
  (cursor.barrier&&cursor.barrier.atMs!==throughMs)))
  throw Error('party_boundary_incomplete_result');
 return {cursor,advanced:true,reviewOnly:true as const};
}
/** Produce the ordinary cumulative reward projection only once from the
 * source. A future real claim needs a different atomic reward-delta contract. */
function partyHuntBoundarySupply23(source:GameState,cursor:PartyHuntBoundaryCursor23){
 const {a,m}=partyBoundarySource23(source,cursor.endMs,cursor.resumeBase);
 if(cursor.version!=='party-hunt-boundary-23-review'||cursor.characterId!==source.character!.id||
  cursor.monsterId!==m.id||cursor.startMs!==a.lastClaimAtMs||cursor.throughMs<cursor.startMs||cursor.throughMs>cursor.endMs)
  throw Error('party_boundary_projection_scope');
 const elapsed=(cursor.throughMs-cursor.startMs)/1000;
 const completed=cursor.completed;
 const sim:ReturnType<typeof simulateCombat>={kills:completed.length,completed,
  championKills:completed.filter(row=>row.champion).length,foodConsumed:cursor.foodSpent.reduce((sum,row)=>sum+row.quantity,0),
  foodConsumedById:cursor.foodSpent,endHp:cursor.hp,nativeDefenseCheckpoint:undefined,nativeSustenanceCheckpoint:undefined,nativeSupportCheckpoint:undefined,enemyHp:cursor.enemyHp,stoppedReason:cursor.stoppedReason,
  qualifyingActivitySeconds:elapsed,nextProgressFraction:partyBoundaryProgress23(source,cursor),preparationEncounters:cursor.preparationEncounters,
  retaliationHistory:cursor.retaliationHistory,supportReady:cursor.supportReady,timedSupport:cursor.timedSupport,
  lastHit:undefined,lastSkillEffect:undefined,lastSkillEffects:[],offensiveSettlementReview:undefined};
 const copy=JSON.parse(JSON.stringify(source)) as GameState;
 const raw=combatRewardFromSimulationV2(copy,m,sim,Math.floor(elapsed),true),supply=previewDailySupplyTimedReward(copy,raw,'combat');
 return {copy,supply};
}
/** Consume eligible meal time once from the original frozen activity.
 * Keep candy's absolute clock and avoid spending time during a subsequent
 * recovery period. The source remains untouched for cumulative previews. */
function tickPartyHuntBoundaryBuffs23(settled:GameState,activity:ActiveActivity,reward:RewardBundle,throughMs:number){
 const seconds=Math.max(0,(throughMs-activity.lastClaimAtMs)/1000);
 const spent=commitMealActivityTime(settled,activity,{...reward,elapsedSeconds:seconds,qualifyingActivitySeconds:seconds});
 const ticked=spent.character?{...spent,character:{...spent.character,activeDungeonCandy:tickDungeonCandy(spent.character.activeDungeonCandy,throughMs)}}:spent;
 return retimeReservedMealCraft(ticked,settled.character);
}
export function projectPartyHuntBoundaryReward23(source:GameState,cursor:PartyHuntBoundaryCursor23){
 const {copy,supply}=partyHuntBoundarySupply23(source,cursor);
 const result=applyCombatSettlementV2(copy,cursor.throughMs,cursor.throughMs,{shouldStop:false,safety:false,combatRecovery:false},supply,supply.reward,undefined,undefined,undefined,true);
 const state=tickPartyHuntBoundaryBuffs23(result.state,copy.activity!,supply.reward,cursor.throughMs);
 return {...result,state,reviewOnly:true as const,cumulativeNotAdditive:true as const};
}

/** Queue-handoff candidate for a freshly started ordinary hunt. Advanced
 * goals and idle rules use the existing stop policy with a signature-aware
 * cumulative preview. Do not expose a
 * signature cursor to the legacy combat engine or settle any tail here.
 * The original queue is kept for reward application and readiness checks;
 * only the isolated simulation copy has its queue controls removed. */
/** Exact encounter boundary continuation rehearsal. It settles the first
 * claim once, then starts a new reward clock on the resulting private save
 * while retaining the original session seed and signature cooldowns.
 * Mid-encounter rebasing is deliberately rejected: its prior plan must not
 * be regenerated with newly earned stats or newly consumed preparation.
 * No cursor is attached to a production activity or accepted from a client.
 */
export function rebasePartyHuntCompletedClaimReview23(source:GameState,completed:PartyHuntBoundaryCursor23,nextEndMs:number){
 const {a,c,m}=partyBoundarySource23(source,completed.endMs,completed.resumeBase);
 if(completed.version!=='party-hunt-boundary-23-review'||completed.characterId!==c.id||completed.monsterId!==m.id||
  completed.startMs!==a.lastClaimAtMs||completed.throughMs!==completed.endMs||completed.partial||completed.stoppedReason||
  completed.enemyHp!==m.hp||completed.hp<=1||!completed.completed.length||
  completed.completed[completed.completed.length-1]?.atMs!==completed.throughMs||
  completed.completed.some((row,i)=>!Number.isSafeInteger(row.atMs)||row.atMs<=completed.startMs||row.atMs>completed.throughMs||
   (i>0&&row.atMs<=completed.completed[i-1].atMs)||typeof row.candy!=='boolean'||typeof row.champion!=='boolean')||
  (completed.setId==='PE_RUNEBOUND_VIGIL'?(!completed.barrier||!!completed.offensive||completed.barrier.atMs!==completed.throughMs||completed.barrier.barrierRemaining!==0):
   completed.setId===null?(!!completed.barrier||!!completed.offensive):
    (!completed.offensive||!!completed.barrier||completed.offensive.setId!==completed.setId||completed.offensive.throughMs!==completed.throughMs)))
  throw Error('party_rebase_requires_completed_encounter');
 const first=projectPartyHuntBoundaryReward23(source,completed),settled=first.state;
 if(settled.activity||!settled.character||settled.character.id!==c.id)throw Error('party_rebase_invalid_first_settlement');
 const resume:PartyHuntResumeBase23={startedAtMs:a.startedAtMs,
  sessionKills:(a.sessionKills??0)+completed.completed.length,
  sessionChampions:(a.sessionChampions??0)+completed.completed.filter(row=>row.champion).length};
 const next:GameState={...settled,outOfCombatSinceMs:undefined,outOfCombatRegenRemainder:undefined,activity:{
  ...a,lastClaimAtMs:completed.throughMs,progressFraction:0,combatEnemyHp:m.hp,classFocus:'balanced',
  sessionKills:resume.sessionKills,sessionChampions:resume.sessionChampions,
  soloHuntRetaliationV2:completed.retaliationHistory,compactSupportCooldownsV2:completed.supportReady,
  compactTimedSupportV2:completed.timedSupport}};
 const initial=beginPartyHuntBoundaryCursor23(next,nextEndMs,completed.setId,resume);
 const cursor:PartyHuntBoundaryCursor23={...initial,
  ...(completed.barrier?{barrier:{...completed.barrier}}:{}),
  ...(completed.offensive?{offensive:{...completed.offensive}}:{})};
 return {firstReward:first.reward,source:next,cursor,reviewOnly:true as const,liveContinuationAuthorized:false as const};
}
export type PartyQueueCombatAdvance23={previous?:PartyHuntBoundaryCursor23;maxAdvanceMs:number};
export function reviewPartyHuntQueueHandoff23(state:GameState,endMs:number,setId:PartyHuntSettlementSet23|null,nextCombatTree?:SoloHuntTreeContextV2,settleTerminal=false,advance?:PartyQueueCombatAdvance23){
 const a=state.activity,c=state.character,goal=a?.queueGoal;
 if(!c||a?.kind!=='combat'||!a.queueManaged||(!goal&&!settleTerminal)||
  (goal&&(!['session_kills','next_cycle','duration_seconds','character_level'].includes(goal.kind)||!Number.isSafeInteger(goal.value)||goal.value<1))||
  a.queueGoalCompletedAtMs!==undefined||
  (a.huntGoal&&(!['session_kills','champion_defeats','duration_seconds'].includes(a.huntGoal.kind)||!Number.isSafeInteger(a.huntGoal.value)||a.huntGoal.value<1))||c.activityQueueCombatRecovery||
  (!settleTerminal&&!c.activityQueue?.length)||(!nextCombatTree&&c.activityQueue?.some(entry=>entry.kind==='combat'))||
  !Number.isSafeInteger(endMs)||endMs-a.lastClaimAtMs<1000||endMs-a.lastClaimAtMs>(advance?PARTY_INCREMENTAL_MAX_MS23:300000)||
  endMs>a.lastClaimAtMs+offlineCapSeconds(state)*1000)
  throw Error('party_queue_handoff_unsupported_scope');
 const source:GameState=JSON.parse(JSON.stringify(state));
 source.activity={...source.activity!,queueManaged:undefined,queueGoal:undefined,huntGoal:undefined};
 source.character={...source.character!,activityQueue:undefined,activeIdleRuleIdV40:undefined};
 normalizeMealBuff(c.activeMealBuff);
 // XP meals do not change the combat clock. The review reward compiler
 // partitions character XP at completion timestamps, including momentum,
 // champion XP and the candy-free supply XP base. Continue the same hunt.
 const initial=advance?.previous??beginPartyHuntBoundaryReview23(source,endMs,setId);
 if(initial.setId!==setId||initial.endMs!==endMs||initial.startMs!==a.lastClaimAtMs||
  initial.characterId!==c.id||initial.monsterId!==a.targetId||(advance?.previous&&initial.stoppedReason)||
  (advance&&(!Number.isSafeInteger(advance.maxAdvanceMs)||advance.maxAdvanceMs<1000||advance.maxAdvanceMs>240000)))
  throw Error('party_queue_incremental_scope');
 const scanEnd=advance?Math.min(endMs,initial.throughMs+advance.maxAdvanceMs):endMs;
 let cursor=initial,goalReached=false;
 let stopWindow:{shouldStop:boolean;safety:boolean;combatRecovery:boolean;reason?:string}|undefined;
 const advanced=!!(a.huntGoal||c.activeIdleRuleIdV40||goal&&(goal.kind==='duration_seconds'||goal.kind==='character_level'));
 if(advanced){
  // Reuse the production stop-rule policy, but every preview is based on
  // the same frozen source and fixed horizon. Never use a later cursor to
  // evaluate an earlier timestamp during the boundary search.
  const previews=new Map<number,{cursor:PartyHuntBoundaryCursor23;supply:ReturnType<typeof previewDailySupplyTimedReward>}>();
  const preview=(at:number)=>{
   let cached=previews.get(at);
   if(!cached){
    const point=advancePartyHuntBoundaryReview23(source,initial,at).cursor;
    cached={cursor:point,supply:partyHuntBoundarySupply23(source,point).supply};
    previews.set(at,cached);
   }
   return cached;
  };
  const window=idleRuleSettlementWindow(state,scanEnd,undefined,at=>preview(at).supply,initial.throughMs);
  cursor=preview(window.settleAtMs).cursor;
  stopWindow={shouldStop:window.shouldStop,safety:window.safety,combatRecovery:window.combatRecovery,reason:window.reason};
  if(cursor.stoppedReason)stopWindow={shouldStop:true,safety:true,combatRecovery:true,reason:cursor.stoppedReason};
  goalReached=stopWindow.shouldStop&&!stopWindow.safety;
 }else{
 const targetKills=goal?.value??Infinity;
 // A bounded scan only locates the first qualifying completion. Replay
 // the last chunk from its preceding cursor, never from a later result.
 while(cursor.throughMs<scanEnd&&!cursor.stoppedReason){
  const before=cursor,target=advance?scanEnd:Math.min(scanEnd,before.throughMs+15000);
  cursor=advancePartyHuntBoundaryReview23(source,before,target).cursor;
  if(cursor.completed.length>=targetKills){
   const boundary=cursor.completed[targetKills-1].atMs;
   cursor=advancePartyHuntBoundaryReview23(source,before,boundary).cursor;
   if(cursor.throughMs!==boundary||cursor.completed.length!==targetKills||cursor.stoppedReason||cursor.partial)
    throw Error('party_queue_goal_boundary_diverged');
   goalReached=true;break;
  }
  if(cursor.throughMs===before.throughMs&&!cursor.stoppedReason)throw Error('party_queue_handoff_no_progress');
 }
 }
 const {supply}=partyHuntBoundarySupply23(source,cursor);
 const original:GameState=JSON.parse(JSON.stringify(state));
 const tickAtBoundary=(settled:GameState)=>tickPartyHuntBoundaryBuffs23(settled,a,supply.reward,cursor.throughMs);
 if(!goalReached&&!cursor.stoppedReason&&!stopWindow?.shouldStop){
  // No rewards or save changes are applied to a partial leg. The caller
  // persists the frozen source plus this cursor and advances it next time.
  if(scanEnd<endMs)return {state:null,reward:supply.reward,cursor,goalReached:false,handoff:false,reviewOnly:true as const};
  if(!settleTerminal)return {state:null,reward:supply.reward,cursor,goalReached:false,handoff:false,reviewOnly:true as const};
  // Terminal candidate only: an unfinished hunt cannot be handed back to
  // the legacy combat engine. Preserve its cursor separately from the save.
  const terminal=applyCombatSettlementV2(original,cursor.throughMs,cursor.throughMs,
   {shouldStop:false,safety:false,combatRecovery:false},supply,supply.reward,undefined,undefined,undefined,true);
  return {...terminal,state:tickAtBoundary(terminal.state),cursor,goalReached:false,handoff:false,reviewOnly:true as const};
 }
 // Apply exactly once from the original source, retaining all queue entries.
 // The existing handoff function owns readiness, travel and loadout selection.
 const window=stopWindow??{shouldStop:true,safety:!goalReached,combatRecovery:!goalReached,reason:goalReached?'Queue goal reached.':cursor.stoppedReason};
 const reward:RewardBundle=window.shouldStop&&!supply.reward.stoppedReason?{...supply.reward,goalReached:!window.safety,stoppedReason:window.reason}:supply.reward;
 const guard:QueueBoundaryReview=(settled,entry,at,previousKind)=>{
  if((entry.kind==='combat'&&(!nextCombatTree||settled.character?.activityQueueCombatRecovery))||at!==cursor.throughMs||previousKind!=='combat'||settled.activity||settled.character?.id!==c.id)
   throw Error('party_queue_handoff_invalid_launch');
  return settled;
 };
 const noDestination=settleTerminal&&!c.activityQueue?.length&&goalReached;
 const result=applyCombatSettlementV2(original,cursor.throughMs,cursor.throughMs,
  window,supply,reward,reward.stoppedReason,guard,nextCombatTree,noDestination);
 const next=result.state.activity;
 if(next&&((next.kind==='combat'&&(!nextCombatTree||!next.soloHuntTreeV2?.compactSkills||next.guardCheckpointReviewV2||(next.sessionKills??0)!==0||(next.progressFraction??0)!==0))||next.startedAtMs!==cursor.throughMs||next.lastClaimAtMs!==cursor.throughMs))
  throw Error('party_queue_handoff_invalid_result');
 return {...result,state:tickAtBoundary(result.state),cursor,goalReached,handoff:!!next,reviewOnly:true as const};
}

/** Settle the noncombat tail of a single original offline allowance.
 * Keep the first combat reward separate: the returned state already owns
 * that reward and must never be fed back into a combat reward projection.
 * Existing queue machinery owns finite reservations, loadouts, travel,
 * gathering and recovery. No fresh combat can launch from this review.
 */
export function reviewPartyHuntQueueTail23(state:GameState,endMs:number,setId:PartyHuntSettlementSet23|null){
 const first=reviewPartyHuntQueueHandoff23(state,endMs,setId);
 if(!first.state)return {first,tail:null,finalState:null,reviewOnly:true as const};
 const from=first.cursor.throughMs;
 if(from>endMs)throw Error('party_queue_tail_clock');
 const afterFirst:GameState=JSON.parse(JSON.stringify(first.state));
 if(afterFirst.activity?.kind==='combat'||afterFirst.character?.activityQueue?.some(entry=>entry.kind==='combat'))
  throw Error('party_queue_tail_combat_not_supported');
 if(!afterFirst.activity||from===endMs){
  const finalState=afterFirst.activity?afterFirst:settleOutOfCombatRecovery(afterFirst,endMs);
  return {first,tail:null,finalState,reviewOnly:true as const};
 }
 if(afterFirst.activity.startedAtMs!==from||afterFirst.activity.lastClaimAtMs!==from)
  throw Error('party_queue_tail_scope');
 const guard:QueueBoundaryReview=(settled,entry,at,previousKind)=>{
  if(entry.kind==='combat'||previousKind==='combat'||!Number.isSafeInteger(at)||at<from||at>endMs||
   settled.activity||settled.character?.id!==state.character?.id)
   throw Error('party_queue_tail_invalid_launch');
  return settled;
 };
 // Claim only the remainder of the original horizon; never grant a new
 // offline allowance by advancing to the caller's actual return time.
 const tail=claimActivity(afterFirst,endMs,guard),next=tail.state.activity;
 if(tail.state.character?.id!==state.character?.id||next?.kind==='combat'||
  (next&&(next.startedAtMs<from||next.lastClaimAtMs<next.startedAtMs||next.lastClaimAtMs>endMs))||
  tail.reward.activityResults?.some(row=>row.activity.kind==='combat'||row.activity.startedAtMs<from||row.activity.lastClaimAtMs>endMs))
  throw Error('party_queue_tail_invalid_result');
 return {first,tail,finalState:tail.state,reviewOnly:true as const};
}

/** Mixed queue review stops BEFORE simulating a newly launched hunt.
 * The server must certify the actual post-travel, post-loadout equipment
 * and frozen tree before the next hunt receives its own cursor. Never call
 * claimActivityWithQueue here: its outer loop could run a legacy combat
 * segment or shift the fresh hunt's clock to the final return time.
 */
export type PartyQueueRecoveryLaunch23={atMs:number;targetId:string;minimumFood:number;needsHealing:boolean};
/** Nonpaying readiness probe after the server certifies the actual new
 * loadout. Simulate only until the first completed encounter or injury.
 * Use the original remaining review horizon for the frozen supply clock;
 * never extend the eligible offline interval to perform a readiness test.
 */
export function probePartyQueueRecovery23(state:GameState,endMs:number,setId:PartyHuntSettlementSet23|null,evidence:PartyQueueRecoveryLaunch23){
 const activity=state.activity,hero=state.character;
 if(!hero||activity?.kind!=='combat'||hero.activityQueueCombatRecovery||activity.targetId!==evidence.targetId||
  activity.startedAtMs!==evidence.atMs||activity.lastClaimAtMs!==evidence.atMs||
  hero.currentHp<=1||queuedFoodQuantity(hero,state.inventory.stacks)<evidence.minimumFood||
  !Number.isSafeInteger(endMs)||endMs-evidence.atMs<1000||endMs-evidence.atMs>PARTY_INCREMENTAL_MAX_MS23)
  throw Error('party_recovery_probe_scope');
 const source:GameState=JSON.parse(JSON.stringify(state));
 source.activity={...source.activity!,queueManaged:undefined,queueGoal:undefined,huntGoal:undefined};
 source.character={...source.character!,activityQueue:undefined,activeIdleRuleIdV40:undefined};
 let cursor=beginPartyHuntBoundaryReview23(source,endMs,setId);
 const probeEnd=Math.min(endMs,evidence.atMs+60000);
 while(cursor.throughMs<probeEnd&&!cursor.stoppedReason&&!cursor.completed.length){
  const before=cursor,target=Math.min(probeEnd,before.throughMs+5000);
  cursor=advancePartyHuntBoundaryReview23(source,before,target).cursor;
  if(cursor.completed.length){
   // A later injury within the same probe chunk must not invalidate an
   // already survived first encounter. Reconstruct the exact boundary.
   const boundary=cursor.completed[0].atMs;
   cursor=advancePartyHuntBoundaryReview23(source,before,boundary).cursor;
   if(cursor.throughMs!==boundary||cursor.completed.length!==1||cursor.partial||cursor.stoppedReason)
    throw Error('party_recovery_probe_boundary');
   break;
  }
  if(cursor.throughMs===before.throughMs&&!cursor.stoppedReason)throw Error('party_recovery_probe_no_progress');
 }
 return {ready:cursor.completed.length===1&&!cursor.stoppedReason&&cursor.hp>1,
  throughMs:cursor.throughMs,hp:cursor.hp,kills:cursor.completed.length,stoppedReason:cursor.stoppedReason||null,
  foodSpent:cursor.foodSpent,reviewOnly:true as const};
}
export function reviewPartyHuntMixedQueue23(state:GameState,endMs:number,setId:PartyHuntSettlementSet23|null,tree:SoloHuntTreeContextV2,settleTerminal=false,advance?:PartyQueueCombatAdvance23){
 const first=reviewPartyHuntQueueHandoff23(state,endMs,setId,tree,settleTerminal,advance);
 const from=first.cursor.throughMs;
 if(!first.state)return {first,segments:[] as PartySettledActivitySegment23[],finalState:null,nextCombat:false,
  recoveryLaunch:null as PartyQueueRecoveryLaunch23|null,tailPending:false,reviewOnly:true as const};
 // Persisted mixed reviews stop at the first natural noncombat boundary;
 // legacy disposable one-shot comparisons retain their original behavior.
 const tail=reviewPartyNoncombatQueueTail23(first.state,endMs,tree,settleTerminal,advance?0:undefined,from);
 return {first,...tail};
}
export type PartySettledActivitySegment23=NonNullable<RewardBundle['activityResults']>[number]&{settledAtMs:number};
/** Process complete natural noncombat segments, not arbitrary time slices.
 * In the persistent lane each invocation may run one segment. Reservation
 * and meal boundaries retain the normal reward seed and settlement policy.
 * Do not launch legacy combat processing after the next hunt starts. */
export function reviewPartyNoncombatQueueTail23(state:GameState,endMs:number,tree:SoloHuntTreeContextV2,settleTerminal=false,maxSegments?:number,from=state.activity?.lastClaimAtMs??endMs){
 if(!state.character||!Number.isSafeInteger(from)||!Number.isSafeInteger(endMs)||from>endMs||
  (maxSegments!==undefined&&(!Number.isSafeInteger(maxSegments)||maxSegments<0||maxSegments>1)))
  throw Error('party_noncombat_review_scope');
 const segments:PartySettledActivitySegment23[]=[];
 let current=state;
 let recoveryLaunch:PartyQueueRecoveryLaunch23|null=null;
 let tailPending=!!current.activity&&current.activity.kind!=='combat'&&current.activity.lastClaimAtMs<endMs;
 // At most one extra split for the single active meal's expiry.
 const limit=maxSegments??((state.character?.activityQueue?.length??0)+2);
 for(let i=0;i<limit&&current.activity&&current.activity.kind!=='combat';i++){
  const activity=current.activity;
  if(activity.lastClaimAtMs>=endMs){tailPending=false;break;}
  if(activity.lastClaimAtMs<from||current.character?.classTraining)throw Error('party_mixed_queue_unsupported_tail');
  const beforeCharacter=current.character,meal=normalizeMealBuff(beforeCharacter?.activeMealBuff);
  const reservation=queuedReservationEnd(current);
  const naturalTarget=reservation===undefined?endMs:Math.min(endMs,Math.max(activity.lastClaimAtMs,reservation));
  const mealEnd=meal?activity.lastClaimAtMs+meal.remainingSeconds*1000:Infinity;
  // Do not round an expiry into a later boosted work interval. Fractional
  // millisecond expiry remains an explicitly unsupported review fixture.
  if(mealEnd<=naturalTarget&&(!Number.isSafeInteger(mealEnd)||mealEnd<=activity.lastClaimAtMs))
   throw Error('party_mixed_queue_fractional_meal_expiry');
  const target=Math.min(naturalTarget,mealEnd);
  const attempt:{recovery:PartyQueueRecoveryLaunch23|null}={recovery:null};
  const guard:QueueBoundaryReview=(settled,entry,at,previousKind)=>{
   attempt.recovery=null;
   const recovery=settled.character?.activityQueueCombatRecovery;
   if(settled.activity||settled.character?.id!==state.character?.id||previousKind!==activity.kind||
    !Number.isSafeInteger(at)||at<activity.lastClaimAtMs||at>target||
    (entry.kind==='combat'&&recovery&&!settleTerminal))
    throw Error('party_mixed_queue_invalid_launch');
   // The existing readiness and baseline survival checks still run AFTER
   // this hook. Record only a tentative recovery handoff; the server must
   // independently certify the actual equipped signature before settlement.
   if(entry.kind==='combat'&&recovery){
    if(!Number.isSafeInteger(recovery.minimumFood)||recovery.minimumFood<0||typeof recovery.needsHealing!=='boolean')
     throw Error('party_mixed_queue_invalid_recovery');
    attempt.recovery={atMs:at,targetId:entry.targetId,minimumFood:recovery.minimumFood,needsHealing:recovery.needsHealing};
   }
   return settled;
  };
  // Deliberately settle a single noncombat segment. The ordinary outer
  // claim can recurse into a newly launched combat and bypass recertification.
  const reviewClock={settledAtMs:target};
  const result=claimActivitySegmentRaw(current,target,guard,undefined,tree,reviewClock);
  if(!Number.isSafeInteger(reviewClock.settledAtMs)||reviewClock.settledAtMs<activity.lastClaimAtMs||reviewClock.settledAtMs>target)
   throw Error('party_mixed_queue_invalid_settlement_clock');
  const next=result.state.activity;
  if(next&&(next.lastClaimAtMs<activity.lastClaimAtMs||next.lastClaimAtMs>target))
   throw Error('party_mixed_queue_invalid_clock');
  if(next?.kind==='combat'&&attempt.recovery){
   const evidence=attempt.recovery,hero=result.state.character;
   if(!hero||hero.activityQueueCombatRecovery||next.targetId!==evidence.targetId||
    next.startedAtMs!==evidence.atMs||hero.currentHp<=1||
    queuedFoodQuantity(hero,result.state.inventory.stacks)<evidence.minimumFood)
    throw Error('party_mixed_queue_recovery_launch_not_ready');
   recoveryLaunch=evidence;
  }
  const at=next?.lastClaimAtMs??target;
  const changed=!!next&&(next.kind!==activity.kind||next.targetId!==activity.targetId||next.startedAtMs!==activity.startedAtMs);
  const exact=Math.max(0,(at-activity.lastClaimAtMs)/1000);
  const qualified=Math.max(0,Math.min(result.reward.elapsedSeconds,result.reward.qualifyingActivitySeconds??result.reward.elapsedSeconds));
  // A verified continuing activity or handoff supplies an exact eligible
  // clock. Retain the reward's shorter qualified time for safety stops.
  const exactEligible=!!next&&(!result.reward.stoppedReason||!!result.reward.goalReached)&&exact>=qualified-1e-6&&exact-qualified<1+1e-6;
  const mealReward=exactEligible?{...result.reward,elapsedSeconds:exact,qualifyingActivitySeconds:exact}:result.reward;
  const spent=commitMealActivityTime(result.state,activity,mealReward);
  current=retimeReservedMealCraft(spent,beforeCharacter);
  current=current.character?{...current,character:{...current.character,
   activeDungeonCandy:tickDungeonCandy(current.character.activeDungeonCandy,at)}}:current;
  const expired=!!meal&&!current.character?.activeMealBuff;
  const continuingAfterExpiry=!!next&&!changed&&at===mealEnd&&at<endMs;
  if(continuingAfterExpiry&&!expired)throw Error('party_mixed_queue_meal_expiry_not_settled');
  // Do not replace the retimed reservation with the pre-expiry activity.
  if(current.activity&&gatheringActivityKind(current.activity.kind)&&accountExplorationProgress(current)&&at>activity.lastClaimAtMs&&!continuingAfterExpiry)
   current={...current,activity:{...current.activity,explorationGatheringLevel:nextExplorationGatheringLevel(current)}};
  segments.push({activity,reward:result.reward,settledAtMs:reviewClock.settledAtMs,goalReached:!!result.reward.goalReached||(reservation!==undefined&&reservation<=target&&changed)});
  tailPending=!!next&&next.kind!=='combat'&&next.lastClaimAtMs<endMs&&(changed||continuingAfterExpiry);
  if(!tailPending)break;
 }
 const next=current.activity;
 if(next?.kind==='combat'&&(!next.soloHuntTreeV2?.compactSkills||next.guardCheckpointReviewV2||
  next.startedAtMs!==next.lastClaimAtMs||next.startedAtMs<from||next.startedAtMs>endMs||
  (next.sessionKills??0)!==0||(next.sessionChampions??0)!==0||(next.progressFraction??0)!==0||
  next.compactTimedSupportV2||next.compactSupportCooldownsV2||next.soloHuntRetaliationV2))
  throw Error('party_mixed_queue_invalid_fresh_hunt');
 if(!next)current=settleOutOfCombatRecovery(current,endMs);
 return {segments,finalState:current,nextCombat:next?.kind==='combat',recoveryLaunch,tailPending,reviewOnly:true as const};
}

export function settleGuardHuntReviewV2(state:GameState,nowMs:number){
 if(state.activity?.queueManaged||state.activity?.queueGoal||state.activity?.huntGoal||state.character?.activeIdleRuleIdV40||state.character?.activityQueue?.length)throw Error('guard_review_queue_not_supported');
 const copy=JSON.parse(JSON.stringify(state)) as GameState;
 const result=previewGuardHuntSessionReviewV2(copy,nowMs);
 const settledAtMs=Math.min(nowMs,copy.activity!.lastClaimAtMs+offlineCapSeconds(copy)*1000);
 return applyCombatSettlementV2(copy,settledAtMs,settledAtMs,{shouldStop:false,safety:false,combatRecovery:false},result.supply,result.reward,undefined,undefined,undefined,true);
}

/**
 * Bounded server-side candidate cursor. This is intentionally NOT accepted by
 * gameplay commands, ActiveActivity, or client saves yet. It holds only the
 * unfinished encounter and future support cooldowns; prior kills/rewards
 * belong to the already committed GameState. A future CAS must persist both
 * atomically. Do not retain or trust the cumulative review receipt.
 */
export type GuardHuntCheckpointReviewV2={
 version:'guard-checkpoint-review-v1';scope:string;wallMs:number;
 encounterStartedAtMs:number;encounter?:{
  input:Omit<GuardEncounterInputV2,'profile'>;state:GuardEncounterStateV2;
  companionGuardWallMs?:number;
 };
 supportReadyWallMs:Record<string,number>;
};
function guardCheckpointScopeV2(state:GameState){
 const a=state.activity,c=state.character,p=a?.soloHuntTreeV2;
 if(!a||a.kind!=='combat'||!c||c.classId!=='IRONWARDEN'||!p?.compactSkills?.guardTauntTimeline||p.accountId!==state.account.longTermAccountScopeId||p.characterId!==c.id)throw Error('guard_checkpoint_scope');
 return JSON.stringify([p.accountId,c.id,a.targetId,a.startedAtMs,a.lastClaimAtMs,a.sessionKills??0,p.buildRevision]);
}
function restoreGuardHuntCheckpointReviewV2(state:GameState,checkpoint?:GuardHuntCheckpointReviewV2){
 const scope=guardCheckpointScopeV2(state),a=state.activity!,c=state.character!;
 if((a.progressFraction??0)>0)throw Error('guard_checkpoint_legacy_progress');
 if(!checkpoint&&(a.lastClaimAtMs!==a.startedAtMs||(a.sessionKills??0)!==0||a.combatEnemyHp!==undefined))throw Error('guard_checkpoint_required');
 const copy=state;
 let previous:GuardHuntSessionReviewV2|undefined;
 if(checkpoint){
  if(checkpoint.version!=='guard-checkpoint-review-v1'||checkpoint.scope!==scope||checkpoint.wallMs!==a.lastClaimAtMs||!Number.isFinite(checkpoint.encounterStartedAtMs)||checkpoint.encounterStartedAtMs>a.lastClaimAtMs||checkpoint.encounterStartedAtMs<a.startedAtMs||JSON.stringify(checkpoint).length>16384)throw Error('guard_checkpoint_receipt');
  const saved=JSON.parse(JSON.stringify(checkpoint)) as GuardHuntCheckpointReviewV2;
  const window=eventCandyWindow(copy,'combat'),candy=window?{...window,speedFactor:1+.1/dailySupplySpeedMultiplier(copy,'combat_speed',0)}:undefined;
  const encounter=saved.encounter;
  previous={sourceKey:scope,wallMs:saved.wallMs,encounterStartedAtMs:saved.encounterStartedAtMs,completed:[],foodSpent:{},preparationEncounters:0,hp:c.currentHp,enemyHp:encounter?.state.enemyHp??MONSTERS.find(m=>m.id===a.targetId)!.hp,stoppedReason:'',supportReadyWallMs:saved.supportReadyWallMs,...(candy?{candy}:{})};
  if(encounter){
   if(encounter.state.outcome||encounter.state.playerHp<1||Math.abs(encounter.state.playerHp-c.currentHp)>1e-6||encounter.state.enemyHp!==a.combatEnemyHp)throw Error('guard_checkpoint_encounter');
   const fresh=guardHuntReviewInputV2(copy,a.targetId,a.lastClaimAtMs);
   // Combat coefficients and the current enemy are fixed until this encounter
   // ends. Food is reloaded from authoritative inventory every claim. No
   // previously consumed food or prior reward total can survive this rebase.
   const input:GuardEncounterInputV2={...encounter.input,profile:a.soloHuntTreeV2!.compactSkills!};
   if(!input.settlement||!fresh.settlement)throw Error('guard_checkpoint_settlement');
   input.settlement={...input.settlement,food:fresh.settlement.food,foodThreshold:fresh.settlement.foodThreshold};
   encounter.state.foodSpent={};
   if(input.settlement.guard&&!encounter.state.companionGuardUsed){
    const wall=encounter.companionGuardWallMs;
    if(wall===undefined||!Number.isFinite(wall))throw Error('guard_checkpoint_companion');
    input.settlement.guard.firstAtMs=encounter.state.clockMs+guardReviewClockV2(a.lastClaimAtMs,candy).workAt(Math.max(a.lastClaimAtMs,wall));
   }
   previous.encounterInput=input;previous.encounterState=encounter.state;
   previous.workAnchor={wallMs:a.lastClaimAtMs,workMs:encounter.state.clockMs};
  }
 }
 return previous;
}
export function settleGuardHuntCheckpointReviewV2(state:GameState,nowMs:number,checkpoint?:GuardHuntCheckpointReviewV2,goalWindow?:{shouldStop:boolean;safety:boolean;combatRecovery:boolean;reason?:string},boundaryReview?:QueueBoundaryReview,soloTree?:SoloHuntTreeContextV2){
 const a=state.activity;
 if(!a||!Number.isFinite(nowMs)||nowMs<a.lastClaimAtMs||nowMs>a.lastClaimAtMs+offlineCapSeconds(state)*1000)throw Error('guard_checkpoint_interval');
 const copy=JSON.parse(JSON.stringify(state)) as GameState;
 const previous=restoreGuardHuntCheckpointReviewV2(copy,checkpoint);
 const result=previewGuardHuntSessionReviewV2(copy,nowMs,previous);
 const reward=goalWindow?.shouldStop&&!result.reward.stoppedReason?{...result.reward,stoppedReason:goalWindow.reason,goalReached:!goalWindow.safety}:result.reward;
 const settled=applyCombatSettlementV2(copy,nowMs,nowMs,goalWindow??{shouldStop:false,safety:false,combatRecovery:false},result.supply,reward,goalWindow?.reason,boundaryReview,soloTree);
 // A queue handoff is a new activity, even when it targets the same monster.
 // Only the continuing original encounter receives its checkpoint.
 if(!settled.state.activity||goalWindow?.shouldStop||result.reward.stoppedReason)return {...settled,events:result.events,checkpoint:undefined};
 const receipt=result.receipt;
 const next:GuardHuntCheckpointReviewV2={version:'guard-checkpoint-review-v1',scope:guardCheckpointScopeV2(settled.state),wallMs:nowMs,encounterStartedAtMs:receipt.encounterStartedAtMs,supportReadyWallMs:receipt.supportReadyWallMs};
 if(receipt.encounterInput&&receipt.encounterState){
  const {profile:_,...input}=receipt.encounterInput,state=receipt.encounterState;
  const guard=input.settlement?.guard;
  const clock=guardReviewAnchoredClockV2(receipt.encounterStartedAtMs,receipt.candy,receipt.workAnchor);
  const companionGuardWallMs=guard&&!state.companionGuardUsed?clock.wallAt(guard.firstAtMs):undefined;
  next.encounter={input,state:{...state,playerHp:settled.state.character!.currentHp,foodSpent:{}},...(companionGuardWallMs!==undefined?{companionGuardWallMs}:{})};
 }
 if(JSON.stringify(next).length>16384)throw Error('guard_checkpoint_size');
 return {...settled,events:result.events,checkpoint:next};
}

/** Candidate save routing: the checkpoint lives inside the same authoritative
 * GameState that the normal gameplay commit already writes with its revision
 * fence. A successful claim persists both progression and the cursor, or neither.
 * A disabled start gate cannot reinterpret or strand an already frozen receipt.
 * Internal fixture only: queue handoffs and idle-rule evaluation use the
 * existing claim boundary; no production account can select this engine.
 */
function settleGuardHuntCandidateV2(state:GameState,nowMs:number,boundaryReview?:QueueBoundaryReview,soloTree?:SoloHuntTreeContextV2):{state:GameState;reward:RewardBundle}{
 const a=state.activity,marker=a?.guardCheckpointReviewV2;
 if(!a||a.kind!=='combat'||marker?.engine!=='guard-checkpoint-review-v1')throw Error('guard_checkpoint_receipt');
 const end=Math.min(Math.max(a.lastClaimAtMs,nowMs),a.lastClaimAtMs+offlineCapSeconds(state)*1000);
 // Use the existing goal/safety boundary search, with a read-only unified
 // preview instead of invoking the incompatible legacy hunt planner.
 const previous=restoreGuardHuntCheckpointReviewV2(state,marker.checkpoint);
 const window=a.huntGoal||a.queueGoal||a.queueManaged||state.character?.activeIdleRuleIdV40||state.character?.activityQueue?.length?idleRuleSettlementWindow(state,end,undefined,time=>previewGuardHuntSessionReviewV2(state,time,previous).supply):undefined;
 const result=settleGuardHuntCheckpointReviewV2(state,window?.settleAtMs??end,marker.checkpoint,window,boundaryReview,soloTree);
 let next=result.state;
 if(result.checkpoint){
  if(!next.activity?.guardCheckpointReviewV2)throw Error('guard_checkpoint_missing_after_settlement');
  next={...next,activity:{...next.activity,guardCheckpointReviewV2:{engine:'guard-checkpoint-review-v1',checkpoint:result.checkpoint}}};
 }else if(next.activity?.guardCheckpointReviewV2?.checkpoint)throw Error('guard_checkpoint_old_cursor_after_handoff');
 // In the restricted review lane, terminate at the offline allowance instead
 // of carrying an old work anchor over discarded time. Never award it twice.
 if(nowMs>end&&next.activity?.guardCheckpointReviewV2){
  next=settleOutOfCombatRecovery(stopActivity(next,end),nowMs);
  return {state:next,reward:{...result.reward,offlineCapReached:true,stoppedReason:'Offline review allowance reached.'}};
 }
 return {state:next,reward:result.reward};
}

export function finishClassDrills(state:GameState,now:number):GameState{
 if(!state.character?.classTraining)return state;
 const next=settleClassDrills(state,now,offlineCapSeconds(state)).state;
 return {...next,character:{...next.character!,classTraining:undefined}};
}
export function startClassTraining(state:GameState,now:number):GameState{
 const settled=claimActivity(state,now).state;if(!settled.character)throw new Error('Create a character first.');
 if(characterClassSkills(settled.character).every(s=>s.level===100))throw new Error('Both class skills are at maximum level.');
 if(settled.character.classTraining)return settled;
 return {...settled,activity:null,character:{...settled.character,classTraining:{lastClaimAtMs:now,progressMs:0,focus:'balanced',xpPerDrill:CLASS_DRILL_BASE_XP*characterPermanentMultipliers(settled).skillXpMultiplier}}};
}

export function stopActivity(state:GameState,nowMs=Date.now()):GameState{
  state=recoverOrphanedFaithPractice(state,nowMs);
  if(!state.activity&&!state.character?.classTraining)return state;
  const wasCombat=state.activity?.kind==='combat';
  if(!wasCombat)state=settleOutOfCombatRecovery(state,nowMs);
  const recoverySince=wasCombat?nowMs:state.outOfCombatSinceMs??nowMs;
  if(state.activity?.kind==='faith'){
    const settled=claimActivity(state,state.activity.lastClaimAtMs).state;
    const cancelled=cancelFaithPractice(settled);
    return {...cancelled.state,...routeRewards(cancelled.state,cancelled.refund?[{itemId:HOLY_WATER_ID,quantity:cancelled.refund}]:[],state.activity.lastClaimAtMs),activity:null,outOfCombatSinceMs:recoverySince};
  }
  if(state.activity?.kind==='alchemy'){
    const brew=state.activity.brew;if(!brew)return {...state,activity:null,outOfCombatSinceMs:recoverySince};
    const refund=alchemyRefund(brew),routed=routeRewards(state,refund.items,state.activity.lastClaimAtMs);
    return {...state,...routed,character:state.character?{...state.character,gold:state.character.gold+refund.gold}:null,activity:null,outOfCombatSinceMs:recoverySince};
  }
  if(state.activity?.kind==='processing'){
    const processing=state.activity.processing;if(!processing)return {...state,activity:null,outOfCombatSinceMs:recoverySince};
    const refund=processingRefund(processing),routed=routeRewards(state,refund.items,state.activity.lastClaimAtMs);
    return {...state,...routed,character:state.character?{...state.character,gold:state.character.gold+refund.gold}:null,activity:null,outOfCombatSinceMs:recoverySince};
  }
  return {...state,activity:null,outOfCombatSinceMs:recoverySince,outOfCombatRegenRemainder:wasCombat?undefined:state.outOfCombatRegenRemainder,character:state.character?{...state.character,classTraining:undefined}:null}
}
/** Equip legacy/non-unique gear directly from the character's pouch.
 * No Inventory slot is required: an equipped predecessor returns to the freed pouch slot. */
export function equipItemFromEquipmentPouch(state:GameState,itemId:string):GameState{
  if(!state.character)throw new Error('No character');
  const def=itemDef(itemId);
  if(def.type!=='gear'||!def.slot)throw new Error('Not gear');
  if(!equipmentClassCompatible(def,state.character.classId))throw new Error('This gear belongs to another class');
  if(state.character.level<(def.requiredLevel??1))throw new Error(`Requires character level ${def.requiredLevel}`);
  if(state.character.equipmentInstanceIds?.[def.slot])throw new Error('Select the exact equipped copy before replacing uniquely identified gear');
  const pouch=equipmentPouch(state),index=pouch.stacks.findIndex(row=>row.itemId===itemId&&row.instanceId===undefined&&row.quantity>0);
  if(index<0)throw new Error('This equipment is not in your Equipment Pouch');
  const source=pouch.stacks[index],stacks=pouch.stacks.slice();
  if(source.quantity===1)stacks.splice(index,1);
  else stacks[index]={...source,quantity:source.quantity-1};
  const old=state.character.equipment[def.slot];
  const updatedStacks=old?stackItems(stacks,[{itemId:old,quantity:1}]):stacks;
  if(updatedStacks.length>pouch.capacity)throw new Error('Equipment Pouch is full');
  const temp={...state,character:{...state.character,equipment:{...state.character.equipment,[def.slot]:itemId},equipmentPouch:{...pouch,stacks:updatedStacks}}} as GameState;
  const maxHp=soloHuntEffectiveStats(temp).hp;
  // An equipment swap must not serve as a free heal during an active hunt.
  temp.character!.currentHp=Math.min(maxHp,temp.character!.currentHp+(state.activity?.kind==='combat'?0:(def.hp||0)));
  return applyLocalBalanceSnapshot(refreshQuests(temp),Date.now());
}
export function equipItem(state:GameState,itemId:string):GameState{
  if(!state.character)throw new Error('No character');const d=itemDef(itemId);if(d.type!=='gear'||!d.slot)throw new Error('Not gear');
  if(!equipmentClassCompatible(d,state.character.classId))throw new Error('This gear belongs to another class');
  if(state.character.level<(d.requiredLevel??1))throw new Error(`Requires character level ${d.requiredLevel}`);
  if(state.character.equipmentInstanceIds?.[d.slot])throw new Error('Select the exact equipped copy before replacing uniquely identified gear');
  let stacks=consume(state.inventory.stacks,itemId,1);const old=state.character.equipment[d.slot];if(old)stacks=stackItems(stacks,[{itemId:old,quantity:1}]);
  const temp={...state,inventory:{...state.inventory,stacks},character:{...state.character,equipment:{...state.character.equipment,[d.slot]:itemId}}} as GameState;
  const maxHp=soloHuntEffectiveStats(temp).hp;temp.character!.currentHp=Math.min(maxHp,temp.character!.currentHp+(state.activity?.kind==='combat'?0:(d.hp||0)));
  return applyLocalBalanceSnapshot(refreshQuests(temp),Date.now())
}
export function equipFood(state:GameState,itemId:string):GameState{if(!state.character)throw new Error('No character');const d=itemDef(itemId);if(d.type!=='food')throw new Error('Not food');if(stackQty(state.inventory.stacks,itemId)<=0)throw new Error('No food available');return {...state,character:{...state.character,equippedFoodId:itemId,foodQueueIds:(state.character.foodQueueIds??[]).filter(id=>id!==itemId)}}}
export function eatFood(state:GameState,itemId?:string):GameState{if(!state.character)return state;const id=itemId||state.character.equippedFoodId;if(!id)return state;const d=itemDef(id);if(d.type!=='food'||!d.heal)throw new Error('Not food');const maxHp=soloHuntEffectiveStats(state).hp,heal=Math.max(1,Math.ceil(d.heal*characterPermanentMultipliers(state).healingEffectivenessMultiplier));return {...state,inventory:{...state.inventory,stacks:consume(state.inventory.stacks,id,1)},character:{...state.character,currentHp:Math.min(maxHp,state.character.currentHp+heal)}}}
export function selectHealingPotion(state:GameState,itemId:string):GameState{
 if(!state.character)throw new Error('Create a character first.');
 if(itemId==='none')return {...state,character:{...state.character,equippedHealingPotionId:undefined}};
 const potion=potionDef(itemId);
 if(!potion||potion.effect.kind!=='healing')throw new Error('Select an Alchemy healing potion.');
 if(stackQty(state.inventory.stacks,itemId)<1)throw new Error('Carry a healing potion to select it.');
 return {...state,character:{...state.character,equippedHealingPotionId:itemId}};
}
export function usePotion(state:GameState,itemId:string):GameState{
 if(!state.character)throw new Error('Create a character first.');
 const potion=potionDef(itemId);if(!potion)throw new Error('Unknown potion.');
 if(potion.effect.kind==='healing')throw new Error('Select a healing potion under the HP bar for dungeons. Boss fights allow no healing potions.');
 // Tonics are spent only by the dungeon preparation transaction or a boss
 // attempt (challengeFallenKnight); never on their own, and never for hunts.
 throw new Error('Tonics are not drunk on their own. Choose one in the HP menu; one is used at the start of your next dungeon run or boss attempt.');
}
export function discardPreparation(state:GameState):GameState{return state.character?.preparation?{...state,character:{...state.character,preparation:undefined}}:state;}
export function unequipItem(state:GameState,slot:GearSlot):GameState{if(!state.character)return state;const old=state.character.equipment[slot];if(!old)return state;if(state.character.equipmentInstanceIds?.[slot])throw new Error('Choose the exact equipped copy before unequipping uniquely identified gear');const eq={...state.character.equipment};delete eq[slot];const next={...state,inventory:{...state.inventory,stacks:stackItems(state.inventory.stacks,[{itemId:old,quantity:1}])},character:{...state.character,equipment:eq}} as GameState;next.character!.currentHp=Math.min(soloHuntEffectiveStats(next).hp,next.character!.currentHp);return next}
export function sellItem(state:GameState,itemId:string,quantity=1):GameState{
  if(!state.character||quantity<=0)return state;
  if(itemId===HOLY_WATER_ID)throw new Error('Holy Water cannot be sold.');
  if(state.settings.favoriteItemIds?.includes(itemId))throw new Error('Favorite item is protected. Remove it from Favorites before selling.');
  if(state.settings.lockedItemIds?.includes(itemId))throw new Error('Locked item is protected. Unlock it before selling.');
  const d=itemDef(itemId);
  if(d.guildOnly)throw new Error('Guild construction components cannot be sold.');
  if(d.knowledgeUnlockId)throw new Error('Blueprints cannot be sold. Learn the recipe by crafting its tool.');
  if(d.type==='gear'&&state.inventory.stacks.some(row=>row.itemId===itemId&&row.instanceId===undefined&&row.quantity>=quantity)&&!canDisposeLegacyEquipment(state,itemId,'inventory',quantity))
    throw new Error('This untracked legacy equipment has a reserved enhanced copy. Keep it until the exact copy can be identified.');
  const proceeds=itemVendorSellGold(d)*quantity,gold=state.character.gold+proceeds;
  if(!Number.isSafeInteger(proceeds)||!Number.isSafeInteger(gold))throw new Error('Gold amount exceeds supported limit.');
  return {...state,inventory:{...state.inventory,stacks:consume(state.inventory.stacks,itemId,quantity)},character:{...state.character,gold}};
}
export function salvageItem(state:GameState,itemId:string):GameState{
  if(state.settings.favoriteItemIds?.includes(itemId))throw new Error('Favorite item is protected. Remove it from Favorites before salvaging.');
  if(state.settings.lockedItemIds?.includes(itemId))throw new Error('Locked item is protected. Unlock it before salvaging.');
  const d=itemDef(itemId),reward=equipmentSalvageReward(itemId);if(d.type!=='gear'||!reward)throw new Error('Cannot salvage');
  if(state.inventory.stacks.some(row=>row.itemId===itemId&&row.instanceId===undefined&&row.quantity>0)&&!canDisposeLegacyEquipment(state,itemId,'inventory',1))
    throw new Error('This untracked legacy equipment has a reserved enhanced copy. Keep it until the exact copy can be identified.');
  const remaining=consume(state.inventory.stacks,itemId,1);
  const existing=remaining.find(row=>row.itemId===reward.itemId&&row.instanceId===undefined);
  if(!existing&&remaining.length>=entitlementStorageCapacity(state,'inventory'))throw new Error('Inventory is full; make space for salvage');
  if(!Number.isSafeInteger((existing?.quantity??0)+reward.quantity))throw new Error('Salvage material quantity overflow');
  let next:GameState={...state,inventory:{...state.inventory,stacks:stackItems(remaining,[reward])}};
  return next;
}

function validBankGoldAmount(amount:number):void{
  if(!Number.isSafeInteger(amount)||amount<=0)throw new Error('Enter a valid positive Gold amount.');
}
export function depositGoldToBank(state:GameState,amount:number):GameState{
  validBankGoldAmount(amount);
  if(!state.character||state.character.gold<amount)throw new Error('Not enough carried Gold.');
  return {...state,character:{...state.character,gold:state.character.gold-amount},bank:{...state.bank,gold:(state.bank.gold??0)+amount}};
}
export function withdrawGoldFromBank(state:GameState,amount:number):GameState{
  validBankGoldAmount(amount);
  if(!state.character||(state.bank.gold??0)<amount)throw new Error('Not enough Bank Gold.');
  return {...state,character:{...state.character,gold:state.character.gold+amount},bank:{...state.bank,gold:(state.bank.gold??0)-amount}};
}
export function sellBankItem(state:GameState,itemId:string,quantity=1):GameState{
  validBankGoldAmount(quantity);
  if(!state.character)throw new Error('Character required.');
  if(itemId===HOLY_WATER_ID)throw new Error('Holy Water cannot be sold.');
  if(state.settings.favoriteItemIds?.includes(itemId))throw new Error('Favorite item is protected.');
  if(state.settings.lockedItemIds?.includes(itemId))throw new Error('Locked item is protected.');
  const def=itemDef(itemId);
  if(def.guildOnly)throw new Error('Guild construction components cannot be sold.');
  if(def.knowledgeUnlockId)throw new Error('Blueprints cannot be sold.');
  if(def.type==='gear'&&state.bank.stacks.some(row=>row.itemId===itemId&&row.instanceId===undefined&&row.quantity>=quantity)&&!canDisposeLegacyEquipment(state,itemId,'bank',quantity))throw new Error('This untracked legacy equipment has a reserved enhanced copy. Keep it until the exact copy can be identified.');
  const stacks=consume(state.bank.stacks,itemId,quantity);
  const proceeds=itemVendorSellGold(def)*quantity;
  if(!Number.isSafeInteger(proceeds)||!Number.isSafeInteger((state.bank.gold??0)+proceeds))throw new Error('Gold amount exceeds supported limit.');
  return {...state,bank:{...state.bank,stacks,gold:(state.bank.gold??0)+proceeds}};
}
/** Salvage legacy equipment from the shared Bank. Materials go to active
 * Inventory; the Bank must never silently receive salvage output or Gold. */
export function salvageBankItem(state:GameState,itemId:string):GameState{
  if(!state.character)throw new Error('Character required.');
  if(state.settings.favoriteItemIds?.includes(itemId))throw new Error('Favorite item is protected.');
  if(state.settings.lockedItemIds?.includes(itemId))throw new Error('Locked item is protected.');
  const def=itemDef(itemId),reward=equipmentSalvageReward(itemId);
  if(def.type!=='gear'||!reward)throw new Error('Cannot salvage');
  if(!state.bank.stacks.some(row=>row.itemId===itemId&&row.instanceId===undefined&&row.quantity>0))
    throw new Error('Choose an individual equipment copy for salvage');
  if(!canDisposeLegacyEquipment(state,itemId,'bank',1))
    throw new Error('This untracked legacy equipment has a reserved enhanced copy. Keep it until the exact copy can be identified.');
  const bankStacks=consume(state.bank.stacks,itemId,1);
  const inventory=inventoryWithSalvageRewards(state.inventory,[reward],entitlementStorageCapacity(state,'inventory'));
  return {...state,bank:{...state.bank,stacks:bankStacks},inventory};
}
export function depositToBank(state:GameState,itemId:string,quantity:number):GameState{
  if(!Number.isSafeInteger(quantity))throw new Error('Invalid deposit quantity');
  if(quantity<=0)return state;
  const invQty=stackQty(state.inventory.stacks,itemId);if(invQty<quantity)throw new Error('Not enough items in inventory');
  if(itemDef(itemId).type==='tool'){
    const selected=removeItemStacksPreservingCopies(state.inventory.stacks,itemId,quantity);
    const added=addBounded(state.bank.stacks,entitlementStorageCapacity(state,'bank'),selected.moved);
    if(added.overflow.length)throw new Error('Bank is full');
    return {...state,inventory:{...state.inventory,stacks:selected.kept},bank:{...state.bank,stacks:added.stacks}};
  }
  // One atomic state mutation: gems always target the shared account pouch first.
  // An existing pouch stack can grow even when all pouch slots are occupied.
  const removed=consume(state.inventory.stacks,itemId,quantity);
  const remaining={...state,inventory:{...state.inventory,stacks:removed}};
  const pouchDeposit=tryStoreGemInPouch(remaining,itemId,quantity);
  if(pouchDeposit)return pouchDeposit;
  // If the pouch has no room for this new gem type, use the shared Bank.
  // If both are full, throw before returning any state so no items are lost.
  const added=addBounded(state.bank.stacks,entitlementStorageCapacity(state,'bank'),[{itemId,quantity}]);
  if(added.overflow.length)throw new Error(isGemPouchItemId(itemId)?'Gem Pouch and Bank are full':'Bank is full');
  return {...remaining,bank:{...state.bank,stacks:added.stacks}};
}
export function withdrawFromBank(state:GameState,itemId:string,quantity:number):GameState{
  if(quantity<=0)return state;
  const bankQty=stackQty(state.bank.stacks,itemId);if(bankQty<quantity)throw new Error('Not enough items in Bank');
  if(itemDef(itemId).type==='tool'){
    const selected=removeItemStacksPreservingCopies(state.bank.stacks,itemId,quantity);
    const added=addBounded(state.inventory.stacks,entitlementStorageCapacity(state,'inventory'),selected.moved);
    if(added.overflow.length)throw new Error('Inventory is full');
    return {...state,bank:{...state.bank,stacks:selected.kept},inventory:{...state.inventory,stacks:added.stacks}};
  }
  const removed=consume(state.bank.stacks,itemId,quantity);
  const added=addBounded(state.inventory.stacks,entitlementStorageCapacity(state,'inventory'),[{itemId,quantity}]);
  if(added.overflow.length)throw new Error('Inventory is full');
  return {...state,bank:{...state.bank,stacks:removed},inventory:{...state.inventory,stacks:added.stacks}};
}
/** Move an explicitly selected physical tool without converting it to a
 * generic catalog stack or losing its immutable quality / affix receipt. */
export function moveGatheringToolCopy(state:GameState,instanceId:string,to:'inventory'|'bank'):GameState{
 const copy=state.account.craftedGatheringToolInstances?.find(row=>row.id===instanceId);
 if(!copy||!validateGatheringToolRoll(copy,copy.itemId)||!gatheringToolDef(copy.itemId))throw new Error('Unknown or unverified gathering tool copy');
 const from=to==='inventory'?'bank':'inventory';
 const owned=state[from].stacks.find(row=>row.instanceId===instanceId&&row.itemId===copy.itemId&&row.quantity===1);
 if(!owned)throw new Error('Tool copy is not in the selected storage');
 const added=addBounded(state[to].stacks,entitlementStorageCapacity(state,to),[owned]);
 if(added.overflow.length)throw new Error(to==='bank'?'Bank is full':'Inventory is full');
 return {...state,[from]:{...state[from],stacks:state[from].stacks.filter(row=>row.instanceId!==instanceId)},[to]:{...state[to],stacks:added.stacks}};
}

/** Selling is an explicit per-copy operation; item-type selling intentionally
 * cannot choose a rolled tool. Never lose a chosen valuable roll silently. */
export function sellGatheringToolCopy(state:GameState,instanceId:string):GameState{
 if(!state.character)throw new Error('Character required');
 const copy=state.account.craftedGatheringToolInstances?.find(row=>row.id===instanceId);
 if(!copy||!validateGatheringToolRoll(copy,copy.itemId)||!gatheringToolDef(copy.itemId))throw new Error('Unknown tool copy');
 if(state.settings.favoriteItemIds?.includes(copy.itemId)||state.settings.lockedItemIds?.includes(copy.itemId))throw new Error('Favorite or locked tool is protected');
 const from=state.inventory.stacks.some(row=>row.instanceId===instanceId&&row.itemId===copy.itemId)?'inventory'
  :state.bank.stacks.some(row=>row.instanceId===instanceId&&row.itemId===copy.itemId)?'bank':undefined;
 if(!from)throw new Error('The tool copy must be in Inventory or Bank to sell');
 const gain=itemVendorSellGold(itemDef(copy.itemId));
 if(!Number.isSafeInteger(gain)||!Number.isSafeInteger(from==='bank'?(state.bank.gold??0)+gain:state.character.gold+gain))throw new Error('Gold overflow');
 return {...state,
  [from]:{...state[from],stacks:state[from].stacks.filter(row=>row.instanceId!==instanceId),...(from==='bank'?{gold:(state.bank.gold??0)+gain}:{})},
  character:from==='inventory'?{...state.character,gold:state.character.gold+gain}:state.character,
  account:{...state.account,craftedGatheringToolInstances:state.account.craftedGatheringToolInstances?.filter(row=>row.id!==instanceId)},
 };
}

export type StorageLocation='inventory'|'bank';
const STORAGE_UPGRADES:Record<StorageLocation,{capacity:number;cost:number;level:number}[]>={
  inventory:[{capacity:40,cost:10000,level:10},{capacity:50,cost:30000,level:20},{capacity:60,cost:80000,level:35},{capacity:75,cost:200000,level:50},{capacity:100,cost:500000,level:70}],
  bank:[{capacity:160,cost:10000,level:10},{capacity:220,cost:30000,level:20},{capacity:300,cost:80000,level:35},{capacity:400,cost:200000,level:50},{capacity:500,cost:500000,level:70}],
};
export function storageUpgradePreview(state:GameState,location:StorageLocation){const current=state[location].capacity;return STORAGE_UPGRADES[location].find(tier=>tier.capacity>current)??null}
export function upgradeStorage(state:GameState,location:StorageLocation):GameState{
  if(!state.character)throw new Error('Create a character first');
  const next=storageUpgradePreview(state,location);if(!next)throw new Error(`${location==='bank'?'Bank':'Inventory'} capacity is already maxed`);
  if(state.character.level<next.level)throw new Error(`Requires Level ${next.level}`);
  if(state.character.gold<next.cost)throw new Error(`Requires ${next.cost.toLocaleString()} gold`);
  return {...state,[location]:{...state[location],capacity:next.capacity},character:{...state.character,gold:state.character.gold-next.cost}};
}
/** Moves every material stack that fits. Food, gear and quest items remain carried. */
export function depositAllMaterials(state:GameState):GameState{
  let next=state,moved=0;
  for(const stack of state.inventory.stacks.filter(entry=>itemDef(entry.itemId).type==='material')){
    try{next=depositToBank(next,stack.itemId,stack.quantity);moved+=stack.quantity}catch(error){if(!(error instanceof Error)||error.message!=='Bank is full')throw error}
  }
  if(!moved)throw new Error(state.inventory.stacks.some(entry=>itemDef(entry.itemId).type==='material')?'Bank has no room for these materials':'No carried materials to deposit');
  return next;
}
function combinedQty(state:GameState,itemId:string){return stackQty(state.inventory.stacks,itemId)+stackQty(state.bank.stacks,itemId);}
function consumeInventoryThenBank(state:GameState,itemId:string,quantity:number){
  if(combinedQty(state,itemId)<quantity)throw new Error('Not enough items');
  const fromInv=Math.min(stackQty(state.inventory.stacks,itemId),quantity);
  const inv=fromInv?consume(state.inventory.stacks,itemId,fromInv):state.inventory.stacks;
  const left=quantity-fromInv;
  const bank=left?consume(state.bank.stacks,itemId,left):state.bank.stacks;
  return {inventory:inv,bank};
}
export function claimOverflowToBank(state:GameState):GameState{
  if(!state.overflow.stacks.length)return state;
  const added=addBounded(state.bank.stacks,entitlementStorageCapacity(state,'bank'),state.overflow.stacks);
  return {...state,bank:{...state.bank,stacks:added.stacks},overflow:{stacks:added.overflow,expiresAtMs:added.overflow.length?state.overflow.expiresAtMs:null}};
}

export function startGathering(state:GameState,targetId:string,nowMs:number):GameState{if(HERB_NODES.some(x=>x.id===targetId))return startHerbalism(state,targetId,nowMs);state=settleOutOfCombatRecovery(finishClassDrills(state,nowMs),nowMs);const g=GATHERING.find(x=>x.id===targetId);if(!g)throw new Error('Unknown gathering target');const skill=state.skills.find(x=>x.skillId===g.skillId);if(!skill||skill.level<g.unlockLevel)throw new Error('Skill level too low');if(g.zoneId!==currentRegionId(state)){const zone=WORLD_ZONES.find(entry=>entry.id===g.zoneId);throw new Error(`Travel to ${zone?.name??g.zoneId} before gathering ${g.name}`)}return {...state,outOfCombatSinceMs:state.activity?.kind==='combat'?nowMs:state.outOfCombatSinceMs??nowMs,outOfCombatRegenRemainder:state.activity?.kind==='combat'?undefined:state.outOfCombatRegenRemainder,character:state.character?{...state.character,activityQueuePausedReason:undefined}:null,activity:{explorationGatheringLevel:nextExplorationGatheringLevel(state),skillAffinity:captureSkillAffinity(state,g.skillId),kind:g.skillId,targetId,startedAtMs:nowMs,lastClaimAtMs:nowMs,environment:captureActivityEnvironment(targetId,nowMs)}}}
export function startHerbalism(state:GameState,targetId:string,nowMs:number):GameState{state=settleOutOfCombatRecovery(finishClassDrills(state,nowMs),nowMs);const g=HERB_NODES.find(x=>x.id===targetId);if(!g)throw new Error('Unknown herbalism node');const skill=state.skills.find(x=>x.skillId==='herbalism');if(!skill||skill.level<g.unlockLevel)throw new Error('Herbalism level too low');if(g.zoneId!==currentRegionId(state))throw new Error(`Travel to ${g.zoneId} before gathering ${g.name}`);if(state.activity)throw new Error('Settle and stop the current activity first');const method=herbalismMethod(state.character?.herbalismMethodId,skill.level);return {...state,outOfCombatSinceMs:state.outOfCombatSinceMs??nowMs,outOfCombatRegenRemainder:state.outOfCombatRegenRemainder,character:state.character?{...state.character,activityQueuePausedReason:undefined}:null,activity:{explorationGatheringLevel:nextExplorationGatheringLevel(state),skillAffinity:captureSkillAffinity(state,'herbalism'),kind:'herbalism',targetId,startedAtMs:nowMs,lastClaimAtMs:nowMs,environment:captureActivityEnvironment(targetId,nowMs),herbalismMethodId:method.id}}}
export function startExploration(state:GameState,routeId:string,nowMs:number):GameState{
 if(accountExplorationProgress(state))throw new Error('legacy_exploration_dispatch_closed');
 const route=explorationRoute(routeId);if(!route)throw new Error('Unknown exploration route');
 const zone=WORLD_ZONES.find(item=>item.id===route.zoneId);
 if(!zone||worldZoneInDevelopment(zone))throw new Error('This scouting region is still in development');
 state=finishClassDrills(state,nowMs);
 if(!state.character||state.character.level<route.requiredLevel)throw new Error(`Reach character level ${route.requiredLevel} to explore this route`);
 const exploration=state.skills.find(skill=>skill.skillId==='exploration');
 if(!exploration||exploration.level<route.requiredExplorationLevel)throw new Error(`Reach Exploration level ${route.requiredExplorationLevel} to scout this route`);
 const prerequisite=unmetScoutingPrerequisite(route,state.exploredRouteIds);
 if(prerequisite)throw new Error(`Complete ${prerequisite.name} before scouting ${route.name}`);
 if(route.zoneId!==currentRegionId(state))throw new Error(`Travel to ${zone.name} before exploring`);
 if(state.activity){state=claimActivity(state,nowMs).state;state=stopActivity(state,nowMs);}
 return {...state,outOfCombatSinceMs:state.outOfCombatSinceMs??nowMs,activity:{kind:'exploration',targetId:routeId,startedAtMs:nowMs,lastClaimAtMs:nowMs,environment:captureActivityEnvironment(routeId,nowMs)}};
}
/** An active copy and one reserve per tier live in character equipment storage.
 * Existing equipped slots are the active copy: no save-time migration, changed
 * ownership, or fabricated per-copy affix is required. */
type StoredGatheringTool={itemId:string;instanceId?:string};
function activeGatheringToolSlot(state:GameState,skillId:GatheringSkillId,tier:GatheringToolTier):StoredGatheringTool|undefined{
 const tool=equippedGatheringTools(state,skillId).find(row=>row.tier===tier);
 if(!tool)return undefined;
 return {itemId:tool.id,instanceId:state.character?.equippedToolInstanceIdsByTier?.[skillId]?.[tier]};
}
function reserveGatheringToolSlot(state:GameState,skillId:GatheringSkillId,tier:GatheringToolTier):StoredGatheringTool|undefined{
 const saved=reservedGatheringTool(state,skillId,tier);
 if(state.character?.savedToolIdsByTier?.[skillId]?.[tier]&&!saved)throw new Error('Saved tool copy is invalid');
 return saved?{itemId:saved.tool.id,instanceId:saved.instanceId}:undefined;
}
function setGatheringToolSlots(state:GameState,skillId:GatheringSkillId,tier:GatheringToolTier,active?:StoredGatheringTool,reserve?:StoredGatheringTool):GameState{
 const character=state.character;
 if(!character)throw new Error('Character required');
 const equippedIds={...(character.equippedToolIdsByTier?.[skillId]??{})};
 // Older saves have only equippedToolIds (best-tool pointer). Preserve that
 // physical tool when adding a different tier for the first time, rather than
 // discarding the legacy contribution during modern slot initialization.
 if(character.equippedToolIdsByTier?.[skillId]===undefined){
  const legacy=gatheringToolDef(character.equippedToolIds?.[skillId]);
  if(legacy?.skillId===skillId)equippedIds[legacy.tier]=legacy.id;
 }
 const equippedInstances={...(character.equippedToolInstanceIdsByTier?.[skillId]??{})};
 const savedIds={...(character.savedToolIdsByTier?.[skillId]??{})};
 const savedInstances={...(character.savedToolInstanceIdsByTier?.[skillId]??{})};
 if(active){equippedIds[tier]=active.itemId;if(active.instanceId)equippedInstances[tier]=active.instanceId;else delete equippedInstances[tier];}
 else{delete equippedIds[tier];delete equippedInstances[tier];}
 if(reserve){savedIds[tier]=reserve.itemId;if(reserve.instanceId)savedInstances[tier]=reserve.instanceId;else delete savedInstances[tier];}
 else{delete savedIds[tier];delete savedInstances[tier];}
 const equippedToolIds={...(character.equippedToolIds??{})};
 const highest=Object.entries(equippedIds).map(([t,id])=>({tier:Number(t),id})).sort((a,b)=>b.tier-a.tier)[0];
 if(highest)equippedToolIds[skillId]=highest.id;
 else delete equippedToolIds[skillId];
 return {...state,character:{...character,equippedToolIds,
  equippedToolIdsByTier:{...(character.equippedToolIdsByTier??{}),[skillId]:equippedIds},
  equippedToolInstanceIdsByTier:{...(character.equippedToolInstanceIdsByTier??{}),[skillId]:equippedInstances},
  savedToolIdsByTier:{...(character.savedToolIdsByTier??{}),[skillId]:savedIds},
  savedToolInstanceIdsByTier:{...(character.savedToolInstanceIdsByTier??{}),[skillId]:savedInstances}}};
}
/** Remove exactly one inventory copy, never implicitly consuming a different
 * receipt when an untracked legacy stack shares the same item definition. */
function takeInventoryGatheringTool(state:GameState,itemId:string,instanceId?:string){
 const preferred=state.inventory.stacks.findIndex(row=>row.itemId===itemId&&row.quantity>0&&!row.instanceId);
 const index=instanceId?state.inventory.stacks.findIndex(row=>row.itemId===itemId&&row.quantity===1&&row.instanceId===instanceId):
  preferred>=0?preferred:state.inventory.stacks.findIndex(row=>row.itemId===itemId&&row.quantity===1&&!!row.instanceId);
 if(index<0)throw new Error('Tool copy is not in Inventory');
 const row=state.inventory.stacks[index];
 if(row.instanceId){
  const copy=validateGatheringToolRoll(state.account.craftedGatheringToolInstances?.find(entry=>entry.id===row.instanceId),itemId);
  if(!copy||row.quantity!==1)throw new Error('Unverified tool copy');
 }
 const stacks=state.inventory.stacks.flatMap((entry,i)=>i!==index?[entry]:entry.quantity>1?[{...entry,quantity:entry.quantity-1}]:[]);
 return {stacks,copy:{itemId, ...(row.instanceId?{instanceId:row.instanceId}:{})} as StoredGatheringTool};
}
export function equipGatheringTool(state:GameState,itemId:string,nowMs=Date.now(),instanceId?:string):GameState{
 if(!state.character)throw new Error('Create a character first');
 const tool=gatheringToolDef(itemId);if(!tool)throw new Error('Not a gathering tool');
 if(state.character.level<tool.requiredCharacterLevel)throw new Error(`Requires Level ${tool.requiredCharacterLevel}`);
 const skill=state.skills.find(entry=>entry.skillId===tool.skillId);
 if(!skill||skill.level<tool.unlockLevel)throw new Error(`Requires ${tool.skillId} level ${tool.unlockLevel}`);
 const current=activeGatheringToolSlot(state,tool.skillId,tool.tier);
 if(current&&current.itemId===itemId&&(!instanceId||current.instanceId===instanceId))return state;
 const settled=state.activity?.kind===tool.skillId?claimActivity(state,nowMs).state:state;
 const selected=takeInventoryGatheringTool(settled,itemId,instanceId);
 let stacks=selected.stacks;
 const reserve=reserveGatheringToolSlot(settled,tool.skillId,tool.tier);
 let nextReserve=reserve;
 if(current){
  if(!reserve)nextReserve=current;
  else{
   const returned=addBounded(stacks,entitlementStorageCapacity(settled,'inventory'),[{itemId:current.itemId,quantity:1,...(current.instanceId?{instanceId:current.instanceId}:{})}]);
   if(returned.overflow.length)throw new Error('Free an Inventory slot or withdraw your saved tool first');
   stacks=returned.stacks;
  }
 }
 return setGatheringToolSlots({...settled,inventory:{...settled.inventory,stacks}},tool.skillId,tool.tier,selected.copy,nextReserve);
}
/** Store one reserve per tier without Inventory capacity usage. If no active tool
 * exists, the first tool is equipped instead, preserving legacy behaviour. */
export function saveGatheringToolReserve(state:GameState,itemId:string,instanceId?:string,nowMs=Date.now()):GameState{
 if(!state.character)throw new Error('Character required');
 const tool=gatheringToolDef(itemId);if(!tool)throw new Error('Not a gathering tool');
 const tier=tool.tier;
 const current=activeGatheringToolSlot(state,tool.skillId,tier);
 if(!current)return equipGatheringTool(state,itemId,nowMs,instanceId);
 if(reserveGatheringToolSlot(state,tool.skillId,tier))throw new Error('This tier already has two saved tools');
 const selected=takeInventoryGatheringTool(state,itemId,instanceId);
 if(selected.copy.instanceId&&selected.copy.instanceId===current.instanceId)throw new Error('Tool copy is already active');
 return setGatheringToolSlots({...state,inventory:{...state.inventory,stacks:selected.stacks}},tool.skillId,tier,current,selected.copy);
}
/** Instant swap inside tool storage. Settle the running activity using the old
 * loadout before changing roll, so the new affix cannot modify past rewards. */
export function activateGatheringToolReserve(state:GameState,skillId:GatheringSkillId,tier:GatheringToolTier,nowMs=Date.now()):GameState{
 if(!state.character)throw new Error('Character required');
 const reserve=reserveGatheringToolSlot(state,skillId,tier);
 if(!reserve)throw new Error('No reserve tool saved in this tier');
 const tool=gatheringToolDef(reserve.itemId);
 if(!tool||tool.skillId!==skillId||tool.tier!==tier)throw new Error('Invalid saved tool tier');
 if(state.character.level<tool.requiredCharacterLevel)throw new Error(`Requires Level ${tool.requiredCharacterLevel}`);
 const skill=state.skills.find(row=>row.skillId===skillId);
 if(!skill||skill.level<tool.unlockLevel)throw new Error(`Requires ${skillId} level ${tool.unlockLevel}`);
 const current=activeGatheringToolSlot(state,skillId,tier);
 const settled=state.activity?.kind===skillId?claimActivity(state,nowMs).state:state;
 return setGatheringToolSlots(settled,skillId,tier,reserve,current);
}
/** Release only the reserve copy to the chosen storage; active effects stay untouched. */
export function withdrawGatheringToolReserve(state:GameState,skillId:GatheringSkillId,tier:GatheringToolTier,to:'inventory'|'bank'='inventory'):GameState{
 if(!state.character)throw new Error('Character required');
 const reserve=reserveGatheringToolSlot(state,skillId,tier);
 if(!reserve)throw new Error('No saved reserve in this tier');
 const added=addBounded(state[to].stacks,entitlementStorageCapacity(state,to),[{itemId:reserve.itemId,quantity:1,...(reserve.instanceId?{instanceId:reserve.instanceId}:{})}]);
 if(added.overflow.length)throw new Error(to==='bank'?'Bank is full':'Inventory is full');
 return setGatheringToolSlots({...state,[to]:{...state[to],stacks:added.stacks}},skillId,tier,activeGatheringToolSlot(state,skillId,tier),undefined);
}
/** Removing an active copy promotes the reserve, if one exists, then returns
 * only the removed physical copy to the chosen storage. */
export function unequipGatheringTool(state:GameState,skillId:GatheringSkillId,nowMs=Date.now(),itemId?:string,to:'inventory'|'bank'='inventory'):GameState{
 if(!state.character)return state;
 const equipped=equippedGatheringTools(state,skillId);
 const selected=itemId?equipped.find(row=>row.id===itemId):equipped[equipped.length-1];
 if(!selected)return state;
 const tier=selected.tier;
 if(reserveGatheringToolSlot(state,skillId,tier))
  return withdrawGatheringToolReserve(activateGatheringToolReserve(state,skillId,tier,nowMs),skillId,tier,to);
 const current=activeGatheringToolSlot(state,skillId,tier);
 if(!current)return state;
 const settled=state.activity?.kind===skillId?claimActivity(state,nowMs).state:state;
 const added=addBounded(settled[to].stacks,entitlementStorageCapacity(settled,to),[{itemId:current.itemId,quantity:1,...(current.instanceId?{instanceId:current.instanceId}:{})}]);
 if(added.overflow.length)throw new Error(to==='bank'?'Bank is full':'Free one Inventory slot before unequipping this tool');
 return setGatheringToolSlots({...settled,[to]:{...settled[to],stacks:added.stacks}},skillId,tier,undefined,undefined);
}
export function craftRecipe(state:GameState,recipeId:string,nowMs=Date.now(),sequence=0):GameState{
  if(!state.character)throw new Error('No character');
  if(recipeId.startsWith('BREW_'))throw new Error('Timed alchemy recipes must be started as a batch.');
  if(recipeId.startsWith('CRAFT_NOVICE_'))throw new Error('Legacy novice equipment can no longer be crafted. Use the Equipment Workshop.');
  const r=recipeDef(recipeId);if(!r)throw new Error('Unknown recipe');
  if(isRetiredStandardOffhandId(r.output.itemId))throw new Error('This legacy offhand is no longer craftable. Use the Equipment Workshop.');
  if(sharedOffhandCandidateById(r.output.itemId))throw new Error('Shared offhands must be crafted through the timed Equipment Workshop.');
  if(isWinterHearthLightRecipe(recipeId))throw new Error('Winter Hearth Lights must be crafted as timed processing.');
  if(r.classId&&r.classId!==state.character.classId&&!r.v33SetId)throw new Error('This recipe belongs to another class');
  if(state.character.level<(r.characterLevel??1))throw new Error(`Requires character level ${r.characterLevel}`);
  if(r.requiresCraftedItemId&&!state.character.craftedNoviceItemIds?.includes(r.requiresCraftedItemId))throw new Error(`Craft ${itemDef(r.requiresCraftedItemId).name} first`);
  const tool=gatheringToolDef(r.output.itemId);
  if(tool){
    if(state.character.level<tool.requiredCharacterLevel)throw new Error(`Requires Level ${tool.requiredCharacterLevel}`);
    const gatheringSkill=state.skills.find(x=>x.skillId===tool.skillId);
    if(!gatheringSkill||gatheringSkill.level<tool.unlockLevel)throw new Error(`Requires ${tool.skillId} level ${tool.unlockLevel}`);
  }
  const knowledgeLearned=!r.requiredKnowledgeId||(state.account.unlockedKnowledgeIds??[]).includes(r.requiredKnowledgeId);
  if(!knowledgeLearned){
    if(!r.knowledgeItemId)throw new Error('Recipe blueprint is missing');
    if(combinedQty(state,r.knowledgeItemId)<1)throw new Error(`Requires ${itemDef(r.knowledgeItemId).name}`);
  }
  const sk=state.skills.find(x=>x.skillId===r.skillId);if(!sk||sk.level<r.level)throw new Error(`Requires ${r.skillId} level ${r.level}`);
  if(state.character.gold<r.gold)throw new Error('Not enough gold');
  const outputDef=itemDef(r.output.itemId),multipliers=characterPermanentMultipliers(state),candyMultiplier=seasonalActionXpFactor(state,nowMs,'skill',eventCandyUtilityMultiplier(state,nowMs)),mastery=professionMasteryMultipliers(r.id,state.account.professionMasteryByAction?.[r.id]),outputEligible=outputDef.type!=='gear'&&outputDef.type!=='tool',affinityXpKey=affinityXpRemainderKey(state.character.id,r.skillId),affinityXpGain=settleAffinitySkillXp(professionActionPace(state,r,'instant').xpPerAction*candyMultiplier,state.rewardRemainders?.[affinityXpKey],totalXpAtLevel(100)-sk.xp),baseXp=affinityXpGain.xp,masteryKey=`mastery:craft:${r.id}:yield`,masteryRaw=r.output.quantity*(outputEligible?mastery.yield:1)+(state.rewardRemainders?.[masteryKey]??0),masteryOutput=outputEligible?Math.floor(masteryRaw):r.output.quantity,masteryRemainder=outputEligible?Math.max(0,masteryRaw-masteryOutput):0;
  const masteryState={...state,rewardRemainders:{...(state.rewardRemainders??{}),[affinityXpKey]:affinityXpGain.remainder,[masteryKey]:masteryRemainder}} as GameState;
  const boosted=applyDailySupplyCraft(masteryState,{seconds:r.seconds,outputQuantity:masteryOutput,xp:baseXp,outputEligible,supplyXpBase:professionActionPace(state,r,'instant').xpPerAction*seasonalActionXpFactor(state,nowMs,'skill',1)}),boostedState=boosted.state;
  let inv=boostedState.inventory.stacks,bank=boostedState.bank.stacks;
  let unlockedKnowledgeIds=[...(boostedState.account.unlockedKnowledgeIds??[])];
  let temp={...boostedState,inventory:{...boostedState.inventory,stacks:inv},bank:{...boostedState.bank,stacks:bank}} as GameState;
  if(!knowledgeLearned&&r.requiredKnowledgeId&&r.knowledgeItemId){
    const learned=consumeInventoryThenBank(temp,r.knowledgeItemId,1);
    inv=learned.inventory;bank=learned.bank;
    unlockedKnowledgeIds=[...new Set([...unlockedKnowledgeIds,r.requiredKnowledgeId])];
    temp={...temp,inventory:{...temp.inventory,stacks:inv},bank:{...temp.bank,stacks:bank},account:{...temp.account,unlockedKnowledgeIds}};
  }
  for(const i of r.inputs){
    const consumed=consumeInventoryThenBank(temp,i.itemId,i.quantity);
    inv=consumed.inventory;bank=consumed.bank;
    temp={...temp,inventory:{...temp.inventory,stacks:inv},bank:{...temp.bank,stacks:bank}};
  }
  // Each newly crafted tool is a distinct, verifiable one-affix item. The
  // receipt is stable for deterministic offline replay; old tool stacks stay
  // neutral base/Q50 without acquiring fabricated rolls.
  const receiptKey=`${nowMs}:${boostedState.account.craftedGatheringToolInstances?.length??0}:${r.id}`;
  const craftedTool=tool?mintGatheringTool(tool.id,boostedState.character!.id,receiptKey,nowMs):undefined;
  const output=addBounded(inv,entitlementStorageCapacity(boostedState,'inventory'),[
    craftedTool?{itemId:tool!.id,quantity:1,instanceId:craftedTool.id}:{...r.output,quantity:boosted.outputQuantity}
  ]);
  inv=output.stacks;
  if(output.overflow.length){
    const b=addBounded(bank,entitlementStorageCapacity(boostedState,'bank'),output.overflow);bank=b.stacks;
    if(b.overflow.length)throw new Error('Inventory and Bank are full');
  }
  const xp=Math.min(totalXpAtLevel(100),sk.xp+boosted.xp);
  const next={...boostedState,character:{...boostedState.character!,gold:boostedState.character!.gold-r.gold,...(r.noviceSetId?{craftedNoviceItemIds:[...new Set([...(boostedState.character!.craftedNoviceItemIds??[]),r.output.itemId])]}:{})},inventory:{...boostedState.inventory,stacks:inv},bank:{...boostedState.bank,stacks:bank},account:{...boostedState.account,unlockedKnowledgeIds,...(craftedTool?{craftedGatheringToolInstances:[...(boostedState.account.craftedGatheringToolInstances??[]),craftedTool]}:{})},skills:boostedState.skills.map(x=>x.skillId===r.skillId?{...x,xp,level:levelFromXp(xp)}:x)} as GameState;
  const progressed=applyTrustedLongTermProgression(next,[{kind:'crafting',contentId:r.id,units:1}],undefined,nowMs,{accountId:longTermAccountScope(boostedState),eventId:`craft:${state.character.id}:${r.id}:${nowMs}${sequence?`:${sequence}`:""}`}).state;
  return outputDef.type==='gear'?recordCompanionActivity(refreshQuests(grantEventActivity(progressed,'crafting',nowMs)),'crafting',r.output.itemId,r.output.quantity,nowMs):refreshQuests(grantEventActivity(progressed,'crafting',nowMs))
}

/** Equip owned novice pieces atomically. No gear is granted, discarded or taken from overflow. */
export function equipNoviceSet(state:GameState):GameState{
  if(!state.character)throw new Error('No character');
  const set=noviceSetFor(state.character.classId),equipment={...state.character.equipment};
  const equipmentInstanceIds={...(state.character.equipmentInstanceIds??{})};
  if(auditCraftedGearOwnership(state).problems.length)throw new Error('Equipment identity conflict; contact support before equipping a set');
  let next=state;const replaced:ItemStack[]=[];
  const displace=(slot:GearSlot)=>{
    const itemId=equipment[slot],instanceId=equipmentInstanceIds[slot];
    if(itemId)replaced.push({itemId,quantity:1,...(instanceId?{instanceId}:{})});
    delete equipmentInstanceIds[slot];
  };
  for(const slot of set.slots){
    const id=noviceItemId(set.classId,slot);
    if(equipment[slot]===id)continue;
    // Novice items use legacy item-ID custody; never consume a unique copy by type.
    const hasLegacy=(stacks:ItemStack[])=>stacks.some(row=>row.itemId===id&&row.instanceId===undefined&&row.quantity>0);
    const pouch=equipmentPouch(next);
    if(hasLegacy(next.inventory.stacks))next={...next,inventory:{...next.inventory,stacks:consume(next.inventory.stacks,id,1)}};
    else if(hasLegacy(next.bank.stacks))next={...next,bank:{...next.bank,stacks:consume(next.bank.stacks,id,1)}};
    else if(hasLegacy(pouch.stacks))next={...next,character:{...next.character!,equipmentPouch:{...pouch,stacks:consume(pouch.stacks,id,1)}}};
    else throw new Error(`Missing ${itemDef(id).name} in Inventory, Bank or Equipment Pouch`);
    displace(slot);
    equipment[slot]=id;
  }
  // Full-state artwork has no independent cape or unrelated offhand overlay.
  for(const slot of ['cape','offhand'] as GearSlot[]){if(!set.slots.includes(slot)&&equipment[slot]){displace(slot);delete equipment[slot]}}
  // Return displaced physical copies to the character's Gear pouch first.
  // Keep the historical Inventory and Bank path when that pouch is full.
  const remaining:ItemStack[]=[];
  for(const stack of replaced){
    const placed=tryStoreEquipmentInPouch(next,stack);
    if(placed)next=placed;else remaining.push(stack);
  }
  const inv=addBounded(next.inventory.stacks,entitlementStorageCapacity(next,'inventory'),remaining);
  const bank=addBounded(next.bank.stacks,entitlementStorageCapacity(next,'bank'),inv.overflow);
  if(bank.overflow.length)throw new Error('Free Equipment Pouch, Inventory or Bank space for replaced equipment');
  next={...next,inventory:{...next.inventory,stacks:inv.stacks},bank:{...next.bank,stacks:bank.stacks},character:{...next.character!,equipment,equipmentInstanceIds}};
  if(auditCraftedGearOwnership(next).problems.length)throw new Error('Equipment identity conflict after set swap');
  next.character!.currentHp=Math.min(state.character.currentHp,soloHuntEffectiveStats(next).hp);
  return refreshQuests(next);
}

export function regionalReadiness(state:GameState){
  if(!state.character)return {total:0,level:0,quest:0,equipment:0,food:0,mastery:0,recommended:false};
  const level=Math.min(30,Math.floor(legacyCharacterLevelFromXp(state.character.xp)/25*30));
  const q14=state.quests.find(q=>q.questId==='QST_014');const quest=q14&&q14.status!=='locked'?15:0;
  let equipment=0;for(const id of Object.values(state.character.equipment)){if(id)equipment+=itemDef(id).readiness||0;}equipment=Math.min(35,equipment);
  const foodDef=state.character.equippedFoodId?itemDef(state.character.equippedFoodId):undefined;const foodQty=stackQty(state.inventory.stacks,state.character.equippedFoodId);
  const food=Math.min(10,(foodDef?.readiness||0)+(foodQty>=10?3:foodQty>=5?2:foodQty>0?1:0));
  const get=(id:string)=>state.skills.find(s=>s.skillId===id as any)?.level||1;
  let mastery=0;if(get('mining')>=15)mastery+=2;if(get('smithing')>=18)mastery+=3;if(get('fishing')>=14)mastery+=2;if(get('cooking')>=16)mastery+=3;
  mastery=Math.min(10,mastery);const total=level+quest+equipment+food+mastery;
  return {total,level,quest,equipment,food,mastery,recommended:total>=80};
}
/** Chapter 1's first boss is a T2 preparation checkpoint. This only affects
 * the dedicated Fallen Knight story/rematch simulator, not ordinary hunts. */
export const FALLEN_KNIGHT_EXPECTED_GEAR_TIER=2;
export function fallenKnightGearReadiness(state:GameState){return storyBossGearReadiness(state,FALLEN_KNIGHT_EXPECTED_GEAR_TIER,equippedGearTier);}
/** The Sand Tyrant closes Sunscar: a T4 preparation checkpoint. */
export const SAND_TYRANT_EXPECTED_GEAR_TIER=4;
export function sandTyrantGearReadiness(state:GameState){return storyBossGearReadiness(state,SAND_TYRANT_EXPECTED_GEAR_TIER,equippedGearTier,'regional');}
/** The Frost Wyrm closes Frostmarch: a T5 preparation checkpoint. */
export const FROST_WYRM_EXPECTED_GEAR_TIER=5;
export function frostWyrmGearReadiness(state:GameState){return storyBossGearReadiness(state,FROST_WYRM_EXPECTED_GEAR_TIER,equippedGearTier,'final');}
/** Tier of an equipped piece: Equipment 2.0 gear carries equipmentTier; legacy gear
 * and accessories encode it in the id (T<n>P_ / T<n>X_). */
function equippedGearTier(itemId:string){
 const tier=(itemDef(itemId) as {equipmentTier?:number}).equipmentTier;
 if(typeof tier==='number'&&tier>0)return tier;
 const match=/^T([1-9])[PX]_/.exec(itemId);return match?Number(match[1]):0;
}
/** Boss gear checks read real tiers and never count the empty offhand of a
 * two-handed class as missing gear. */
function storyBossGearReadiness(state:GameState,expectedTier:number,tierOf:(itemId:string)=>number,checkpoint:'early'|'regional'|'final'='early'){
 const tierGap=regionalEquippedTierGap(state,expectedTier,tierOf);
 // The later regional preparation checkpoints use the measured stronger curve.
 // Correct-tier builds are unaffected; missing gear is a proportional penalty,
 // not a hard tier gate. Fallen Knight and ordinary hunts keep their own rules.
 const outputPenalty=checkpoint==='final'?.30:checkpoint==='regional'?.24:.15,incomingPenalty=checkpoint==='final'?.50:checkpoint==='regional'?.40:.25;
 return {
  tierGap,
  outgoingDamageMultiplier:Math.max(.70,1-tierGap*outputPenalty),
  actionSpeedMultiplier:Math.max(.70,1-tierGap*outputPenalty),
  incomingDamageMultiplier:1+tierGap*incomingPenalty,
 };
}
/** The one buff tonic a player brings to a Fallen Knight attempt. Validated against carried stock. */
export function fallenKnightTonic(state:GameState,tonicId?:string):PotionDefinition|undefined{
  if(tonicId===undefined)return undefined;
  const tonic=potionDef(tonicId);
  if(!tonic||tonic.effect.kind!=='preparation')throw new Error('Only a buff tonic can be used in boss fights.');
  if(stackQty(state.inventory.stacks,tonic.id)<1)throw new Error(`No ${tonic.name} carried. Brew one in Alchemy or withdraw it from the Bank.`);
  return tonic;
}
/** The optional tree projection is supplied by the server's frozen-build adapter,
 * never extracted from GameState or a request body. Omitted/empty effects preserve
 * existing boss snapshots exactly. Typed damage and ability choices need their
 * own engine binding; do not treat them as generic Attack. */
export function fallenKnightPlayerSnapshot(state:GameState,tonic?:PotionDefinition,gear=fallenKnightGearReadiness(state),confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):FallenKnightPlayerSnapshot{
  const character=state.character;if(!character)throw new Error('No character');
  const tree=projectConfirmedTreeEffectsV2(confirmedTree);
  const hasEffects=confirmedTree!==undefined&&Object.values(confirmedTree).some(value=>value!==0);
  const stats=effectiveStats(state,hasEffects?confirmedTree:undefined,compactSkills),multipliers=characterPermanentMultipliers(state),companion=companionCombatContribution(state),style=classCombatStyle(character.classId);
  // Choice damage reduction is a distinct passive channel, applied once after
  // the existing ward/equipment/companion/tonic mitigation and its floor.
  const choiceReduction=Math.max(0,Math.min(.08,tree.damageReduction));
  const baseline=hasEffects?effectiveStats(state,undefined,compactSkills):stats;
  const choicePenetration=Math.max(0,stats.penetration-baseline.penetration);
  const choiceGuardPower=Math.max(0,stats.abilityDamage-baseline.abilityDamage);
  const effectGems=equippedEffectGemBonuses(state),baseCritChance=CLASSES.find(def=>def.id===character.classId)?.role==='Damage'?.10:.05,setCombat=equipmentSetCombatModifiers(state,baseCritChance,.84);
  // Legacy saved preparations grant nothing; only the tonic brought to this attempt applies.
  const prep=tonic?.effect.kind==='preparation'?tonic.effect:undefined;
  const nativeSoloOffense=NATIVE_EFFECT_GEMS_ENABLED_V2?projectNativeSoloOffenseV2(state):undefined;
  const nativeSoloDefense=NATIVE_EFFECT_GEMS_ENABLED_V2?projectNativeSoloDefenseV2(state):undefined;
  const nativeSoloSupport=NATIVE_EFFECT_GEMS_ENABLED_V2?projectNativeSoloSupportV2(state):undefined;
  const nativeSustenance=NATIVE_EFFECT_GEMS_ENABLED_V2?projectNativeSustenanceV2(state):undefined;
  return {
    ...(nativeSustenance?{nativeSustenance}:{}),
    ...(nativeSoloSupport?{nativeSoloSupport}:{}),
    ...(nativeSoloDefense?{nativeSoloDefense,nativeBaseWard:stats.ward}:{}),
    ...(nativeSoloOffense?{nativeSoloOffense}:{}),
    name:character.name,classId:character.classId,classSkillLevel:characterClassSkills(character)[0]?.level??1,maxHp:stats.hp,currentHp:Math.max(1,Math.min(stats.hp,character.currentHp||stats.hp)),
    attack:stats.attack,offense:stats.offense,defense:stats.defense,power:stats.power,accuracy:stats.accuracy,evasion:stats.evasion,critChance:stats.critChance,critMultiplier:stats.critMultiplier,haste:stats.haste,
    armorPenetration:characterClassEffects(character).penetration,classHealingMultiplier:stats.classHealing,hexPotency:characterClassEffects(character).potency,
    ...(choicePenetration>0?{treePenetration:choicePenetration}:{}),
    ...(choiceGuardPower>0?{treeGuardAbilityPower:choiceGuardPower}:{}),
    ...(tree.healingFlat>0?{treeHealingFlat:tree.healingFlat}:{}),
    ...(Object.values(tree.elementalDamage).some(v=>v>0)?{treeDamageChannels:tree.elementalDamage}:{}),
    ...(Object.values(tree.elementalResistance).some(v=>v>0)?{treeResistanceChannels:tree.elementalResistance}:{}),
    ...(tree.retaliation>0?{treeRetaliation:tree.retaliation}:{}),
    ...(compactSkills?{compactSkills:assertCompactSkillsV2(compactSkills,character.classId)}:{}),
    damageMultiplier:Math.max(.7,(1+effectGems.boss_power)*setCombat.penetrationMultiplier)*gear.outgoingDamageMultiplier*(1+(prep?.damageDealtFraction??0)),
    // Stat Gem and set Haste are already included in stats.haste, used by the story-boss attack timer.
    // Do not apply them again through actionSpeedMultiplier.
    actionSpeedMultiplier:Math.max(.65,style.speedMultiplier*multipliers.combatSpeedMultiplier*companion.outputMultiplier*(1+effectGems.combat_speed))*gear.actionSpeedMultiplier,
    incomingDamageMultiplier:Math.max(.45,style.damageTakenMultiplier*multipliers.incomingDamageMultiplier*companion.incomingDamageMultiplier*(1-effectGems.damage_reduction)*Math.max(.5,1-stats.ward)*(1-(prep?.damageReductionFraction??0)))*gear.incomingDamageMultiplier*(1-choiceReduction),
    // Boss encounters never drink healing potions; the snapshot carries no potion stock.
    tonicAbilityPower:prep?.abilityPowerFraction??0,gearAbilityDamage:stats.abilityDamage,
    autoEatThresholdPct:state.settings.autoEatThresholdPct,
  };
}

/** Sand Tyrant fights are resolved by the server from a full-health snapshot: the
 * regional encounter neither reads nor spends current HP, food or potions. */
export function sandTyrantPlayerSnapshot(state:GameState,tonic?:PotionDefinition,confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):FallenKnightPlayerSnapshot{
  const snapshot=fallenKnightPlayerSnapshot(state,tonic,sandTyrantGearReadiness(state),confirmedTree,compactSkills);
  return {...snapshot,currentHp:snapshot.maxHp};
}
export function previewSandTyrantBattle(state:GameState,seed:string,tonicId?:string):StoryBossBattleResult{
  if(!state.character)throw new Error('No character');
  return simulateStoryBossBattle(SAND_TYRANT_ENCOUNTER,sandTyrantPlayerSnapshot(state,fallenKnightTonic(state,tonicId)),seed,'story');
}

/** Frost Wyrm fights are resolved by the server from a full-health snapshot, exactly
 * like the Sand Tyrant: the regional encounter neither reads nor spends current HP,
 * food or potions. Only the T5 gear check differs. */
export function frostWyrmPlayerSnapshot(state:GameState,tonic?:PotionDefinition,confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):FallenKnightPlayerSnapshot{
  const snapshot=fallenKnightPlayerSnapshot(state,tonic,frostWyrmGearReadiness(state),confirmedTree,compactSkills);
  return {...snapshot,currentHp:snapshot.maxHp};
}
export function previewFrostWyrmBattle(state:GameState,seed:string,tonicId?:string):StoryBossBattleResult{
  if(!state.character)throw new Error('No character');
  return simulateStoryBossBattle(FROST_WYRM_ENCOUNTER,frostWyrmPlayerSnapshot(state,fallenKnightTonic(state,tonicId)),seed,'story');
}

function fallenKnightDropRoll(state:GameState,seed:string):ItemStack[]{
  const boss=MONSTERS.find(row=>row.id==='FALLEN_KNIGHT');if(!boss||!state.character)return [];
  const items:ItemStack[]=[];
  boss.drops.forEach((drop,index)=>{
    if(random01(seed,index*2)>=Math.min(1,Math.max(0,drop.chance)))return;
    const quantity=drop.min+Math.floor(random01(seed,index*2+1)*(drop.max-drop.min+1));
    if(quantity>0)items.push({itemId:drop.itemId,quantity});
  });
  return stackItems([],settleHuntGemRewardRowsV2(items,newHuntGemRewardVersionV2()));
}

export function previewFallenKnightBattle(state:GameState,nowMs=Date.now(),mode:'story'|'rematch'='story',tonicId?:string,confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):FallenKnightBattleResult{
  if(!state.character)throw new Error('No character');
  return simulateFallenKnightStoryBattle(fallenKnightPlayerSnapshot(state,fallenKnightTonic(state,tonicId),fallenKnightGearReadiness(state),confirmedTree,compactSkills),`${state.character.id}:FALLEN_KNIGHT_${mode.toUpperCase()}:${nowMs}`,mode);
}

export function fallenKnightWinChance(state:GameState){const r=regionalReadiness(state).total;if(r<50)return .10;if(r<60)return .18;if(r<70)return .34;if(r<80)return .48;if(r<90)return .64;if(r<100)return .82;return .90;}
/** Rewarded rematches stay capped weekly; all valid attempts return the same battle timeline for cinematic playback. */
function withFallenKnightTonicNote<T extends {message:string;battle?:FallenKnightBattleResult}>(result:T,tonicId?:string):T{
  const tonic=tonicId===undefined?undefined:potionDef(tonicId);
  return tonic&&result.battle?{...result,message:`${result.message} ${tonic.name} used (one tonic per attempt).`}:result;
}
export function challengeFallenKnightRematch(state:GameState,nowMs:number,tonicId?:string,confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):{state:GameState;won:boolean;message:string;battle:FallenKnightBattleResult}{
  return withFallenKnightTonicNote(settleFallenKnightRematch(state,nowMs,tonicId,confirmedTree,compactSkills),tonicId);
}
function settleFallenKnightRematch(state:GameState,nowMs:number,tonicId:string|undefined,confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):{state:GameState;won:boolean;message:string;battle:FallenKnightBattleResult}{
  if(!state.character||state.character.level<rebasedCombatLevelFromLegacyLevel(25)||!state.defeatedBossIds.includes('FALLEN_KNIGHT'))throw new Error('Defeat the Fallen Knight in the story first.');
  state=settleOutOfCombatRecovery(state,nowMs);
  if(!state.character)throw new Error('No character');
  const weekly=fallenKnightWeeklyStatus(state,nowMs);
  if(weekly.remaining<=0)throw new Error('Fallen Knight weekly rematches are complete. Rewards reset with the next UTC week.');
  const tonic=fallenKnightTonic(state,tonicId),battle=previewFallenKnightBattle(state,nowMs,'rematch',tonicId,confirmedTree,compactSkills),stats=effectiveStats(state,confirmedTree,compactSkills);
  // Boss attempts never spend healing potions or food; the brought tonic is spent win or lose.
  const inventory=tonic?consume(state.inventory.stacks,tonic.id,1):state.inventory.stacks;
  // One prepared enhancement lasts one boss attempt, not unlimited weekly rematches.
  const postFightCharacter={...state.character,preparation:undefined,currentHp:Math.max(1,Math.min(stats.hp,battle.finalPlayerHp||1))};
  const attemptMetrics={...(state.account.longTermMetrics??{})};
  attemptMetrics['companions.fallen_knight_rematch_attempts']=(attemptMetrics['companions.fallen_knight_rematch_attempts']??0)+1;
  let next={...state,inventory:{...state.inventory,stacks:inventory},character:postFightCharacter,activity:null,outOfCombatSinceMs:nowMs,outOfCombatRegenRemainder:undefined,account:{...state.account,longTermMetrics:attemptMetrics}} as GameState;
  if(!battle.won){
    next.account.companionLastBattle={title:'Fallen Knight rematch',won:false,durationMs:battle.durationMs,gold:0,essence:0,bondstones:0,atMs:nowMs};
    return {state:next,won:false,battle,message:`Fallen Knight rematch lost after ${Math.max(1,Math.round(battle.durationMs/1000))}s. No weekly clear was consumed.`};
  }

  const weeklyRecorded=recordFallenKnightWeeklyVictory(next,nowMs);next=weeklyRecorded.state;
  const stone=awardCompanionRematchBondstone(next,nowMs);next=stone.state;
  const clearReward=FALLEN_KNIGHT_CLEAR_REWARD,bountyReward=weeklyRecorded.bountyTriggered?FALLEN_KNIGHT_WEEKLY_BOUNTY_REWARD:undefined;
  const bossDrops=fallenKnightDropRoll(next,`${state.character.id}:FALLEN_KNIGHT_REMATCH:${weeklyRecorded.status.weekKey}:${weeklyRecorded.clearNumber}`);
  const fixedItems=[...clearReward.items.map(row=>({...row})),...(bountyReward?.items.map(row=>({...row}))??[])];
  const items=stackItems([],bossDrops.concat(fixedItems));
  const rewardGold=clearReward.gold+(bountyReward?.gold??0),rewardXp=clearReward.xp+(bountyReward?.xp??0),rewardEssence=clearReward.essence+(bountyReward?.essence??0);
  const routed=routeRewards(next,items,nowMs),xp=next.character!.xp+rewardXp;
  next={...next,...routed,character:{...next.character!,...(routed.character??{}),xp,level:characterLevelFromXp(xp),gold:next.character!.gold+rewardGold}};
  next=grantCompanionEssence(next,rewardEssence);
  if(stone.reward)next=grantBondstones(next,stone.reward);
  const winMetrics={...(next.account.longTermMetrics??{})};
  winMetrics['companions.fallen_knight_rematch_wins']=(winMetrics['companions.fallen_knight_rematch_wins']??0)+1;
  winMetrics['companions.fallen_knight_rematch_bondstones']=(winMetrics['companions.fallen_knight_rematch_bondstones']??0)+stone.reward;
  next.account={...next.account,longTermMetrics:winMetrics,companionLastBattle:{title:'Fallen Knight rematch',won:true,durationMs:battle.durationMs,gold:rewardGold,essence:rewardEssence,bondstones:stone.reward,atMs:nowMs}};
  next=recordCompanionActivity(grantEventActivity(next,'boss',nowMs),'boss','FALLEN_KNIGHT',1,nowMs);
  next=applyTrustedLongTermProgression(next,[{kind:'boss',contentId:'FALLEN_KNIGHT',units:1}],undefined,nowMs,{accountId:longTermAccountScope(next),eventId:`boss-rematch:${state.character.id}:FALLEN_KNIGHT:${weeklyRecorded.status.weekKey}:${weeklyRecorded.clearNumber}`}).state;
  next={...next,defeatedBossIds:[...new Set([...next.defeatedBossIds,'FALLEN_KNIGHT'])]};
  const strikes=battle.events.filter(event=>event.type==='player_hit').length,stoneText=stone.reward?'+1 Bondstone':`Bondstone weekly cap already reached`,dropText=bossDrops.length?bossDrops.map(row=>`${row.quantity}× ${itemDef(row.itemId).name}`).join(', '):'no bonus drop';
  return {state:next,won:true,battle,message:`Fallen Knight weekly clear ${weeklyRecorded.clearNumber}/${weeklyRecorded.status.cap} won${strikes===1?' in one hit':` in ${Math.max(1,Math.round(battle.durationMs/1000))}s`}. +${rewardGold} Gold, +${rewardXp} XP, +${rewardEssence} Essence${weeklyRecorded.bountyTriggered?' · Oathglass Bounty completed: 1 Oathglass Fragment, 1 Tempering Core, 10 Gem Dust, 1 Regional Catalyst':''} · Boss drops: ${dropText} · ${stoneText}.`};
}

export function challengeFallenKnight(state:GameState,nowMs=Date.now(),tonicId?:string,confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):{state:GameState;won:boolean;message:string;battle?:FallenKnightBattleResult}{
  return withFallenKnightTonicNote(settleFallenKnightStory(state,nowMs,tonicId,confirmedTree,compactSkills),tonicId);
}
function settleFallenKnightStory(state:GameState,nowMs:number,tonicId:string|undefined,confirmedTree?:ConfirmedTreeEffectsV2,compactSkills?:CompactSkillProfileV2):{state:GameState;won:boolean;message:string;battle?:FallenKnightBattleResult}{
  if(!state.character)throw new Error('No character');
  state=settleOutOfCombatRecovery(state,nowMs);
  if(!state.character)throw new Error('No character');
  if(state.character.level<rebasedCombatLevelFromLegacyLevel(25))return {state,won:false,message:`Reach level ${rebasedCombatLevelFromLegacyLevel(25)} first.`};
  if(state.defeatedBossIds.includes('FALLEN_KNIGHT'))return settleFallenKnightRematch(state,nowMs,tonicId,confirmedTree,compactSkills);
  const q14=state.quests.find(q=>q.questId==='QST_014');if(q14 && q14.status==='locked')return {state,won:false,message:'Advance the Asterfall questline before challenging the Fallen Knight.'};
  const tonic=fallenKnightTonic(state,tonicId),battle=previewFallenKnightBattle(state,nowMs,'story',tonicId,confirmedTree,compactSkills);
  // Boss attempts never spend healing potions or food; the brought tonic is spent win or lose.
  const inventory=tonic?consume(state.inventory.stacks,tonic.id,1):state.inventory.stacks;
  // One prepared enhancement lasts one boss attempt, not unlimited weekly rematches.
  const postFightCharacter={...state.character,preparation:undefined,currentHp:Math.max(1,Math.min(effectiveStats(state,confirmedTree,compactSkills).hp,battle.finalPlayerHp||1))};
  if(!battle.won){
    const next={...state,inventory:{...state.inventory,stacks:inventory},character:postFightCharacter,activity:null,outOfCombatSinceMs:nowMs,outOfCombatRegenRemainder:undefined} as GameState;
    return {state:next,won:false,battle,message:`Fallen Knight repelled you after ${Math.max(1,Math.round(battle.durationMs/1000))}s. Upgrade gear, improve class progression and bring a buff tonic before the next attempt.`};
  }
  const xp=state.character.xp+3000;
  const storyDrops=fallenKnightDropRoll(state,`${state.character.id}:FALLEN_KNIGHT_STORY_DROP:${nowMs}`);
  const rewardRouted=routeRewards({...state,inventory:{...state.inventory,stacks:inventory}} as GameState,storyDrops,nowMs);
  let next={...state,...rewardRouted,defeatedBossIds:[...state.defeatedBossIds,'FALLEN_KNIGHT'],character:{...postFightCharacter,...(rewardRouted.character??{}),gold:state.character.gold+900,xp,level:characterLevelFromXp(xp)},activity:null,outOfCombatSinceMs:nowMs,outOfCombatRegenRemainder:undefined} as GameState;
  next.character=awardClassSkillXp(next.character!,3000*characterPermanentMultipliers(state).skillXpMultiplier).character;
  next=recordCompanionActivity(grantBondstones(grantCompanionEssence(refreshQuests(grantEventActivity(next,'boss',nowMs)),40),1),'boss','FALLEN_KNIGHT',1,nowMs);
  next=applyTrustedLongTermProgression(next,[{kind:'boss',contentId:'FALLEN_KNIGHT',units:1,weeklyEligible:false}],undefined,nowMs,{accountId:longTermAccountScope(next),eventId:`boss-story:${state.character.id}:FALLEN_KNIGHT`}).state;
  const storyDropText=storyDrops.length?storyDrops.map(row=>`${row.quantity}× ${itemDef(row.itemId).name}`).join(', '):'no item drops';
  return {state:next,won:true,battle,message:`Fallen Knight defeated in ${Math.max(1,Math.round(battle.durationMs/1000))}s. +900 Gold, +3,000 XP, +40 Companion Essence, +1 Bondstone. Boss drops: ${storyDropText}.`};
}
