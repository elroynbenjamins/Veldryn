import {activeEarlyActionTimeScale,earlyActionTimeScaleForSkill} from './early-action-pacing';
import {skillAffinityModifiers,activeSkillAffinity} from './class-skill-affinities';
import {characterCombatXpScale} from './combat-progression-pacing';
import type {GameState,GatheringSkillId,SkillId} from './types';
import type {GatherDef,Recipe} from '../content/skills';
import type {MonsterDef} from '../content/monsters';
import {MONSTERS} from '../content/monsters';
import {GATHERING} from '../content/skills';
import {MINING_ESSENCE_BY_ZONE} from '../content/mining-essence';
import {HERB_NODES,HERBALISM_ESSENCE_BY_ZONE,herbalismInsightMultiplier,herbalismMethod,herbalismNodeForActivity} from '../content/herbalism';
import {GATHER_TIME_SCALE,COMBAT_TIME_SCALE,combatSustainProjection} from './game';
import {environmentEffect,environmentEffectForActivity,environmentForZone} from './world-weather';
import {gatheringPacing,gatheringToolSkillXpMultiplier,gatheringToolRarityChanceMultiplier} from './gathering-tools';
import {clampGatheringActionSeconds} from './gathering-tool-rolls';
import {worldBossGatheringGearEffects} from './world-boss-gathering-gear';
import {dailySupplySpeedMultiplier} from './daily-supplies';
import {currentActionXpFactor} from './seasonal-action-xp';
import {eventCandyUtilityMultiplier} from './live-events';
import {winterHearthBonusesAt,frostfallRedeemFactor} from './winter-hearth-bonus-windows';
import {WINTER_HEARTH_GUILD_RELEASED} from './release-flags';
import {characterPermanentMultipliers} from './permanent-boosts';
import {professionMasteryMultipliers,professionMasteryRankProgress} from './profession-mastery-v40';
import {professionMasteryActiveBonusText} from './profession-mastery-presentation';
import {characterProgressWithinLevel,characterTotalXpAtLevel,progressWithinLevel,gatheringProgressWithinLevel,totalXpAtLevel,gatheringTotalXpAtLevel} from './progression';
import {dungeonMaterialSourcesForItem} from '../content/dungeon-material-sources';
import type {WorkingTowardDestination} from './working-toward';

export interface LevelPaceProjection{
  label:string;
  level:number;
  nextLevel:number;
  current:number;
  need:number;
  remainingXp:number;
  progress:number;
  xpPerHour:number;
  etaSeconds?:number;
}

export interface GatheringBalanceProjection{
  cycleSeconds:number;
  actionsPerHour:number;
  runtimeItemsPerHour:number;
  authoredMeanItemsPerHour:number;
  xpPerHour:number;
  capActions:number;
  capItems:number;
  capXp:number;
  pacing:ReturnType<typeof gatheringPacing>;
  mastery:ReturnType<typeof professionMasteryMultipliers>;
  rank:ReturnType<typeof professionMasteryRankProgress>;
  masteryBonus:string;
  levelPace:LevelPaceProjection;
  herbalismMethod?:ReturnType<typeof herbalismMethod>;
  rareItemId?:string;
  rareItemsPerHour?:number;
}

export interface CombatBaselineProjection{
  cycleSeconds:number;
  killsPerHour:number;
  xpPerHour:number;
  goldPerHour:number;
}

export interface CraftingPaceProjection{
  cycleSeconds:number;
  craftsPerHour:number;
  outputPerHour:number;
  xpPerCraft:number;
  xpPerHour:number;
  levelPace:LevelPaceProjection;
}

export interface DropExpectation{
  chance:number;
  oneIn:number;
  expectedQuantityPerHour:number;
  averageFindSeconds:number;
}

export interface AcquisitionProjection{
  sourceKind:'gathering'|'combat'|'dungeon';
  sourceId:string;
  quantityPerHour:number;
  etaSeconds:number;
  basis:'current'|'base'|'average';
  chance?:number;
  oneIn?:number;
}

const safeEta=(remainingXp:number,xpPerHour:number)=>xpPerHour>0&&remainingXp>0?remainingXp/xpPerHour*3600:remainingXp<=0?0:undefined;

export function formatBalanceDuration(seconds:number|undefined){
  if(seconds===undefined||!Number.isFinite(seconds))return '—';
  const value=Math.max(0,Math.round(seconds));
  if(value<60)return '<1m';
  if(value<3600)return Math.max(1,Math.ceil(value/60))+'m';
  if(value<86400){const hours=Math.floor(value/3600),minutes=Math.ceil((value%3600)/60);return minutes?hours+'h '+minutes+'m':hours+'h';}
  const days=Math.floor(value/86400),hours=Math.floor((value%86400)/3600);return hours?days+'d '+hours+'h':days+'d';
}

const GATHERING_IDS=new Set<string>(['mining','woodcutting','fishing','herbalism']);
export function skillLevelPace(state:GameState,skillId:SkillId,xpPerHour:number):LevelPaceProjection{
  const skill=state.skills.find(row=>row.skillId===skillId),level=skill?.level??1,totalXp=skill?.xp??0,within=GATHERING_IDS.has(skillId)?gatheringProgressWithinLevel(totalXp,level):progressWithinLevel(totalXp,level),remainingXp=Math.max(0,within.need-within.current);
  return {label:skillId.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),level,nextLevel:Math.min(100,level+1),current:within.current,need:within.need,remainingXp,progress:within.need>0?Math.max(0,Math.min(1,within.current/within.need)):1,xpPerHour,etaSeconds:safeEta(remainingXp,xpPerHour)};
}

export function skillTargetEta(state:GameState,skillId:SkillId,targetLevel:number,xpPerHour:number){
  const skill=state.skills.find(row=>row.skillId===skillId),goal=Math.max(1,Math.min(100,Math.floor(targetLevel))),remainingXp=Math.max(0,(GATHERING_IDS.has(skillId)?gatheringTotalXpAtLevel(goal):totalXpAtLevel(goal))-(skill?.xp??0));
  return {targetLevel:goal,remainingXp,xpPerHour,etaSeconds:safeEta(remainingXp,xpPerHour)};
}

export function characterLevelPace(state:GameState,xpPerHour:number):LevelPaceProjection{
  const character=state.character,level=character?.level??1,totalXp=character?.xp??0,within=characterProgressWithinLevel(totalXp,level),remainingXp=Math.max(0,within.need-within.current);
  return {label:'Combat',level,nextLevel:Math.min(100,level+1),current:within.current,need:within.need,remainingXp,progress:within.need>0?Math.max(0,Math.min(1,within.current/within.need)):1,xpPerHour,etaSeconds:safeEta(remainingXp,xpPerHour)};
}

export function characterTargetEta(state:GameState,targetLevel:number,xpPerHour:number){
  const goal=Math.max(1,Math.min(100,Math.floor(targetLevel))),remainingXp=Math.max(0,characterTotalXpAtLevel(goal)-(state.character?.xp??0));
  return {targetLevel:goal,remainingXp,xpPerHour,etaSeconds:safeEta(remainingXp,xpPerHour)};
}

/** Current gathering pace mirrors the settlement timeline's independent speed windows. */
export function currentGatheringSpeedFactor(state:GameState,nowMs:number){
 const supply=dailySupplySpeedMultiplier(state,'gathering_speed',0);
 const candy=eventCandyUtilityMultiplier(state,nowMs,'skill');
 const guild=WINTER_HEARTH_GUILD_RELEASED?winterHearthBonusesAt(state.winterHearthBonusWindows??[],nowMs).gatheringSpeedBps:0;
 return (supply+candy-1)*(1+guild/10000)*frostfallRedeemFactor(state.frostfallRedeemWindow,nowMs);
}
function gatheringEssenceRate(state:GameState,definition:GatherDef,actions:number,dropMultiplier:number,methodMultiplier:number,herbLevel:number){
 const herb=definition.skillId==='herbalism';
 const essence=herb?HERBALISM_ESSENCE_BY_ZONE[definition.zoneId]:definition.skillId==='mining'?MINING_ESSENCE_BY_ZONE[definition.zoneId]:undefined;
 const factor=herb?methodMultiplier*herbalismInsightMultiplier(herbLevel):definition.skillId==='mining'?gatheringToolRarityChanceMultiplier(state,'mining')*worldBossGatheringGearEffects(state,'mining').rareChanceMultiplier:1;
 return {rareItemId:essence?.itemId,rareItemsPerHour:essence?actions*Math.min(1,essence.baseChance*factor*dropMultiplier):undefined};
}
export function gatheringBalanceProjection(state:GameState,activity:GatherDef,offlineHours:number,nowMs=Date.now()):GatheringBalanceProjection{
  const affinity=skillAffinityModifiers(state.character?.classId,activity.skillId);
  const environment=environmentForZone(activity.zoneId,nowMs),effect=environmentEffect(activity.skillId,environment),pacing=gatheringPacing(state,activity),permanent=characterPermanentMultipliers(state,nowMs),mastery=professionMasteryMultipliers(activity.id,state.account.professionMasteryByAction?.[activity.id]),rank=professionMasteryRankProgress(activity.id,state.account.professionMasteryByAction?.[activity.id]);
  const herbLevel=state.skills.find(row=>row.skillId==='herbalism')?.level??1,method=activity.skillId==='herbalism'?herbalismMethod(state.character?.herbalismMethodId,herbLevel):undefined;
  const specialtySpeed=activity.skillId==='fishing'?permanent.fishingSpeedMultiplier:activity.skillId==='herbalism'?permanent.herbalismSpeedMultiplier:1;
  const cycleSeconds=clampGatheringActionSeconds(activity.seconds*GATHER_TIME_SCALE*earlyActionTimeScaleForSkill(state.skills,activity.skillId)*pacing.timeMultiplier*effect.actionTimeMultiplier*(method?.actionTimeMultiplier??1)/(permanent.gatheringSpeedMultiplier*currentGatheringSpeedFactor(state,nowMs)*specialtySpeed*mastery.speed*affinity.speedMultiplier*worldBossGatheringGearEffects(state,activity.skillId).rateMultiplier)),actionsPerHour=3600/cycleSeconds;
  const meanItems=(activity.min+activity.max)/2;
  // Settlement now rolls the authored min–max range deterministically per action,
  // so long-run runtime expectation and authored expectation intentionally match.
  const runtimeItemsPerHour=actionsPerHour*meanItems*effect.itemMultiplier*(method?.yieldMultiplier??1)*permanent.gatheringYieldMultiplier*mastery.yield;
  const authoredMeanItemsPerHour=runtimeItemsPerHour;
  const xpPerHour=actionsPerHour*activity.xp*effect.xpMultiplier*(method?.xpMultiplier??1)*permanent.skillXpMultiplier*mastery.xp*affinity.xpMultiplier*gatheringToolSkillXpMultiplier(state,activity.skillId)*worldBossGatheringGearEffects(state,activity.skillId).xpMultiplier*currentActionXpFactor(state,nowMs,'skill'),capActions=Math.floor(Math.max(0,offlineHours)*3600/cycleSeconds);
  const rare=gatheringEssenceRate(state,activity,actionsPerHour,effect.dropChanceMultiplier*permanent.dropChanceMultiplier,method?.rareFindMultiplier??1,herbLevel);
  return {cycleSeconds,actionsPerHour,runtimeItemsPerHour,authoredMeanItemsPerHour,xpPerHour,capActions,capItems:Math.floor(capActions*meanItems*effect.itemMultiplier*(method?.yieldMultiplier??1)*permanent.gatheringYieldMultiplier*mastery.yield),capXp:Math.floor(capActions*activity.xp*effect.xpMultiplier*(method?.xpMultiplier??1)*permanent.skillXpMultiplier*mastery.xp*affinity.xpMultiplier*gatheringToolSkillXpMultiplier(state,activity.skillId)*worldBossGatheringGearEffects(state,activity.skillId).xpMultiplier*currentActionXpFactor(state,nowMs,'skill')),pacing,mastery,rank,masteryBonus:professionMasteryActiveBonusText(state,activity.id),levelPace:skillLevelPace(state,activity.skillId,xpPerHour),herbalismMethod:method,...rare};
}

export function activeGatheringRuntimeProjection(state:GameState,nowMs=Date.now()){
  const activity=state.activity;
  if(!activity||!['mining','woodcutting','fishing','herbalism'].includes(activity.kind))return undefined;
  const definition=activity.kind==='herbalism'?herbalismNodeForActivity(activity.targetId,activity.herbalismPaceVersion):GATHERING.find(row=>row.id===activity.targetId);
  if(!definition)return undefined;
  const affinity=activeSkillAffinity(state,definition.skillId);
  const effect=environmentEffectForActivity(activity).effect,pacing=gatheringPacing(state,definition),permanent=characterPermanentMultipliers(state,nowMs),mastery=professionMasteryMultipliers(definition.id,state.account.professionMasteryByAction?.[definition.id]);
  const herbLevel=state.skills.find(row=>row.skillId==='herbalism')?.level??1,method=definition.skillId==='herbalism'?herbalismMethod(activity.herbalismMethodId??state.character?.herbalismMethodId,herbLevel):undefined;
  const specialtySpeed=definition.skillId==='fishing'?permanent.fishingSpeedMultiplier:definition.skillId==='herbalism'?permanent.herbalismSpeedMultiplier:1;
  const cycleSeconds=clampGatheringActionSeconds(definition.seconds*GATHER_TIME_SCALE*activeEarlyActionTimeScale(activity.earlyPaceTimeScale,state.skills,definition.skillId)*pacing.timeMultiplier*effect.actionTimeMultiplier*(method?.actionTimeMultiplier??1)/(permanent.gatheringSpeedMultiplier*currentGatheringSpeedFactor(state,nowMs)*specialtySpeed*mastery.speed*affinity.speedMultiplier*worldBossGatheringGearEffects(state,definition.skillId).rateMultiplier));
  const actionsPerHour=3600/cycleSeconds,meanItems=(definition.min+definition.max)/2;
  return {
    definition,
    cycleSeconds,
    actionsPerHour,
    itemsPerHour:actionsPerHour*meanItems*effect.itemMultiplier*(method?.yieldMultiplier??1)*permanent.gatheringYieldMultiplier*mastery.yield,
    xpPerHour:actionsPerHour*definition.xp*effect.xpMultiplier*(method?.xpMultiplier??1)*permanent.skillXpMultiplier*mastery.xp*affinity.xpMultiplier*gatheringToolSkillXpMultiplier(state,definition.skillId)*worldBossGatheringGearEffects(state,definition.skillId).xpMultiplier*currentActionXpFactor(state,nowMs,'skill'),
    herbalismMethod:method,...gatheringEssenceRate(state,definition,actionsPerHour,effect.dropChanceMultiplier*permanent.dropChanceMultiplier,method?.rareFindMultiplier??1,herbLevel),
  };
}

/** Input seconds/XP exclude supply and seasonal bonuses. Forge shares the speed supply with the primary activity. */
export function craftingPaceProjection(state:GameState,recipe:Recipe,cycleSeconds:number,xpPerCraft:number,outputPerCraft=recipe.output.quantity,mode:'batch'|'forge'='batch',nowMs=Date.now()):CraftingPaceProjection{
  const primaryCrafting=state.activity?.kind==='alchemy'||state.activity?.kind==='processing';
  const supplySpeed=mode==='forge'&&primaryCrafting?1:dailySupplySpeedMultiplier(state,'crafting_speed',0);
  const seconds=Math.max(.1,cycleSeconds/supplySpeed),xp=Math.max(0,xpPerCraft)*currentActionXpFactor(state,nowMs,'skill',mode!=='forge'),craftsPerHour=3600/seconds,xpPerHour=craftsPerHour*xp,outputPerHour=craftsPerHour*Math.max(0,outputPerCraft);
  return {cycleSeconds:seconds,craftsPerHour,outputPerHour,xpPerCraft:xp,xpPerHour,levelPace:skillLevelPace(state,recipe.skillId,xpPerHour)};
}

export function combatBaselineProjection(monster:MonsterDef):CombatBaselineProjection{
  const cycleSeconds=Math.max(.1,monster.secondsPerKill*COMBAT_TIME_SCALE),killsPerHour=3600/cycleSeconds;
  return {cycleSeconds,killsPerHour,xpPerHour:killsPerHour*monster.xp*characterCombatXpScale(monster.level,!!monster.boss),goldPerHour:killsPerHour*monster.gold};
}

export function dropExpectation(chance:number,min:number,max:number,killsPerHour:number):DropExpectation{
  const normalizedChance=Math.max(0,Math.min(1,chance)),oneIn=normalizedChance>0?1/normalizedChance:Number.POSITIVE_INFINITY,meanQuantity=(Math.max(0,min)+Math.max(min,max))/2,findsPerHour=killsPerHour*normalizedChance;
  return {chance:normalizedChance,oneIn,expectedQuantityPerHour:findsPerHour*meanQuantity,averageFindSeconds:findsPerHour>0?3600/findsPerHour:Number.POSITIVE_INFINITY};
}

export function acquisitionProjectionForDestination(state:GameState,itemId:string,quantity:number,destination:WorkingTowardDestination):AcquisitionProjection|undefined{
  const needed=Math.max(0,quantity);if(!needed)return undefined;
  if(destination.kind==='skills'&&destination.actionId){
    const activity=[...GATHERING,...HERB_NODES].find(row=>row.id===destination.actionId);
    if(!activity)return undefined;
    const pace=gatheringBalanceProjection(state,activity,1);
    const rate=activity.itemId===itemId?pace.runtimeItemsPerHour:pace.rareItemId===itemId?(pace.rareItemsPerHour??0):0;
    return rate>0?{sourceKind:'gathering',sourceId:activity.id,quantityPerHour:rate,etaSeconds:needed/rate*3600,basis:'current'}:undefined;
  }
  if(destination.kind==='combat'){
    const monster=MONSTERS.find(row=>row.id===destination.monsterId),drop=monster?.drops.find(row=>row.itemId===itemId);
    if(!monster||!drop)return undefined;
    const hunt=!monster.boss?combatSustainProjection(state,monster.id):undefined;
    const combat=hunt??combatBaselineProjection(monster);
    const weather=state.activity?.kind==='combat'&&state.activity.targetId===monster.id?environmentEffectForActivity(state.activity).effect:environmentEffect('combat',environmentForZone(monster.zone));
    const expectation=dropExpectation(drop.chance*(hunt?weather.dropChanceMultiplier*characterPermanentMultipliers(state).dropChanceMultiplier:1),drop.min,drop.max,combat.killsPerHour),rate=expectation.expectedQuantityPerHour;
    return rate>0?{sourceKind:'combat',sourceId:monster.id,quantityPerHour:rate,etaSeconds:needed/rate*3600,basis:hunt?'current':'base',chance:expectation.chance,oneIn:expectation.oneIn}:undefined;
  }
  if(destination.kind==='dungeon'&&destination.dungeonId){
    const source=dungeonMaterialSourcesForItem(itemId).find(row=>row.dungeonId===destination.dungeonId);
    if(!source||source.expectedMinutes<=0||source.chance<=0)return undefined;
    const clearsPerHour=60/source.expectedMinutes,rate=clearsPerHour*source.chance;
    return {sourceKind:'dungeon',sourceId:source.dungeonId,quantityPerHour:rate,etaSeconds:needed/rate*3600,basis:'average',chance:source.chance,oneIn:1/source.chance};
  }
  return undefined;
}

export function acquisitionEstimateLabel(projection:AcquisitionProjection){
  const basis=projection.basis==='current'?'current pace':projection.basis==='base'?'base pace':'average clears';
  return `~${formatBalanceDuration(projection.etaSeconds)} · ${basis}`;
}

export type DropPaceBand='frequent'|'progression'|'chase'|'long_chase';
export function dropPaceBand(averageFindSeconds:number):{band:DropPaceBand;label:string}{
  if(!Number.isFinite(averageFindSeconds)||averageFindSeconds>=12*3600)return {band:'long_chase',label:'LONG CHASE'};
  if(averageFindSeconds>=90*60)return {band:'chase',label:'CHASE'};
  if(averageFindSeconds>=10*60)return {band:'progression',label:'PROGRESSION'};
  return {band:'frequent',label:'FREQUENT'};
}

export type ActivityProgressKind='combat'|'gathering'|'crafting'|'training'|'exploration'|'faith';
export function activityProgressFeedback(kind:ActivityProgressKind,progress:number){
 const p=Math.max(0,Math.min(1,progress));
 if(kind==='combat')return p<.25?'Tracking the target…':p<.65?'Trading blows…':p<.92?'Pressing the advantage…':'Finishing the encounter…';
 if(kind==='crafting')return p<.25?'Preparing materials…':p<.7?'Crafting in progress…':p<.95?'Finishing the work…':'Quality check…';
 if(kind==='training')return p<.25?'Warming up…':p<.7?'Practicing technique…':p<.95?'Refining form…':'Completing the drill…';
 if(kind==='exploration')return p<.25?'Setting out…':p<.7?'Surveying the route…':p<.95?'Following the trail…':'Completing the route…';
 if(kind==='faith')return p<.25?'Beginning practice…':p<.7?'Maintaining focus…':p<.95?'Deepening devotion…':'Completing the practice…';
 return p<.25?'Preparing tools…':p<.7?'Working the resource…':p<.95?'Finishing the action…':'Packing the yield…';
}

export function activeActivityLevelPace(state:GameState,xpPerHour:number):LevelPaceProjection|undefined{
  const activity=state.activity;if(!activity)return undefined;
  if(activity.kind==='combat')return characterLevelPace(state,xpPerHour);
  const gather=[...GATHERING,...HERB_NODES].find(row=>row.id===activity.targetId);
  if(gather)return skillLevelPace(state,gather.skillId as GatheringSkillId,xpPerHour);
  if(activity.kind==='processing'&&activity.processing)return skillLevelPace(state,activity.processing.skillId,xpPerHour);
  if(activity.kind==='alchemy'||activity.kind==='exploration'||activity.kind==='faith')return skillLevelPace(state,activity.kind as SkillId,xpPerHour);
  return undefined;
}
