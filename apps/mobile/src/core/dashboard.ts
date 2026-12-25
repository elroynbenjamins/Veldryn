import {activeEarlyActionTimeScale} from './early-action-pacing';
import {MONSTERS} from '../content/monsters';
import {QUESTS} from '../content/quests';
import {itemDef} from '../content/items';
import {GATHERING} from '../content/skills';
import {WORLD_ZONES} from '../content/world-map';
import {HERB_NODES,herbalismMethod} from '../content/herbalism';
import {savedAlchemyRecipeDef} from '../content/alchemy';
import {explorationRoute} from '../content/exploration';
import {FAITH_TIERS} from '../content/faith';
import {GameState} from './types';
import {activeCombatRuntimeProjection,effectiveStats,GATHER_TIME_SCALE} from './game';
import {characterPermanentMultipliers} from './permanent-boosts';
import {currentActionXpFactor} from './seasonal-action-xp';
import {dailySupplySpeedMultiplier} from './daily-supplies';
import {mealSpeedFactor} from './meal-buffs';
import {explorationScoutingSpeedMultiplier} from '../content/exploration';
import {classCombatStyle} from './class-combat';
import {environmentEffectForActivity} from './world-weather';
import {gatheringPacing} from './gathering-tools';
import {clampGatheringActionSeconds} from './gathering-tool-rolls';
import {worldBossGatheringGearEffects} from './world-boss-gathering-gear';
import {companionCombatContribution} from './combat-companions';
import {combatReadiness,encounterDifficulty} from './combat-presentation';
import {monsterMastery} from './monster-mastery';
import {dailySuppliesHomeSummary} from './daily-supplies-home';
import {contractBoardSummary} from './contract-board-summary';
import {newlyUnlockedGameGuide} from './onboarding';
import {eventReadyClaimCount,eventCandyUtilityMultiplier} from './live-events';
import {activeDungeonCandyBonus} from './dungeon-candy';
import {equipmentCraftQueueModel} from './equipment-crafting-queue';
import {scoutingReportsReady} from './scouting-reports';
import {companionAttentionSummary} from './companion-attention';
import {earlyFeatureUnlocked} from './feature-unlocks';
import {activeGatheringRuntimeProjection,currentGatheringSpeedFactor} from './balance-projection';
const COMBAT_SPEED_MIN=.68;
const COMBAT_SPEED_MAX=1.3;
const COMBAT_TIME_SCALE=1.16;
const COMBAT_EXPECTED_SCALE=1.3;

export type DashboardDestination='World'|'Skills'|'Inventory'|'Quests'|'Character'|'Settings';
export interface DashboardRecommendation{title:string;detail:string;button:string;destination:DashboardDestination;zoneId?:string;priority:'urgent'|'progress'|'upgrade'}
export type HomeReadyKind='scouting'|'quests'|'daily'|'events'|'forge'|'weekly'|'companions';
export interface HomeSessionReadyAction{kind:HomeReadyKind;title:string;detail:string;button:string}
export interface HomeSessionSummary{
 readyTotal:number;
 storyRewards:number;
 dailyReady:boolean;
 eventRewards:number;
 weeklyComplete:number;
 weeklyTotal:number;
 weeklyRewards:number;
 forgeReady:number;
 scoutingReady:number;
 companionAttention:number;
 newUnlocks:number;
 primaryReady?:HomeSessionReadyAction;
}
export function homeSessionSummary(state:GameState,nowMs=Date.now()):HomeSessionSummary{
 const storyRewards=state.quests.filter(row=>row.status==='complete').length;
 const dailyUnlocked=earlyFeatureUnlocked(state,'dailySupplies'),eventUnlocked=earlyFeatureUnlocked(state,'events'),contractsUnlocked=earlyFeatureUnlocked(state,'contracts'),companionsUnlocked=earlyFeatureUnlocked(state,'companions');
 const dailyReady=dailyUnlocked&&dailySuppliesHomeSummary(state,nowMs).canClaim;
 const eventRewards=eventUnlocked?eventReadyClaimCount(state,nowMs):0;
 const weekly=contractsUnlocked?contractBoardSummary(state,nowMs):{complete:0,total:0} as ReturnType<typeof contractBoardSummary>,weeklyRewards=0,forgeReady=equipmentCraftQueueModel(state,nowMs).ready,scoutingReady=scoutingReportsReady(state,nowMs),companionSummary=companionsUnlocked?companionAttentionSummary(state,nowMs):undefined,companionAttention=companionSummary?companionSummary.expeditionClaims+companionSummary.bondRewards+companionSummary.ascensions+companionSummary.sanctuaryClaims+companionSummary.codexClaims+companionSummary.monthlyTrialClaims:0,newUnlocks=newlyUnlockedGameGuide(state).length;
 const readyTotal=storyRewards+(dailyReady?1:0)+eventRewards+forgeReady+scoutingReady+weeklyRewards+companionAttention;
 const primaryReady:HomeSessionReadyAction|undefined=forgeReady
  ?{kind:'forge',title:forgeReady===1?'Forge craft ready':forgeReady+' Forge crafts ready',detail:'Completed Forge jobs are waiting to be claimed and may be occupying ready capacity.',button:'Open Forge'}
  :scoutingReady
   ?{kind:'scouting',title:scoutingReady===1?'Scouting report ready':'Scouting reports ready',detail:'Collect your rewards in Exploration',button:'Open Exploration'}
  :storyRewards
   ?{kind:'quests',title:storyRewards===1?'Story reward ready':storyRewards+' story rewards ready',detail:'Claim completed Asterfall chapters to unlock the next story beat.',button:'Open Journal'}
   :dailyReady
     ?{kind:'daily',title:'Daily Supplies ready',detail:"Today's account-wide supply claim is available.",button:'Open Daily Supplies'}
     :eventRewards
      ?{kind:'events',title:eventRewards===1?'Event reward ready':eventRewards+' event rewards ready',detail:'Your active event has claimable rewards or gifts.',button:'Open Event'}
      :companionAttention
       ?{kind:'companions',title:companionAttention===1?'Companion action ready':companionAttention+' Companion actions ready',detail:'Companion rewards, training, Ascension or Sanctuary progression can be handled now.',button:'Open Companions'}
       :undefined;
 return {readyTotal,storyRewards,dailyReady,eventRewards,weeklyComplete:weekly.complete,weeklyTotal:weekly.total,weeklyRewards,forgeReady,scoutingReady,companionAttention,newUnlocks,primaryReady};
}

/** A single, deterministic next-step recommendation for the home screen. */
export function dashboardRecommendation(state:GameState):DashboardRecommendation{
  const c=state.character;
  if(!c)return {title:'Create your hero',detail:'Choose a class to begin.',button:'Create character',destination:'Character',priority:'progress'};
  if(state.overflow.stacks.length)return {title:'Overflow needs attention',detail:`${state.overflow.stacks.length} reward stack${state.overflow.stacks.length===1?' is':'s are'} waiting. Move them before the 72-hour hold expires.`,button:'Manage rewards',destination:'Inventory',priority:'urgent'};
  if(c.currentHp<=Math.max(5,Math.floor(effectiveStats(state).hp*.35)))return {title:'Recover before hunting',detail:'Your health is low. Eat food or equip a stronger ration before continuing combat.',button:'Open food & gear',destination:'Inventory',priority:'urgent'};
  const carriedFood=state.inventory.stacks.filter(stack=>itemDef(stack.itemId).type==='food').reduce((sum,stack)=>sum+stack.quantity,0);
  if(carriedFood<=2){
    const bankedFood=state.bank.stacks.filter(stack=>itemDef(stack.itemId).type==='food').reduce((sum,stack)=>sum+stack.quantity,0);
    if(bankedFood>0)return {title:'Restock combat sustain',detail:`Only ${carriedFood} carried food portion${carriedFood===1?' remains':'s remain'}. Withdraw cooked food before a long hunt; auto-eat only uses Inventory.`,button:'Withdraw food',destination:'Inventory',priority:'upgrade'};
    return {title:'Restock combat sustain',detail:'Catch local fish, gather cooking fuel, and cook more food before a long hunt. Healing companions help, but tougher hunts still need provisions.',button:'Open Fishing & Cooking',destination:'Skills',priority:'upgrade'};
  }
  const active=state.quests.find(q=>q.status==='active'),def=QUESTS.find(q=>q.id===active?.questId);
  if(def?.kind==='kills'&&def.targetId){const monster=MONSTERS.find(m=>m.id===def.targetId);if(monster&&state.unlockedMonsterIds.includes(monster.id)){const zoneId=WORLD_ZONES.find(zone=>zone.name===monster.zone)?.id;return {title:`Continue: ${def.name}`,detail:`Hunt ${monster.name} in ${monster.zone} · ${Math.max(0,def.required-(active?.progress??0))} remaining.`,button:'Open hunting ground',destination:'World',zoneId,priority:'progress'}}}
  if(def?.kind==='item')return {title:`Continue: ${def.name}`,detail:def.description,button:'Gather materials',destination:'Skills',priority:'progress'};
  if(def?.kind==='skillLevel'||def?.kind==='gather')return {title:`Continue: ${def.name}`,detail:def.description,button:'Train a skill',destination:'Skills',priority:'progress'};
  if(def?.kind==='equip')return {title:`Continue: ${def.name}`,detail:def.description,button:'Review equipment',destination:'Inventory',priority:'upgrade'};
  if(def?.kind==='level'){const remaining=Math.max(0,def.required-c.level);return {title:`Continue: ${def.name}`,detail:`Reach character level ${def.required}${remaining?` · ${remaining} level${remaining===1?'':'s'} remaining`:''}. Keep collecting combat rewards and improving your gear.`,button:'Choose a hunt',destination:'World',priority:'progress'}}
  if(def?.kind==='boss')return {title:'Prepare for the Fallen Knight',detail:'Improve your equipment, food, and mastery before the milestone battle.',button:'Review character',destination:'Character',priority:'upgrade'};
  // Recommend only hunts the character may start now; an unlocked route to a far stronger monster is not a next step.
  const next=MONSTERS.filter(m=>!m.boss&&m.unlockLevel<=c.level&&state.unlockedMonsterIds.includes(m.id)&&encounterDifficulty(combatReadiness(state,m).percent)==='easy').sort((a,b)=>b.level-a.level)[0];
  return next?{title:'Push your combat level',detail:`${next.name} is your strongest unlocked target in ${next.zone}.`,button:'Choose a hunt',destination:'World',zoneId:next.zone,priority:'progress'}:{title:'Build your first supplies',detail:'Gather materials and craft your first upgrade.',button:'Open skills',destination:'Skills',priority:'upgrade'};
}

/** Stable between real-time boost boundaries; activity-clock charges update through the state revision.
 * This allows a ticking HUD to refresh rates at expiry without re-sampling combat every second. */
export function activityRateClockKey(state:GameState,nowMs:number){
 const dungeon=activeDungeonCandyBonus(state.character,nowMs);
 return [currentActionXpFactor(state,nowMs,'skill'),currentActionXpFactor(state,nowMs,'combat'),currentGatheringSpeedFactor(state,nowMs),eventCandyUtilityMultiplier(state,nowMs,'combat'),dungeon?.buffTarget??'',dungeon?.percent??0].join(':');
}

export function activityCycleSeconds(state:GameState,nowMs=Date.now()){
  // Timed crafting reserves its actual cycle duration at start. The generic
  // gathering fallback is not valid for processing (and can show ~1s/craft).
  if(state.activity?.kind==='processing'&&state.activity.processing)return state.activity.processing.cycleSeconds/dailySupplySpeedMultiplier(state,'crafting_speed',0);
  // Gathering uses mastery, class affinity and active tool speed. Keep the
  // dashboard timer on the exact same runtime projection as the rate display.
  const gatheringRuntime=activeGatheringRuntimeProjection(state,nowMs);
  if(gatheringRuntime)return gatheringRuntime.cycleSeconds;
  const target=state.activity?.targetId;
  const monster=MONSTERS.find(m=>m.id===target),gathering=[...GATHERING,...HERB_NODES].find(g=>g.id===target);
  const brew=state.activity?.kind==='alchemy'?savedAlchemyRecipeDef(target??''):undefined;
  const route=state.activity?.kind==='exploration'?explorationRoute(target??''):undefined;
  const faith=state.activity?.kind==='faith'?FAITH_TIERS.find(row=>row.id===target):undefined;
  if(state.activity?.kind==='alchemy')return (state.activity.brew?.cycleSeconds??brew?.seconds??1)/dailySupplySpeedMultiplier(state,'crafting_speed',0);
  if(route)return route.seconds*activeEarlyActionTimeScale(state.activity?.earlyPaceTimeScale,state.skills,'exploration')/(mealSpeedFactor(state.character,'noncombat')*explorationScoutingSpeedMultiplier(state.skills.find(skill=>skill.skillId==='exploration')?.level??1));
  if(faith)return faith.seconds/mealSpeedFactor(state.character,'noncombat');
  const modifiers=characterPermanentMultipliers(state,nowMs);
  const environmentMultiplier=state.activity?environmentEffectForActivity(state.activity).effect.actionTimeMultiplier:1;
  if(!monster){const specialty=gathering?.skillId==='fishing'?modifiers.fishingSpeedMultiplier:gathering?.skillId==='herbalism'?modifiers.herbalismSpeedMultiplier:1,herbLevel=state.skills.find(row=>row.skillId==='herbalism')?.level??1,method=gathering?.skillId==='herbalism'?herbalismMethod(state.activity?.herbalismMethodId??state.character?.herbalismMethodId,herbLevel):undefined;return clampGatheringActionSeconds(((gathering?.seconds??1)*GATHER_TIME_SCALE*(gathering?activeEarlyActionTimeScale(state.activity?.targetId===gathering.id?state.activity?.earlyPaceTimeScale:undefined,state.skills,gathering.skillId):1)*(gathering?gatheringPacing(state,gathering).timeMultiplier:1)*environmentMultiplier*(method?.actionTimeMultiplier??1))/(modifiers.gatheringSpeedMultiplier*specialty*(gathering?worldBossGatheringGearEffects(state,gathering.skillId).rateMultiplier:1)));}
  // Damage-driven hunts use their real seeded strike plan rather than an
  // authored timer in every released region.
  if(state.activity?.kind==='combat'&&!monster.boss){
    const live=activeCombatRuntimeProjection(state,nowMs);
    if(live)return live.killCycleSeconds;
  }
  const stats=effectiveStats(state),expected=monster.attack*1.2+monster.defense*.8+monster.level*2.2;
  const boostedPower=Math.max(1,Math.round(stats.power));
  const adjustedExpected=(expected*COMBAT_EXPECTED_SCALE);
  const speed=Math.max(COMBAT_SPEED_MIN,Math.min(COMBAT_SPEED_MAX,boostedPower/Math.max(1,adjustedExpected)))*classCombatStyle(state.character!.classId).speedMultiplier*(1+stats.haste)/1.05;
  return monster.secondsPerKill*COMBAT_TIME_SCALE*environmentMultiplier/(speed*companionCombatContribution(state).outputMultiplier*(1+monsterMastery(state,monster.id).damageBonus));
}
export function activityRate(state:GameState,nowMs=Date.now()){
  const gatheringRuntime=activeGatheringRuntimeProjection(state,nowMs);
  if(gatheringRuntime)return {actionsPerHour:gatheringRuntime.actionsPerHour,xpPerHour:gatheringRuntime.xpPerHour,goldPerHour:0};
  const target=state.activity?.targetId;
  const monster=MONSTERS.find(m=>m.id===target),gathering=[...GATHERING,...HERB_NODES].find(g=>g.id===target);
  const route=state.activity?.kind==='exploration'?explorationRoute(target??''):undefined;
  const faith=state.activity?.kind==='faith'?FAITH_TIERS.find(row=>row.id===target):undefined;
  const multipliers=characterPermanentMultipliers(state,nowMs);
  const activeHunt=monster&&!monster.boss&&state.activity?.kind==='combat'?activeCombatRuntimeProjection(state,nowMs):undefined;
  const seconds=activeHunt?.killCycleSeconds??activityCycleSeconds(state,nowMs),actions=Math.floor(3600/Math.max(.1,seconds));
  const skillXpFactor=currentActionXpFactor(state,nowMs,'skill');
  if(state.activity?.kind==='alchemy'&&state.activity.brew)return {actionsPerHour:actions,xpPerHour:Math.floor(actions*state.activity.brew.xpPerBatch*skillXpFactor),goldPerHour:0};
  // Use the paid reservation's XP snapshot, not the generic gathering XP (zero
  // for processing recipes). This is display-only; settlement is unchanged.
  if(state.activity?.kind==='processing'&&state.activity.processing)return {actionsPerHour:actions,xpPerHour:Math.floor(actions*state.activity.processing.xpPerBatch*skillXpFactor),goldPerHour:0};
  if(route)return {actionsPerHour:actions,xpPerHour:Math.floor(actions*route.xp*multipliers.skillXpMultiplier*skillXpFactor),goldPerHour:0};
  if(faith)return {actionsPerHour:actions,xpPerHour:Math.floor(actions*faith.xp*skillXpFactor),goldPerHour:0};
  const effect=state.activity?environmentEffectForActivity(state.activity).effect:undefined;
  const baseXp=monster?.xp??gathering?.xp??0,baseGold=monster?monster.gold:0,herbLevel=state.skills.find(row=>row.skillId==='herbalism')?.level??1,method=gathering?.skillId==='herbalism'?herbalismMethod(state.activity?.herbalismMethodId??state.character?.herbalismMethodId,herbLevel):undefined;
  const xpMultiplier=(effect?.xpMultiplier??1)*(method?.xpMultiplier??1)*(monster?multipliers.characterXpMultiplier*currentActionXpFactor(state,nowMs,'combat'):multipliers.skillXpMultiplier*skillXpFactor);
  const goldMultiplier=(effect?.goldMultiplier??1)*(monster?multipliers.goldMultiplier:1);
  return {actionsPerHour:actions,xpPerHour:activeHunt?Math.floor(activeHunt.xpPerHour):Math.floor(actions*baseXp*xpMultiplier),goldPerHour:activeHunt?Math.floor(activeHunt.goldPerHour):monster?Math.floor(actions*baseGold*goldMultiplier):0};
}


export function campaignProgressSummary(state:GameState){
  const claimed=state.quests.filter(row=>row.status==='claimed').length;
  const ready=state.quests.filter(row=>row.status==='complete').length;
  const current=state.quests.find(row=>row.status==='active'||row.status==='complete');
  const currentIndex=current?QUESTS.findIndex(def=>def.id===current.questId):-1;
  const currentDef=currentIndex>=0?QUESTS[currentIndex]:undefined;
  const fallenKnightDef=QUESTS.find(def=>def.id==='QST_014');
  const fallenKnightIndex=fallenKnightDef?QUESTS.indexOf(fallenKnightDef):-1;
  const bossDefeated=state.defeatedBossIds.includes('FALLEN_KNIGHT');
  const chapter=currentIndex>=0?currentIndex+1:Math.min(QUESTS.length,claimed+1);
  const campaignPct=Math.round(Math.min(1,claimed/Math.max(1,QUESTS.length))*100);
  return {
    claimed,
    total:QUESTS.length,
    ready,
    chapter,
    currentTitle:currentDef?.name??(claimed>=QUESTS.length?'Asterfall complete':'Next chapter'),
    campaignPct,
    fallenKnightChapter:fallenKnightIndex>=0?fallenKnightIndex+1:14,
    bossDefeated,
    bossReady:!!state.character&&state.character.level>=25,
    level:state.character?.level??0,
  };
}
