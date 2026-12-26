import {settleCompanionExpeditionsForRollout} from './companion-rollout-settle';
import {gatheringToolBonusLabel} from './gathering-tool-rolls';
import {convertLegacyGemsV2,parseLegacyGemConversionRowsV2} from './legacy-gem-conversion-v2';
import {NATIVE_EFFECT_GEMS_ENABLED_V2} from '../content/gem-transition-v2';
import {assertNativeEffectCommandWornSetV2} from './native-effect-worn-set-v2';
import {canUseProfileCosmetic} from './profile-cosmetics';
import {accountExplorationProgress} from './account-exploration-progress';
import type {BodyPresentation,ClassId,GameState,GearSlot,RewardBundle,GatheringToolTier} from './types';
import * as game from './game';
import {migrateRetiredStoryRewards} from './retired-story-rewards';
import {migrateRetiredCompanionSupplies} from './retired-companion-supplies';
import * as events from './live-events';
import {redeemFrostfallLightGold} from './frostfall-light-gold';
import {attemptEquipmentUpgrade,replaceGem,socketGem,unsocketGem} from './equipment-enhancement';
import {canUsePrivateTitleText} from './ultra-luxe-grants';
import {selectProfileIcon,canUseProfileIcon,reconcileAccountProfileIcon} from './profile-icons';
import {canUseProfileEffect} from './profile-effects';
import {profileAnimatedPieceEnabled,privateAnimatedProfileAccess} from './profile-cosmetic-access';
import {wave2SetFor,wave2Owned} from './profile-cosmetic-wave2';
import {transitionActivity} from './playability';
import {applyBoundActivityLoadout} from './activity-loadout-switch';
import {freezeSoloHuntTreeV2,type SoloHuntTreeContextV2} from './stat-tree-stat-projection-v2';
import {SUPPORTED_LANGUAGES} from '../i18n/languages';
import {normalizeQuickNavDestinations,QUICK_NAV_DESTINATIONS} from './quick-navigation';
import * as companions from './combat-companions';
import {reserveFaithPractice,affordableFaithPracticeCount,updateFaithPreference} from './faith';
import {executeCompanionActivity,refreshCompanions,assertCompanionCanAssist,assertCompanionIdle,claimCompanionTraining,recordCompanionActivity,companionBoardMissionAvailableV2} from './companion-runtime';
import {createAccountCharacter,deleteAccountCharacter,switchAccountCharacter} from './account-actions';
import {recordAccountProgress} from './account-roster';
import {CLASSES} from '../content/classes';
import {itemDef} from '../content/items';
import {recipeDef} from '../content/skills';
import {assertNewEquipmentCraftAllowed} from '../content/equipment-release';
import {gatheringToolDef} from '../content/gathering-tools';
import {ACTIVITY_LOADOUT_CATEGORIES,MAX_CHARACTER_LOADOUT_SLOTS,applyCharacterLoadoutFull,characterLoadoutSlotCount,clearActivityLoadoutBinding,deleteCharacterLoadout,renameCharacterLoadout,saveCharacterLoadoutFull,setActivityLoadoutAutoSwitch,setActivityLoadoutBinding,setCharacterLoadoutCompanion,setCharacterLoadoutFaith,setCharacterLoadoutPet} from './character-loadouts';
import {ACTIVITY_LOADOUT_FAITH_GROUPS} from './activity-loadout-selection-storage';
import {setArenaSquadSlot} from './arena-squad';
import {normalizeProgressionGoals} from './progression-goals-v40';
import {normalizeIdleRuleSets,validateActiveIdleRuleId} from './idle-rules-v40';
import {pruneCompletedWeeklyOrderStopRules} from './weekly-order-stop-rules';
import {COMBAT_TACTIC_IDS} from './combat-tactics';
import {HUNT_GOAL_IDS} from './hunt-goals';
import {normalizeActivityQueue,activityQueueCrossRegionAllowed,activityQueueCapacity,clearActivityQueue,enqueueActivity,moveQueuedActivity,removeQueuedActivity,normalizeActivityQueueGoal,activityQueueGoalIssue,currentActivityHandoffGoalIssue,currentActivityNeedsQueueHandoff} from './activity-queue';
import {activateDailySupplyBoost,claimDailySupplies,DAILY_SUPPLY_BOOST_TYPES,dailySupplyBoostLabel} from './daily-supplies';
import {bulkSalvageSelected,bulkSellSelected,bulkTransferSelected} from './inventory-bulk';
import {applyBulkInventoryProtection} from './inventory-protection-bulk';
import {isWorldChatPreference} from './world-chat-visibility';
import {normalizeChatEmoteTrayIds,CHAT_EMOTE_TRAY_SIZE} from './chat-emotes';
import {advanceForgeSupply,cancelEquipmentCraft,claimAllReadyEquipmentCrafts,claimEquipmentCraft,claimForgeJob,moveWaitingEquipmentCraft,startEquipmentCraft,startGemCombine,startGemRefinement,timedEquipmentRecipe} from './equipment-crafting-queue';
import {migrateGemPouch,sellPouchGem,upgradeGemPouch} from './gem-pouch';
import {disposeGemPouchSelected} from './gem-pouch-bulk';
import {upgradeEquipmentPouch,moveLegacyEquipmentPouchStack} from './equipment-pouch';
import {EQUIPMENT_POUCH_SELECTION_ID_MAX_LENGTH,salvageEquipmentPouchSelected,sellEquipmentPouchSelected} from './equipment-pouch-selling';
import {claimResonanceCacheV1,dismantleGemV1,gemCombineRecipeIdV1,gemRefineRecipeIdV1,researchEffectGemV1} from './gem-progression-v1';
import {craftEquipmentPrerequisites} from './equipment-crafting-prerequisites';
import {equipCraftedGearInstance,unequipCraftedGearInstance,moveCraftedGearInstance,setCraftedGearInstanceLock,disposeCraftedGearInstance,linkLegacyCraftedGearInstance} from './crafted-gear-ownership';
import {buildAdminQaState,refillAdminQaResources} from '../dev/admin-qa-profile';
import {isTimedProcessingRecipe} from './processing';
import type {FallenKnightBattleResult} from './story-boss';
import {reconcileWorkingTowardGeneratedRules} from './working-toward-execution';
import {earlyFeatureUnlocked} from './feature-unlocks';
import {upgradeCompanionHousing} from './companion-housing';
import {reconcileAccountCollections} from './account-collections';
import {claimMonthlyQuestMilestone} from './monthly-quest-milestones';
import {recordSeasonalActivity} from './seasonal-quests';
import {ensurePersonalSeasonalState} from './personal-seasonal-state';
import {snapshotEarnedLegacySeasonalClaims} from './legacy-seasonal-claim';

/** Commands express intent. Neither a client save nor a client reward is accepted. */
import {eatMealForBonus,retimeReservedMealCraft} from './meal-buffs';

export interface GameCommand {type:string;args?:Record<string,unknown>}
export interface VerifiedActivity {kind:'combat'|'gathering'|'crafting'|'boss';contentId:string;units:number;startedAtMs?:number;/** Server-generated from reserved activity, never a command argument. */herbalismPaceVersion?:2}
export type ForgeCraftResult=ReturnType<typeof claimEquipmentCraft>['result'];
export interface GameCommandResult {state:GameState;reward?:RewardBundle;activity:GameState['activity'];message?:string;won?:boolean;storyBossBattle?:FallenKnightBattleResult;upgrade?:ReturnType<typeof attemptEquipmentUpgrade>['result'];forgeResults?:ForgeCraftResult[];contributions:VerifiedActivity[]}
// Exact tool copies may have 200-character receipt IDs plus the inventory selection prefix.
const TOOL_INSTANCE_ID_MAX=200;
const INVENTORY_SELECTION_ID_MAX=TOOL_INSTANCE_ID_MAX+'copy:'.length;
const fields:Record<string,readonly string[]>={
 class_training:[],class_focus:['focus'],herbalism_method:['method'],faith_practice:['tierId','count'],faith_blessing:['id'],faith_favorite:['id','enabled'],faith_hide:['enabled'],alchemy_start:['id','batches','batchMode'],processing_start:['id','batches','batchMode'],
 companion_monthly:['id'],companion_bond_reward:['id','level'],companion_boss_rematch:[],
 companion_starter:['id'],companion_recruit:['id'],companion_equip:['id'],companion_unequip:[],companion_housing_upgrade:['id'],companion_level:['id'],companion_ascend:['id'],companion_master:['id'],companion_upgrade:['id'],companion_training:[],companion_essence:[],
 companion_trial_formation:['ids'],companion_trial_fight:['ids','requestId'],companion_trial_start:['ids','floor'],companion_trial_floor:['id','floor'],companion_trial_abandon:['id'],companion_assignment_start:['id','ids','food'],companion_assignment_claim:['id'],companion_technique:['id','technique'],companion_codex:['id'],companion_showcase:['id','ids'],companion_weekly:['id'],companion_special:['id','ids'],
 create:['classId','name','body'],claim:[],start:['kind','id','tacticId','goalId'],queue_add:['kind','id','tacticId','goalId','goal','count','handoffGoal','handoffTargetId','keepCurrentRunning'],queue_set_goal:['id','goal'],queue_remove:['index'],queue_move:['index','direction'],queue_clear:[],queue_start:[],explore:['id'],stop:[],travel:['id'],boss:['tonicId'],craft:['id','quantity'],craft_claim:['id'],craft_claim_all:[],craft_cancel:['id'],craft_move:['id','direction'],craft_prerequisites:['id'],use_potion:['id'],select_healing_potion:['id'],discard_preparation:[],
 roster_create:['classId','name','body'],roster_switch:['id'],roster_delete:['id','confirmation'],
 equip:['id'],unequip:['slot'],gear_equip:['instanceId'],gear_unequip:['instanceId'],gear_move:['instanceId','to'],equipment_pouch_move:['itemId','quantity','from','to'],equipment_pouch_equip:['itemId'],equipment_pouch_upgrade:[],equipment_pouch_sell:['ids'],equipment_pouch_salvage:['ids'], gear_lock:['instanceId','locked'],gear_sell:['instanceId'],gear_salvage:['instanceId'],gear_autosell:['enabled'],gear_link_legacy:['instanceId','from','stackIndex'],food:['id'],food_queue:['ids'],eat:['id'],meal_bonus:['id'],sell:['id','quantity'],salvage:['id'],
 bank_sell:['id','quantity'],bank_salvage:['id'],bank_gold_deposit:['amount'],bank_gold_withdraw:['amount'],deposit:['id','quantity'],withdraw:['id','quantity'],deposit_materials:[],bulk_transfer:['location','ids'],bulk_sell:['location','ids'],bulk_salvage:['location','ids'],storage:['location'],gem_pouch_upgrade:[],gem_pouch_sell:['itemId','quantity'],gem_pouch_bulk_sell:['ids'],gem_pouch_bulk_dismantle:['ids'],gem_convert_legacy:['rows'],overflow:[],
 equip_tool:['id','instanceId'],unequip_tool:['id','to'],tool_vault_save:['id','instanceId'],tool_vault_activate:['skillId','tier'],tool_vault_withdraw:['skillId','tier','to'],tool_move:['instanceId','to'],tool_sell:['instanceId'],equip_set:[],upgrade:['id'],socket:['id','gemId'],replace_socket:['id','gemId'],unsocket:['id','index'],gem_combine:['familyId','grade','quantity'],gem_refine:['familyId','grade','quantity'],gem_research:['familyId'],gem_dismantle:['gemId','quantity'],resonance_cache_claim:['familyId'],profile_icon:['id'],
 loadout_save:['index','name'],loadout_apply:['id'],loadout_delete:['id'],loadout_rename:['id','name'],loadout_selection:['id','kind','group','value'],loadout_bind:['category','slotIndex'],loadout_unbind:['category'],loadout_auto_switch:['enabled'],arena_slot:['index','characterId'],goals_set:['goals'],idle_rules_set:['rules','activeId'],daily_supplies_claim:['characterId','choiceType'],daily_supplies_activate:['type'],
 quest:['id'],seasonal:['period','id','choiceId'],monthly_quest_milestone:['month','threshold','characterId','skillId'],settings:['settings'],settings_patch:['patch'],gameplay_preferences:['autoEatThresholdPct','stopCombatWhenOutOfFood','autoTravelQueuedActivities'],chat_dock_lines:['lines'],quick_nav_destinations:['destinations'],inventory_preference:['id','kind','enabled'],inventory_preference_bulk:['ids','kind','enabled'],inventory_seen_all:[],profile:['profileIconId','profileTitle','profileBackgroundId','profileBorderId','profileEffectId','selectedCosmeticPetId'],
 event_daily:[],event_cache:[],event_milestones:[],event_discovery:['id'],event_reward:['id'],event_accept:['id'],
 event_objective:['id'],event_weekly:['id'],event_project:['id'],event_contribute:['quantity'],event_community:['percent'],event_purchase:['id','quantity'],event_light_gold:['characterId','quantity'],event_candy:['kind','companionId','quantity'],
 qa_prepare:['classId'],qa_refill:[],qa_switch_class:['classId'],
};
export function validateGameCommand(value:unknown):GameCommand{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('invalid_command');
 const row=value as Record<string,unknown>;
 if(Object.keys(row).some(key=>key!=='type'&&key!=='args')||typeof row.type!=='string'||!Object.prototype.hasOwnProperty.call(fields,row.type))throw new Error('invalid_command');
 const args=row.args??{};if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!fields[row.type as string].includes(key)))throw new Error('invalid_command_arguments');
 // Older app builds send {batches:1} as a placeholder for automatic AFK
 // production. Preserve that behavior. Only new clients send batchMode:'selected'.
 const batchCommand=row.type==='alchemy_start'||row.type==='processing_start',values=args as Record<string,unknown>;
 if(batchCommand){
  if(values.batchMode!==undefined&&values.batchMode!=='selected')throw new Error('invalid_batch_mode');
  if(values.batchMode==='selected')integer(values,'batches',1,10000);
  else if(values.batches!==undefined&&values.batches!==1)throw new Error('invalid_batches');
 }
 if(row.type==='gameplay_preferences'){
  if(!Object.keys(values).length)throw new Error('invalid_gameplay_preferences');
  if('autoEatThresholdPct' in values&&(typeof values.autoEatThresholdPct!=='number'||![20,40,60,80].includes(values.autoEatThresholdPct)))throw new Error('invalid_gameplay_preferences');
  for(const key of ['stopCombatWhenOutOfFood','autoTravelQueuedActivities'])if(key in values&&typeof values[key]!=='boolean')throw new Error('invalid_gameplay_preferences');
 }
 if(row.type==='chat_dock_lines')integer(values,'lines',1,3);
 if(row.type==='quick_nav_destinations')validateShortcutSelection(values.destinations);
 if(row.type==='settings_patch')validateSettingsPatch(values.patch);
 if(row.type==='faith_practice'&&values.count!==undefined)integer(values,'count',1,1);
 if(row.type==='craft'&&values.quantity!==undefined)integer(values,'quantity',1,999);
 if(row.type==='create'||row.type==='roster_create'||row.type==='qa_prepare'||row.type==='qa_switch_class'){
  const creation=args as Record<string,unknown>;
  oneOf(creation.classId,CLASSES.map(item=>item.id));
  if(row.type==='create'||row.type==='roster_create')oneOf(creation.body??'male',['male','female']);
 }
 if((row.type==='roster_switch'||row.type==='roster_delete')&&typeof (args as Record<string,unknown>).id!=='string')throw new Error('invalid_id');
 if(row.type==='roster_delete'&&typeof (args as Record<string,unknown>).confirmation!=='string')throw new Error('invalid_confirmation');
 if(row.type==='event_purchase'&&values.quantity!==undefined)integer(values,'quantity',1,100);
 if(row.type==='event_candy'&&values.quantity!==undefined)integer(values,'quantity',1,120);
 if(row.type==='start'||row.type==='queue_add'){const start=args as Record<string,unknown>,kind=oneOf(start.kind,row.type==='queue_add'?['combat','gathering','faith','exploration','alchemy','processing']:['combat','gathering']);if(start.tacticId!==undefined)oneOf(start.tacticId,COMBAT_TACTIC_IDS);if(start.goalId!==undefined)oneOf(start.goalId,HUNT_GOAL_IDS);if(kind!=='combat'&&(start.tacticId!==undefined||start.goalId!==undefined))throw new Error('invalid_combat_activity_option');if(row.type==='queue_add'){if(kind==='faith'&&start.count!=='all')integer(start,'count',1,1000);if((kind==='alchemy'||kind==='processing')&&start.count!==undefined)integer(start,'count',1,10000);else if(kind!=='faith'&&start.count!==undefined)throw new Error('invalid_count');const goal=start.goal===undefined?undefined:normalizeActivityQueueGoal(start.goal);if(start.goal!==undefined&&!goal)throw new Error('invalid_queue_goal');if(goal&&(kind==='faith'||kind==='alchemy'||kind==='processing'||kind==='combat'&&!['duration_seconds','session_kills','character_level','next_cycle'].includes(goal.kind)||kind==='gathering'&&['session_kills','character_level'].includes(goal.kind)||kind==='exploration'&&goal.kind!=='duration_seconds'))throw new Error('invalid_queue_goal');}}
 if(row.type==='bulk_transfer'){const bulk=args as Record<string,unknown>;oneOf(bulk.location,['inventory','bank']);stringArray(bulk,'ids',100,INVENTORY_SELECTION_ID_MAX);}
 if(row.type==='inventory_preference_bulk'){const bulk=args as Record<string,unknown>;stringArray(bulk,'ids',100,INVENTORY_SELECTION_ID_MAX);oneOf(bulk.kind,['lock','favorite']);if(typeof bulk.enabled!=='boolean')throw new Error('invalid_inventory_preference');}
 if(row.type==='gem_convert_legacy'){
  const rows=parseLegacyGemConversionRowsV2(values.rows);
  if(rows.some(row=>!row.expectedOutputId))throw Error('Review the conversion preview first');
 }
 if(row.type==='gem_pouch_bulk_sell'||row.type==='gem_pouch_bulk_dismantle')stringArray(args as Record<string,unknown>,'ids',100,120);
  if(row.type==='bulk_sell'||row.type==='bulk_salvage'){const bulk=args as Record<string,unknown>;stringArray(bulk,'ids',100,INVENTORY_SELECTION_ID_MAX);if(bulk.location!==undefined)oneOf(bulk.location,['inventory','bank']);}
 return {type:row.type,args:args as Record<string,unknown>};
}
function text(args:Record<string,unknown>,key:string,max=100):string{const value=args[key];if(typeof value!=='string'||!value.trim()||value.length>max)throw new Error(`invalid_${key}`);return value.trim();}
function integer(args:Record<string,unknown>,key:string,min=1,max=100000):number{const value=args[key];if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)throw new Error(`invalid_${key}`);return value;}
function oneOf<T extends string>(value:unknown,choices:readonly T[]):T{if(typeof value!=='string'||!choices.includes(value as T))throw new Error('invalid_choice');return value as T;}
function stringArray(args:Record<string,unknown>,key:string,max=100,maxEntryLength=120):string[]{const value=args[key];if(!Array.isArray(value)||value.length<1||value.length>max||value.some(entry=>typeof entry!=='string'||!entry.trim()||entry.length>maxEntryLength))throw new Error(`invalid_${key}`);return [...new Set(value.map(entry=>(entry as string).trim()))];}
interface CompanionCommandEconomySnapshot{gold:number;companionEssence:number;bondstones:number;}
function companionCommandEconomySnapshot(state:GameState):CompanionCommandEconomySnapshot{return {gold:state.character?.gold??0,companionEssence:state.account.companionEssence??0,bondstones:state.account.bondstones??0};}
function recordCompanionCommandMetrics(state:GameState,type:string,before:CompanionCommandEconomySnapshot):GameState{
 const after=companionCommandEconomySnapshot(state),metrics={...(state.account.longTermMetrics??{})},prefix='companions.command.'+type.replace(/^companion_/,'');
 metrics[prefix+'.uses']=(metrics[prefix+'.uses']??0)+1;
 for(const key of ['gold','companionEssence','bondstones'] as const){const delta=after[key]-before[key],label=key==='companionEssence'?'essence':key;if(delta>0)metrics[prefix+'.'+label+'_earned']=(metrics[prefix+'.'+label+'_earned']??0)+delta;else if(delta<0)metrics[prefix+'.'+label+'_spent']=(metrics[prefix+'.'+label+'_spent']??0)-delta;}
 return {...state,account:{...state.account,longTermMetrics:metrics}};
}
function validateShortcutSelection(value:unknown):GameState['settings']['quickNavDestinations']{
 if(!Array.isArray(value)||value.length!==5||new Set(value).size!==5||value.some(id=>!QUICK_NAV_DESTINATIONS.some(destination=>destination===id)))throw new Error('invalid_quick_nav_destinations');
 return [...value] as GameState['settings']['quickNavDestinations'];
}
/** Only player-facing preferences are patchable. Inventory identity and protection
 * use their existing dedicated commands; never replace arbitrary state. */
export const PATCHABLE_SETTINGS=['language','uiTheme','numberMode','reduceMotion','textScale','autoEatThresholdPct','stopCombatWhenOutOfFood','autoTravelQueuedActivities','autoJoinWorldChat','defaultWorldChat','chatDockLines','chatEmoteTrayIds','quickNavDestinations'] as const;
const GAMEPLAY_SETTING_KEYS=['autoEatThresholdPct','stopCombatWhenOutOfFood','autoTravelQueuedActivities'] as const;
export type SettingsPatch=Partial<Pick<GameState['settings'],typeof PATCHABLE_SETTINGS[number]>>;
export function validateSettingsPatch(value:unknown):SettingsPatch{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('invalid_settings_patch');
 const row=value as Record<string,unknown>,keys=Object.keys(row);
 if(!keys.length||keys.some(key=>!PATCHABLE_SETTINGS.some(allowed=>allowed===key)))throw new Error('invalid_settings_patch');
 for(const key of keys){
  const v=row[key];let valid=false;
  switch(key){
   case 'language':valid=SUPPORTED_LANGUAGES.some(id=>id===v);break;
   case 'uiTheme':valid=['obsidian','onyx','ember','ivory'].some(id=>id===v);break;
   case 'numberMode':valid=v==='abbreviated'||v==='exact';break;
   case 'reduceMotion':case 'stopCombatWhenOutOfFood':case 'autoTravelQueuedActivities':case 'autoJoinWorldChat':valid=typeof v==='boolean';break;
   case 'textScale':valid=[1,1.15,1.3,1.5].some(n=>n===v);break;
   case 'autoEatThresholdPct':valid=[20,40,60,80].some(n=>n===v);break;
   case 'defaultWorldChat':valid=isWorldChatPreference(v);break;
   case 'chatDockLines':valid=[1,2,3].some(n=>n===v);break;
   case 'chatEmoteTrayIds':valid=Array.isArray(v)&&(v.length===0||v.length===CHAT_EMOTE_TRAY_SIZE)&&normalizeChatEmoteTrayIds(v).length===v.length;break;
   case 'quickNavDestinations':validateShortcutSelection(v);valid=true;break;
  }
  if(!valid)throw new Error('invalid_setting_'+key);
 }
 return structuredClone(row) as SettingsPatch;
}
export function settingsPatchBetween(before:GameState['settings'],after:GameState['settings']):SettingsPatch{
 return Object.fromEntries(PATCHABLE_SETTINGS.filter(key=>JSON.stringify(before[key])!==JSON.stringify(after[key])).map(key=>[key,after[key]])) as SettingsPatch;
}
export function settingsPatchMatches(settings:GameState['settings'],patch:SettingsPatch):boolean{
 return Object.entries(patch).every(([key,v])=>JSON.stringify(settings[key as keyof GameState['settings']])===JSON.stringify(v));
}
export function validateGameSettings(value:unknown):GameState['settings']{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('invalid_settings');const row=value as Record<string,unknown>;
 // Older saves can still submit the retired chat preference. Preserve strict
 // rejection for unknown fields while silently removing this known legacy key.
 const {retiredChatSetting:_retiredChatSetting,...settingsRow}=row;
 const keys=Object.keys(game.newGame(0).settings);if(Object.keys(settingsRow).some(key=>!keys.includes(key)))throw new Error('invalid_settings');
 const defaults=game.newGame(0).settings,result={...defaults,...settingsRow} as GameState['settings'];
 oneOf(result.language,SUPPORTED_LANGUAGES);oneOf(result.numberMode,['abbreviated','exact']);oneOf(result.uiTheme??'obsidian',['obsidian','onyx','ember','ivory']);
 if(![1,1.15,1.3,1.5].includes(result.textScale)||!Number.isFinite(result.autoEatThresholdPct)||result.autoEatThresholdPct<0||result.autoEatThresholdPct>100)throw new Error('invalid_settings');
 for(const key of ['reduceMotion','stopCombatWhenOutOfFood','autoTravelQueuedActivities','autoJoinWorldChat'] as const)if(typeof result[key]!=='boolean')throw new Error('invalid_settings');
 if(!isWorldChatPreference(result.defaultWorldChat)||![1,2,3].includes(result.chatDockLines??0)||!Array.isArray(result.quickNavDestinations)||result.quickNavDestinations.length>8||result.quickNavDestinations.some(id=>!QUICK_NAV_DESTINATIONS.some(destination=>destination===id)&&!['Home','Character','Skills','World','Inventory','More','Account','Empty','ResourceCodex','Activity','Forge','Pets','Collections','Events'].includes(id)))throw new Error('invalid_settings');
 result.quickNavDestinations=normalizeQuickNavDestinations(result.quickNavDestinations);
 const favoriteItemIds=result.favoriteItemIds,lockedItemIds=result.lockedItemIds,seenItemIds=result.seenItemIds,chatEmoteTrayIds=result.chatEmoteTrayIds;
 if(!Array.isArray(chatEmoteTrayIds)||(chatEmoteTrayIds.length!==0&&chatEmoteTrayIds.length!==CHAT_EMOTE_TRAY_SIZE)||normalizeChatEmoteTrayIds(chatEmoteTrayIds).length!==chatEmoteTrayIds.length)throw new Error('invalid_settings');
 if(!Array.isArray(favoriteItemIds)||favoriteItemIds.length>100||favoriteItemIds.some(id=>typeof id!=='string'||!id||id.length>120))throw new Error('invalid_settings');
 if(!Array.isArray(lockedItemIds)||lockedItemIds.length>100||lockedItemIds.some(id=>typeof id!=='string'||!id||id.length>120))throw new Error('invalid_settings');
 if(!Array.isArray(seenItemIds)||seenItemIds.length>1000||seenItemIds.some(id=>typeof id!=='string'||!id||id.length>120))throw new Error('invalid_settings');
 result.favoriteItemIds=[...new Set(favoriteItemIds)];
 result.lockedItemIds=[...new Set(lockedItemIds)];
 result.seenItemIds=[...new Set(seenItemIds)];
 result.chatEmoteTrayIds=normalizeChatEmoteTrayIds(chatEmoteTrayIds);
 return result;
}

/** Projects older saved settings onto the current strict online command schema.
 * Inventory stars/locks change preferences only; they must not fail because
 * an unrelated, retired or malformed preference survived an older build. */
export function settingsForOnlineCommand(value:GameState['settings']):GameState['settings']{
 const defaults=game.newGame(0).settings;
 const source=value as unknown as Record<string,unknown>;
 const projected=Object.fromEntries(Object.entries(defaults).map(([key,fallback])=>[key,source[key]??fallback])) as GameState['settings'];
 if(!SUPPORTED_LANGUAGES.some(language=>language===projected.language))projected.language=defaults.language;
 if(!(['abbreviated','exact'] as const).includes(projected.numberMode))projected.numberMode=defaults.numberMode;
 if(!(['obsidian','onyx','ember','ivory'] as const).includes(projected.uiTheme??'obsidian'))projected.uiTheme=defaults.uiTheme;
 if(![1,1.15,1.3,1.5].includes(projected.textScale))projected.textScale=defaults.textScale;
 if(!Number.isFinite(projected.autoEatThresholdPct)||projected.autoEatThresholdPct<0||projected.autoEatThresholdPct>100)projected.autoEatThresholdPct=defaults.autoEatThresholdPct;
 for(const key of ['reduceMotion','stopCombatWhenOutOfFood','autoTravelQueuedActivities','autoJoinWorldChat'] as const)if(typeof projected[key]!=='boolean')projected[key]=defaults[key]??false;
 if(!isWorldChatPreference(projected.defaultWorldChat))projected.defaultWorldChat=defaults.defaultWorldChat;
 if(![1,2,3].includes(projected.chatDockLines??0))projected.chatDockLines=defaults.chatDockLines;
 projected.quickNavDestinations=normalizeQuickNavDestinations(projected.quickNavDestinations);
 const cleanIds=(ids:unknown,max:number)=>Array.isArray(ids)?[...new Set(ids.filter((id):id is string=>typeof id==='string'&&id.length>0&&id.length<=120))].slice(-max):[];
 projected.favoriteItemIds=cleanIds(projected.favoriteItemIds,100);
 projected.lockedItemIds=cleanIds(projected.lockedItemIds,100);
 projected.seenItemIds=cleanIds(projected.seenItemIds,1000);
 const emotes=Array.isArray(projected.chatEmoteTrayIds)?projected.chatEmoteTrayIds:[];
 projected.chatEmoteTrayIds=(emotes.length===CHAT_EMOTE_TRAY_SIZE&&normalizeChatEmoteTrayIds(emotes).length===emotes.length)?normalizeChatEmoteTrayIds(emotes):[];
 return validateGameSettings(projected);
}

/** The caller provides a trusted clock, character ID and random roll on the server. */
export function executeGameCommand(previous:GameState,value:unknown,now:number,options:{characterId?:string;randomRoll?:number;accountId?:string;eventId?:string;adminQa?:boolean;earlyStarterChoice?:boolean;soloTree?:SoloHuntTreeContextV2;storyBossTree?:SoloHuntTreeContextV2;
 /** Server-only 2.0.6 ordinary-hunt talent runtime factory. Absent unless
  * the independent release gate is on; no command payload can supply it. */
 soloTalents?:import('./game').SoloTalentRuntimeFactoryV2}={}):GameCommandResult{
 const command=validateGameCommand(value),a=command.args??{},activity=previous.activity,contributions:VerifiedActivity[]=[];
 let state=ensurePersonalSeasonalState(snapshotEarnedLegacySeasonalClaims(structuredClone(previous),now)),reward:RewardBundle|undefined,message:string|undefined,won:boolean|undefined,storyBossBattle:FallenKnightBattleResult|undefined,upgrade:GameCommandResult['upgrade'],forgeResults:ForgeCraftResult[]|undefined;
 if(!Number.isSafeInteger(now)||now<previous.createdAtMs)throw new Error('invalid_server_clock');
 // A zero-event or settlement-free command must still retire known completed stops.
 state=pruneCompletedWeeklyOrderStopRules(state,options.accountId??state.account.longTermAccountScopeId).state;
 // 2.0.7 rollout: settle every unclaimed expedition once per account before the command runs.
 const rolloutSettle=settleCompanionExpeditionsForRollout(state,now);state=rolloutSettle.state;
 // A claim on an expedition the 2.0.7 rollout already paid out is a no-op, not an error. No reward is paid twice.
 if(command.type==='companion_assignment_claim'&&(state.account.companionRolloutSettledIds??[]).includes(String(a.id)))return {state,activity,message:undefined,contributions:[]};
 // The trusted account ID must be present before converting legacy rewards or
 // granting account-bound titles, including on a quest-only command.
 if(options.accountId)state.account.longTermAccountScopeId=options.accountId;
 // A migrated account must never earn additional XP in the old dispatch lane.
 // Companion expeditions are the exception: Scouting 2.0 replaces free-form
 // dispatch with the rotating board, so a start whose mission is on the current
 // board is the new lane rather than the old one.
 if(accountExplorationProgress(state)&&(command.type==='explore'||(command.type==='companion_assignment_start'&&!companionBoardMissionAvailableV2(now,a.id))||(command.type==='queue_add'&&a.kind==='exploration')))throw Error('legacy_exploration_dispatch_closed');
 // Reconcile retired story rewards within the same authoritative command write.
 state=reconcileAccountProfileIcon(migrateRetiredStoryRewards(state,now));
 state=migrateRetiredCompanionSupplies(state);
 state=game.recoverOrphanedFaithPractice(state,now);
 // Advance all running Forge slots exactly once before a command can replace
 // or activate a Supply tier. In particular, never give past work a fresh
 // Crafting Speed boost. Alchemy/processing retains priority if concurrently
 // running and uses the same category through its own activity settlement.
 if(state.account.equipmentCraftingQueue?.length)state=advanceForgeSupply(state,now);
 const credit=(source:GameState['activity'],earned:RewardBundle)=>{if(!source||earned.kills<=0)return;if(source.kind==='combat')contributions.push({kind:'combat',contentId:source.targetId,units:earned.kills,startedAtMs:Math.max(source.lastClaimAtMs,now-earned.elapsedSeconds*1000)});else if(['mining','woodcutting','fishing','herbalism'].includes(source.kind))contributions.push({kind:'gathering',contentId:source.targetId,units:earned.kills,startedAtMs:Math.max(source.lastClaimAtMs,now-earned.elapsedSeconds*1000),...(source.kind==='herbalism'&&source.herbalismPaceVersion===2?{herbalismPaceVersion:2 as const}:{})});};
 const settle=()=>{const source=state.activity,result=game.claimActivity(state,now,undefined,undefined,options.soloTree,options.soloTalents);state=result.state;reward=result.reward;if(result.reward.activityResults){for(const segment of result.reward.activityResults){const {activity,reward:earned}=segment;if(earned.kills>0&&(activity.kind==='combat'||['mining','woodcutting','fishing','herbalism'].includes(activity.kind)))contributions.push({kind:activity.kind==='combat'?'combat':'gathering',contentId:activity.targetId,units:earned.kills,startedAtMs:activity.lastClaimAtMs,...(activity.kind==='herbalism'&&activity.herbalismPaceVersion===2?{herbalismPaceVersion:2 as const}:{})});}}else credit(source,result.reward);};
 const settleAndStop=()=>{settle();state=game.stopActivity(state,now);};
 // Settle before any mutation that can alter past activity rates, food, gear or inventory.
 // Event weekly contracts are automatic. Keep the retired accept command
 // compatible with older clients without needlessly settling an activity.
 const settlementFreeCommand=(command.type==='companion_training'||command.type==='companion_essence')||(command.type==='queue_add'&&a.handoffGoal===undefined)||command.type==='queue_remove'||command.type==='queue_move'||command.type==='queue_clear'||command.type==='queue_start'||command.type==='daily_supplies_claim'||command.type==='monthly_quest_milestone'||command.type==='roster_delete'||command.type==='chat_dock_lines'||(command.type==='settings_patch'&&!GAMEPLAY_SETTING_KEYS.some(key=>Object.prototype.hasOwnProperty.call(a.patch,key)))||command.type==='quick_nav_destinations'||command.type==='inventory_preference'||(command.type==='inventory_preference_bulk'&&a.kind==='favorite')||command.type==='inventory_seen_all'||command.type==='event_accept'||command.type==='event_light_gold'||command.type.startsWith('qa_');
 // Starting a new activity replaces the old one in a single trusted operation. This also
 // returns unfinished reserved work (such as brews) through its normal stop path.
 const activityStartCommand=['start','explore','class_training','faith_practice','alchemy_start','processing_start'].includes(command.type);
 if(state.character&&command.type!=='create'&&!settlementFreeCommand){if(activityStartCommand)settleAndStop();else settle();}
 state=reconcileAccountCollections(refreshCompanions(state,now));
 // Expired event candy settlement is account-wide and shares this command's atomic receipt.
 // Explicit trusted 2.0 policy only; never inferred from client command arguments.
 const earlyStarterAction=options.earlyStarterChoice===true&&companions.starterCompanionMilestoneReached(state,true)&&(
  command.type==='companion_starter'||((command.type==='companion_equip'||command.type==='companion_unequip')&&!!state.account.starterCombatCompanionId)
 );
 if(command.type.startsWith('companion_')&&!earlyFeatureUnlocked(state,'companions')&&!earlyStarterAction)throw new Error('companion_system_locked');
 if((command.type==='daily_supplies_claim'||command.type==='daily_supplies_activate')&&!earlyFeatureUnlocked(state,'dailySupplies'))throw new Error('daily_supplies_locked');
 if(command.type==='goals_set')throw new Error('goals_retired');
 if(command.type==='idle_rules_set'&&!earlyFeatureUnlocked(state,'contracts'))throw new Error('contract_board_locked');
 // Personal Daily/Weekly/Monthly Challenge caches are offered from level 1.
 // The separate advanced Contract Board remains gated through idle_rules_set.
 if(command.type.startsWith('event_')&&!earlyFeatureUnlocked(state,'events'))throw new Error('events_locked');
 const companionMetricBefore=command.type.startsWith('companion_')?companionCommandEconomySnapshot(state):undefined;
 if(command.type==='companion_equip')assertCompanionCanAssist(state,text(a,'id'));
 if(['companion_level','companion_ascend','companion_master'].includes(command.type))assertCompanionIdle(state,text(a,'id'));
 if(command.type==='event_candy'){const kind=oneOf(a.kind,['skill','combat','companion','pet']);if(a.companionId!==undefined){if(kind!=='companion')throw new Error('invalid_companion_target');text(a,'companionId',80);}}
 switch(command.type){
  case 'qa_prepare':case 'qa_switch_class':{
   if(!options.adminQa)throw new Error('admin_qa_required');
   const classId=oneOf(a.classId,CLASSES.map(item=>item.id));
   state=buildAdminQaState(state,classId,now);
   if(options.characterId&&state.character)state.character.id=options.characterId;
   state.account.longTermAccountScopeId=options.accountId??state.account.longTermAccountScopeId;
   message=`Admin QA ${classId.replaceAll('_',' ')} profile ready`;
   break;
  }
  case 'qa_refill':{
   if(!options.adminQa)throw new Error('admin_qa_required');
   if(!state.character)throw new Error('character_required');
   state=refillAdminQaResources(state);
   state.account.longTermAccountScopeId=options.accountId??state.account.longTermAccountScopeId;
   message='Admin QA resources refilled';
   break;
  }
  case 'class_training':state=game.startClassTraining(state,now);break;
  case 'herbalism_method':{
   if(!state.character)throw new Error('character_required');
   const method=oneOf(a.method,['balanced','quick','careful','bountiful']) as import('../content/herbalism').HerbalismMethodId;
   const level=state.skills.find(row=>row.skillId==='herbalism')?.level??1;
   const unlock={balanced:1,quick:20,careful:45,bountiful:70}[method];
   if(level<unlock)throw new Error(`Requires Herbalism level ${unlock}`);
   state={...state,character:{...state.character,herbalismMethodId:method}};
   message='Herbalism method set to '+method;break;
  }
  case 'faith_practice':{
   // Old Android clients send count:1; intentionally treat that as "start a session".
   // Size escrow from trusted post-settlement stock so Faith keeps practicing
   // until Holy Water runs out, instead of ending after a single 30s cycle.
   const tierId=text(a,'tierId');
   state=reserveFaithPractice(state,tierId,Math.max(1,affordableFaithPracticeCount(state,tierId)),now);
   break;
  }
  case 'faith_blessing':{
   state=updateFaithPreference(state,'blessing',text(a,'id'));
   // Switching off an HP blessing may lower maximum HP. Never leave current HP above it.
   if(state.character)state.character.currentHp=Math.min(state.character.currentHp,game.soloHuntEffectiveStats(state).hp);
   break;
  }
  case 'faith_favorite':state=updateFaithPreference(state,'favorite',text(a,'id'),a.enabled===true);break;
  case 'faith_hide':state=updateFaithPreference(state,'hide',undefined,a.enabled===true);break;
  case 'alchemy_start':state=game.beginAlchemyBatch(state,text(a,'id'),now,a.batchMode==='selected'?integer(a,'batches',1,10000):undefined);break;
  case 'processing_start':state=game.beginProcessingBatch(state,text(a,'id'),now,a.batchMode==='selected'?integer(a,'batches',1,10000):undefined);break;
  case 'class_focus':break;
  case 'companion_boss_rematch':{const result=game.challengeFallenKnightRematch(state,now);state=result.state;message=result.message;won=result.won;if(won)contributions.push({kind:'boss',contentId:'FALLEN_KNIGHT',units:1});break;}
  case 'companion_monthly':case 'companion_bond_reward':state=executeCompanionActivity(state,command.type,a,now);break;
  case 'companion_starter':state=companions.chooseStarterCombatCompanion(state,text(a,'id'),now,options.earlyStarterChoice===true);message='Starter companion recruited';break;
  case 'companion_recruit':state=companions.recruitEligibleCombatCompanion(state,text(a,'id'),now);message='Companion recruited';break;
  case 'companion_equip':state=companions.equipCombatCompanion(state,text(a,'id'));break;
  case 'companion_unequip':state=companions.unequipCombatCompanion(state);break;
  case 'companion_housing_upgrade':state=upgradeCompanionHousing(companions.sanitizeCombatCompanionState(state),text(a,'id'));message='Companion quarters upgraded';break;
  case 'companion_level':state=companions.purchaseCompanionLevel(state,text(a,'id'));break;
  case 'companion_ascend':state=companions.ascendCombatCompanion(state,text(a,'id'));break;
  case 'companion_master':state=companions.masterPrestigeCompanion(state,text(a,'id'));break;
  case 'companion_upgrade':{
   const id=oneOf(a.id,['trainingGround','essenceBasin','bondHall','expeditionPens','masteryChamber']);
   if(id==='trainingGround')state=claimCompanionTraining(state,now);
   if(id==='essenceBasin')state=companions.claimSanctuaryEssence(state,now);
   state=companions.upgradeCompanionSanctuary(state,id);
   if(id==='trainingGround')state.account.companionSanctuary!.lastTrainingClaimAtMs??=now;
   if(id==='essenceBasin')state.account.companionSanctuary!.lastEssenceClaimAtMs??=now;
   break;
  }
  case 'companion_training':state=claimCompanionTraining(state,now);break;
  case 'companion_essence':state=companions.claimSanctuaryEssence(state,now);break;
  case 'companion_trial_formation':case 'companion_trial_fight':case 'companion_trial_start':case 'companion_trial_floor':case 'companion_trial_abandon':case 'companion_assignment_start':case 'companion_assignment_claim':case 'companion_technique':case 'companion_codex':case 'companion_showcase':case 'companion_weekly':case 'companion_special':state=executeCompanionActivity(state,command.type,a,now);break;
  case 'create':state=game.createCharacter(state,text(a,'classId') as ClassId,text(a,'name',20),oneOf(a.body??'male',['male','female']) as BodyPresentation);if(options.characterId)state.character!.id=options.characterId;break;
  case 'roster_create':{
   state=createAccountCharacter(state,text(a,'classId') as ClassId,text(a,'name',20),oneOf(a.body??'male',['male','female']) as BodyPresentation,now);
   if(options.characterId&&state.character)state.character.id=options.characterId;
   break;
  }
  case 'roster_switch':state=switchAccountCharacter(state,text(a,'id'),now);break;
  case 'roster_delete':state=deleteAccountCharacter(state,text(a,'id'),text(a,'confirmation',80),now);break;
  case 'arena_slot':{const index=integer(a,'index',0,2) as 0|1|2;state=setArenaSquadSlot(state,index,a.characterId===undefined?undefined:text(a,'characterId',80));break;}
  case 'claim':break;
  case 'queue_add':{
   const kind=oneOf(a.kind,['combat','gathering','faith','exploration','alchemy','processing']),combatTacticId=a.tacticId===undefined?undefined:oneOf(a.tacticId,COMBAT_TACTIC_IDS),huntGoalId=a.goalId===undefined?undefined:oneOf(a.goalId,HUNT_GOAL_IDS),goal=normalizeActivityQueueGoal(a.goal),faithPracticeCount=kind==='faith'?(a.count==='all'?'all' as const:integer(a,'count',1,1000)):undefined;
   if(a.goal!==undefined&&!goal)throw new Error('invalid_queue_goal');
   const handoffGoal=a.handoffGoal===undefined?undefined:normalizeActivityQueueGoal(a.handoffGoal);
   if(a.handoffGoal!==undefined&&!handoffGoal)throw new Error('invalid_queue_handoff_goal');
   if(a.keepCurrentRunning!==undefined&&a.keepCurrentRunning!==true)throw new Error('invalid_queue_handoff_choice');
   if(a.handoffTargetId!==undefined&&!handoffGoal)throw new Error('Handoff activity was not selected.');
   if(handoffGoal&&a.keepCurrentRunning===true)throw new Error('Choose either a stop goal or keep running, not both.');
   if(handoffGoal){
    const targetId=text(a,'handoffTargetId');
    if(state.character?.activityQueue?.length||!currentActivityNeedsQueueHandoff(state))throw new Error('The current activity already has a handoff or the queue changed. Refresh and try again.');
    const issue=currentActivityHandoffGoalIssue(state,targetId,handoffGoal);
    if(issue)throw new Error(issue);
   }
   // Enqueue first so a full/invalid queue cannot alter the running activity.
   const queued=enqueueActivity(state,{kind,targetId:text(a,'id'),...(combatTacticId?{combatTacticId}:{}),...(huntGoalId?{huntGoalId}:{}),...(faithPracticeCount?{faithPracticeCount}:{}),...((kind==='alchemy'||kind==='processing')&&a.count!==undefined?{craftBatchCount:integer(a,'count',1,10000)}:{}),...(goal?{goal}:{})});
   const source=queued.activity;
   if(handoffGoal&&!source)throw new Error('Current activity ended before setting its handoff.');
   state=handoffGoal&&source?{...queued,activity:{...source,queueManaged:true,queueGoal:handoffGoal,queueGoalCompletedAtMs:undefined,...(source.kind==='combat'?{queueGoalStartedAtMs:now,queueGoalKillsAtStart:source.sessionKills??0}:{startedAtMs:now})}}:queued;
   break;
  }
  case 'queue_set_goal':{
   const goal=normalizeActivityQueueGoal(a.goal),id=text(a,'id');
   if(!goal)throw new Error('invalid_queue_goal');
   const goalIssue=currentActivityHandoffGoalIssue(state,id,goal);
   if(goalIssue)throw new Error(goalIssue);
   const source=state.activity;
   if(!source)throw new Error('Activity changed. Select its goal again.');
   state={...state,activity:{...source,queueManaged:true,queueGoal:goal,queueGoalCompletedAtMs:undefined,...(source.kind==='combat'?{queueGoalStartedAtMs:now,queueGoalKillsAtStart:source.sessionKills??0}:{startedAtMs:now})}};
   break;
  }
  case 'queue_remove':state=removeQueuedActivity(state,integer(a,'index',0,activityQueueCapacity(state)-1));break;
  case 'queue_move':state=moveQueuedActivity(state,integer(a,'index',0,activityQueueCapacity(state)-1),oneOf(a.direction,['up','down']));break;
  case 'queue_clear':state=clearActivityQueue(state);break;
  case 'queue_start':{
   const queuedBefore=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state)).length;
   if(!queuedBefore)throw new Error('Action queue is empty.');
   if(state.activity||state.character?.classTraining){
    settle();
    // Settlement may already consume one or more entries at their natural
    // boundaries. Do not stop or skip the work the player just requested.
    const queuedAfter=normalizeActivityQueue(state.character?.activityQueue,activityQueueCapacity(state)).length;
    if(queuedAfter<queuedBefore)break;
    state=game.stopActivity(state,now);
   }
   state=game.startNextQueuedActivity(state,now,undefined,options.soloTree);break;
  }
  case 'start':{const kind=oneOf(a.kind,['combat','gathering']),tacticId=a.tacticId===undefined?undefined:oneOf(a.tacticId,COMBAT_TACTIC_IDS),goalId=a.goalId===undefined?undefined:oneOf(a.goalId,HUNT_GOAL_IDS);if(kind!=='combat'&&(tacticId||goalId))throw new Error('invalid_combat_activity_option');state=transitionActivity(state,now,{kind,id:text(a,'id'),...(tacticId?{tacticId}: {}),...(goalId?{goalId}: {})},options.soloTree).state;break;}
  case 'explore':state=game.startExploration(state,text(a,'id'),now);break;
  case 'stop':state=game.stopActivity(state,now);break;
  case 'travel':state=game.travelToRegion(state,text(a,'id'),now).state;break;
  // Equip the region boss build before the tree is frozen, so the snapshot the
  // fight runs on is the one the player assigned to this boss.
  case 'boss':{state=applyBoundActivityLoadout(state,'region_boss');const frozen=freezeSoloHuntTreeV2(state,now,options.storyBossTree??options.soloTree);const result=game.challengeFallenKnight(state,now,a.tonicId===undefined?undefined:text(a,'tonicId',64),frozen?.effects,frozen?.compactSkills);state=result.state;message=result.message;won=result.won;storyBossBattle=result.battle;if(won)contributions.push({kind:'boss',contentId:'FALLEN_KNIGHT',units:1});break;}
   case 'craft':{
    const id=text(a,'id'),count=a.quantity===undefined?1:integer(a,'quantity',1,999),timed=timedEquipmentRecipe(id);
    assertNewEquipmentCraftAllowed(id);
    if(isTimedProcessingRecipe(id))throw new Error('Repeatable processing must be started as a timed batch.');
    if(!timed&&count>1){
     const recipe=recipeDef(id),kind=recipe?itemDef(recipe.output.itemId).type:undefined;
     if(!recipe||recipe.noviceSetId||kind==='gear'||kind==='tool')throw new Error('This recipe is crafted one at a time.');
    }
    // Atomic command: a failure on any craft rejects the whole projected state.
    // Each iteration rechecks materials, gold, available forge slots and output storage.
    for(let batch=0;batch<count;batch++){
     if(timed){state=startEquipmentCraft(state,id,now).state;}
     else state=game.craftRecipe(state,id,now,batch);
    }
    if(timed)message=count+' '+(gatheringToolDef(recipeDef(id)?.output.itemId)?'tool':'equipment')+' '+(count===1?'craft':'crafts')+' added to the forge';
    else contributions.push({kind:'crafting',contentId:id,units:count});
    break;
   }
  case 'craft_claim':{
   if(options.randomRoll===undefined)throw new Error('trusted_random_required');
   const result=claimForgeJob(state,text(a,'id',160),now,options.randomRoll);state=result.state;
   // Companion recruitment counts only settled equipment, never queued jobs or gem recipes.
   if(result.kind==='equipment'){
    state=recordCompanionActivity(state,'crafting',result.recipe.output.itemId,1,now);
    forgeResults=[result.result];
   }
   contributions.push({kind:'crafting',contentId:result.recipe.id,units:1});
   message=result.kind==='equipment'
    ?`${result.result.rarity.toUpperCase()} ${result.recipe.name}${result.result.qualityProc?' · rarity upgrade':''}${result.result.duplicateCount?` · duplicate ${result.result.duplicateCount+1}`:''}`
    :result.kind==='tool'
    ?`${result.recipe.name} crafted · ${result.tool.rarity} · Q${result.tool.quality} · ${gatheringToolBonusLabel(result.tool)}`
    :result.gemAction==='refine'
      ?`Refined ${result.recipe.name} · Gem Pouch`
      :result.gemSucceeded
        ?`Combined ${result.recipe.name} · Gem Pouch`
        :`Gem merge failed: ${result.recipe.name} · 1 gem lost, 2 returned · Gold and reagents spent`;
   break;
  }
  case 'craft_claim_all':{
   const beforeIds=new Set((state.account.equipmentCraftingQueue??[]).map(job=>job.id));
   if(options.randomRoll===undefined)throw new Error('trusted_random_required');const result=claimAllReadyEquipmentCrafts(state,now,options.randomRoll);state=result.state;forgeResults=result.results;
   // Bulk settlement is one atomic command. Count each successfully claimed equipment
   // copy exactly once, excluding blocked jobs and gem combine/refinement claims.
   if(result.results.length>0)state=recordCompanionActivity(state,'crafting','equipment-forge',result.results.length,now);
   for(const id of result.claimed){if(!beforeIds.has(id))continue;const job=previous.account.equipmentCraftingQueue?.find(row=>row.id===id);if(job)contributions.push({kind:'crafting',contentId:job.recipeId,units:1});}
   const equipmentCount=result.claimed.length-result.gemClaims-result.toolClaims,procCount=result.results.filter(row=>row.qualityProc).length;
   const blockedCount=result.blocked.length;
   const blockedReason=result.blocked.some(row=>row.reason==='Crafting recipe is no longer available')
    ?'Some jobs use retired recipes; please contact support.'
    :result.blocked.some(row=>row.reason.startsWith('Equipment copy')||row.reason.startsWith('Equipment requires')||row.reason.startsWith('Crafted equipment'))
      ?`Check your equipment copies. ${result.blocked[0].reason}`
      :'Free Gem Pouch, Inventory or Bank space, then claim the remaining jobs.';
   message=result.claimed.length
    ?`${result.claimed.length} forge job${result.claimed.length===1?'':'s'} claimed · ${equipmentCount} equipment · ${result.toolClaims} tool${result.toolClaims===1?'':'s'} · ${result.gemClaims} gem claim${result.gemClaims===1?'':'s'}${result.gemFailed?` (${result.gemFailed} failed merge${result.gemFailed===1?'':'s'})`:''} · ${procCount} rarity upgrade${procCount===1?'':'s'}${blockedCount?` · ${blockedCount} still waiting. ${blockedReason}`:''}`
    :blockedCount?`${blockedCount} finished forge job${blockedCount===1?' is':'s are'} still waiting. ${blockedReason}`:'No finished forge jobs';
   break;
  }
  case 'craft_cancel':{
   const result=cancelEquipmentCraft(state,text(a,'id',160),now);state=result.state;message=`Materials returned: ${result.refundedInputs.map(row=>`${row.quantity}× ${itemDef(row.itemId).name}`).join(', ') || 'none'} · 0 Gold returned`;break;
  }
  case 'craft_move':{
   state=moveWaitingEquipmentCraft(state,text(a,'id',160),oneOf(a.direction,['up','down']),now);message='Forge backlog priority updated';break;
  }
  case 'craft_prerequisites':{
   const id=text(a,'id');assertNewEquipmentCraftAllowed(id);const result=craftEquipmentPrerequisites(state,id,now);state=result.state;message=`${result.crafted.reduce((sum,row)=>sum+row.batches,0)} prerequisite batch${result.crafted.reduce((sum,row)=>sum+row.batches,0)===1?'':'es'} crafted`;break;
  }
  case 'use_potion':state=game.usePotion(state,text(a,'id'));break;
  case 'select_healing_potion':state=game.selectHealingPotion(state,text(a,'id'));break;
  case 'discard_preparation':state=game.discardPreparation(state);break;
  case 'gear_link_legacy':state=linkLegacyCraftedGearInstance(state,text(a,'instanceId',180),oneOf(a.from,['inventory','bank']),integer(a,'stackIndex',0,1000));message='Legacy Forge copy linked to its existing rarity and quality record';break;
  case 'gear_autosell':{if(typeof a.enabled!=='boolean')throw new Error('invalid_autosell_preference');state={...state,account:{...state.account,craftedGearAutoSellMode:a.enabled?'keep_best_seven':'off'}};message=a.enabled?'Keep Best 7 enabled — only verified, unprotected copies can be sold':'Automatic equipment selling disabled';break;}
  case 'gear_equip':{
   const healthBeforeSwap=state.character?.currentHp;
   state=equipCraftedGearInstance(state,text(a,'instanceId',180));
   // The previous hunt interval was settled with the old loadout above.
   // Exact-copy swaps preserve current HP, capped by the new maximum, in every activity.
   if(healthBeforeSwap!==undefined&&state.character)state.character.currentHp=Math.min(healthBeforeSwap,game.soloHuntEffectiveStats(state).hp);
   message='Equipment copy equipped';break;
  }
  case 'gear_unequip':{
   state=unequipCraftedGearInstance(state,text(a,'instanceId',180));
   if(state.character)state.character.currentHp=Math.min(state.character.currentHp,game.soloHuntEffectiveStats(state).hp);
   message='Equipment copy unequipped';break;
  }
  case 'gear_move':state=moveCraftedGearInstance(state,text(a,'instanceId',180),oneOf(a.to,['inventory','bank','equipment_pouch']));message='Equipment copy transferred';break;
  case 'equipment_pouch_move':state=moveLegacyEquipmentPouchStack(state,text(a,'itemId'),integer(a,'quantity',1,100),oneOf(a.from,['inventory','bank','equipment_pouch']),oneOf(a.to,['inventory','bank','equipment_pouch']));message='Equipment moved';break;
  case 'equipment_pouch_equip':state=game.equipItemFromEquipmentPouch(state,text(a,'itemId'));message='Equipment equipped from Equipment Pouch';break;
  case 'equipment_pouch_upgrade':state=upgradeEquipmentPouch(state);message='Equipment Pouch capacity upgraded';break;
   case 'equipment_pouch_sell':{const ids=stringArray(a,'ids',100,EQUIPMENT_POUCH_SELECTION_ID_MAX_LENGTH);state=sellEquipmentPouchSelected(state,ids);message=`Sold ${ids.length} equipment ${ids.length===1?'copy':'copies'} from Equipment Pouch`;break;}
  case 'equipment_pouch_salvage':{const ids=stringArray(a,'ids',100,EQUIPMENT_POUCH_SELECTION_ID_MAX_LENGTH);state=salvageEquipmentPouchSelected(state,ids);message=`Salvaged ${ids.length} equipment ${ids.length===1?'copy':'copies'} from Equipment Pouch`;break;}
  case 'gear_lock':{if(typeof a.locked!=='boolean')throw new Error('invalid_locked');state=setCraftedGearInstanceLock(state,text(a,'instanceId',180),a.locked);message=a.locked?'Equipment copy locked':'Equipment copy unlocked';break;}
  case 'gear_sell':state=disposeCraftedGearInstance(state,text(a,'instanceId',180),'sell');message='Equipment copy sold';break;
  case 'gear_salvage':state=disposeCraftedGearInstance(state,text(a,'instanceId',180),'salvage');message='Equipment copy salvaged';break;
  case 'equip':state=game.equipItem(state,text(a,'id'));break;
  case 'unequip':state=game.unequipItem(state,oneOf(a.slot,['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring']) as GearSlot);break;
  case 'food':state=game.equipFood(state,text(a,'id'));break;
  case 'food_queue':state=game.setAutoEatFoodQueue(state,a.ids);break;
  case 'eat':state=game.eatFood(state,a.id===undefined?undefined:text(a,'id'));break;
  case 'meal_bonus':{const prior=state.character;state=retimeReservedMealCraft(eatMealForBonus(state,text(a,'id')),prior);message='Meal bonus activated';break;}
  case 'sell':state=game.sellItem(state,text(a,'id'),a.quantity===undefined?1:integer(a,'quantity'));break;
  case 'salvage':state=game.salvageItem(state,text(a,'id'));break;
  case 'bank_sell':state=game.sellBankItem(state,text(a,'id'),integer(a,'quantity'));break;
  case 'bank_salvage':state=game.salvageBankItem(state,text(a,'id'));break;
  case 'bank_gold_deposit':state=game.depositGoldToBank(state,integer(a,'amount'));break;
  case 'bank_gold_withdraw':state=game.withdrawGoldFromBank(state,integer(a,'amount'));break;
  case 'deposit':state=game.depositToBank(state,text(a,'id'),integer(a,'quantity'));break;
  case 'withdraw':state=game.withdrawFromBank(state,text(a,'id'),integer(a,'quantity'));break;
  case 'deposit_materials':state=game.depositAllMaterials(state);break;
  // Exact copy selections use the same receipt ID and prefix limit as validation.
  case 'bulk_transfer':state=bulkTransferSelected(state,stringArray(a,'ids',100,INVENTORY_SELECTION_ID_MAX),oneOf(a.location,['inventory','bank']));break;
  case 'bulk_sell':state=bulkSellSelected(state,stringArray(a,'ids',100,INVENTORY_SELECTION_ID_MAX),oneOf(a.location??'inventory',['inventory','bank'] as const));break;
  case 'bulk_salvage':state=bulkSalvageSelected(state,stringArray(a,'ids',100,INVENTORY_SELECTION_ID_MAX),oneOf(a.location??'inventory',['inventory','bank'] as const));break;
  case 'storage':state=game.upgradeStorage(state,oneOf(a.location,['inventory','bank']));break;
  case 'gem_convert_legacy':{const converted=convertLegacyGemsV2(state,a.rows);state=converted.state;message='Converted '+converted.total+' legacy gems';break;}
  case 'gem_pouch_upgrade':state=upgradeGemPouch(state);message='Gem Pouch capacity upgraded';break;
  case 'gem_pouch_sell':{const itemId=text(a,'itemId'),quantity=integer(a,'quantity');state=sellPouchGem(state,itemId,quantity);message='Gems sold from Gem Pouch';break;}
  case 'gem_pouch_bulk_sell':state=disposeGemPouchSelected(state,stringArray(a,'ids',100,120),'sell');message='Selected Gem Pouch stacks sold';break;
  case 'gem_pouch_bulk_dismantle':state=disposeGemPouchSelected(state,stringArray(a,'ids',100,120),'dismantle');message='Selected Gem Pouch stacks dismantled';break;
  case 'overflow':state=game.claimOverflowToBank(state);break;
  case 'equip_tool':state=game.equipGatheringTool(state,text(a,'id'),now,a.instanceId===undefined?undefined:text(a,'instanceId',TOOL_INSTANCE_ID_MAX));break;
  case 'tool_vault_save':state=game.saveGatheringToolReserve(state,text(a,'id'),a.instanceId===undefined?undefined:text(a,'instanceId',TOOL_INSTANCE_ID_MAX),now);message='Tool saved to its reserve slot';break;
  case 'tool_vault_activate':state=game.activateGatheringToolReserve(state,oneOf(a.skillId,['mining','woodcutting','fishing'] as const),integer(a,'tier',1,5) as GatheringToolTier,now);message='Saved tool activated';break;
  case 'tool_vault_withdraw':{const to=oneOf(a.to??'inventory',['inventory','bank'] as const);state=game.withdrawGatheringToolReserve(state,oneOf(a.skillId,['mining','woodcutting','fishing'] as const),integer(a,'tier',1,5) as GatheringToolTier,to);message=to==='bank'?'Saved tool moved to Bank':'Saved tool moved to Inventory';break;}
  case 'tool_move':state=game.moveGatheringToolCopy(state,text(a,'instanceId',TOOL_INSTANCE_ID_MAX),oneOf(a.to,['inventory','bank']));break;
  case 'tool_sell':state=game.sellGatheringToolCopy(state,text(a,'instanceId',TOOL_INSTANCE_ID_MAX));break;
  case 'unequip_tool':{const toolId=text(a,'id'),tool=gatheringToolDef(toolId);if(!tool)throw new Error('Not a gathering tool');state=game.unequipGatheringTool(state,tool.skillId,now,toolId,oneOf(a.to??'inventory',['inventory','bank'] as const));break;}
  case 'equip_set':state=game.equipNoviceSet(state);break;
  case 'upgrade':{if(options.randomRoll===undefined)throw new Error('trusted_random_required');const result=attemptEquipmentUpgrade(state,text(a,'id'),options.randomRoll);state=result.state;upgrade=result.result;break;}
  case 'socket':{if(options.randomRoll===undefined)throw new Error('trusted_random_required');state=socketGem(state,text(a,'id'),text(a,'gemId'),options.randomRoll);break;}
  case 'replace_socket':{if(options.randomRoll===undefined)throw new Error('trusted_random_required');state=replaceGem(state,text(a,'id'),text(a,'gemId'),options.randomRoll);break;}
  case 'unsocket':state=unsocketGem(state,text(a,'id'),integer(a,'index',0,1));break;
  case 'gem_combine':{
   const familyId=text(a,'familyId',80),grade=integer(a,'grade',1,4) as 1|2|3|4,qty=a.quantity?integer(a,'quantity',1,99):1;
   for(let i=0;i<qty;i++){const result=startGemCombine(state,gemCombineRecipeIdV1(familyId,grade),now);state=result.state;}
   message=qty>1?`${qty} gem combinations queued`:'Gem combination started';break;
  }
  case 'gem_refine':{
   const familyId=text(a,'familyId',80),grade=integer(a,'grade',1,5) as 1|2|3|4|5,qty=a.quantity?integer(a,'quantity',1,99):1;
   for(let i=0;i<qty;i++){const result=startGemRefinement(state,gemRefineRecipeIdV1(familyId,grade),now);state=result.state;}
   message=qty>1?`${qty} gem refinements queued`:'Gem refinement started';break;
  }
  case 'gem_research':{
   const familyId=text(a,'familyId',80);state=researchEffectGemV1(state,familyId);message='Effect Gem recipe researched';break;
  }
  case 'gem_dismantle':{
   const gemId=text(a,'gemId',120),quantity=integer(a,'quantity',1,999);
   state=dismantleGemV1(state,gemId,quantity);
   message=`Dismantled ${quantity} gem${quantity===1?'':'s'} into Gem Dust`;break;
  }
  case 'resonance_cache_claim':{
   state=claimResonanceCacheV1(state,text(a,'familyId',80),now);message='Resonance Cache claimed';break;
  }
  case 'profile_icon':state=selectProfileIcon(state,text(a,'id'));break;
  case 'loadout_save':state=saveCharacterLoadoutFull(state,integer(a,'index',0,characterLoadoutSlotCount(state)-1),typeof a.name==='string'?a.name:undefined,now);break;
  case 'loadout_apply':state=applyCharacterLoadoutFull(state,text(a,'id'));break;
  case 'loadout_delete':state=deleteCharacterLoadout(state,text(a,'id'));break;
  // Every ActivityLoadoutCategory, not the original five: the Loadouts screen
  // offers dungeon, region boss and guild boss too, and binding one of those
  // was rejected here while the same change succeeded offline.
  case 'loadout_bind':state=setActivityLoadoutBinding(state,oneOf(a.category,ACTIVITY_LOADOUT_CATEGORIES),integer(a,'slotIndex',0,MAX_CHARACTER_LOADOUT_SLOTS-1));break;
  case 'loadout_unbind':state=clearActivityLoadoutBinding(state,oneOf(a.category,ACTIVITY_LOADOUT_CATEGORIES));break;
  case 'loadout_rename':state=renameCharacterLoadout(state,text(a,'id'),text(a,'name',28),now);break;
  // The per-loadout companion, pet and blessing live on the preset, so they
  // need a server action like every other saved-loadout change.
  case 'loadout_selection':{
   const id=text(a,'id'),value=a.value===null||a.value===undefined?null:text(a,'value',120);
   const kind=oneOf(a.kind,['companion','pet','faith'] as const);
   if(kind==='companion')state=setCharacterLoadoutCompanion(state,id,value??undefined,now);
   else if(kind==='pet')state=setCharacterLoadoutPet(state,id,value,now);
   else state=setCharacterLoadoutFaith(state,id,oneOf(a.group,ACTIVITY_LOADOUT_FAITH_GROUPS),value,now);
   break;
  }
  case 'loadout_auto_switch':state=setActivityLoadoutAutoSwitch(state,a.enabled===true);break;
  case 'goals_set':{
   if(!state.character)throw new Error('character_required');
   state=reconcileWorkingTowardGeneratedRules({...state,character:{...state.character,progressionGoals:normalizeProgressionGoals(a.goals,state.character.id)}});break;
  }
  case 'idle_rules_set':{
   if(!state.character)throw new Error('character_required');
   const rules=normalizeIdleRuleSets(a.rules,state.character.id),activeIdleRuleIdV40=validateActiveIdleRuleId(rules,a.activeId);
   state={...state,character:{...state.character,idleRulesV40:rules,activeIdleRuleIdV40}};break;
  }
  case 'daily_supplies_claim':{
   const choice=a.choiceType===undefined?undefined:oneOf(a.choiceType,DAILY_SUPPLY_BOOST_TYPES);
   const result=claimDailySupplies(state,text(a,'characterId'),now,choice);state=result.state;
   message=result.status.reward.kind==='milestone'
    ?'Supply Blessing banked account-wide.'
    :'Daily Supplies boost banked account-wide.';
   break;
  }
  case 'daily_supplies_activate':{
   const type=oneOf(a.type,DAILY_SUPPLY_BOOST_TYPES);
   state=activateDailySupplyBoost(state,type);
   message=dailySupplyBoostLabel(type)+' activated or queued account-wide.';break;
  }
  case 'quest':state=game.claimQuest(state,text(a,'id'));break;
  case 'seasonal':state=game.claimSeasonalContract(state,oneOf(a.period,['daily','weekly','monthly']),text(a,'id'),now,a.choiceId===undefined?undefined:text(a,'choiceId',100));break;
  case 'monthly_quest_milestone':state=claimMonthlyQuestMilestone(state,text(a,'month',7),integer(a,'threshold',30,100),text(a,'characterId',100),oneOf(a.skillId,['mining','woodcutting','fishing','herbalism','smithing','cooking','alchemy','exploration','tailoring','enchanting','faith']),now);break;
  case 'settings':state={...state,settings:validateGameSettings(a.settings)};break;
  case 'gameplay_preferences':{
    // Settlement above uses the previous combat/queue settings. Only the
    // requested, validated fields are persisted; unrelated preferences are untouched.
    if(a.autoTravelQueuedActivities===true&&!activityQueueCrossRegionAllowed(state))throw new Error('auto_travel_premium_required');
    state={...state,settings:{...state.settings,
      ...(typeof a.autoEatThresholdPct==='number'?{autoEatThresholdPct:a.autoEatThresholdPct}:{}),
      ...(typeof a.stopCombatWhenOutOfFood==='boolean'?{stopCombatWhenOutOfFood:a.stopCombatWhenOutOfFood}:{}),
      ...(typeof a.autoTravelQueuedActivities==='boolean'?{autoTravelQueuedActivities:a.autoTravelQueuedActivities}:{})}};
    break;
  }
  case 'settings_patch':{
    const patch=validateSettingsPatch(a.patch);
    if(patch.autoTravelQueuedActivities===true&&!activityQueueCrossRegionAllowed(state))throw new Error('auto_travel_premium_required');
    state={...state,settings:{...state.settings,...patch}};
    break;
  }
  case 'quick_nav_destinations':{
    // Shortcut edits are presentation-only. Do not revalidate unrelated legacy preferences.
    state={...state,settings:{...state.settings,quickNavDestinations:validateShortcutSelection(a.destinations)}};
    break;
  }
  case 'chat_dock_lines':{
    // Change only this presentation preference; unrelated legacy fields are not submitted or revalidated.
    const lines=integer(a,'lines',1,3) as 1|2|3;
    state={...state,settings:{...state.settings,chatDockLines:lines}};
    break;
  }
  case 'inventory_preference':{
    // Only the requested preference changes; legacy settings cannot break locks.
    const id=text(a,'id',120),kind=oneOf(a.kind,['lock','favorite','seen']);
    if(typeof a.enabled!=='boolean'||(kind==='seen'&&a.enabled!==true))throw new Error('invalid_inventory_preference');
    itemDef(id); // Reject unknown content IDs.
    const key=kind==='lock'?'lockedItemIds':kind==='favorite'?'favoriteItemIds':'seenItemIds';
    const max=kind==='seen'?1000:100;
    const selected=new Set(state.settings[key]??[]);
    if(a.enabled)selected.add(id);else selected.delete(id);
    if(selected.size>max)throw new Error('inventory_preference_limit');
    state={...state,settings:{...state.settings,[key]:[...selected]}};
    break;
  }
  case 'inventory_preference_bulk':{
     const ids=stringArray(a,'ids',100,INVENTORY_SELECTION_ID_MAX),kind=oneOf(a.kind,['lock','favorite']);
     if(typeof a.enabled!=='boolean')throw new Error('invalid_inventory_preference');
     state=applyBulkInventoryProtection(state,ids,kind,a.enabled);
     message=`${ids.length} item stacks ${a.enabled?'protected':'unprotected'}`;
     break;
   }
   case 'inventory_seen_all':{
    const seen=new Set(state.settings.seenItemIds??[]);
    for(const stack of [...state.inventory.stacks,...state.bank.stacks])if(stack.quantity>0)seen.add(stack.itemId);
    state={...state,settings:{...state.settings,seenItemIds:[...seen].slice(-1000)}};
    break;
  }
  case 'profile':{
   if(!state.character)throw new Error('character_required');
   const patch:Record<string,string|undefined>={};
   for(const [key,input] of Object.entries(a)){if(input!==null&&(typeof input!=='string'||input.length>80))throw new Error('invalid_profile');patch[key]=input===null?undefined:input as string;}
   if(patch.profileTitle!==undefined&&patch.profileTitle.length>32)throw new Error('invalid_profile_title');
   if(!canUsePrivateTitleText(state,patch.profileTitle))throw new Error('cosmetic_not_owned');
   // Authoritative shared command boundary: exact account ownership, not Store or tester status.
   // Slot-specific validation below remains mandatory.
   for(const id of [patch.profileIconId,patch.profileBackgroundId,patch.profileBorderId,patch.profileEffectId])if(id&&!privateAnimatedProfileAccess(state,id))throw new Error('cosmetic_not_owned');
   if(patch.profileIconId&&!canUseProfileIcon(state,patch.profileIconId))throw new Error('cosmetic_not_owned');
   if(patch.profileBackgroundId&&!canUseProfileCosmetic(state,'background',patch.profileBackgroundId))throw new Error('cosmetic_not_owned');
   if(patch.profileBorderId&&(wave2SetFor('border',patch.profileBorderId)?!wave2Owned(state.account,'border',patch.profileBorderId):!state.account.unlockedProfileBorderIds?.includes(patch.profileBorderId)))throw new Error('cosmetic_not_owned');
   if(patch.profileEffectId&&!profileAnimatedPieceEnabled(state,'effect',patch.profileEffectId)&&patch.profileEffectId!==state.character.profileEffectId)throw new Error('cosmetic_not_owned');
   if(patch.profileEffectId&&!canUseProfileEffect(state,patch.profileEffectId))throw new Error('cosmetic_not_owned');
   if(patch.selectedCosmeticPetId&&!state.account.unlockedCosmeticPetIds?.includes(patch.selectedCosmeticPetId))throw new Error('cosmetic_not_owned');
   // An explicit validated icon write changes the account. Other cosmetics remain character-scoped.
   const icon=patch.profileIconId;delete patch.profileIconId;
   state={...state,character:{...state.character,...patch}};
   if(icon)state=selectProfileIcon(state,icon);
   break;
  }
  case 'event_daily':state=events.claimEventDailyGift(state,now);break;
  case 'event_cache':state=events.claimEventRepeatCache(state,now);break;
  case 'event_milestones':{const before=state;state=events.claimAllEventMilestones(state,now);if(state===before){const ev=events.claimableLiveEvent(state,now);if(ev&&events.availableEventRepeatCaches(state,ev.definition.id)>0)state=events.claimEventRepeatCache(state,now);}break;}
  case 'event_discovery':state=events.claimEventDiscovery(state,text(a,'id'),now);break;
  case 'event_reward':state=events.claimEventReward(state,text(a,'id'),now);break;
  case 'event_accept':state=events.acceptEventContract(state,text(a,'id'),now);break;
  case 'event_objective':state=recordSeasonalActivity(events.claimEventObjective(state,text(a,'id'),now),'event',1,now);break;
  case 'event_weekly':state=recordSeasonalActivity(events.claimEventWeeklyObjective(state,text(a,'id'),now),'event',1,now);break;
  case 'event_project':state=events.chooseEventProject(state,text(a,'id'),now);break;
  case 'event_contribute':state=events.contributeEventCurrency(state,integer(a,'quantity'),now);break;
  case 'event_community':state=events.claimEventCommunityMilestone(state,integer(a,'percent',1,100),now);break;
  case 'event_purchase':state=events.purchaseEventOffer(state,text(a,'id'),now,a.quantity===undefined?1:integer(a,'quantity',1,100));break;
  case 'event_light_gold':state=redeemFrostfallLightGold(state,text(a,'characterId'),integer(a,'quantity',1,1000),now);break;
  case 'event_candy':state=events.consumeEventCandy(state,now,oneOf(a.kind,['skill','combat','companion','pet']) as import('../content/live-events').EventCandyKind,a.companionId===undefined?undefined:text(a,'companionId',80),a.quantity===undefined?1:integer(a,'quantity',1,120));break;
  default:throw new Error('invalid_command');
 }
 // Stale clients may send a completed contract rule back through idle_rules_set.
 state=pruneCompletedWeeklyOrderStopRules(state,options.accountId??state.account.longTermAccountScopeId).state;
 state=game.recoverOrphanedFaithPractice(state,now);
 if(companionMetricBefore)state=recordCompanionCommandMetrics(state,command.type,companionMetricBefore);
 // Includes loot added by combat, quests, co-op and old save actions.
 // Re-evaluate milestones earned by this command (fishing, mastery, bosses,
 // crafting or quests), not just those completed before it started.
 state=reconcileAccountProfileIcon(recordAccountProgress(reconcileAccountCollections(refreshCompanions(migrateGemPouch(state),now))));
 if(NATIVE_EFFECT_GEMS_ENABLED_V2)assertNativeEffectCommandWornSetV2(previous,state);
 if(state.character&&(!Number.isSafeInteger(state.character.gold)||state.character.gold<0))throw new Error('invalid_wallet');
 return {state,reward,activity,message,won,storyBossBattle,upgrade,forgeResults,contributions};
}
