import {normalizeWardlightHuntV1} from '../../../../backend/src/shared/wardling-kit-v1';
import {isWorldChatPreference} from './world-chat-visibility';
import {normalizeNativeSoloSupportCheckpointV2} from './native-solo-support-v2';
import {normalizeNativeSustenanceCheckpointV2} from './native-solo-sustenance-v2';
import {normalizeNativeSoloDefenseCheckpointV2} from './native-solo-defense-v2';
import {normalizeAccountExplorationProgress,normalizeExplorationGatheringLevel,gatheringActivityKind} from './account-exploration-progress';
import {normalizeAccountEnchantingProgress,normalizeEnchantingJobLevel} from './account-enchanting-progress';
import {EARLY_ACTION_MIN_TIME_SCALE} from './early-action-pacing';
import {normalizeSkillAffinitySnapshot} from './class-skill-affinities';
import {migrateAccountEventCandies} from './live-events';
import {FROSTFALL_CHRISTMAS_CANDY_MAX_SECONDS,frostfallChristmasTimer} from '../content/frostfall-christmas-sale';
import {QUESTS} from '../content/quests';
import {GameState} from './types';
import {CLASSES} from '../content/classes';
import {normalizeProfileIcon} from './profile-icons';
import {withoutDeletedProfileCosmetics} from './deleted-profile-cosmetics';
import {reconcileAccountCollections} from './account-collections';
import {isSupportedLanguage} from '../i18n/languages';
import {normalizeQuickNavDestinations} from './quick-navigation';
import {WORLD_ZONES,worldZoneInDevelopment} from '../content/world-map';
import {rebaseCombatGameState,rebaseCombatCharacter} from './progression';
import {ITEMS,RETIRED_PASSIVE_RECOVERY_GEM_ID} from '../content/items';
import {migrateLegacyCombatCompanionAccount,reconcileCombatCompanionUnlocks} from './combat-companions';
import {normalizeCompanionRuntimeSave} from './companion-save';
import {normalizeMonsterMastery} from './monster-mastery';
import {backfillEnemyFamilyMastery,normalizeEnemyFamilyMastery} from './enemy-family-mastery';
import {normalizeClassSkills,normalizeClassDrills,classPassiveLegacyV3} from './class-skills';
import {normalizeFaith} from './faith';
import {normalizeAlchemyBatch} from './alchemy';
import {potionDef} from '../content/alchemy';
import {normalizeProcessingBatch} from './processing';
import {normalizeWinterHearthCraftLedger} from './winter-hearth-2026';
import {normalizeMealBuff} from './meal-buffs';
import {normalizeActiveDungeonCandy} from './dungeon-candy';
import {normalizeCollectionPreferences} from './collection-preferences';
import {normalizeCharacterLoadouts,normalizeActivityLoadoutBindings} from './character-loadouts';
import {storedFoodQueueIds} from './food-queue';
import {normalizeOnboardingGuideState} from './onboarding';
import {normalizeProgressionGoals} from './progression-goals-v40';
import {normalizeIdleRuleSets,validateActiveIdleRuleId} from './idle-rules-v40';
import {normalizeGuildBackgroundId,normalizeGuildBannerId,normalizeGuildFrameId,normalizeGuildMotto,normalizeGuildNameplateId} from './guild-customization';
import {normalizeOwnedPetIds,normalizeSelectedPetId} from './pet-collection';
import {activityQueueCapacity,normalizeActivityQueue,normalizeActivityQueueGoal,normalizeQueueCombatRecovery} from './activity-queue';
import {normalizeActiveDailySupplyBoost,activeDailySupplyBoosts,normalizeDailySuppliesTrack,normalizeDailySupplyBank,migrateLegacyDailySupplies} from './daily-supplies';
import {normalizeChatEmoteTrayIds} from './chat-emotes';
import {normalizeEquipmentCraftingQueue} from './equipment-crafting-queue';
import {normalizeEnhancementGemSlots} from './equipment-enhancement';
import {normalizeCraftedGearInstances,unknownItemCopyRecords} from './crafted-gear-instances';
import {validateGatheringToolRoll,type CraftedGatheringTool} from './gathering-tool-rolls';
import {gatheringToolDef} from '../content/gathering-tools';
import {normalizeSeasonalProgress} from './seasonal-quests';
import {normalizeMonthlyQuestMilestones} from './monthly-quest-milestones';
import {ensurePersonalSeasonalState,normalizePersonalSeasonalClaimLedger} from './personal-seasonal-state';
import {normalizeLegacySeasonalGrantSnapshot} from './legacy-seasonal-claim';
import {migrateGemPouch,normalizeGemPouch} from './gem-pouch';
import type {AccountFaithProgressV1} from './account-faith-v2';

/** Keep a save's original rolled tools. Reject malformed or duplicate records
 * instead of fabricating stronger bonuses for old catalog-only tool stacks. */
function normalizeCraftedGatheringToolInstances(raw:unknown){
  if(!Array.isArray(raw))return [];
  const seen=new Set<string>();
  return raw.slice(0,2048).flatMap(value=>{
    const itemId=value?.itemId;
    if(typeof itemId!=='string'||!gatheringToolDef(itemId))return [];
    const copy=validateGatheringToolRoll(value,itemId);
    if(!copy||seen.has(copy.id))return [];
    seen.add(copy.id);
    return [copy];
  });
}

function normalizeGearEnhancements(raw:unknown){
  const gearIds=new Set(ITEMS.filter(item=>item.type==='gear').map(item=>item.id));
  return Object.fromEntries(Object.entries((raw&&typeof raw==='object'?raw:{}) as Record<string,any>)
    .filter(([id,value])=>gearIds.has(id)&&value&&typeof value==='object')
    .map(([id,value])=>{
      const slots=normalizeEnhancementGemSlots(value);
      return [id,{rank:Math.max(0,Math.min(4,Math.floor(Number(value.rank)||0))),failures:Math.max(0,Math.floor(Number(value.failures)||0)),...slots}];
    }));
}

function displacedLegacyGemIds(raw:unknown){
  const result:string[]=[];
  for(const value of Object.values((raw&&typeof raw==='object'?raw:{}) as Record<string,any>)){
    if(!value||typeof value!=='object'||value.statGemId||value.effectGemId||!Array.isArray(value.gemIds))continue;
    const slots=normalizeEnhancementGemSlots(value),keep=new Map<string,number>();
    for(const id of [slots.statGemId,slots.effectGemId])if(id)keep.set(id,(keep.get(id)??0)+1);
    for(const id of value.gemIds){
      if(typeof id!=='string'||!ITEMS.some(item=>item.id===id&&item.type==='gem'))continue;
      const remaining=keep.get(id)??0;
      if(remaining>0)keep.set(id,remaining-1);else result.push(id);
    }
  }
  return result;
}
/** Named slots are authoritative; legacy arrays are physical copies only when
 * a named effect slot is absent. Never refund a named slot's compatibility mirror twice. */
function retiredRecoverySocketCount(raw:any):number{
  if(!raw||typeof raw!=='object')return 0;
  if(raw.effectGemId)return Number(raw.effectGemId===RETIRED_PASSIVE_RECOVERY_GEM_ID);
  return Array.isArray(raw.gemIds)?raw.gemIds.filter((id:unknown)=>id===RETIRED_PASSIVE_RECOVERY_GEM_ID).length:0;
}
function retiredRecoveryCharacterSockets(raw:unknown):number{
  const gearIds=new Set(ITEMS.filter(item=>item.type==='gear').map(item=>item.id));
  return Object.entries(raw&&typeof raw==='object'?raw:{}).reduce((sum,[id,enhancement])=>sum+(gearIds.has(id)?retiredRecoverySocketCount(enhancement):0),0);
}
function addRefundsToStacks(stacks:any[],ids:string[]){
  const next=(Array.isArray(stacks)?stacks:[]).map(stack=>({...stack}));
  for(const itemId of ids){const found=next.find(stack=>stack.itemId===itemId);if(found)found.quantity=Math.max(0,Number(found.quantity)||0)+1;else next.push({itemId,quantity:1});}
  return next;
}

/** Preserve the account-wide redemption ledger across save migration.
 * Invalid data is represented by a blocking marker rather than resetting vouchers.
 * The server independently validates all receipts; this is not grant authority.
 */
function normalizeRemembranceRedemptions(raw:unknown):GameState['account']['remembranceRedemptionsByYear']{
 if(raw===undefined)return undefined;
 const invalid=[{rewardId:'invalid_receipt',redeemedAtMs:0}];
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {'2026':invalid};
 const result:NonNullable<GameState['account']['remembranceRedemptionsByYear']>={};
 for(const [year,rows] of Object.entries(raw)){
  if(!/^20[0-9]{2}$/.test(year))continue;
  if(!Array.isArray(rows)||rows.length>4||rows.some(row=>!row||typeof row!=='object'||typeof row.rewardId!=='string'||row.rewardId.length>100||!Number.isSafeInteger(row.redeemedAtMs))){
   result[year]=invalid;continue;
  }
  result[year]=rows.map(row=>({rewardId:row.rewardId,redeemedAtMs:row.redeemedAtMs}));
 }
 return result;
}

export function normalizeSave(input:any):GameState{
  // Bank Gold is account-wide and must survive the same reload as its stacks.
  // Preserve legacy absence, but reject malformed balances instead of silently erasing them.
  const bankGold:unknown=input.bank?.gold;
  if(bankGold!==undefined&&(typeof bankGold!=='number'||!Number.isSafeInteger(bankGold)||bankGold<0))throw new Error('Invalid Bank Gold balance; preserve the save backup.');
  if(!input || ![4,5,6,7,8,9,10,11].includes(input.version)) throw new Error('Unsupported VELDRYN save version');
  const existing=new Map<string,any>((input.quests||[]).map((q:any)=>[q.questId,q]));
  let priorClaimed=true;
  const quests=QUESTS.map((def,index)=>{
    const old=existing.get(def.id);
    if(old){priorClaimed=old.status==='claimed';return old;}
    const status=index===0?'active':priorClaimed?'active':'locked';
    priorClaimed=false;
    return {questId:def.id,status,progress:0};
  });
  const classDef=input.character?CLASSES.find(c=>c.id===input.character.classId):undefined;
  const legacyCosmeticPets=normalizeOwnedPetIds(
    input.account?.unlockedCosmeticPetIds,
    input.character?.ownedPetIds,
    ...(Array.isArray(input.otherCharacters)?input.otherCharacters.map((entry:any)=>entry?.character?.ownedPetIds):[]),
  );
  const legacyOwnedBoostIds=[...new Set([
    ...(Array.isArray(input.account?.ownedBoostIds)?input.account.ownedBoostIds:[]),
    ...(Array.isArray(input.character?.ownedBoostIds)?input.character.ownedBoostIds:[]),
  ].filter((id:unknown)=>typeof id==='string'))];
  const legacyPetOwnership= input.version===6 && !Array.isArray(input.otherCharacters)
    && ((input.character?.ownedPetIds?.length??0)>0 || (input.character?.ownedBoostIds?.length??0)>0);
  const character=input.character?(()=>{
    const {customization:_legacyCustomization,profileAppearanceMode:_legacyProfileMode,profileEquipmentSnapshot:_legacyEquipmentSnapshot,...savedCharacter}=input.character;
    const ownedPetIds=normalizeOwnedPetIds(input.character.ownedPetIds,legacyCosmeticPets);
    const gearEnhancements=normalizeGearEnhancements(input.character.gearEnhancements) as any;
    const activityQueue=normalizeActivityQueue(input.character.activityQueue,activityQueueCapacity({...input,account:input.account??{}}));
    return {
    ...savedCharacter,
    classSkills:normalizeClassSkills(savedCharacter.classId,savedCharacter.classSkills),
    classPassiveLegacyV3:classPassiveLegacyV3(savedCharacter),
    faith:normalizeFaith({...savedCharacter.faith,xp:Math.max(savedCharacter.faith?.xp??0,Array.isArray(input.skills)?input.skills.find((skill:any)=>skill.skillId==='faith')?.xp??0:0)}),
    trainingFocus:'balanced' as const,
    herbalismMethodId:['balanced','quick','careful','bountiful'].includes(savedCharacter.herbalismMethodId)?savedCharacter.herbalismMethodId:'balanced',
    classTraining:input.activity?undefined:normalizeClassDrills(savedCharacter.classTraining),
    classSkillRemainders:Object.fromEntries(Object.entries(savedCharacter.classSkillRemainders??{}).filter(([id,v])=>normalizeClassSkills(savedCharacter.classId,[]).some(s=>s.skillId===id)&&typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<1)),
    bodyPresentation:input.character.bodyPresentation==='female'?'female':'male',
    craftedNoviceItemIds:Array.isArray(input.character.craftedNoviceItemIds)?[...new Set(input.character.craftedNoviceItemIds.filter((id:unknown)=>typeof id==='string'))]:[],
    ownedPetIds:legacyPetOwnership?undefined:ownedPetIds,
    ownedBoostIds:legacyPetOwnership?undefined:Array.isArray(input.character.ownedBoostIds)?[...new Set(input.character.ownedBoostIds.filter((id:unknown)=>typeof id==='string'))]:[],
    gearEnhancements,
    currentHp:Math.max(1,Number(input.character.currentHp ?? input.character.hp ?? classDef?.hp ?? 100)),
    starterFoodTutorial:input.character.starterFoodTutorial===true||undefined,
    equippedFoodId:input.character.equippedFoodId,
    foodQueueIds:storedFoodQueueIds(input.character),
    equippedHealingPotionId:potionDef(input.character.equippedHealingPotionId)?.effect.kind==='healing'?input.character.equippedHealingPotionId:undefined
    ,profileTitle:typeof input.character.profileTitle==='string'&&input.character.profileTitle.trim()?input.character.profileTitle.trim():'New Adventurer'
    ,profileBackgroundId:typeof input.character.profileBackgroundId==='string'&&input.character.profileBackgroundId.trim()?input.character.profileBackgroundId:'asterfall-night'
    ,profileBorderId:typeof input.character.profileBorderId==='string'&&input.character.profileBorderId.trim()?input.character.profileBorderId:undefined
    ,selectedCosmeticPetId:normalizeSelectedPetId(input.character.selectedCosmeticPetId,legacyCosmeticPets)
    ,profileIconId:typeof input.character.profileIconId==='string'?input.character.profileIconId:'class:'+input.character.classId
    ,savedLoadouts:normalizeCharacterLoadouts(input.character.savedLoadouts,input.character.classId)
    ,progressionGoals:normalizeProgressionGoals(input.character.progressionGoals,String(input.character.id))
    ,idleRulesV40:normalizeIdleRuleSets(input.character.idleRulesV40,String(input.character.id))
    ,activeIdleRuleIdV40:validateActiveIdleRuleId(normalizeIdleRuleSets(input.character.idleRulesV40,String(input.character.id)),input.character.activeIdleRuleIdV40)
    ,activityQueue
    ,activityQueuePausedReason:activityQueue.length&&typeof input.character.activityQueuePausedReason==='string'?input.character.activityQueuePausedReason.slice(0,180):undefined
    ,activityQueueCombatRecovery:normalizeQueueCombatRecovery(input.character.activityQueueCombatRecovery)
    ,activityLoadoutBindings:normalizeActivityLoadoutBindings(input.character.activityLoadoutBindings)
    ,activityLoadoutAutoSwitch:input.character.activityLoadoutAutoSwitch===true?true:undefined
    ,dailySupplyBoostBank:normalizeDailySupplyBank(input.character.dailySupplyBoostBank)
    ,activeDailySupplyBoost:normalizeActiveDailySupplyBoost(input.character.activeDailySupplyBoost)
    ,activeMealBuff:normalizeMealBuff(input.character.activeMealBuff)
    ,activeDungeonCandy:normalizeActiveDungeonCandy(input.character.activeDungeonCandy)
    ,activeDailySupplyBoosts:activeDailySupplyBoosts(input.character)
    ,activeEventCandy:(input.character.activeEventCandy&&typeof input.character.activeEventCandy==='object'&&typeof input.character.activeEventCandy.eventId==='string'&&typeof input.character.activeEventCandy.itemId==='string'&&Number.isFinite(Number(input.character.activeEventCandy.remainingSeconds))&&Number(input.character.activeEventCandy.remainingSeconds)>0?{eventId:input.character.activeEventCandy.eventId,itemId:input.character.activeEventCandy.itemId,remainingSeconds:Math.min(FROSTFALL_CHRISTMAS_CANDY_MAX_SECONDS,Math.max(1,Math.floor(Number(input.character.activeEventCandy.remainingSeconds)))),lastUpdatedAtMs:Math.max(0,Math.floor(Number(input.character.activeEventCandy.lastUpdatedAtMs??0)))}:undefined)
    ,activeEventCandies:input.character.activeEventCandies
  };})():null;
  const seasonIds=['spring','summer','autumn','winter'],weatherIds=['clear','rain','mist','storm','bloomwind','heatwave','harvest_wind','snow','frost'];
  const rawEnvironment=input.activity?.environment;
  if(input.activity?.brew!==undefined && input.activity?.kind!=='alchemy')throw new Error('Invalid orphaned alchemy reservation.');
  if(input.activity?.processing!==undefined && input.activity?.kind!=='processing')throw new Error('Invalid orphaned processing reservation.');
  if(input.activity && input.activity.progressFraction!==undefined && (!Number.isFinite(input.activity.progressFraction)||input.activity.progressFraction<0||input.activity.progressFraction>=1))throw new Error('Invalid activity progress.');
  if(input.activity && (!Number.isSafeInteger(input.activity.lastClaimAtMs)||input.activity.lastClaimAtMs<input.activity.startedAtMs))throw new Error('Invalid activity timeline.');
  const environment=rawEnvironment&&seasonIds.includes(rawEnvironment.seasonId)&&weatherIds.includes(rawEnvironment.weatherId)&&typeof rawEnvironment.zoneId==='string'&&Number.isFinite(rawEnvironment.capturedAtMs)?{seasonId:rawEnvironment.seasonId,weatherId:rawEnvironment.weatherId,zoneId:rawEnvironment.zoneId,capturedAtMs:rawEnvironment.capturedAtMs}:undefined;
  const activityHerbalismMethod=input.activity?.kind==='herbalism'&&['balanced','quick','careful','bountiful'].includes(input.activity.herbalismMethodId)?input.activity.herbalismMethodId:input.activity?.kind==='herbalism'?'balanced':undefined;
  const activity=input.activity?{...input.activity,skillAffinity:normalizeSkillAffinitySnapshot(input.activity.skillAffinity),environment,herbalismMethodId:activityHerbalismMethod,brew:input.activity.kind==='alchemy'?normalizeAlchemyBatch(input.activity.brew,input.activity.targetId):undefined,processing:input.activity.kind==='processing'?normalizeProcessingBatch(input.activity.processing,input.activity.targetId):undefined}:null;
  if(activity){
    activity.herbalismPaceVersion=activity.kind==='herbalism'&&activity.herbalismPaceVersion===2?2:undefined;
    if(activity.kind==='combat'&&activity.gemRewardVersion!==undefined&&activity.gemRewardVersion!==1&&activity.gemRewardVersion!==2)throw Error('Invalid gem reward version.');
    if(activity.kind!=='combat')activity.gemRewardVersion=undefined;
    if(activity.kind==='combat'&&activity.characterCombatXpPaceVersion!==undefined&&activity.characterCombatXpPaceVersion!==2)throw Error('Invalid character combat XP pace version.');
    if(activity.kind!=='combat')activity.characterCombatXpPaceVersion=undefined;
    if(activity.wardlingHuntV1!==undefined){const ward=activity.kind==='combat'?normalizeWardlightHuntV1(activity.wardlingHuntV1,activity.lastClaimAtMs):undefined;if(ward)activity.wardlingHuntV1=ward;else delete activity.wardlingHuntV1;}
    activity.nativeSoloSupportCheckpointV2=activity.kind==='combat'?normalizeNativeSoloSupportCheckpointV2(activity.nativeSoloSupportCheckpointV2,activity.lastClaimAtMs):undefined;
    activity.nativeSustenanceCheckpointV2=activity.kind==='combat'?normalizeNativeSustenanceCheckpointV2(activity.nativeSustenanceCheckpointV2,activity.lastClaimAtMs):undefined;
    activity.nativeSoloDefenseCheckpointV2=activity.kind==='combat'?normalizeNativeSoloDefenseCheckpointV2(activity.nativeSoloDefenseCheckpointV2,activity.lastClaimAtMs):undefined;
    activity.explorationGatheringLevel=gatheringActivityKind(activity.kind)?normalizeExplorationGatheringLevel(activity.explorationGatheringLevel):undefined;
    // A reserved early-pacing scale may only shorten an action, and only for the
    // activity kinds that reserve one. Anything else falls back to the live curve.
    const earlyPace=activity.earlyPaceTimeScale;
    activity.earlyPaceTimeScale=(gatheringActivityKind(activity.kind)||activity.kind==='exploration')&&typeof earlyPace==='number'&&Number.isFinite(earlyPace)&&earlyPace>=EARLY_ACTION_MIN_TIME_SCALE-1e-9&&earlyPace<=1?earlyPace:undefined;
    activity.queueManaged=activity.queueManaged===true;
    activity.queueGoal=activity.queueManaged?normalizeActivityQueueGoal(activity.queueGoal):undefined;
    const goalStart=activity.queueGoalStartedAtMs,goalKills=activity.queueGoalKillsAtStart;
    activity.queueGoalStartedAtMs=activity.kind==='combat'&&goalStart!==undefined&&Number.isSafeInteger(goalStart)&&goalStart>=activity.startedAtMs&&goalStart<=activity.lastClaimAtMs?goalStart:undefined;
    activity.queueGoalKillsAtStart=activity.kind==='combat'&&goalKills!==undefined&&Number.isSafeInteger(goalKills)&&goalKills>=0&&goalKills<=(activity.sessionKills??0)?goalKills:undefined;
    activity.queueGoalCompletedAtMs=activity.queueManaged&&Number.isSafeInteger(activity.queueGoalCompletedAtMs)&&activity.queueGoalCompletedAtMs<=activity.lastClaimAtMs?activity.queueGoalCompletedAtMs:undefined;
  }
  const rebasedCharacter=character?rebaseCombatCharacter(character):null;
  const savedRegionId=typeof input.currentRegionId==='string'?input.currentRegionId:environment?.zoneId;
  const savedZone=WORLD_ZONES.find(zone=>zone.id===savedRegionId);
  const combatLevel=rebasedCharacter?.level??1;
  // A historical Ashlands visit after completing Frostmarch scouting proves prior
  // access even when old combat levels were rebased below Frostmarch's new Level 51 gate.
  // Do not promote an arbitrary/unproven unreleased-region save.
  const legacyRegionId=savedRegionId==='SUNSCAR'?'SAFFRON_GATE':savedRegionId==='FROSTMARCH'?'THAWGATE':undefined;
  const resolvedZone=legacyRegionId?WORLD_ZONES.find(zone=>zone.id===legacyRegionId):savedZone;
  const legacyAshlandsReturn=resolvedZone?.id==='ASHLANDS'&&Array.isArray(input.exploredRouteIds)&&input.exploredRouteIds.includes('SCOUT_FROSTMARCH');
  const currentRegionId=legacyAshlandsReturn?'THAWGATE':resolvedZone&&!worldZoneInDevelopment(resolvedZone)&&combatLevel>=resolvedZone.minLevel
    ?resolvedZone.id
    :resolvedZone&&worldZoneInDevelopment(resolvedZone)
      ?[...WORLD_ZONES].reverse().find(zone=>!worldZoneInDevelopment(zone)&&zone.minLevel<resolvedZone.minLevel&&combatLevel>=zone.minLevel)?.id??'GREENFIELDS'
      :'GREENFIELDS';
  const rawLiveEvent=input.account?.liveEvent;
  const skillIds=['mining','woodcutting','fishing','smithing','cooking','herbalism','alchemy','exploration','tailoring','enchanting','faith','forge'];
  const skills=skillIds.map(skillId=>{const raw=(input.skills??[]).find((entry:any)=>entry?.skillId===skillId);const xp=Number.isFinite(Number(raw?.xp))?Math.max(0,Math.floor(Number(raw.xp))):0;return {skillId,xp,level:Math.max(1,Math.min(100,Number.isFinite(Number(raw?.level))?Math.floor(Number(raw.level)):1))};});
  const liveEvent=rawLiveEvent&&typeof rawLiveEvent.eventId==='string'&&typeof rawLiveEvent.enabled==='boolean'&&Number.isFinite(rawLiveEvent.startsAtMs)&&Number.isFinite(rawLiveEvent.endsAtMs)&&rawLiveEvent.endsAtMs>rawLiveEvent.startsAtMs?{eventId:rawLiveEvent.eventId,enabled:rawLiveEvent.enabled,startsAtMs:Number(rawLiveEvent.startsAtMs),endsAtMs:Number(rawLiveEvent.endsAtMs),...(Number.isFinite(rawLiveEvent.graceEndsAtMs)&&Number(rawLiveEvent.graceEndsAtMs)>=Number(rawLiveEvent.endsAtMs)?{graceEndsAtMs:Number(rawLiveEvent.graceEndsAtMs)}:{}),...(Number.isFinite(rawLiveEvent.priority)?{priority:Math.floor(Number(rawLiveEvent.priority))}:{}),...(Array.isArray(rawLiveEvent.modules)?{modules:[...new Set(rawLiveEvent.modules.filter((value:unknown)=>typeof value==='string'))].slice(0,12) as string[]}:{})}:undefined;
  const stringList=(value:unknown,limit=160)=>Array.isArray(value)?[...new Set(value.filter((id:unknown)=>typeof id==='string'))].slice(-limit):[];
  const legacySeenItemIds=Array.isArray(input.settings?.seenItemIds)
    ? stringList(input.settings.seenItemIds,1000)
    : [...new Set([
        ...(Array.isArray(input.inventory?.stacks)?input.inventory.stacks:[]),
        ...(Array.isArray(input.bank?.stacks)?input.bank.stacks:[]),
        ...(Array.isArray(input.otherCharacters)?input.otherCharacters.flatMap((entry:any)=>Array.isArray(entry?.inventory?.stacks)?entry.inventory.stacks:[]):[]),
      ].filter((entry:any)=>entry&&typeof entry.itemId==='string'&&Number(entry.quantity)>0).map((entry:any)=>entry.itemId))].slice(-1000);
  const numberRecord=(value:unknown,limit=240)=>Object.fromEntries(Object.entries(value&&typeof value==='object'?value:{}).filter(([id,amount])=>typeof id==='string'&&Number.isFinite(Number(amount))).slice(-limit).map(([id,amount])=>[id,Math.max(0,Math.floor(Number(amount)))]));
  const stringRecord=(value:unknown,limit=24)=>Object.fromEntries(Object.entries(value&&typeof value==='object'?value:{}).filter(([id,entry])=>typeof id==='string'&&typeof entry==='string').slice(-limit));
  const booleanRecord=(value:unknown,limit=48)=>Object.fromEntries(Object.entries(value&&typeof value==='object'?value:{}).filter(([id,entry])=>typeof id==='string'&&entry===true).slice(-limit).map(([id])=>[id,true]));
  const regionalProgressById=Object.fromEntries(Object.entries(input.regionalProgressById&&typeof input.regionalProgressById==='object'?input.regionalProgressById:{}).filter(([id,entry])=>typeof id==='string'&&entry&&typeof entry==='object').slice(-16).map(([id,entry])=>[id,Object.fromEntries(Object.entries(entry as Record<string,unknown>).filter(([key,value])=>['storyCompleted','sideQuestsCompleted','echoesCompleted','dungeonsCompleted','collectionEntries','bossMasteryTier'].includes(key)&&Number.isFinite(Number(value))).map(([key,value])=>[key,Math.max(0,Math.floor(Number(value)))]))]));
  const eventProgressById=numberRecord(input.account?.eventProgressById,12);
  const eventCurrencyBalanceById=numberRecord(input.account?.eventCurrencyBalanceById??eventProgressById,12);
  const eventActivityById=Object.fromEntries(Object.entries(input.account?.eventActivityById??{}).filter(([,entry])=>entry&&typeof entry==='object').slice(-12).map(([id,entry])=>[id,numberRecord(entry,4)]));
  const eventPeriodActivityById=Object.fromEntries(Object.entries(input.account?.eventPeriodActivityById??{}).filter(([,entry])=>entry&&typeof entry==='object').slice(-90).map(([id,entry])=>[id,numberRecord(entry,4)]));
  const professionMasteryByAction=Object.fromEntries(Object.entries(input.account?.professionMasteryByAction&&typeof input.account.professionMasteryByAction==='object'?input.account.professionMasteryByAction:{}).filter(([id,row])=>typeof id==='string'&&row&&typeof row==='object'&&Number.isFinite(Number((row as any).points))).map(([id,row]:[string,any])=>[id,{actionId:id,points:Math.max(0,Math.floor(Number(row.points))),updatedAtMs:Math.max(0,Math.floor(Number(row.updatedAtMs)||0))}]));
  const weeklyOrders=input.account?.weeklyOrders?.schemaVersion===41&&Array.isArray(input.account.weeklyOrders.orders)?input.account.weeklyOrders:undefined;
  const weeklyOrderPendingRewards=Array.isArray(input.account?.weeklyOrderPendingRewards)?input.account.weeklyOrderPendingRewards.filter((row:any)=>row&&typeof row.claimKey==='string'&&typeof row.rewardRef==='string'&&typeof row.label==='string'&&typeof row.weekKey==='string').slice(-100):[];
  const crossSkillState=input.account?.crossSkillState?.schemaVersion===45?input.account.crossSkillState:undefined;
  const collectionSetState=input.account?.collectionSetState?.schemaVersion===45?input.account.collectionSetState:undefined;
  const rareDiscoveryState=input.account?.rareDiscoveryState?.schemaVersion===46?input.account.rareDiscoveryState:undefined;
  const journalState=input.account?.journalState?.schemaVersion===42?input.account.journalState:undefined;
  const longTermMetrics=numberRecord(input.account?.longTermMetrics,120);
  const dailySupplies=normalizeDailySuppliesTrack(input.account?.dailySupplies);
  const displacedLegacyGems=[
    ...displacedLegacyGemIds(input.character?.gearEnhancements),
    ...(Array.isArray(input.otherCharacters)?input.otherCharacters.flatMap((entry:any)=>displacedLegacyGemIds(entry?.character?.gearEnhancements)):[]),
  ];
  // Retire passive-recovery sockets while retaining their sale value. The
  // normalized save clears the old references, so subsequent loads cannot refund twice.
  const craftedGearInstances=normalizeCraftedGearInstances(input.account?.craftedGearInstances);
  let retiredRecoveryCount=retiredRecoveryCharacterSockets(input.character?.gearEnhancements)
    +(Array.isArray(input.otherCharacters)?input.otherCharacters.reduce((sum:number,entry:any)=>sum+retiredRecoveryCharacterSockets(entry?.character?.gearEnhancements),0):0);
  const retiredRecoveryCrafted=craftedGearInstances.map(copy=>{
    const enhancement=copy.enhancement;
    retiredRecoveryCount+=retiredRecoverySocketCount(enhancement);
    if(enhancement.effectGemId!==RETIRED_PASSIVE_RECOVERY_GEM_ID&&!enhancement.gemIds.includes(RETIRED_PASSIVE_RECOVERY_GEM_ID))return copy;
    return {...copy,enhancement:{...enhancement,...normalizeEnhancementGemSlots(enhancement)}};
  });
  const retiredRecoveryRefunds=Array.from({length:retiredRecoveryCount},()=>RETIRED_PASSIVE_RECOVERY_GEM_ID);
  const normalized={
    ...input,
    version:6,
    character:rebasedCharacter,
    activity,
    skills,
    currentRegionId,
    regionalProgressById,
    inventory:{stacks:Array.isArray(input.inventory?.stacks)?input.inventory.stacks:[],capacity:Number(input.inventory?.capacity ?? 30)},
    bank:{stacks:addRefundsToStacks(input.bank?.stacks,[...displacedLegacyGems,...retiredRecoveryRefunds]),capacity:Number(input.bank?.capacity ?? 120),...(typeof bankGold==='number'?{gold:bankGold}:{})},
    overflow:{stacks:Array.isArray(input.overflow?.stacks)?input.overflow.stacks:[],expiresAtMs:input.overflow?.expiresAtMs ?? null},
    quests,
    unlockedMonsterIds:Array.isArray(input.unlockedMonsterIds)?input.unlockedMonsterIds:['MOSS_RAT'],
    exploredRouteIds:Array.isArray(input.exploredRouteIds)?[...new Set(input.exploredRouteIds.filter((id:unknown)=>typeof id==='string'))].slice(-32) as string[]:[],
    defeatedBossIds:Array.isArray(input.defeatedBossIds)?input.defeatedBossIds:[],
    account:{activeEventCandies:input.account?.activeEventCandies,eventCandyChargesById:numberRecord(input.account?.eventCandyChargesById),winterHearthCraftedBatchesByWeek:normalizeWinterHearthCraftLedger(input.account?.winterHearthCraftedBatchesByWeek),profileIconId:typeof input.account?.profileIconId==='string'&&input.account.profileIconId.length<=80?input.account.profileIconId:undefined,gemPouch:normalizeGemPouch(input.account?.gemPouch),gemPouchMigrationDone:input.account?.gemPouchMigrationDone===true&&displacedLegacyGems.length===0,createdCharacterCount:Math.max(1,Number(input.account?.createdCharacterCount??1)),entitlements:booleanRecord(input.account?.entitlements),equipmentCraftingQueue:normalizeEquipmentCraftingQueue(input.account?.equipmentCraftingQueue),craftedGearInstances:[...retiredRecoveryCrafted,...unknownItemCopyRecords(input.account?.craftedGearInstances)],craftedGatheringToolInstances:[...normalizeCraftedGatheringToolInstances(input.account?.craftedGatheringToolInstances),...unknownItemCopyRecords<CraftedGatheringTool>(input.account?.craftedGatheringToolInstances)],craftedGearAutoSellMode:input.account?.craftedGearAutoSellMode==='keep_best_seven'?'keep_best_seven':'off',forgeMastery1050Earned:input.account?.forgeMastery1050Earned===true||Number(input.account?.unlockedCharacterSlots??0)>=4,earnedAfkRegionIds:stringList(input.account?.earnedAfkRegionIds,3).filter((id):id is 'SUNSCAR'|'FROSTMARCH'|'ASHLANDS'=>id==='SUNSCAR'||id==='FROSTMARCH'||id==='ASHLANDS'),premiumCurrencyBalance:Math.max(0,Math.floor(Number(input.account?.premiumCurrencyBalance??0))),guildMember:!!input.account?.guildMember,patronTier:['bloom','crown'].includes(input.account?.patronTier)?input.account.patronTier:'none',guildBackgroundId:normalizeGuildBackgroundId(input.account?.guildBackgroundId),guildBannerId:normalizeGuildBannerId(input.account?.guildBannerId),guildProfileFrameId:normalizeGuildFrameId(input.account?.guildProfileFrameId),guildNameplateId:normalizeGuildNameplateId(input.account?.guildNameplateId),guildMotto:normalizeGuildMotto(input.account?.guildMotto),professionMasteryByAction,weeklyOrders,weeklyOrderPendingRewards,crossSkillState,collectionSetState,rareDiscoveryState,journalState,longTermMetrics,dailySupplies,unlockedKnowledgeIds:stringList(input.account?.unlockedKnowledgeIds,160),unlockedCollectionRewardIds:stringList(input.account?.unlockedCollectionRewardIds,160),guildContribution:Math.max(0,Number(input.account?.guildContribution??0)),guildProjectProgress:Math.max(0,Number(input.account?.guildProjectProgress??0)),guildBossHp:Math.max(0,Number(input.account?.guildBossHp??100000)),guildProjectClaimed:!!input.account?.guildProjectClaimed,guildJoinPolicy:['open','apply','invite'].includes(input.account?.guildJoinPolicy)?input.account.guildJoinPolicy:'open',guildMinimumLevel:Math.max(1,Number(input.account?.guildMinimumLevel??7)),guildApplicationStatus:['pending','accepted','declined'].includes(input.account?.guildApplicationStatus)?input.account.guildApplicationStatus:'none',seasonalContractClaimIds:stringList(input.account?.seasonalContractClaimIds,120),seasonalContractRewardChoices:stringRecord(input.account?.seasonalContractRewardChoices,120),personalSeasonalClaimLedger:input.account?.personalSeasonalClaimLedger?normalizePersonalSeasonalClaimLedger(input.account.personalSeasonalClaimLedger):undefined,legacySeasonalGrantSnapshot:normalizeLegacySeasonalGrantSnapshot(input.account?.legacySeasonalGrantSnapshot),liveEvent,eventProgressById,eventCurrencyBalanceById,eventPrestigeBalanceById:numberRecord(input.account?.eventPrestigeBalanceById,12),eventRepeatCacheClaimsById:numberRecord(input.account?.eventRepeatCacheClaimsById,12),eventActivityById,eventPeriodActivityById,eventAcceptedContractIds:stringList(input.account?.eventAcceptedContractIds,240),eventContractBaselines:numberRecord(input.account?.eventContractBaselines,240),eventObjectiveClaimIds:stringList(input.account?.eventObjectiveClaimIds,240),eventWeeklyClaimIds:stringList(input.account?.eventWeeklyClaimIds,160),eventDailyGiftClaimIds:stringList(input.account?.eventDailyGiftClaimIds,180),eventCommunityClaimIds:stringList(input.account?.eventCommunityClaimIds,80),eventDiscoveryCounts:numberRecord(input.account?.eventDiscoveryCounts,120),eventDiscoveryClaimIds:stringList(input.account?.eventDiscoveryClaimIds,120),eventShopPurchaseCounts:numberRecord(input.account?.eventShopPurchaseCounts),eventChoiceById:stringRecord(input.account?.eventChoiceById),eventContributionById:numberRecord(input.account?.eventContributionById,12),eventRewardClaimIds:stringList(input.account?.eventRewardClaimIds),remembranceRedemptionsByYear:normalizeRemembranceRedemptions(input.account?.remembranceRedemptionsByYear),unlockedProfileIconIds:legacyPetOwnership?[]:stringList(input.account?.unlockedProfileIconIds),unlockedCosmeticPetIds:legacyCosmeticPets,ownedBoostIds:legacyOwnedBoostIds,unlockedProfileBackgroundIds:stringList(input.account?.unlockedProfileBackgroundIds),unlockedProfileBorderIds:stringList(input.account?.unlockedProfileBorderIds),unlockedEmoteIds:stringList(input.account?.unlockedEmoteIds),unlockedTitleIds:stringList(input.account?.unlockedTitleIds),unlockedNameStyleIds:stringList(input.account?.unlockedNameStyleIds)},
    settings:{
      language:isSupportedLanguage(input.settings?.language)?input.settings.language:'en',
      uiTheme:input.settings?.uiTheme==='ivory'?'ivory':input.settings?.uiTheme==='ember'?'ember':input.settings?.uiTheme==='onyx'?'onyx':'obsidian',
      numberMode:input.settings?.numberMode||'abbreviated',
      reduceMotion:!!input.settings?.reduceMotion,
      textScale:input.settings?.textScale||1,
      autoEatThresholdPct:Number(input.settings?.autoEatThresholdPct ?? 40),
      stopCombatWhenOutOfFood:input.settings?.stopCombatWhenOutOfFood!==false,
      autoTravelQueuedActivities:input.settings?.autoTravelQueuedActivities===true,
      autoJoinWorldChat:input.settings?.autoJoinWorldChat!==false,
      defaultWorldChat:isWorldChatPreference(Number(input.settings?.defaultWorldChat))?Number(input.settings.defaultWorldChat):1,
      chatDockLines:([1,2,3] as number[]).includes(Number(input.settings?.chatDockLines))?Number(input.settings.chatDockLines):1,
      chatEmoteTrayIds:normalizeChatEmoteTrayIds(input.settings?.chatEmoteTrayIds),
      quickNavDestinations:normalizeQuickNavDestinations(input.settings?.quickNavDestinations),
      favoriteItemIds:stringList(input.settings?.favoriteItemIds,100),
       lockedItemIds:stringList(input.settings?.lockedItemIds,100),
      seenItemIds:legacySeenItemIds,
    }
  } as GameState;
  normalized.account={...normalized.account,...migrateLegacyCombatCompanionAccount(input),...normalizeCompanionRuntimeSave(input.account)} as GameState['account'];
  normalized.account.collectionPreferences=normalizeCollectionPreferences(input.account?.collectionPreferences);
  normalized.account.unlockedGuildCosmeticIds=Array.isArray(input.account?.unlockedGuildCosmeticIds)
    ? [...new Set(input.account.unlockedGuildCosmeticIds.filter((id:unknown)=>typeof id==='string'))].slice(-32) as string[]
    : [];
  normalized.account.guideState=normalizeOnboardingGuideState(input.account?.guideState);
  normalized.account.seasonalContractProgress=normalizeSeasonalProgress(input.account?.seasonalContractProgress);
  const explorationProgress=normalizeAccountExplorationProgress(input.account?.explorationProgress);
  const enchantingProgress=normalizeAccountEnchantingProgress(input.account?.enchantingProgress);
  if(enchantingProgress&&input.account?.longTermAccountScopeId===enchantingProgress.accountId){
   normalized.account.enchantingProgress=enchantingProgress;
   normalized.account.longTermAccountScopeId=enchantingProgress.accountId;
  }
  if(explorationProgress&&input.account?.longTermAccountScopeId===explorationProgress.accountId){
   normalized.account.explorationProgress=explorationProgress;
   normalized.account.longTermAccountScopeId=explorationProgress.accountId;
  }
  const rawFp=input.account?.faithProgress;
  const rawGbl=rawFp?.guaranteedBlessingLevel;
  const safeGbl=typeof rawGbl==='number'&&Number.isSafeInteger(rawGbl)&&rawGbl>=1&&rawGbl<=100?rawGbl:undefined;
  normalized.account.faithProgress=rawFp&&rawFp.version===1&&typeof rawFp.earnedXp==='number'&&Number.isFinite(rawFp.earnedXp)&&rawFp.earnedXp>=0?{version:1 as const,earnedXp:Math.floor(rawFp.earnedXp),guaranteedBlessingLevel:safeGbl} as AccountFaithProgressV1:undefined;
  normalized.account.monthlyQuestMilestones=normalizeMonthlyQuestMilestones(input.account?.monthlyQuestMilestones);
  // Monster and family mastery are account-wide. Migrate legacy character-scoped
  // data by merging the highest kill count from any character with the existing
  // account totals, so no progress is lost on upgrade.
  {
   const allCharacters=[input.character,...(Array.isArray(input.otherCharacters)?input.otherCharacters.map((e:any)=>e?.character):[])].filter(Boolean);
   const mergedMonster:Record<string,number>={...normalizeMonsterMastery(input.account?.monsterMasteryPoints)};
   for(const ch of allCharacters)for(const [id,n] of Object.entries(normalizeMonsterMastery(ch.monsterMasteryPoints)))mergedMonster[id]=Math.max(mergedMonster[id]??0,n);
   normalized.account.monsterMasteryPoints=mergedMonster;
   const mergedFamily:Record<string,number>={};
   const accountFamily=input.account?.familyMasteryPoints;
   if(accountFamily&&typeof accountFamily==='object'&&!Array.isArray(accountFamily)){
    Object.assign(mergedFamily,normalizeEnemyFamilyMastery(accountFamily));
   }else{
    const accountBackfill=backfillEnemyFamilyMastery(mergedMonster);
    for(const [id,n] of Object.entries(accountBackfill))mergedFamily[id]=Math.max(mergedFamily[id]??0,n);
   }
   for(const ch of allCharacters){
    const charFamily=ch.familyMasteryPoints===undefined?backfillEnemyFamilyMastery(ch.monsterMasteryPoints):normalizeEnemyFamilyMastery(ch.familyMasteryPoints);
    for(const [id,n] of Object.entries(charFamily))mergedFamily[id]=Math.max(mergedFamily[id]??0,n);
   }
   normalized.account.familyMasteryPoints=mergedFamily;
   normalized.account.masteryMaterialRemainders=Object.fromEntries(Object.entries(input.account?.masteryMaterialRemainders??input.character?.masteryMaterialRemainders??{}).filter(([id,v])=>ITEMS.some(i=>i.id===id&&i.type==='material')&&typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<1)) as Record<string,number>;
  }
  normalized.account.arenaSquadCharacterIds=Array.isArray(input.account?.arenaSquadCharacterIds)
    ? [...new Set(input.account.arenaSquadCharacterIds.filter((id:unknown)=>typeof id==='string'))].slice(0,3) as string[]
    : undefined;
  if(input.otherCharacters!==undefined&&!Array.isArray(input.otherCharacters))throw new Error('Invalid account roster.');
  if(Array.isArray(input.otherCharacters)&&input.otherCharacters.length>4)throw new Error('Account roster exceeds the five-character limit.');
  const rosterIds=new Set<string>();
  const roster=Array.isArray(input.otherCharacters)?input.otherCharacters.filter((entry:any)=>entry?.character?.id).map((entry:any)=>{const id=String(entry.character.id);if(rosterIds.has(id))throw new Error('Duplicate account character.');rosterIds.add(id);const candy=entry.character.activeEventCandy;return {...entry,skills:Array.isArray(entry.skills)?(entry.skills.some((row:any)=>row?.skillId==='forge')?entry.skills:[...entry.skills,{skillId:'forge',xp:0,level:1}]):[{skillId:'forge',xp:0,level:1}],character:{...entry.character,
 classSkills:normalizeClassSkills(entry.character.classId,entry.character.classSkills),classPassiveLegacyV3:classPassiveLegacyV3(entry.character),trainingFocus:'balanced',
 faith:normalizeFaith({...entry.character.faith,xp:Math.max(entry.character.faith?.xp??0,Array.isArray(entry.skills)?entry.skills.find((skill:any)=>skill.skillId==='faith')?.xp??0:0)}),
 gearEnhancements:normalizeGearEnhancements(entry.character.gearEnhancements),foodQueueIds:storedFoodQueueIds(entry.character),dailySupplyBoostBank:normalizeDailySupplyBank(entry.character.dailySupplyBoostBank),activeDailySupplyBoost:normalizeActiveDailySupplyBoost(entry.character.activeDailySupplyBoost),activeDailySupplyBoosts:activeDailySupplyBoosts(entry.character),activeEventCandy:candy&&typeof candy.eventId==='string'&&typeof candy.itemId==='string'&&Number.isFinite(Number(candy.remainingSeconds))&&Number(candy.remainingSeconds)>0?{eventId:candy.eventId,itemId:candy.itemId,remainingSeconds:Math.min(frostfallChristmasTimer(candy.eventId,candy.itemId,'skill',Number(candy.lastUpdatedAtMs))?FROSTFALL_CHRISTMAS_CANDY_MAX_SECONDS:36000,Math.max(1,Math.floor(Number(candy.remainingSeconds)))),lastUpdatedAtMs:Math.max(0,Math.floor(Number(candy.lastUpdatedAtMs??0)))}:undefined,activeEventCandies:entry.character.activeEventCandies}};}):[];
  if(character?.id&&rosterIds.has(character.id))throw new Error('Duplicate active account character.');
  normalized.otherCharacters=roster as GameState['otherCharacters'];
  normalized.account.unlockedCharacterSlots=Math.max(1,Math.min(5,Number(input.account?.unlockedCharacterSlots??1)));
  const candyState=migrateAccountEventCandies({...normalized,character:normalized.character?{...normalized.character,activeEventCandy:input.character?.activeEventCandy,activeEventCandies:input.character?.activeEventCandies}:null,otherCharacters:(normalized.otherCharacters??[]).map(row=>{const original=input.otherCharacters?.find((entry:any)=>entry.character?.id===row.character.id)?.character;return {...row,character:{...row.character,activeEventCandy:original?.activeEventCandy,activeEventCandies:original?.activeEventCandies}};})});
  return ensurePersonalSeasonalState(rebaseCombatGameState(normalizeProfileIcon(withoutDeletedProfileCosmetics(reconcileAccountCollections(reconcileCombatCompanionUnlocks(migrateGemPouch(migrateLegacyDailySupplies(candyState,input.account?.dailySupplies?.schemaVersion!==2)),normalized.createdAtMs))))));
}
