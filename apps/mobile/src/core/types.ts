import type {QuickNavDestination} from './quick-navigation';
import type {UiThemeId} from '../theme/theme';
import type {CompanionAccountState} from './companion-runtime';
import type {ClassSkillState,ClassDrills,TrainingFocus} from './class-skills';

/** Gathering tool tiers: T1–T4 across Asterfall/Sunscar/Frostmarch, T5 as the Frostmarch mastery tool. */
export type GatheringToolTier=1|2|3|4|5;
export type ClassId = 'IRONWARDEN' | 'BASTION' | 'DREADGUARD' | 'DAWNKEEPER' | 'WAYFINDER' | 'RAVAGER' | 'HEXWEAVER' | 'KNIFE_DANCER' | 'STONECALLER';
export type BodyPresentation = 'male' | 'female';
export type GearSlot = 'weapon' | 'offhand' | 'helmet' | 'chest' | 'legs' | 'boots' | 'gloves' | 'cape' | 'amulet' | 'ring';
export interface CharacterLoadoutPreset{id:string;slotIndex:number;name:string;classId:ClassId;equipment:Partial<Record<GearSlot,string>>;equipmentInstanceIds?:Partial<Record<GearSlot,string>>;foodId?:string;companionId?:string;petId?:string|null;faithSelections?:Partial<Record<Exclude<import('../content/faith').FaithBlessingGroup,'events'>,string>>;createdAtMs:number;updatedAtMs:number;}
export type ActivityLoadoutCategory='combat'|'dungeon'|'region_boss'|'guild_boss'|'world_boss'|'mining'|'woodcutting'|'fishing'|'herbalism';
export interface ActivityLoadoutBindingEntry{category:ActivityLoadoutCategory;presetId:string;slotIndex:number;}
export type GemStat = 'attack'|'defense'|'hp';
export type GemSocketKind='stat'|'effect';
export type GemEffectId='combat_speed'|'boss_power'|'damage_reduction';
export interface GearEnhancementState { rank:number; failures:number; statGemId?:string; effectGemId?:string; /** Socketed gem roll, expressed as an integer 80–120% of the canonical grade value. Missing on older saves means 100%. */ statGemRollPercent?:number;effectGemRollPercent?:number; /** Legacy/read-model compatibility; normalized from named slots. */ gemIds:string[]; }
export type ActivityKind = 'combat' | 'mining' | 'woodcutting' | 'fishing' | 'herbalism' | 'alchemy' | 'processing' | 'faith' | 'training' | 'exploration';
export type CombatTacticId='assault'|'balanced'|'guarded';
export interface ActivityQueueGoal {kind:'duration_seconds'|'item_quantity'|'skill_level'|'session_kills'|'character_level'|'next_cycle';value:number;}
export interface QueuedActivity {kind:'combat'|'gathering'|'faith'|'exploration'|'alchemy'|'processing';targetId:string;combatTacticId?:CombatTacticId;huntGoalId?:import('./hunt-goals').HuntGoalId;faithPracticeCount?:number|'all';craftBatchCount?:number;goal?:ActivityQueueGoal;}
export type GatheringSkillId='mining'|'woodcutting'|'fishing'|'herbalism';
export type SeasonId='spring'|'summer'|'autumn'|'winter';
export type WeatherId='clear'|'rain'|'mist'|'storm'|'bloomwind'|'heatwave'|'harvest_wind'|'snow'|'frost';
export type SkillId=GatheringSkillId|'smithing'|'cooking'|'alchemy'|'exploration'|'tailoring'|'enchanting'|'faith'|'forge';
export interface SkillState{skillId:SkillId;xp:number;level:number;}
export interface CharacterState {
  /** Own daily, weekly and monthly challenge progress, claims and reward selections. */
  personalSeasonal?:import('./personal-seasonal-state').PersonalSeasonalState;
  /** Server/guest normalization preserves historical passive credit, scoped to this character. */
  classPassiveLegacyV3?:import('./class-skills').ClassPassiveLegacyV3;
  classSkillRemainders?:Record<string,number>;
  classTraining?:ClassDrills;
  classSkills?:ClassSkillState[];
  trainingFocus?:TrainingFocus;
  /** Character-bound Herbalism approach. Cannot be changed while actively harvesting. */
  herbalismMethodId?:import('../content/herbalism').HerbalismMethodId;
  faith?: import('./faith-types').CharacterFaithState;
  preparation?:import('./alchemy-types').ActivePreparation;
  /** Single non-stacking special-meal effect; counts eligible activity seconds, including AFK. */
  activeMealBuff?:import('./meal-buffs').ActiveMealBuff;
  /** Weekly dungeon candy buff; stacks with meals, one per buff target at a time, real-time countdown. */
  activeDungeonCandy?:import('./dungeon-candy').ActiveDungeonCandy;

  equippedCombatCompanionId?:string;
  id:string; name:string; classId:ClassId; level:number; xp:number; gold:number;
  hp:number; currentHp:number; attack:number; defense:number;
  equipment:Partial<Record<GearSlot,string>>;
  /** Future instance-bound equipment slots; missing slots are legacy/unverified. */
  equipmentInstanceIds?:Partial<Record<GearSlot,string>>;
  /** Local prototype key is the gear definition ID. Online persistence maps this shape to owned item instances. */
  gearEnhancements?:Record<string,GearEnhancementState>;
  /** Character-only equipment storage: separate from Inventory, shared Bank and account Gem Pouch. */
  equipmentPouch?:InventoryState;
  /** Legacy best-tool pointer kept for existing character saves and older readers. */
  equippedToolIds?:Partial<Record<GatheringSkillId,string>>;
  /** All equipped tools, one per tier per gathering skill. Tools leave Inventory when equipped. */
  equippedToolIdsByTier?:Partial<Record<GatheringSkillId,Partial<Record<GatheringToolTier,string>>>>;
  /** Exact physical copy in each tier. Missing IDs are pre-affix legacy tools. */
  equippedToolInstanceIdsByTier?:Partial<Record<GatheringSkillId,Partial<Record<GatheringToolTier,string>>>>;
  /** Dedicated character-bound reserve: one extra physical tool per gathering tier, outside Inventory and Bank. Active copies remain in equippedTool*ByTier for save compatibility. */
  savedToolIdsByTier?:Partial<Record<GatheringSkillId,Partial<Record<GatheringToolTier,string>>>>;
  /** Immutable crafted-copy receipt for the reserve; absent for pre-affix legacy tools. */
  savedToolInstanceIdsByTier?:Partial<Record<GatheringSkillId,Partial<Record<GatheringToolTier,string>>>>;
  /** Set only on newly created characters eligible for the starter food walkthrough. */
  starterFoodTutorial?:boolean;
  equippedFoodId?:string;
  /** Auto-eat backup order (up to four different food types); never consumes bank food. */
  foodQueueIds?:string[];
  /** Character-bound boss healing potion; selected in the HP menu, consumed only in eligible boss battles. */
  equippedHealingPotionId?:string;
  bodyPresentation?:BodyPresentation;
  craftedNoviceItemIds?:string[]; profileTitle?:string; profileBackgroundId?:string; profileBorderId?:string; profileEffectId?:string; selectedCosmeticPetId?:string;
  /** Permanently collected pets that provide permanent boosts. */
  ownedPetIds?: string[];
  /** Permanently bought boosts that provide permanent boosts. */
  ownedBoostIds?: string[];
  /** Cosmetic choice only. Equipment changes stats and never changes this value. */
  profileIconId?:string;
  savedLoadouts?:CharacterLoadoutPreset[];
  progressionGoals?:import('./progression-goals-v40').ProgressionGoal[];
  idleRulesV40?:import('./idle-rules-v40').IdleRuleSet[];
  activeIdleRuleIdV40?:string;
  /** Character-bound action queue. Combat recovery may hand off to safe gathering. */
  activityQueue?:QueuedActivity[];
  activityQueuePausedReason?:string;
  activityLoadoutBindings?:ActivityLoadoutBindingEntry[];
  activityLoadoutAutoSwitch?:boolean;
  activityQueueCombatRecovery?:{needsHealing:boolean;minimumFood:number};
  /** Character-bound banked Daily Supplies charges; all four boost types can run independently. */
  dailySupplyBoostBank?:Partial<Record<import('./daily-supplies').DailySupplyBoostType,number>>;
  activeDailySupplyBoost?:import('./daily-supplies').ActiveDailySupplyBoost;
  /** New-format independent active timers; the singular field remains a compatibility mirror. */
  activeDailySupplyBoosts?:Partial<Record<import('./daily-supplies').DailySupplyBoostType,import('./daily-supplies').ActiveDailySupplyBoost>>;
  /** Event candy utility timer; never modifies combat power. */
  activeEventCandy?:{eventId:string;itemId:string;remainingSeconds:number;lastUpdatedAtMs:number};
  activeEventCandies?:Partial<Record<import('../content/live-events').EventCandyKind,{eventId:string;itemId:string;remainingSeconds:number;lastUpdatedAtMs:number}>>;
}
export interface EquipmentCraftJob{
  /** XP and affinity are captured for the crafting owner when inputs are reserved. */
  xpPerCraft?:number;
  /** Frozen once the job completes, before the owner's candy can be replaced. */
  seasonalSkillXpBps?:number;
  skillAffinity?:import('./class-skill-affinities').SkillAffinitySnapshot;
  id:string;
  recipeId:string;
  ownerCharacterId:string;
  startedAtMs:number;
  completesAtMs:number;
  /** Reservation snapshot keeps cancellation refunds stable if recipe balance changes later. */
  reservedGold?:number;
  reservedInputs?:ItemStack[];
  /** Frozen odds for new gem merges; missing means a legacy, guaranteed combine. */
  combineSuccessChancePercent?:number;
  /** Frozen output generation: absent means the originally promised legacy output. */
  gemMergeOutputVersion?:2;
  /** Relative rarity bonus captured at job reservation. */
  forgeRarityBonusPercent?:0|5|10|15;
  /** Shared Enchanting level captured at reservation; an in-flight job never
   * retroactively gains a newly merged account-wide Enchanting level. */
  enchantingLevel?:number;
}
export interface CraftedGearInstance{
  id:string;
  itemId:string;
  ownerCharacterId:string;
  rarity:import('./item-rarity').ItemRarity;
  /** Forge quality roll (0–100), scaling gear stats from 75% to 125%; missing on legacy Forge receipts (neutral Q50). */
  quality?:number;
  /** Individual per-copy disposal protection. */
  locked?:boolean;
  acquireSource:'craft'|'world_boss_chest';
  sourceReceiptKey:string;
  createdAtMs:number;
  enhancement:GearEnhancementState;
  /** Per-instance stat variance in [0,1); maps to roughly ±5% multiplier. 0.5 is "average". */
  statRoll?:number;
  /** T2+ weapon-only permanent per-copy secondary stat rolls; absent on legacy gear. */
  weaponBonuses?:import('./weapon-bonus-rolls').WeaponBonusRoll[];
  /** Roll table version recorded at mint, so later balance revisions cannot invalidate earned copies. */
  weaponBonusRollVersion?:import('./weapon-bonus-rolls').WeaponBonusRollVersion;
  /** T2+ non-weapon per-copy secondary rolls; never inferred for legacy gear. */
  equipmentBonuses?:import('./equipment-bonus-rolls').EquipmentBonusRoll[];
  equipmentBonusRollVersion?:import('./equipment-bonus-rolls').EquipmentBonusRollVersion;
  /** World Boss gathering equipment only: the immutable V96 chest roll. Absent on every Forge copy. */
  gatheringRoll?:import('./world-boss-gathering-gear').WorldBossGatheringRoll;
}
export interface ItemStack { itemId:string; quantity:number; /** Unique physical gear receipt; missing for legacy stacks. */ instanceId?:string; }
export interface InventoryState { stacks:ItemStack[]; capacity:number; }
export interface BankState { stacks:ItemStack[]; capacity:number; gold?:number; }
export interface OverflowState { stacks:ItemStack[]; expiresAtMs:number|null; }
export interface ActivityEnvironmentSnapshot{seasonId:SeasonId;weatherId:WeatherId;zoneId:string;capturedAtMs:number;}
export interface ActiveActivity { /** Prospective immutable Wardling hunt clock and barrier remainder. Absent is historical utility. */ wardlingHuntV1?:import('../../../../backend/src/shared/wardling-kit-v1').WardlightHuntV1; /** Hunts started under the unified passive curve. Old snapshots omit it. */ classPassivePolicyV3?:3; /** Authoritative character-XP rate generation; absent means pre-2.0.7. */ characterCombatXpPaceVersion?:2; /** Server-selected immutable gem reward generation; absent means legacy. */ gemRewardVersion?:import('../content/gem-transition-v2').GemRewardVersion; nativeSoloDefenseCheckpointV2?:import('./native-solo-defense-v2').NativeSoloDefenseCheckpointV2; nativeSustenanceCheckpointV2?:import('./native-solo-sustenance-v2').NativeSustenanceCheckpointV2; nativeSoloSupportCheckpointV2?:import('./native-solo-support-v2').NativeSoloSupportCheckpointV2; /** Internal mixed-Guard transaction candidate; never supplied by a gameplay command. */ guardCheckpointReviewV2?:{engine:'guard-checkpoint-review-v1';checkpoint?:import('./game').GuardHuntCheckpointReviewV2}; /** Server-frozen allocation for the current ordinary enemy. */ soloHuntTreeV2?:import('./stat-tree-stat-projection-v2').SoloHuntTreeSnapshotV2; /** Server-owned 2.0.6 ordinary-hunt talent state, carried across claims beside the native Gem and support checkpoints. Never supplied by a gameplay command. */ soloTalentCheckpointV2?:import('./stat-tree-stat-projection-v2').SoloTalentCheckpointV2; /** Server-confirmed revision queued at settlement, effective only after this enemy is completed. */ pendingSoloHuntTreeV2?:import('./stat-tree-stat-projection-v2').PendingSoloHuntTreeV2; explorationGatheringLevel?:number; /** Early-skill pacing scale frozen when this activity started, so claim granularity never changes the yield. */ earlyPaceTimeScale?:number; queueManaged?:boolean; queueGoal?:ActivityQueueGoal; /** Queue/idle goal clock may be rebased independently of the deterministic combat encounter. */ queueGoalStartedAtMs?:number; /** Combat kills already settled before the current queue goal was armed. */ queueGoalKillsAtStart?:number; queueGoalCompletedAtMs?:number; skillAffinity?:import('./class-skill-affinities').SkillAffinitySnapshot; kind:ActivityKind; targetId:string; startedAtMs:number; lastClaimAtMs:number; combatTacticId?:CombatTacticId; huntGoal?:import('./hunt-goals').HuntGoalSnapshot; sessionKills?:number; sessionChampions?:number; environment?:ActivityEnvironmentSnapshot; herbalismMethodId?:import('../content/herbalism').HerbalismMethodId; /** Faster late-node rules frozen at start; absent retains the original pace. */ herbalismPaceVersion?:2; classFocus?:TrainingFocus; classTrainingSnapshot?:{faithBlessingId?:string}; bonusSnapshot?:import('./permanent-boosts').PermanentMultipliers; progressFraction?:number; /** Remaining HP of the current monster after settled attack events. */ combatEnemyHp?:number; /** Server-set rolling budget for the current monster only. */ soloHuntRetaliationV2?:import('./stat-tree-stat-projection-v2').TreeRetaliationEntryV2[]; /** Absolute cooldowns for applied compact support casts. */ compactSupportCooldownsV2?:import('./compact-skill-runtime-v2').CompactSupportCooldownsV2; compactTimedSupportV2?:import('./compact-skill-runtime-v2').CompactTimedSupportStateV2; brew?:import('./alchemy-types').AlchemyBatchState; processing?:import('./processing').ProcessingBatchState; faithPractice?:import('./faith-types').FaithPracticeReservation; }
export interface QuestState { questId:string; status:'locked'|'active'|'complete'|'claimed'; progress:number; }
export interface RegionalProgressState { storyCompleted?:number; sideQuestsCompleted?:number; echoesCompleted?:number; dungeonsCompleted?:number; collectionEntries?:number; bossMasteryTier?:number; }
export interface LiveEventRuntime{eventId:string;enabled:boolean;startsAtMs:number;endsAtMs:number;graceEndsAtMs?:number;priority?:number;modules?:string[];}
export interface ResonanceCacheStateV1{weekKey:string;liveClears:number;claimed:boolean;effectChoices?:string[];dustReward?:number;regionalCatalysts?:number;radiantCatalysts?:number;}
export interface GameState {
  version:6|11; createdAtMs:number; character:CharacterState|null; inventory:InventoryState; bank:BankState; overflow:OverflowState; activity:ActiveActivity|null;
  /** Cursor for complete five-minute non-combat recovery intervals. */
  outOfCombatSinceMs?:number;
  /** Fractional HP (hundredths) carried between recovery intervals. */
  outOfCombatRegenRemainder?:number;
  otherCharacters?:Array<{outOfCombatSinceMs?:number;outOfCombatRegenRemainder?:number;character:CharacterState;inventory:InventoryState;overflow:OverflowState;activity:ActiveActivity|null;skills:SkillState[];quests:QuestState[];currentRegionId:string;unlockedMonsterIds?:string[];exploredRouteIds?:string[];defeatedBossIds?:string[]}>;
  rewardRemainders?:Record<string,number>;
  /** Persisted player location. Region-scoped activities may only start here. */
  currentRegionId:string;
  /** Optional server/read-model projection for versioned regional journals. */
  regionalProgressById?:Record<string,RegionalProgressState>;
  /** Transient, server-injected authoritative Guild Skill bonuses for one
   * resolution. Not persisted; absent means no bonus (skills unreleased). */
  guildSkillEffects?:import('./guild-skill-effects').GuildSkillEffects;
  /** Transient authoritative Frostfall guild milestone history. Never saved or trusted from client input. */
  winterHearthBonusWindows?:import('./winter-hearth-bonus-windows').WinterHearthBonusWindow[];
  /** Trusted account-wide timed promotional reward; refreshed by the server, not from client saves. */
  frostfallRedeemWindow?:import('./winter-hearth-bonus-windows').FrostfallRedeemWindow;
  /** Server-issued temporary Combat Power rating reduction; refreshed on every authoritative load, never read by combat. */
  combatPowerAdjustment?:import('./combat-power-adjustment').CombatPowerAdjustment;
  /** Transient: companions away on a scouting trip. The server sets it for one command and removes it
   * before the save; the app overlays what the scouting screens already loaded. Never saved. */
  scoutingCustody?:{reservedCompanionIds:readonly string[];skippedCompanionId?:string;reports?:readonly import('./scouting-reports').ScoutingReport[]};
  quests:QuestState[]; unlockedMonsterIds:string[]; exploredRouteIds?:string[]; defeatedBossIds:string[]; skills:SkillState[];
  account:CompanionAccountState & {faithProgress?:import('./account-faith-v2').AccountFaithProgressV1;explorationProgress?:import('./account-exploration-progress').AccountExplorationProgressV1;enchantingProgress?:import('./account-enchanting-progress').AccountEnchantingProgressV1} & {winterHearthCraftedBatchesByWeek?:Record<string,number>;/** Canonical account-wide social portrait. Character fields are compatibility mirrors. */profileIconId?:string;longTermAccountScopeId?:string;entitlements?:Record<string,boolean>;playerNameStyle?:import('./player-name-style').PlayerNameStylePreference;vipPlusNameColor?:string;equipmentCraftingQueue?:EquipmentCraftJob[];gemPouch?:InventoryState;gemPouchMigrationDone?:boolean;craftedGearInstances?:CraftedGearInstance[];craftedGatheringToolInstances?:import('./gathering-tool-rolls').CraftedGatheringTool[];craftedGearAutoSellMode?:import('./crafted-gear-retention').CraftedGearAutoSellMode;forgeMastery1050Earned?:boolean;unlockedCharacterSlots?:number;earnedAfkRegionIds?:Array<'SUNSCAR'|'FROSTMARCH'|'ASHLANDS'>;premiumCurrencyBalance?:number;ownedBoostIds?:string[];eventCommunityProgressById?:Record<string,number>;/** Party Event standing; granted with a full Day 8 reward, never spent. */partyRenown?:number;createdCharacterCount:number;guildMember:boolean;patronTier:'none'|'bloom'|'crown';guildBackgroundId?:import('./guild-customization').GuildBackgroundId;guildBannerId?:import('./guild-customization').GuildBannerId;guildProfileFrameId?:import('./guild-customization').GuildFrameId;guildNameplateId?:import('./guild-customization').GuildNameplateId;guildMotto?:string;
  unlockedGuildCosmeticIds?:string[];
  monsterMasteryPoints?:Record<string,number>;
  familyMasteryPoints?:Record<string,number>;
  masteryMaterialRemainders?:Record<string,number>;
  professionMasteryByAction?:Record<string,import('./profession-mastery-v40').ProfessionMasteryRecord>;
  weeklyOrders?:import('./weekly-orders-v41').WeeklyOrdersState;
  weeklyOrderPendingRewards?:Array<{claimKey:string;rewardRef:string;label:string;weekKey:string;orderId?:string}>;
  crossSkillState?:import('./cross-skill-discoveries-v45').CrossSkillState;
  collectionSetState?:import('./collection-sets-v45').CollectionSetState;
  rareDiscoveryState?:import('./rare-idle-discoveries-v46').RareDiscoveryState;
  journalState?:import('./adventurers-journal-v42').JournalState;
  longTermMetrics?:Record<string,number>;
  seasonalContractProgress?:import('./seasonal-quests').SeasonalProgress;
  monthlyQuestMilestones?:import('./monthly-quest-milestones').MonthlyQuestMilestoneState;
  dailySupplies?:import('./daily-supplies').DailySuppliesTrack;
  unlockedKnowledgeIds?:string[];
  /** Server-owned gem acquisition persistence. Pity is source-level, never one counter per family. */
  gemPityBySource?:Record<string,number>;
  /** Current UTC-week Live co-op Resonance Cache projection and pre-rolled reward choices. */
  resonanceCache?:ResonanceCacheStateV1;
  unlockedCollectionRewardIds?:string[];
  guildContribution?:number;guildProjectProgress?:number;guildBossHp?:number;guildProjectClaimed?:boolean;guildJoinPolicy?:'open'|'apply'|'invite';guildMinimumLevel?:number;guildApplicationStatus?:'none'|'pending'|'accepted'|'declined';seasonalContractClaimIds?:string[];seasonalContractRewardChoices?:Record<string,string>;personalSeasonalClaimLedger?:Record<string,string[]>;legacySeasonalGrantSnapshot?:import('./legacy-seasonal-claim').LegacySeasonalGrantSnapshot;liveEvent?:LiveEventRuntime;eventCandyChargesById?:Record<string,number>;activeEventCandies?:CharacterState['activeEventCandies'];eventProgressById?:Record<string,number>;eventCurrencyBalanceById?:Record<string,number>;eventPrestigeBalanceById?:Record<string,number>;eventRepeatCacheClaimsById?:Record<string,number>;eventActivityById?:Record<string,Partial<Record<'combat'|'gathering'|'crafting'|'boss',number>>>;eventPeriodActivityById?:Record<string,Partial<Record<'combat'|'gathering'|'crafting'|'boss',number>>>;eventAcceptedContractIds?:string[];eventContractBaselines?:Record<string,number>;eventObjectiveClaimIds?:string[];eventWeeklyClaimIds?:string[];eventDailyGiftClaimIds?:string[];eventCommunityClaimIds?:string[];eventDiscoveryCounts?:Record<string,number>;eventDiscoveryClaimIds?:string[];eventShopPurchaseCounts?:Record<string,number>;eventChoiceById?:Record<string,string>;eventContributionById?:Record<string,number>;eventRewardClaimIds?:string[];remembranceRedemptionsByYear?:Record<string,{rewardId:string;redeemedAtMs:number}[]>;unlockedProfileIconIds?:string[];unlockedCosmeticPetIds?:string[];unlockedProfileBackgroundIds?:string[];unlockedProfileBorderIds?:string[];unlockedProfileEffectIds?:string[];unlockedEmoteIds?:string[];unlockedTitleIds?:string[];unlockedNameStyleIds?:string[]};
  settings:{language:Language;uiTheme?:UiThemeId;numberMode:'abbreviated'|'exact';reduceMotion:boolean;textScale:1|1.15|1.3|1.5;autoEatThresholdPct:number;stopCombatWhenOutOfFood:boolean;autoTravelQueuedActivities?:boolean;autoJoinWorldChat?:boolean;defaultWorldChat?:1|2|3|4|5;chatDockLines?:1|2|3;chatEmoteTrayIds?:string[];quickNavDestinations?:QuickNavDestination[];favoriteItemIds?:string[];lockedItemIds?:string[];seenItemIds?:string[];};
}
export interface RewardBundle { nextWardlingHuntV1?:import('../../../../backend/src/shared/wardling-kit-v1').WardlightHuntV1;
  /** XP before the event-candy bonus; Supply XP uses this common base, not candy-enhanced XP. */
  supplyXpBase?:number;
  /** Verified active combat time; excludes time after an injury stops the hunt. */
  combatEffort?:{startsAtMs:number;endsAtMs:number};
    goalReached?:boolean;
    activityResults?:Array<{activity:ActiveActivity;reward:RewardBundle;goalReached:boolean}>;
    continuingActivity?:{kind:ActivityKind;targetId:string;queueGoalsCompleted:boolean};
    offlineCapReached?:boolean;
    queuePausedReason?:string;
    pendingQueue?:QueuedActivity[];
  explorationDiscoveries?:string[];
  explorationXp?:number;
  craftingActions?:number; nextBrewRemaining?:number; nextProcessingRemaining?:number; craftingCompletedAtMs?:number[]; faithActions?:number; faithXp?:number; holyWaterConsumed?:number; faithWaterRefund?:number; nextFaithRemaining?:number; /** Remaining enemy HP after the last settled hunt hit. */ nextCombatEnemyHp?:number; nextNativeSoloDefenseCheckpointV2?:import('./native-solo-defense-v2').NativeSoloDefenseCheckpointV2; nextNativeSustenanceCheckpointV2?:import('./native-solo-sustenance-v2').NativeSustenanceCheckpointV2; nextNativeSoloSupportCheckpointV2?:import('./native-solo-support-v2').NativeSoloSupportCheckpointV2; nextSoloHuntRetaliationV2?:import('./stat-tree-stat-projection-v2').TreeRetaliationEntryV2[]; nextCompactSupportCooldownsV2?:import('./compact-skill-runtime-v2').CompactSupportCooldownsV2; nextCompactTimedSupportV2?:import('./compact-skill-runtime-v2').CompactTimedSupportStateV2; /** Talent state produced by the settlement clock this reward was taken from. Only the committed clock's checkpoint is written back. */ nextSoloTalentCheckpointV2?:import('./stat-tree-stat-projection-v2').SoloTalentCheckpointV2; nextProgressFraction?:number; nextRewardRemainders?:Record<string,number>;
  masteryMaterialRemainders?:Record<string,number>;
  classSkillXp?:Array<{skillId:string;xp:number}>;
  /** Internal authoritative combat preview remainder, committed with awarded class XP. */
  nextCombatClassSkillRemainders?:Record<string,number>;
  trainingActions?:number;
  xp:number; gold:number; items:ItemStack[]; kills:number; elapsedSeconds:number; qualifyingActivitySeconds?:number;
  preparationEncounters?:number; foodConsumed?:number; foodConsumedById?:ItemStack[]; endHp?:number; stoppedReason?:string;
  eventDrops?:{eventId:string;currencyId:string;name:string;quantity:number;source?:'combat'|'gathering'|'crafting'|'boss';units?:number;recordedAtMs?:number}[];
  eventDiscoveries?:{eventId:string;discoveryId:string;name:string;quantity:number}[];
  petDrops?:{petId:string;name:string;sourceId:string}[];
  companionUnlocks?:{companionId:string;name:string;role:string;rarity:string}[];
  championEncounters?:{count:number;bonusXp:number;bonusGold:number};
}
import type {Language} from '../i18n/languages';
