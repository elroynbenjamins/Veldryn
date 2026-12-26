import {COMBAT_COMPANIONS,COMPANION_ASCENSION_BASE_COST,COMPANION_BOND_CONFIG,COMPANION_LEVEL_CURVE,COMPANION_RARITY_CONFIG,COMPANION_SANCTUARY_BOND_BONUS,COMPANION_SANCTUARY_CONFIG,COMPANION_SANCTUARY_TRAINING_XP_PER_DAY,COMPANION_SANCTUARY_WEEKLY_ESSENCE,COMPANION_STAGE_CAPS,SILVERBROOK_STARTER_FISHING_NODES,combatCompanionDef} from '../content/combat-companions';
import {WARDLING_ID_V1,WARDLIGHT_TEMPO_V1,wardlightShieldFractionV1} from '../../../../backend/src/shared/wardling-kit-v1';
import {PARTY_SIGIL_SHOP_ORIGIN_ID} from '../content/party-event-companions-v1';
import {companionMasteryBonuses} from './companion-mastery';
import {normalizeMonsterMastery,monsterMasteryRankFromKills} from './monster-mastery';
import {companionHousingEarnedTier,companionHousingLevelEssenceCost,companionHousingStatMultiplier,companionHousingTier,companionHousingTrainingXpMultiplier,normalizeCompanionHousingTiers} from './companion-housing';
import type {CombatCompanionRole,CompanionAscensionCost,CompanionBondSource,CompanionCombatContribution,CompanionDefinition,CompanionEffectKind,CompanionLevelCost,CompanionSanctuaryState,CompanionSanctuaryUpgrade,OwnedCompanionProgress,VeldrynClassId} from './combat-companion-types';

interface HostItemStack{itemId:string;quantity:number;}
interface HostCharacter{id:string;classId:VeldrynClassId;gold:number;equippedCombatCompanionId?:string;classSkills?:unknown;}
interface HostCharacterProgress{character:HostCharacter;skills?:Array<{skillId:string;level:number;xp?:number}>;quests?:Array<{questId:string;status:string;progress?:number}>;}
interface HostAccount{
  companionBossClears?:Record<string,number>;
  companionSpecialClears?:string[];
  companionMaterials?:Record<string,number>;
  companionTrialProgress?:{season:{activeRun?:{teamCompanionIds:string[]}}};
  unlockedCombatCompanionIds?:string[];
  combatCompanionProgress?:Record<string,OwnedCompanionProgress>;
  companionUnlockProgress?:Record<string,number>;
  starterCombatCompanionId?:string;
  starterFollowupCombatCompanionId?:string;
  starterThirdCombatCompanionId?:string;
  companionEssence?:number;
  companionMasteryXp?:number;
  bondstones?:number;
  companionSanctuary?:CompanionSanctuaryState;
  companionHousingTiers?:Record<string,number>;
  companionHousingMigratedV1?:boolean;
  companionAssignments?:Array<{companionIds:string[];status:string}>;
  companionTrialProjection?:{activeRunId?:string;teamCompanionIds?:string[]};
  companionProvingGroundProjection?:unknown;companionCodexProjection?:unknown;companionPhase2Profile?:any;companionOverflow?:any;
  monsterMasteryPoints?:Record<string,number>;
}
export interface CombatCompanionStateHost{
  activity?:{kind:string;wardlingHuntV1?:unknown}|null;
  character:HostCharacter|null;
  otherCharacters?:HostCharacterProgress[];
  inventory:{stacks:HostItemStack[]};
  bank:{stacks:HostItemStack[]};
  account:HostAccount;
  quests?:Array<{questId:string;status:string;progress?:number}>;
  defeatedBossIds?:string[];
  skills?:Array<{skillId:string;level:number;xp?:number}>;
}

export const CLASS_COMPANION_ROLE:Record<VeldrynClassId,CombatCompanionRole>={
  IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',
  DAWNKEEPER:'support',STONECALLER:'support',
  WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',
};
/** Character-led combat allows every owned companion role.
 * Trials and Sanctuary Expeditions retain independent team and availability rules. */
export type CharacterCompanionCombatMode='normal_combat'|'dungeon'|'guild_boss'|'event_boss'|'world_boss'|'arena'|'future_character_combat';
export const CHARACTER_COMPANION_COMBAT_MODES:readonly CharacterCompanionCombatMode[]=['normal_combat','dungeon','guild_boss','event_boss','world_boss','arena','future_character_combat'];
export const classCompanionRole=(classId:VeldrynClassId):CombatCompanionRole=>CLASS_COMPANION_ROLE[classId];
export const canUseCharacterCombatCompanion=(_characterRole:CombatCompanionRole,_companionRole:CombatCompanionRole,_mode:CharacterCompanionCombatMode)=>true;
export const canEquipCompanion=(characterRole:CombatCompanionRole,companionRole:CombatCompanionRole)=>canUseCharacterCombatCompanion(characterRole,companionRole,'normal_combat');
export const usableCompanionRoles=(_companionRole:CombatCompanionRole):CombatCompanionRole[]=>['damage','tank','support'];
const STARTER_COMPANION_IDS=['UNIT_001','UNIT_002','UNIT_003'] as const;
const starterCompanionIds=new Set<string>(STARTER_COMPANION_IDS);
const isStarterCompanionId=(id:unknown):id is typeof STARTER_COMPANION_IDS[number]=>typeof id==='string'&&starterCompanionIds.has(id);
/** A manual recruitment retry may only use the same verified progression paths
 * as automatic reconciliation. Event and shop rewards retain their own authority. */
export function companionCanRecruitFromRequirements(def:CompanionDefinition){
  return COMBAT_COMPANIONS.some(row=>row.id===def.id)&&!isStarterCompanionId(def.id)&&
    def.origin.type!=='event'&&def.origin.id!=='GUILD_TOKEN_SHOP'&&def.origin.id!==PARTY_SIGIL_SHOP_ORIGIN_ID&&def.unlockRequirements.length>0;
}
const claimedQuest=(state:CombatCompanionStateHost,id:string)=>
  [state.quests??[],...(state.otherCharacters??[]).map(row=>row.quests??[])]
    .some(quests=>quests.some(entry=>entry.questId===id&&entry.status==='claimed'));

export const defaultCompanionSanctuary=():CompanionSanctuaryState=>({trainingGroundLevel:0,essenceBasinLevel:0,bondHallLevel:0,expeditionPensLevel:0,masteryChamberLevel:0});
export const defaultOwnedCompanionProgress=(nowMs=Date.now()):OwnedCompanionProgress=>({level:1,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false,obtainedAtMs:nowMs});
/** Legacy Combat Units had no level/Bond track. Preserve ownership with a modest head start rather than resetting earned units. */
export const legacyOwnedCompanionProgress=():OwnedCompanionProgress=>({level:10,xp:0,ascensionTier:0,bondLevel:2,bondXp:0,bondTraitUnlocked:false});

const int=(value:unknown,min=0,max=Number.MAX_SAFE_INTEGER)=>Math.max(min,Math.min(max,Math.floor(Number(value)||0)));
const uniqueKnown=(values:unknown[])=>[...new Set(values.filter((id):id is string=>typeof id==='string'&&!!combatCompanionDef(id)))];

export function companionXpToNextLevel(rarity:CompanionDefinition['rarity'],level:number){
  if(level>=COMPANION_RARITY_CONFIG[rarity].maxLevel)return 0;
  return Math.max(1,Math.round(COMPANION_LEVEL_CURVE.baseXp*Math.pow(COMPANION_LEVEL_CURVE.xpGrowth,Math.max(0,level-1))*COMPANION_RARITY_CONFIG[rarity].xpRequiredMultiplier));
}
/** Core costs stay stable; Housing discounts only paid level-training Essence, never Ascension. */
export const COMPANION_LEVEL_GOLD_MULTIPLIER=2;
export const COMPANION_ASCENSION_GOLD_MULTIPLIER=5;
const roundGoldUp=(value:number,increment:number)=>Math.ceil(value/increment)*increment;
function baseCompanionLevelGold(rarity:CompanionDefinition['rarity'],level:number){
  return Math.round(COMPANION_LEVEL_CURVE.goldBase*Math.pow(COMPANION_LEVEL_CURVE.goldGrowth,Math.max(1,level)-1)*COMPANION_RARITY_CONFIG[rarity].levelCostMultiplier);
}

export function companionLevelCost(rarity:CompanionDefinition['rarity'],level:number):CompanionLevelCost{
  const cfg=COMPANION_RARITY_CONFIG[rarity],l=Math.max(1,level);
  return {
    gold:roundGoldUp(baseCompanionLevelGold(rarity,l)*COMPANION_LEVEL_GOLD_MULTIPLIER,10),
    companionEssence:Math.max(1,Math.round(COMPANION_LEVEL_CURVE.essenceBase*Math.pow(COMPANION_LEVEL_CURVE.essenceGrowth,l-1)*cfg.levelCostMultiplier)),
  };
}
/** Accelerated training only buys the XP still missing from the current level. */
export function companionRemainingLevelCost(def:CompanionDefinition,progress:OwnedCompanionProgress):CompanionLevelCost{
  const full=companionLevelCost(def.rarity,progress.level),needed=companionXpToNextLevel(def.rarity,progress.level);
  if(needed<=0)return full;
  const remaining=Math.max(1,needed-Math.max(0,progress.xp)),ratio=Math.min(1,remaining/needed);
  // Price only the unearned XP: double its former Gold cost and round that charge up to 10.
   // Do not pro-rate the already-rounded full price; that would overcharge partially trained companions.
   const baseRemainingGold=Math.max(1,Math.ceil(baseCompanionLevelGold(def.rarity,progress.level)*ratio));
   return {gold:roundGoldUp(baseRemainingGold*COMPANION_LEVEL_GOLD_MULTIPLIER,10),companionEssence:Math.max(1,Math.ceil(full.companionEssence*ratio))};
}
/** Display and command validation share this Housing-adjusted level-training cost. */
export function companionHousingAdjustedLevelCost(def:CompanionDefinition,progress:OwnedCompanionProgress,housingTier:number):CompanionLevelCost{
 const base=companionRemainingLevelCost(def,progress);
 return {...base,companionEssence:companionHousingLevelEssenceCost(base.companionEssence,housingTier)};
}
export function companionCurrentLevelCap(def:CompanionDefinition,progress:OwnedCompanionProgress){
  return Math.min(COMPANION_RARITY_CONFIG[def.rarity].maxLevel,COMPANION_STAGE_CAPS[def.rarity][Math.max(0,Math.min(3,progress.ascensionTier))]);
}
export function companionMaxLevel(def:CompanionDefinition){return COMPANION_RARITY_CONFIG[def.rarity].maxLevel;}
/** Maximum XP this companion could still earn before its absolute rarity cap. */
export function companionRemainingLifetimeXp(def:CompanionDefinition,level:number,xp=0){
  let remaining=0;for(let current=Math.max(1,level);current<companionMaxLevel(def);current++)remaining+=companionXpToNextLevel(def.rarity,current);
  return Math.max(0,remaining-Math.max(0,Math.floor(xp)));
}

export function requiredAscensionTierForLevel(def:CompanionDefinition,level:number):0|1|2|3{
  const caps=COMPANION_STAGE_CAPS[def.rarity];
  for(let tier=0;tier<4;tier++)if(level<=caps[tier])return tier as 0|1|2|3;
  return 3;
}
export function nextCompanionAscension(def:CompanionDefinition,progress:OwnedCompanionProgress):1|2|3|undefined{
  if(progress.ascensionTier===0&&progress.level>=10)return 1;
  if(progress.ascensionTier===1&&progress.level>=20)return 2;
  if(progress.ascensionTier===2&&progress.level>=25&&(def.rarity==='elite'||def.rarity==='prestige'))return 3;
  return undefined;
}

function normalizeProgress(def:CompanionDefinition,value:any,fallback:OwnedCompanionProgress):OwnedCompanionProgress{
  const max=companionMaxLevel(def),level=int(value?.level??fallback.level,1,max);
  const inferred=requiredAscensionTierForLevel(def,level),ascensionTier=Math.max(inferred,int(value?.ascensionTier??fallback.ascensionTier,0,3)) as 0|1|2|3;
  let bondLevel=int(value?.bondLevel??fallback.bondLevel,1,COMPANION_BOND_CONFIG.maxLevel);
  const rawBondXp=int(value?.bondXp??fallback.bondXp);
  // Keep existing Bond ranks and their within-level progress when the curve changes.
  // The version marker prevents re-applying the tripling on subsequent loads.
  let normalizedBondXp=value?.bondCurveVersion===2?Math.max(bondThreshold(bondLevel),rawBondXp):rebaseLegacyBondXp(bondLevel,rawBondXp);
  while(bondLevel<10&&normalizedBondXp>=bondThreshold(bondLevel+1))bondLevel++;
  if(bondLevel>=10)normalizedBondXp=bondThreshold(10);
  const cap=COMPANION_STAGE_CAPS[def.rarity][ascensionTier];
  const safeLevel=Math.min(level,cap,max),nextXp=companionXpToNextLevel(def.rarity,safeLevel);
  return {
    level:safeLevel,
    xp:safeLevel>=Math.min(cap,max)?0:Math.min(int(value?.xp??fallback.xp),Math.max(0,nextXp-1)),
    bankedXp:safeLevel>=max?0:Math.min(int(value?.bankedXp??fallback.bankedXp),companionRemainingLifetimeXp(def,safeLevel)),
    ascensionTier,
    bondLevel,
    bondXp:normalizedBondXp,
    bondCurveVersion:2,
    bondTraitUnlocked:bondLevel>=10,
    mastered:def.rarity==='prestige'&&safeLevel===35&&value?.mastered===true,
    obtainedAtMs:Number.isFinite(value?.obtainedAtMs)?value.obtainedAtMs:fallback.obtainedAtMs,
    originalEventReleaseYear:int(value?.originalEventReleaseYear??fallback.originalEventReleaseYear,0)||undefined,
    veteranCosmeticEligible:value?.veteranCosmeticEligible===true||fallback.veteranCosmeticEligible===true,
    selectedTechniqueId:typeof value?.selectedTechniqueId==='string'&&value.selectedTechniqueId.startsWith(`${def.id}_`)?value.selectedTechniqueId:undefined,
  };
}
function normalizeSanctuary(value:any):CompanionSanctuaryState{
  const out=defaultCompanionSanctuary();
  for(const key of Object.keys(COMPANION_SANCTUARY_CONFIG) as CompanionSanctuaryUpgrade[])out[key+'Level' as keyof CompanionSanctuaryState]=int(value?.[key+'Level'],0,COMPANION_SANCTUARY_CONFIG[key].maxLevel) as never;
  out.lastTrainingClaimAtMs=Number.isFinite(value?.lastTrainingClaimAtMs)?Math.max(0,value.lastTrainingClaimAtMs):undefined;
  out.lastEssenceClaimAtMs=Number.isFinite(value?.lastEssenceClaimAtMs)?Math.max(0,value.lastEssenceClaimAtMs):undefined;
  return out;
}

/**
 * Converts known legacy Combat Unit field names. Passive Pet ownership is deliberately NOT considered here.
 */
export function migrateLegacyCombatCompanionAccount(input:any){
  const account={...(input?.account??{}),companionPhase2Profile:{...input?.account?.companionPhase2Profile,showcaseSlotsUnlocked:input?.account?.companionPhase2Profile?.showcaseSlotsUnlocked??1}};
  const legacyOwned=uniqueKnown([
    ...(Array.isArray(account.unlockedCombatCompanionIds)?account.unlockedCombatCompanionIds:[]),
    ...(Array.isArray(account.ownedCombatUnitIds)?account.ownedCombatUnitIds:[]),
    ...(Array.isArray(account.unlockedCombatUnitIds)?account.unlockedCombatUnitIds:[]),
    ...(Array.isArray(account.ownedCompanionIds)?account.ownedCompanionIds:[]),
    ...(Array.isArray(input?.ownedCombatUnitIds)?input.ownedCombatUnitIds:[]),
  ]);
  const sources=[account.combatCompanionProgress,account.combatUnitProgress,account.companionProgress,input?.combatUnitProgress].filter(Boolean);
  const merged:Record<string,any>={};for(const source of sources)if(source&&typeof source==='object')Object.assign(merged,source);
  const progress:Record<string,OwnedCompanionProgress>={};
  for(const id of legacyOwned){const def=combatCompanionDef(id)!;progress[id]=normalizeProgress(def,merged[id],legacyOwnedCompanionProgress());}
  const explicitStarter=isStarterCompanionId(account.starterCombatCompanionId)&&legacyOwned.includes(account.starterCombatCompanionId)?account.starterCombatCompanionId:undefined;
  // Old saves received a starter automatically. Preserve that earned unit as
  // the permanent choice instead of showing existing players a retroactive prompt.
  const legacyStarter=explicitStarter??legacyOwned.find(isStarterCompanionId);
  const followup=isStarterCompanionId(account.starterFollowupCombatCompanionId)&&legacyOwned.includes(account.starterFollowupCombatCompanionId)?account.starterFollowupCombatCompanionId:undefined;
  const third=isStarterCompanionId(account.starterThirdCombatCompanionId)&&legacyOwned.includes(account.starterThirdCombatCompanionId)?account.starterThirdCombatCompanionId:undefined;
  return {
    unlockedCombatCompanionIds:legacyOwned,
    combatCompanionProgress:progress,
    companionUnlockProgress:Object.fromEntries(Object.entries(account.companionUnlockProgress??{}).filter(([,value])=>Number.isFinite(Number(value))&&Number(value)>=0).map(([key,value])=>[key,Number(value)])),
    starterCombatCompanionId:legacyStarter,
    starterFollowupCombatCompanionId:followup,
    starterThirdCombatCompanionId:third,
    companionEssence:int(account.companionEssence),
    bondstones:int(account.bondstones),
    companionSanctuary:normalizeSanctuary(account.companionSanctuary),
    companionTrialProjection:account.companionTrialProjection&&typeof account.companionTrialProjection==='object'?account.companionTrialProjection:undefined,
    companionAssignments:Array.isArray(account.companionAssignments)?account.companionAssignments.filter((entry:any)=>entry&&typeof entry.assignmentId==='string'&&typeof entry.missionId==='string').slice(-12):[],
    companionProvingGroundProjection:account.companionProvingGroundProjection&&typeof account.companionProvingGroundProjection==='object'?account.companionProvingGroundProjection:undefined,
    companionCodexProjection:account.companionCodexProjection&&typeof account.companionCodexProjection==='object'?account.companionCodexProjection:undefined,
    companionPhase2Profile:{favoriteCompanionId:typeof account.companionPhase2Profile?.favoriteCompanionId==='string'?account.companionPhase2Profile.favoriteCompanionId:undefined,showcaseCompanionIds:Array.isArray(account.companionPhase2Profile?.showcaseCompanionIds)?uniqueKnown(account.companionPhase2Profile.showcaseCompanionIds).slice(0,3):[],showcaseSlotsUnlocked:int(account.companionPhase2Profile?.showcaseSlotsUnlocked??(Number(input?.version)===13?1:3),1,3)||1,discoveredCompanionIds:Array.isArray(account.companionPhase2Profile?.discoveredCompanionIds)?uniqueKnown(account.companionPhase2Profile.discoveredCompanionIds):[],claimedCodexMilestoneIds:Array.isArray(account.companionPhase2Profile?.claimedCodexMilestoneIds)?[...new Set(account.companionPhase2Profile.claimedCodexMilestoneIds.filter((id:unknown):id is string=>typeof id==='string'))].slice(0,100):[],codexRewardIds:Array.isArray(account.companionPhase2Profile?.codexRewardIds)?[...new Set(account.companionPhase2Profile.codexRewardIds.filter((id:unknown):id is string=>typeof id==='string'))].slice(0,100):[],bestCompanionTeamPower:int(account.companionPhase2Profile?.bestCompanionTeamPower)||undefined,highestCompanionTrialFloor:int(account.companionPhase2Profile?.highestCompanionTrialFloor)||undefined},
    companionOverflow:typeof account.companionOverflow?.weekKey==='string'?{weekKey:account.companionOverflow.weekKey,essenceConvertedThisWeek:int(account.companionOverflow.essenceConvertedThisWeek)}:undefined,
  };
}
export function legacyEquippedCombatCompanionId(character:any){
  for(const key of ['equippedCombatCompanionId','selectedCombatUnitId','equippedCombatUnitId','combatUnitId','equippedCompanionId']){
    const value=character?.[key];if(typeof value==='string'&&value.trim())return value;
  }
  return undefined;
}

export function sanitizeCombatCompanionState<T extends CombatCompanionStateHost>(state:T):T{
  const migrated=migrateLegacyCombatCompanionAccount(state),owned=uniqueKnown(migrated.unlockedCombatCompanionIds);
  const progress:Record<string,OwnedCompanionProgress>={};
  for(const id of owned){const def=combatCompanionDef(id)!;progress[id]=normalizeProgress(def,migrated.combatCompanionProgress[id],legacyOwnedCompanionProgress());}
  const cleanCharacter=(character:HostCharacter|null)=>{
    if(!character)return character;
    const id=legacyEquippedCombatCompanionId(character),def=id?combatCompanionDef(id):undefined;
    const valid=!!id&&!!def&&owned.includes(id);
    return {...character,equippedCombatCompanionId:valid?id:undefined};
  };
  const housing=normalizeCompanionHousingTiers(state.account.companionHousingTiers);
  if(state.account.companionHousingMigratedV1!==true){
    // Credit veterans once, without losing their existing progress or charging materials.
    for(const [id,earned] of Object.entries(progress))housing[id]=Math.max(housing[id]??0,companionHousingEarnedTier(earned.level));
  }
  return {...state,character:cleanCharacter(state.character),otherCharacters:(state.otherCharacters??[]).map(entry=>({...entry,character:cleanCharacter(entry.character)!})),account:{...state.account,...migrated,unlockedCombatCompanionIds:owned,combatCompanionProgress:progress,companionHousingTiers:housing,companionHousingMigratedV1:true}} as T;
}


export function isCombatCompanionMastered(def:CompanionDefinition,progress:OwnedCompanionProgress){const requiredAscension=(def.rarity==='standard'||def.rarity==='rare')?2:3;const techniqueSystemUnlocked=progress.ascensionTier>=2||progress.bondLevel>=7;return progress.level>=companionMaxLevel(def)&&progress.ascensionTier>=requiredAscension&&progress.bondLevel>=10&&progress.bondTraitUnlocked&&techniqueSystemUnlocked&&(def.rarity!=='prestige'||progress.mastered===true);}

export function companionUnlockRequirementMet(state:CombatCompanionStateHost,requirement:CompanionDefinition['unlockRequirements'][number]){
  const target=requirement.target??requirement.description,amount=Math.max(1,requirement.amount??1);
  // Companion ownership is account-wide. Any one qualifying character can
  // satisfy a character-bound milestone, including an inactive roster slot.
  const characters=[state.character,...(state.otherCharacters??[]).map(row=>row.character)].filter((row):row is HostCharacter=>!!row);
  if(requirement.alternativeScouting&&(state.account.companionUnlockProgress?.[requirement.alternativeScouting.target]??0)>=requirement.alternativeScouting.amount)return true;
  if(requirement.type==='monster_mastery')return monsterMasteryRankFromKills(normalizeMonsterMastery(state.account.monsterMasteryPoints)[target]??0)>=amount||(state.account.companionUnlockProgress?.[target]??0)>=amount;
  if(target==='ASTERFALL_MASTERY_20_ALL')return Object.values(normalizeMonsterMastery(state.account.monsterMasteryPoints)).filter(n=>monsterMasteryRankFromKills(n)>=20).length>=amount||(state.account.companionUnlockProgress?.[target]??0)>=amount;
  if(requirement.type==='meta'&&target.startsWith('COMPANION_BOND:')){
    const companionId=target.slice('COMPANION_BOND:'.length),progress=state.account.combatCompanionProgress?.[companionId];
    return (progress?.bondLevel??0)>=amount;
  }
  if(requirement.type==='meta'&&['REG_SUNSCAR','REG_FROSTMARCH','REG_ASHLANDS'].includes(target)){
    const owned=new Set(state.account.unlockedCombatCompanionIds??[]);
    const regionalNonPrestige=COMBAT_COMPANIONS.filter(def=>def.origin.id===target&&def.rarity!=='prestige');
    return regionalNonPrestige.filter(def=>owned.has(def.id)).length>=amount;
  }
  if(requirement.type==='collection'&&target==='SILVERBROOK_NODES'){
    const progress=state.account.companionUnlockProgress??{};
    // The old flag meant all Silverbrook nodes were done; honor those saves.
    if((progress.SILVERBROOK_NODES??0)>=1)return true;
    return SILVERBROOK_STARTER_FISHING_NODES.filter(id=>(progress[`node:${id}`]??0)>0).length>=2;
  }
  if(requirement.type==='quest')return [state.quests??[],...(state.otherCharacters??[]).map(row=>row.quests??[])].some(quests=>quests.some(entry=>entry.questId===target&&entry.status==='claimed'));
  if(requirement.type==='boss_kills')return Math.max((state.defeatedBossIds??[]).includes(target)?1:0,state.account.companionBossClears?.[target]??0)>=amount;
  if(requirement.type==='skill_level')return [state.skills??[],...(state.otherCharacters??[]).map(row=>row.skills??[])].some(skills=>skills.some(skill=>skill.skillId===target&&skill.level>=amount));
  if(requirement.type==='event_challenge'&&target.startsWith('CHALLENGE_'))return state.account.companionSpecialClears?.includes(target)===true;
  return (state.account.companionUnlockProgress?.[target]??0)>=amount;
}
/** Trusted release policy: defaults to the current 1.x milestone.
 * Both early story claims must belong to the same character. */
export function starterCompanionMilestoneReached(state:CombatCompanionStateHost,earlyStarterChoice=false){
 if(claimedQuest(state,'QST_005'))return true;
 return earlyStarterChoice&&[state.quests??[],...(state.otherCharacters??[]).map(row=>row.quests??[])].some(quests=>['QST_001','QST_002'].every(id=>quests.some(q=>q.questId===id&&q.status==='claimed')));
}
export function starterCombatCompanionChoicePending(state:CombatCompanionStateHost,earlyStarterChoice=false){
 const clean=sanitizeCombatCompanionState(state);
 return !!clean.character&&starterCompanionMilestoneReached(clean,earlyStarterChoice)&&!clean.account.starterCombatCompanionId;
}
export function starterCombatCompanionChoices(state:CombatCompanionStateHost){
 const clean=sanitizeCombatCompanionState(state);if(!clean.character)return [];
 return STARTER_COMPANION_IDS.map(id=>combatCompanionDef(id)!);
}
export function chooseStarterCombatCompanion<T extends CombatCompanionStateHost>(state:T,id:string,nowMs=Date.now(),earlyStarterChoice=false):T{
 const clean=sanitizeCombatCompanionState(state);
 if(!clean.character)throw new Error('Create a character first.');
 if(clean.account.starterCombatCompanionId)throw new Error('A starter companion has already been chosen.');
 if(!starterCompanionMilestoneReached(clean,earlyStarterChoice))throw new Error(earlyStarterChoice?'Claim the first combat and gathering story quests before choosing a companion.':'Complete Into Ironwood before choosing a companion.');
 const choice=starterCombatCompanionChoices(clean).find(def=>def.id===id);
 if(!choice)throw new Error('Choose an available starter companion.');
 const unlocked=unlockCombatCompanion(clean,choice.id,nowMs);
 // Early recruits must remain free for the first Scouting assignment. Retain the
 // old auto-equip behavior for players already past the legacy story milestone.
 const character=earlyStarterChoice&&!claimedQuest(clean,'QST_005')?unlocked.character!:{...unlocked.character!,equippedCombatCompanionId:choice.id};
 return {...unlocked,character,account:{...unlocked.account,starterCombatCompanionId:choice.id}} as T;
}
/** Reconcile the three starter companions independently against their own authored requirements. */
export function reconcileCombatCompanionUnlocks<T extends CombatCompanionStateHost>(state:T,nowMs=Date.now()):T{
  let next=sanitizeCombatCompanionState(state);
  // Keep the existing automatic recruitment paths for non-starter companions.
  for(const def of COMBAT_COMPANIONS){
    if(isStarterCompanionId(def.id)||(next.account.unlockedCombatCompanionIds??[]).includes(def.id))continue;
    if(companionCanRecruitFromRequirements(def)&&def.unlockRequirements.every(requirement=>companionUnlockRequirementMet(next,requirement)))
      next=unlockCombatCompanion(next,def.id,nowMs);
  }
  // A chosen starter opens the three independent, permanent starter reward paths.
  // Each companion is granted only when its own authored requirements are met.
  if(!next.account.starterCombatCompanionId)return next;
  for(const id of STARTER_COMPANION_IDS){
    const def=combatCompanionDef(id)!;
    if((next.account.unlockedCombatCompanionIds??[]).includes(id))continue;
    if(def.unlockRequirements.every(requirement=>companionUnlockRequirementMet(next,requirement)))
      next=unlockCombatCompanion(next,id,nowMs);
  }
  // Rebuild milestone receipts from actual ownership. This repairs older saves
  // where the companion was granted but the follow-up marker was not persisted.
  const extras=(next.account.unlockedCombatCompanionIds??[]).filter(id=>isStarterCompanionId(id)&&id!==next.account.starterCombatCompanionId);
  return {...next,account:{
    ...next.account,
    starterFollowupCombatCompanionId:extras[0],
    starterThirdCombatCompanionId:extras[1],
  }} as T;
}
/** Idempotent, server-authoritative retry for a fully completed recruitment.
 * The client never submits progress or grants. Eligibility is recomputed from
 * trusted saved state; special challenges, events and shops cannot be bypassed.
 */
export function recruitEligibleCombatCompanion<T extends CombatCompanionStateHost>(state:T,id:string,nowMs=Date.now()):T{
  const def=combatCompanionDef(id);
  if(!def||!companionCanRecruitFromRequirements(def))throw new Error('companion_recruitment_requires_original_source');
  const clean=sanitizeCombatCompanionState(state);
  if(clean.account.unlockedCombatCompanionIds?.includes(id))return clean;
  if(!def.unlockRequirements.every(requirement=>companionUnlockRequirementMet(clean,requirement)))
    throw new Error('companion_recruitment_requirements_incomplete');
  return unlockCombatCompanion(clean,id,nowMs);
}
export function unlockCombatCompanion<T extends CombatCompanionStateHost>(state:T,id:string,nowMs=Date.now()):T{
  const def=combatCompanionDef(id);if(!def)throw new Error('Unknown combat companion.');
  const clean=sanitizeCombatCompanionState(state),owned=clean.account.unlockedCombatCompanionIds??[];
  if(owned.includes(id))return clean;
  return {...clean,account:{...clean.account,unlockedCombatCompanionIds:[...owned,id],combatCompanionProgress:{...(clean.account.combatCompanionProgress??{}),[id]:{...defaultOwnedCompanionProgress(nowMs),originalEventReleaseYear:def.availability?.originalReleaseYear,veteranCosmeticEligible:def.availability?.veteranCosmeticEligibility}}}} as T;
}
export function equipCombatCompanion<T extends CombatCompanionStateHost>(state:T,id:string):T{
  const clean=sanitizeCombatCompanionState(state);if(!clean.character)throw new Error('Create a character first.');
  const def=combatCompanionDef(id);if(!def)throw new Error('Unknown combat companion.');
  if(!(clean.account.unlockedCombatCompanionIds??[]).includes(id))throw new Error('This combat companion is locked.');
  if((clean.account.companionAssignments??[]).some(a=>a.status!=='claimed'&&a.status!=='cancelled'&&a.companionIds?.includes(id)))throw new Error('This combat companion is on a Sanctuary Expedition.');
  return {...clean,character:{...clean.character,equippedCombatCompanionId:id}} as T;
}
export function unequipCombatCompanion<T extends CombatCompanionStateHost>(state:T):T{return !state.character?state:{...state,character:{...state.character,equippedCombatCompanionId:undefined}} as T;}

function inventoryQty(state:CombatCompanionStateHost,itemId?:string){if(!itemId)return 0;return [...state.inventory.stacks,...state.bank.stacks].filter(stack=>stack.itemId===itemId).reduce((sum,stack)=>sum+Math.max(0,stack.quantity),state.account.companionMaterials?.[itemId]??0);}
function consumeStacks(stacks:HostItemStack[],itemId:string,amount:number){let left=amount;return stacks.map(stack=>{if(stack.itemId!==itemId||left<=0)return stack;const used=Math.min(left,stack.quantity);left-=used;return {...stack,quantity:stack.quantity-used};}).filter(stack=>stack.quantity>0);}
function consumeMaterial<T extends CombatCompanionStateHost>(state:T,itemId:string|undefined,amount:number):T{
  if(!itemId||amount<=0)return state;if(inventoryQty(state,itemId)<amount)throw new Error(`Missing ${amount} ${itemId}.`);
  const stored=Math.min(amount,state.account.companionMaterials?.[itemId]??0);amount-=stored;
  const fromInventory=Math.min(amount,state.inventory.stacks.filter(stack=>stack.itemId===itemId).reduce((sum,stack)=>sum+stack.quantity,0)),remaining=amount-fromInventory;
  return {...state,account:{...state.account,companionMaterials:{...state.account.companionMaterials,[itemId]:(state.account.companionMaterials?.[itemId]??0)-stored}},inventory:{...state.inventory,stacks:consumeStacks(state.inventory.stacks,itemId,fromInventory)},bank:{...state.bank,stacks:consumeStacks(state.bank.stacks,itemId,remaining)}} as T;
}
function progressFor(state:CombatCompanionStateHost,id:string){const progress=state.account.combatCompanionProgress?.[id];if(!progress)throw new Error('Combat companion is not owned.');return progress;}
function setProgress<T extends CombatCompanionStateHost>(state:T,id:string,progress:OwnedCompanionProgress):T{return {...state,account:{...state.account,combatCompanionProgress:{...(state.account.combatCompanionProgress??{}),[id]:progress}}} as T;}

export function purchaseCompanionLevel<T extends CombatCompanionStateHost>(state:T,id:string):T{
  let clean=sanitizeCombatCompanionState(state);if(!clean.character)throw new Error('Create a character first.');
  const def=combatCompanionDef(id);if(!def||!(clean.account.unlockedCombatCompanionIds??[]).includes(id))throw new Error('Combat companion is locked.');
  const p=progressFor(clean,id),ascensionCap=companionCurrentLevelCap(def,p),max=companionMaxLevel(def);
  if(p.level>=max)throw new Error('Maximum companion level reached.');
  if(p.level>=ascensionCap)throw new Error('Ascension required before further leveling.');
   const cost=companionHousingAdjustedLevelCost(def,p,companionHousingTier(id,clean.account.companionHousingTiers));
  if(clean.character.gold<cost.gold)throw new Error('Not enough Gold.');
  if((clean.account.companionEssence??0)<cost.companionEssence)throw new Error('Not enough Companion Essence.');
  clean={...clean,character:{...clean.character,gold:clean.character.gold-cost.gold},account:{...clean.account,companionEssence:(clean.account.companionEssence??0)-cost.companionEssence}} as T;
  return setProgress(clean,id,{...p,level:p.level+1,xp:0});
}

export function companionAscensionCost(def:CompanionDefinition,tier:1|2|3|'mastery'):CompanionAscensionCost{
  const base=COMPANION_ASCENSION_BASE_COST[tier],mult=COMPANION_RARITY_CONFIG[def.rarity].levelCostMultiplier;
  const override=def.ascensionMaterialCosts?.find(entry=>entry.tier===tier);
  return {gold:roundGoldUp(Math.round(base.gold*mult)*COMPANION_ASCENSION_GOLD_MULTIPLIER,100),companionEssence:Math.round(base.companionEssence*mult),bondstones:Math.max(1,Math.round(base.bondstones*Math.sqrt(mult))),materialId:override?.itemId??def.ascensionMaterialId,materialQuantity:override?.quantity??base.materialQuantity};
}
export function ascendCombatCompanion<T extends CombatCompanionStateHost>(state:T,id:string):T{
  let clean=sanitizeCombatCompanionState(state);if(!clean.character)throw new Error('Create a character first.');
  const def=combatCompanionDef(id);if(!def||!(clean.account.unlockedCombatCompanionIds??[]).includes(id))throw new Error('Combat companion is locked.');
  const p=progressFor(clean,id),tier=nextCompanionAscension(def,p);if(!tier)throw new Error('Ascension is not available at the current level.');
  if(tier===3&&(clean.account.companionSanctuary?.masteryChamberLevel??0)<1)throw new Error('Mastery Chamber is required for Ascension III.');
  const cost=companionAscensionCost(def,tier);
  if(clean.character.gold<cost.gold)throw new Error('Not enough Gold.');
  if((clean.account.companionEssence??0)<cost.companionEssence)throw new Error('Not enough Companion Essence.');
  if((clean.account.bondstones??0)<cost.bondstones)throw new Error('Not enough Bondstones.');
  if(cost.materialId&&inventoryQty(clean,cost.materialId)<(cost.materialQuantity??0))throw new Error(`Missing regional material: ${cost.materialId}.`);
  // All validation happens before the first deduction so failures are atomic.
  clean={...clean,character:{...clean.character,gold:clean.character.gold-cost.gold},account:{...clean.account,companionEssence:(clean.account.companionEssence??0)-cost.companionEssence,bondstones:(clean.account.bondstones??0)-cost.bondstones}} as T;
  clean=consumeMaterial(clean,cost.materialId,cost.materialQuantity??0);
  return setProgress(clean,id,applyCompanionXp({...p,ascensionTier:tier,bankedXp:0},def,p.bankedXp??0));
}
export function masterPrestigeCompanion<T extends CombatCompanionStateHost>(state:T,id:string):T{
  let clean=sanitizeCombatCompanionState(state);if(!clean.character)throw new Error('Create a character first.');const def=combatCompanionDef(id);if(!def||def.rarity!=='prestige')throw new Error('Prestige Mastery is only available to Prestige companions.');
  const p=progressFor(clean,id);if(p.level!==35||p.ascensionTier<3)throw new Error('Reach Prestige Level 35 first.');if(p.mastered)return clean;
  if((clean.account.companionSanctuary?.masteryChamberLevel??0)<1)throw new Error('Mastery Chamber is required.');const cost=companionAscensionCost(def,'mastery');
  if(clean.character.gold<cost.gold||(clean.account.companionEssence??0)<cost.companionEssence||(clean.account.bondstones??0)<cost.bondstones||inventoryQty(clean,cost.materialId)<(cost.materialQuantity??0))throw new Error('Missing Prestige Mastery resources.');
  clean={...clean,character:{...clean.character,gold:clean.character.gold-cost.gold},account:{...clean.account,companionEssence:(clean.account.companionEssence??0)-cost.companionEssence,bondstones:(clean.account.bondstones??0)-cost.bondstones}} as T;clean=consumeMaterial(clean,cost.materialId,cost.materialQuantity??0);return setProgress(clean,id,{...p,mastered:true});
}

/** Training XP never vanishes at an ascension gate. Bank only up to the lifetime rarity cap. */
export function applyCompanionXp(progress:OwnedCompanionProgress,def:CompanionDefinition,amount:number,_deprecatedHousingCap?:number):OwnedCompanionProgress{
  const max=companionMaxLevel(def),cap=companionCurrentLevelCap(def,progress);
  let p={...progress,xp:Math.max(0,progress.xp)},remaining=Math.max(0,Math.floor(amount));
  while(remaining>0&&p.level<cap&&p.level<max){const need=Math.max(1,companionXpToNextLevel(def.rarity,p.level)-p.xp);if(remaining<need){p.xp+=remaining;remaining=0;break;}remaining-=need;p.level++;p.xp=0;}
  if(p.level>=max)return {...p,xp:0,bankedXp:0};
  if(p.level>=cap){const capacity=companionRemainingLifetimeXp(def,p.level);return {...p,xp:0,bankedXp:Math.min(capacity,Math.max(0,p.bankedXp??0)+remaining)};}
  return p;
}
const LEGACY_BOND_THRESHOLDS=[0,90,210,370,580,840,1160,1540,1990,2520] as const;
function bondThreshold(level:number){return COMPANION_BOND_CONFIG.xpThresholds[Math.max(0,Math.min(9,level-1))]??Number.MAX_SAFE_INTEGER;}
/** One-time migration: preserve the earned rank and fractional progress in that rank. */
function rebaseLegacyBondXp(level:number,rawXp:number){
 const index=Math.max(0,Math.min(9,level-1)),oldFloor=LEGACY_BOND_THRESHOLDS[index];
 if(level>=10)return bondThreshold(10);
 const oldNext=LEGACY_BOND_THRESHOLDS[index+1],newFloor=bondThreshold(level),newNext=bondThreshold(level+1);
 // Older local saves used within-level XP; newer saves used cumulative XP.
 const earned=rawXp<oldFloor?rawXp:rawXp-oldFloor;
 const ratio=Math.max(0,Math.min(1,earned/Math.max(1,oldNext-oldFloor)));
 return Math.min(newNext-1,newFloor+Math.round((newNext-newFloor)*ratio));
}
export function applyCompanionBondXp(progress:OwnedCompanionProgress,amount:number):OwnedCompanionProgress{
  let level=progress.bondLevel,xp=Math.max(bondThreshold(level),progress.bondCurveVersion===2?progress.bondXp:rebaseLegacyBondXp(level,progress.bondXp))+Math.max(0,Math.floor(amount));
  while(level<10&&xp>=bondThreshold(level+1))level++;
  if(level>=10)xp=bondThreshold(10);
  return {...progress,bondLevel:level,bondXp:xp,bondCurveVersion:2,bondTraitUnlocked:level>=10||progress.bondTraitUnlocked};
}
export function companionBondXpMultiplier(state:CombatCompanionStateHost){const level=int(state.account.companionSanctuary?.bondHallLevel,0,3);return 1+COMPANION_SANCTUARY_BOND_BONUS[level];}
function bondSourceXp(source:CompanionBondSource){const value=(COMPANION_BOND_CONFIG.sourceXp as Record<string,number>)[source];if(!Number.isFinite(value))throw new Error('Invalid Companion Bond source.');return value;}
export function grantEquippedCompanionUse<T extends CombatCompanionStateHost>(state:T,source:CompanionBondSource,units=1):T{
  const clean=sanitizeCombatCompanionState(state),id=clean.character?.equippedCombatCompanionId;if(!id||units<=0)return clean;
  const def=combatCompanionDef(id)!;let p=progressFor(clean,id);const count=Math.max(1,Math.floor(units));
  const xpPerUnit=source==='boss'?120:source==='dungeon'?55:source==='companion_objective'?70:source==='future_activity'?20:9;
  const housing=companionHousingTier(id,clean.account.companionHousingTiers);
  p=applyCompanionXp(p,def,Math.round(xpPerUnit*count*companionHousingTrainingXpMultiplier(housing)));
  const bondBase=bondSourceXp(source)*count;p=applyCompanionBondXp(p,Math.round(bondBase*companionBondXpMultiplier(clean)));
  return setProgress(clean,id,p);
}
/** Bond XP has no generic resource-purchase entry point: callers must supply an allowed real-use source. */
export function grantCompanionBondFromUse<T extends CombatCompanionStateHost>(state:T,id:string,source:CompanionBondSource,units=1):T{
  const clean=sanitizeCombatCompanionState(state);if(!(clean.account.unlockedCombatCompanionIds??[]).includes(id))throw new Error('Combat companion is locked.');
  const p=progressFor(clean,id),gain=Math.round(bondSourceXp(source)*Math.max(1,Math.floor(units))*companionBondXpMultiplier(clean));return setProgress(clean,id,applyCompanionBondXp(p,gain));
}

export function companionAbilityValue(def:CompanionDefinition,progress:OwnedCompanionProgress){if(def.id===WARDLING_ID_V1)return wardlightShieldFractionV1(progress);const scaling=def.activeAbility.scaling,value=scaling.baseValue+scaling.perLevel*Math.max(0,progress.level-1);return Math.min(scaling.maxValue??Number.POSITIVE_INFINITY,value);}
export function companionCombatContribution(state:CombatCompanionStateHost):CompanionCombatContribution{
  const clean=sanitizeCombatCompanionState(state),id=clean.character?.equippedCombatCompanionId;if(!id)return {outputMultiplier:1,incomingDamageMultiplier:1,recoveryMultiplier:1,directHealingPctPerHour:0,contributionPct:0};
  if(clean.account.companionTrialProgress?.season.activeRun?.teamCompanionIds.includes(id)||(clean.account.companionAssignments??[]).some(a=>a.status!=='claimed'&&a.status!=='cancelled'&&a.companionIds.includes(id)))return {outputMultiplier:1,incomingDamageMultiplier:1,recoveryMultiplier:1,directHealingPctPerHour:0,contributionPct:0};
  const def=combatCompanionDef(id)!,p=progressFor(clean,id),rarity=COMPANION_RARITY_CONFIG[def.rarity];
  // Rarity target is deliberately applied exactly once here. Level/Bond only move toward that budget.
  const investment=.55+.35*(p.level/rarity.maxLevel)+.10*(p.bondLevel/10),base=.07,bondResonance=p.bondLevel>=6?1.015:1,baseContribution=Math.min(.12,base*rarity.targetPowerMultiplier*investment*bondResonance),contribution=baseContribution*(1+companionMasteryBonuses(clean.account.companionMasteryXp).assistPct)*companionHousingStatMultiplier(companionHousingTier(id,clean.account.companionHousingTiers));
  // A new Wardling has one modest tempo contribution. A prior unversioned
  // active hunt retains exactly its former utility/tempo projection.
  const wardling=id===WARDLING_ID_V1;
  if(wardling&&(state.activity?.kind!=='combat'||state.activity.wardlingHuntV1))return {outputMultiplier:1+WARDLIGHT_TEMPO_V1,incomingDamageMultiplier:1,recoveryMultiplier:1,directHealingPctPerHour:0,contributionPct:contribution};
  const effects=wardling?['utility','haste',...(p.bondTraitUnlocked?['utility']:[])] as readonly CompanionEffectKind[]:[def.activeAbility.effect.kind,def.passiveAbility.kind,...(p.bondTraitUnlocked?[def.bondTrait.effect.kind]:[])] as const;
  const has=(...kinds:CompanionEffectKind[])=>effects.some(kind=>kinds.includes(kind));
  const restorative=has('heal');
  const protective=has('shield','damage_reduction','cleanse');
  const tempo=has('haste','resource_restore','cooldown_reduction','accuracy');
  const interrupt=has('interrupt');
  const offensive=has('damage','defense_shred','execute','armor_pierce','chain_damage');
  const utility=has('utility');
  const roleBase=def.role==='damage'
    ?{output:.62,incoming:.02,recovery:.01}
    :def.role==='tank'
      ?{output:.08,incoming:.52,recovery:.08}
      :{output:.12,incoming:.04,recovery:.02};
  const outputWeight=Math.min(1,roleBase.output+(offensive?.26:0)+(tempo?.18:0)+(interrupt?.10:0)+(utility?.12:0));
  const incomingWeight=Math.min(.82,roleBase.incoming+(protective?.23:0)+(interrupt?.10:0)+(restorative?.05:0)+(utility&&def.role==='tank'?.06:0));
  const recoveryWeight=Math.min(.48,roleBase.recovery+(restorative?.32:0)+(protective?.05:0));
  const directHealingPctPerHour=restorative?Math.min(.12,companionAbilityValue(def,p)*1.5):0;
  return {outputMultiplier:1+contribution*outputWeight,incomingDamageMultiplier:1-contribution*incomingWeight,recoveryMultiplier:1+contribution*recoveryWeight,directHealingPctPerHour,contributionPct:contribution};
}

export function companionSanctuaryUpgradeCost(state:CombatCompanionStateHost,upgrade:CompanionSanctuaryUpgrade){const clean=sanitizeCombatCompanionState(state),cfg=COMPANION_SANCTUARY_CONFIG[upgrade],level=int(clean.account.companionSanctuary?.[`${upgrade}Level` as keyof CompanionSanctuaryState],0,cfg.maxLevel);if(level>=cfg.maxLevel)return undefined;return {gold:cfg.goldCosts[level],companionEssence:cfg.essenceCosts[level],materialId:cfg.materialId,materialQuantity:cfg.materialCosts?.[level]??0};}
export function upgradeCompanionSanctuary<T extends CombatCompanionStateHost>(state:T,upgrade:CompanionSanctuaryUpgrade):T{
  let clean=sanitizeCombatCompanionState(state);if(!clean.character)throw new Error('Create a character first.');const cost=companionSanctuaryUpgradeCost(clean,upgrade);if(!cost)throw new Error('Sanctuary upgrade is already at maximum level.');
  if(clean.character.gold<cost.gold)throw new Error('Not enough Gold.');if((clean.account.companionEssence??0)<cost.companionEssence)throw new Error('Not enough Companion Essence.');if(cost.materialId&&inventoryQty(clean,cost.materialId)<cost.materialQuantity)throw new Error(`Missing Sanctuary material: ${cost.materialId}.`);
  const sanctuary=clean.account.companionSanctuary??defaultCompanionSanctuary(),key=`${upgrade}Level` as keyof CompanionSanctuaryState;
  clean={...clean,character:{...clean.character,gold:clean.character.gold-cost.gold},account:{...clean.account,companionEssence:(clean.account.companionEssence??0)-cost.companionEssence,companionSanctuary:{...sanctuary,[key]:Number(sanctuary[key]??0)+1}}} as T;return consumeMaterial(clean,cost.materialId,cost.materialQuantity);
}
export function claimSanctuaryTraining<T extends CombatCompanionStateHost>(state:T,nowMs:number):T{
  let clean=sanitizeCombatCompanionState(state),sanctuary=clean.account.companionSanctuary??defaultCompanionSanctuary(),level=int(sanctuary.trainingGroundLevel,0,3);if(!level)return clean;
  const day=86400000,last=sanctuary.lastTrainingClaimAtMs;if(last===undefined)return {...clean,account:{...clean.account,companionSanctuary:{...sanctuary,lastTrainingClaimAtMs:nowMs}}} as T;
  const days=Math.min(7,Math.floor(Math.max(0,nowMs-last)/day));if(days<1)return clean;const gain=COMPANION_SANCTUARY_TRAINING_XP_PER_DAY[level]*days,progress={...(clean.account.combatCompanionProgress??{})};
  for(const id of clean.account.unlockedCombatCompanionIds??[]){const def=combatCompanionDef(id);const busy=(clean.account.companionAssignments??[]).some(a=>a.status!=='claimed'&&a.status!=='cancelled'&&a.companionIds.includes(id))||clean.account.companionTrialProgress?.season.activeRun?.teamCompanionIds.includes(id);if(def&&progress[id]&&!busy)progress[id]=applyCompanionXp(progress[id],def,Math.round(gain*companionHousingTrainingXpMultiplier(companionHousingTier(id,clean.account.companionHousingTiers))));}
  return {...clean,account:{...clean.account,combatCompanionProgress:progress,companionSanctuary:{...sanctuary,lastTrainingClaimAtMs:nowMs-Math.max(0,nowMs-last)%day}}} as T;
}
export function claimSanctuaryEssence<T extends CombatCompanionStateHost>(state:T,nowMs:number):T{
  const clean=sanitizeCombatCompanionState(state),sanctuary=clean.account.companionSanctuary??defaultCompanionSanctuary(),level=int(sanctuary.essenceBasinLevel,0,3);if(!level)return clean;
  const week=7*86400000,last=sanctuary.lastEssenceClaimAtMs;if(last===undefined)return {...clean,account:{...clean.account,companionSanctuary:{...sanctuary,lastEssenceClaimAtMs:nowMs}}} as T;const periods=Math.min(2,Math.floor(Math.max(0,nowMs-last)/week));if(periods<1)return clean;
  return {...clean,account:{...clean.account,companionEssence:(clean.account.companionEssence??0)+COMPANION_SANCTUARY_WEEKLY_ESSENCE[level]*periods,companionSanctuary:{...sanctuary,lastEssenceClaimAtMs:nowMs-Math.max(0,nowMs-last)%week}}} as T;
}

export function isCompanionAvailable(def:CompanionDefinition,context:{activeEventIds?:string[];currentYear?:number}={}){
  const availability=def.availability;if(!availability?.eventSource)return true;if(availability.recurringAvailability==='permanent')return true;return (context.activeEventIds??[]).includes(availability.eventSource);
}
/** Previously obtained event companions remain owned/equippable even when the event is not currently active. */
export function canUseOwnedCompanion(state:CombatCompanionStateHost,id:string){return (state.account.unlockedCombatCompanionIds??[]).includes(id)&&!!combatCompanionDef(id);}

/** Batch UI reads share one normalized account snapshot, without persisting it. */
export function combatCompanionUiModels(state:CombatCompanionStateHost,ids:readonly string[]){
  if(!ids.length)return [];
  const clean=sanitizeCombatCompanionState(state);
  return ids.map(id=>combatCompanionUiModelFromClean(clean,id));
}
export function combatCompanionUiModel(state:CombatCompanionStateHost,id:string){
  return combatCompanionUiModelFromClean(sanitizeCombatCompanionState(state),id);
}
function combatCompanionUiModelFromClean(clean:CombatCompanionStateHost,id:string){
  const def=combatCompanionDef(id);if(!def)return undefined;const owned=(clean.account.unlockedCombatCompanionIds??[]).includes(id),p=owned?clean.account.combatCompanionProgress?.[id]:undefined;
  const compatible=!!clean.character,cap=p?companionCurrentLevelCap(def,p):10,max=companionMaxLevel(def),cost=p&&p.level<cap?companionHousingAdjustedLevelCost(def,p,companionHousingTier(id,clean.account.companionHousingTiers)):undefined,tier=p?nextCompanionAscension(def,p):undefined;
  return {def,owned,progress:p,compatible,equipped:clean.character?.equippedCombatCompanionId===id,usableRoles:usableCompanionRoles(def.role),levelCap:cap,maxLevel:max,nextLevelCost:cost,nextAscensionTier:tier,nextAscensionCost:tier?companionAscensionCost(def,tier):undefined,abilityValue:p?companionAbilityValue(def,p):def.activeAbility.scaling.baseValue};
}

export const COMBAT_COMPANION_IDS=COMBAT_COMPANIONS.map(entry=>entry.id);

/** Reward hooks for dungeons, achievements, events, daily/weekly objectives and future companion content. */
export function grantCompanionEssence<T extends CombatCompanionStateHost>(state:T,amount:number):T{
  const gain=Math.max(0,Math.floor(amount));if(!gain)return state;return {...state,account:{...state.account,companionEssence:(state.account.companionEssence??0)+gain}} as T;
}
export function grantBondstones<T extends CombatCompanionStateHost>(state:T,amount:number):T{
  const gain=Math.max(0,Math.floor(amount));if(!gain)return state;return {...state,account:{...state.account,bondstones:(state.account.bondstones??0)+gain}} as T;
}
