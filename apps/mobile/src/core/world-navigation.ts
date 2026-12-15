import {MONSTERS,monsterRewardDisplayV2,REGIONAL_CHAPTER_NEW_MONSTER_IDS,type MonsterDef} from '../content/monsters';
import {WORLD_ZONES,type WorldZoneDef,worldZoneInDevelopment} from '../content/world-map';
import {SUNSCAR_CHAPTER_IDS,FROSTMARCH_CHAPTER_IDS,WORLD_CHAPTER_GROUPS} from '../content/world-chapters';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {GameState} from './types';
import {ITEMS} from '../content/items';
import {EXPLORATION_ROUTES} from '../content/exploration';

export type RegionTravelAvailability='available'|'locked'|'inDevelopment';
const FIRST_CHAPTER_BOSS_ID='FALLEN_KNIGHT';
const POST_CHAPTER_ONE_REGIONS=new Set([...SUNSCAR_CHAPTER_IDS,...FROSTMARCH_CHAPTER_IDS,'ASHLANDS']);
const REGION_SCOUT_REQUIREMENTS:Partial<Record<string,string>>={
 OLD_MINES:'SCOUT_IRONWOOD',
 KINGS_ROAD:'SCOUT_OLD_MINES',
 SAFFRON_GATE:'SCOUT_KINGS_ROAD',
 SCORCHWIND_FLATS:'SCOUT_SUNSCAR',
 MIRAGE_BASIN:'SCOUT_SUNSCAR_SCORCHWIND',
 TYRANTS_CROWN:'SCOUT_SUNSCAR_MIRAGE',
 THAWGATE:'SCOUT_SUNSCAR_CROWN',
 WHITEPINE_REACH:'SCOUT_FROSTMARCH',
 SHIVERLAKE:'SCOUT_FROSTMARCH_WHITEPINE',
 WYRMSPINE:'SCOUT_FROSTMARCH_SHIVERLAKE',
 ASHLANDS:'SCOUT_FROSTMARCH_WYRMSPINE',
};
const RETAINED_VISIT_IDS=new Set([...SUNSCAR_CHAPTER_IDS,...FROSTMARCH_CHAPTER_IDS]);
/** Whether the character has already been as far as `zone` and is merely backtracking.
 *
 * A retained visit waives the level, Fallen Knight and scouting gates, so the evidence has
 * to be about this zone, not about its chapter. Accepting any sibling region of the same
 * chapter let a character who had only just earned the chapter's first region travel
 * straight to its last: at Level 26 in Saffron Gate, Tyrant's Crown (Level 44) opened with
 * three chained scouting routes skipped, and one unlocked monster anywhere in the chapter
 * did the same from outside it entirely. WORLD_ZONES is in progression order, so a current
 * location at or beyond the zone is the test that actually means "has been here".
 */
function retainedRegionalVisit(state:GameState,zone:WorldZoneDef){
  if(!RETAINED_VISIT_IDS.has(zone.id))return false;
  const order=(id?:string|null)=>WORLD_ZONES.findIndex(row=>row.id===id);
  // Saves older than the sub-area promotion persist the chapter ID itself; such a save was
  // standing in what is now the chapter's first region, so read it as that region.
  const here=WORLD_CHAPTER_GROUPS.find(chapter=>chapter.id===state.currentRegionId)?.regionIds[0]??state.currentRegionId;
  if(here===zone.id)return true;
  const position=order(here);
  // Still generous for a later chapter: being in Ashlands retains all of Frostmarch.
  if(position>=0&&position>order(zone.id))return true;
  // Combat mastery proves a region was reached even when travel flags were dropped by an
  // older client or a roster migration, but only for the zone whose monsters were fought.
  return MONSTERS.some(monster=>monster.zone===zone.name
    &&(state.unlockedMonsterIds??[]).includes(monster.id));
}
export function regionTravelLockReason(state:GameState,zone:WorldZoneDef){
  if(worldZoneInDevelopment(zone))return zone.name+' is still in development';
  // Future Ashlands release still requires its own normal route/level gates.
  // A journal milestone on a different hero is not a Frost Wyrm clear.
  if(zone.id==='ASHLANDS'&&!(state.defeatedBossIds??[]).includes('BOSS_003'))return 'Defeat the Frost Wyrm to unlock Ashlands';
  const level=state.character?.level??1;
  const retainedVisit=retainedRegionalVisit(state,zone);
  if(level<zone.minLevel&&!retainedVisit)return `Reach Level ${zone.minLevel} to travel to ${zone.name}`;
  if(POST_CHAPTER_ONE_REGIONS.has(zone.id)&&!(state.defeatedBossIds??[]).includes(FIRST_CHAPTER_BOSS_ID)&&!retainedVisit)return `Defeat the Fallen Knight to unlock ${zone.name}`;
  const routeId=REGION_SCOUT_REQUIREMENTS[zone.id];
  if(routeId&&!(state.exploredRouteIds??[]).includes(routeId)&&!retainedVisit){
    const source=routeId.replace(/^SCOUT_/,'').replace(/_/g,' ').toLowerCase().replace(/\b\w/g,char=>char.toUpperCase());
    return `Complete ${source} scouting to discover the route to ${zone.name}`;
  }
  return undefined;
}
export function regionTravelAvailability(state:GameState,zone:WorldZoneDef):RegionTravelAvailability{
  if(worldZoneInDevelopment(zone))return 'inDevelopment';
  return regionTravelLockReason(state,zone)?'locked':'available';
}
/**
 * A character retains every ordinary encounter from the furthest released region
 * they have unlocked. Saved unlock flags are evidence, not an exhaustive access
 * control list: older clients and roster migrations sometimes omitted entries.
 *
 * Never inspect the account's otherCharacters here; their progress is separate.
 * Combat mastery also proves a region was previously reached after backtracking.
 */
export function furthestUnlockedCombatZone(state:GameState):WorldZoneDef|undefined{
  if(!state.character)return undefined;
  const released=WORLD_ZONES.filter(zone=>!worldZoneInDevelopment(zone));
  let highest=0;
  const consider=(id:string)=>{
    const index=released.findIndex(zone=>zone.id===id);
    if(index>highest)highest=index;
  };
  for(const zone of released){
    if(regionTravelAvailability(state,zone)==='available')consider(zone.id);
  }
  consider(state.currentRegionId);
  const known=new Set(state.unlockedMonsterIds??[]);
  if(state.activity?.kind==='combat')known.add(state.activity.targetId);
  for(const monster of MONSTERS){
    if(!monster.boss&&known.has(monster.id)){
      const zone=released.find(zone=>zone.name===monster.zone);
      if(zone)consider(zone.id);
    }
  }
  return released[highest];
}

/** All regular monsters through the character's highest unlocked released zone. */
export function cumulativeMonsterUnlockIds(state:GameState):string[]{
  const furthest=furthestUnlockedCombatZone(state);
  const original=state.unlockedMonsterIds??[];
  if(!furthest)return original;
  const released=WORLD_ZONES.filter(zone=>!worldZoneInDevelopment(zone));
  // Sunscar and Frostmarch were single regions before their play areas were
  // promoted. Reaching any region of the chapter keeps the whole chapter's
  // original roster, exactly as reaching the old region did.
  const chapterIds=SUNSCAR_CHAPTER_IDS.has(furthest.id)?SUNSCAR_CHAPTER_IDS:FROSTMARCH_CHAPTER_IDS.has(furthest.id)?FROSTMARCH_CHAPTER_IDS:undefined;
  const maxIndex=released.reduce((highest,zone,index)=>zone.id===furthest.id||chapterIds?.has(zone.id)?Math.max(highest,index):highest,-1);
  const level=state.character?.level??0;
  // Only the eight new encounters follow staged level gates. The old roster
  // remains cumulative for returning characters and migrated save files.
  const eligible=MONSTERS.filter(monster=>!monster.boss
   &&(!REGIONAL_CHAPTER_NEW_MONSTER_IDS.has(monster.id)||level>=monster.unlockLevel)
   &&released.some((zone,index)=>index<=maxIndex&&zone.name===monster.zone)).map(monster=>monster.id);
  return [...new Set([...original,...eligible])];
}

/** Heal old persisted flags on loading and on every character switch/commit. */
export function restoreCumulativeMonsterUnlocks(state:GameState):GameState{
  const ids=cumulativeMonsterUnlockIds(state);
  const old=state.unlockedMonsterIds??[];
  return ids.length===old.length&&ids.every((id,index)=>id===old[index])?state:{...state,unlockedMonsterIds:ids};
}

export function nextRegionUnlock(level:number){
  return WORLD_ZONES.filter(zone=>!worldZoneInDevelopment(zone)&&zone.minLevel>level).sort((a,b)=>a.minLevel-b.minLevel)[0];
}
export function regionEncounters(state:GameState,zoneName:string,query:string,availableOnly:boolean){
  const search=query.trim().toLowerCase();
  const zone=WORLD_ZONES.find(zone=>zone.name===zoneName);
  if(zone&&worldZoneInDevelopment(zone))return [];
  const regionId=zone?.id;
  const encounters=MONSTERS.filter(monster=>monster.zone===zoneName&&monster.name.toLowerCase().includes(search)&&(!availableOnly||encounterUnlocked(state,monster)));
  // Authoring order differs from level order in Mirage Basin and Whitepine Reach.
  // Show the easiest enemy first in the new 25-level chapters; do not
  // rearrange the historical Asterfall hunt list or its tutorial order.
  return (regionId&&SUNSCAR_CHAPTER_IDS.has(regionId))||(regionId&&FROSTMARCH_CHAPTER_IDS.has(regionId))
    ?encounters.sort((a,b)=>a.level-b.level||a.unlockLevel-b.unlockLevel||a.id.localeCompare(b.id))
    :encounters;
}
export type EncounterLockRequirement=
  |{kind:'level';level:number}
  |{kind:'exploration';routeId:string;routeName:string}
  |{kind:'story'}
  |{kind:'regionProgression'};
export function encounterLockRequirement(state:GameState,monster:MonsterDef):EncounterLockRequirement|undefined{
  const region=WORLD_ZONES.find(zone=>zone.name===monster.zone),level=state.character?.level??0;
  // Authored future-region encounters must stay unplayable even when old save
  // data contains their unlock IDs or the character is above the level gate.
  if(region&&worldZoneInDevelopment(region))return {kind:'regionProgression'};
  // New regional enemies must never be farmable before their authored unlock,
  // even if a legacy snapshot already contains their ID or the region is open.
  // This is intentionally narrower than changing old cumulative hunt access.
  if(REGIONAL_CHAPTER_NEW_MONSTER_IDS.has(monster.id)){
    const required=Math.max(monster.unlockLevel,region?.minLevel??1);
    if(level<required)return {kind:'level',level:required};
  }
  // Already-reached zones never lose ordinary encounters due to missing
  // per-monster flags, backtracking, class changes or level rescaling.
  if(!monster.boss&&cumulativeMonsterUnlockIds(state).includes(monster.id))return undefined;
  if(level<(region?.minLevel??1))return {kind:'level',level:region?.minLevel??1};
  if(monster.boss){
    if(level<monster.unlockLevel)return {kind:'level',level:monster.unlockLevel};
    return state.quests.find(q=>q.questId==='QST_014')?.status==='locked'?{kind:'story'}:undefined;
  }
  if(state.unlockedMonsterIds.includes(monster.id))return undefined;
  if(level<monster.unlockLevel)return {kind:'level',level:monster.unlockLevel};
  const route=EXPLORATION_ROUTES.find(row=>row.unlockMonsterId===monster.id);
  if(route&&!(state.exploredRouteIds??[]).includes(route.id))return {kind:'exploration',routeId:route.id,routeName:route.name};
  return {kind:'regionProgression'};
}
export function encounterUnlocked(state:GameState,monster:MonsterDef){
  return encounterLockRequirement(state,monster)===undefined;
}
export interface RegionActivitySummary{
  regionId:string;
  name:string;
  unlocked:boolean;
  combatReady:number;
  combatTotal:number;
  bossesReady:number;
  bossesTotal:number;
  gatheringReady:number;
  gatheringTotal:number;
  gatheringSkills:string[];
}
export function regionActivitySummary(state:GameState,regionId:string):RegionActivitySummary{
  const region=WORLD_ZONES.find(zone=>zone.id===regionId);
  if(!region)throw new Error('unknown_region');
  const released=!worldZoneInDevelopment(region);
  const unlocked=released&&regionTravelAvailability(state,region)==='available';
  const monsters=MONSTERS.filter(monster=>monster.zone===region.name),regular=monsters.filter(monster=>!monster.boss),bosses=monsters.filter(monster=>monster.boss);
  const gathering=[...GATHERING,...HERB_NODES].filter(activity=>activity.zoneId===region.id);
  const skillLevel=(skillId:string)=>state.skills.find(skill=>skill.skillId===skillId)?.level??1;
  const gatheringReady=gathering.filter(activity=>unlocked&&skillLevel(activity.skillId)>=activity.unlockLevel).length;
  return {
    regionId:region.id,
    name:region.name,
    unlocked,
    combatReady:regular.filter(monster=>encounterUnlocked(state,monster)).length,
    combatTotal:regular.length,
    bossesReady:bosses.filter(monster=>encounterUnlocked(state,monster)).length,
    bossesTotal:bosses.length,
    gatheringReady,
    gatheringTotal:gathering.length,
    gatheringSkills:[...new Set(gathering.map(activity=>activity.skillId))].sort(),
  };
}
export function orderedTravelRegions(state:GameState,currentRegionId:string,goalRegionId?:string){
  const level=state.character?.level??1;
  return WORLD_ZONES.filter(zone=>zone.id!==currentRegionId).sort((a,b)=>{
    const goal=Number(b.id===goalRegionId)-Number(a.id===goalRegionId);if(goal)return goal;
    const order:Record<RegionTravelAvailability,number>={available:0,locked:1,inDevelopment:2};
    const aState=regionTravelAvailability(state,a),bState=regionTravelAvailability(state,b);
    if(aState!==bState)return order[aState]-order[bState];
    return aState==='available'?b.minLevel-a.minLevel:a.minLevel-b.minLevel;
  });
}


export interface RegionTravelPreview{
  enemies:{id:string;name:string;boss:boolean}[];
  drops:{itemId:string;name:string}[];
  activities:string[];
}
export function regionTravelPreview(state:GameState,regionId:string):RegionTravelPreview{
  const region=WORLD_ZONES.find(zone=>zone.id===regionId);
  if(!region)throw new Error('unknown_region');
  // Preview planned themes only. Never present authored future loot or enemies
  // as obtainable while a region is in development.
  if(worldZoneInDevelopment(region))return {enemies:[],drops:[],activities:region.plannedActivities??['Regional content']};
  const monsters=MONSTERS.filter(monster=>monster.zone===region.name);
  const enemies=monsters.slice().sort((a,b)=>Number(a.boss)-Number(b.boss)||a.level-b.level).slice(0,4).map(monster=>({id:monster.id,name:monster.name,boss:!!monster.boss}));
  const drops=[] as RegionTravelPreview['drops'];
  const seen=new Set<string>();
  for(const monster of monsters){
    for(const drop of monsterRewardDisplayV2(monster)){
      if(seen.has(drop.itemId))continue;
      const item=ITEMS.find(candidate=>candidate.id===drop.itemId);
      if(!item||item.type==='gear'||item.type==='gem')continue;
      seen.add(drop.itemId);drops.push({itemId:drop.itemId,name:item.name});
      if(drops.length>=6)break;
    }
    if(drops.length>=6)break;
  }
  const summary=regionActivitySummary(state,regionId);
  const activities=worldZoneInDevelopment(region)
    ?(region.plannedActivities??['Regional content'])
    :['Combat',...summary.gatheringSkills.map(skill=>skill.replace(/_/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase()))];
  return {enemies,drops,activities:[...new Set(activities)]};
}
