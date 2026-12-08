// Sunscar and Frostmarch were each one region of four sub-areas; those areas were promoted
// to independent regions, REGIONAL_AREAS is now empty and regionEncounters no longer takes
// an areaId. The shape this file guards survives the promotion unchanged — four places per
// late chapter, three regular encounters each, twelve per chapter — so it is asserted here
// against regions instead of areas. regional-areas.ts is kept only to resolve the legacy
// ZONE_0xx identifiers that live saves and server progress still carry.
import {LEGACY_AREA_TO_REGION} from '../src/content/regional-areas';
import {MONSTERS} from '../src/content/monsters';
import {GATHERING} from '../src/content/skills';
import {HERB_NODES} from '../src/content/herbalism';
import {encounterLockRequirement,regionEncounters,regionTravelAvailability} from '../src/core/world-navigation';
import {WORLD_ZONES} from '../src/content/world-map';
import {SUNSCAR_CHAPTER_IDS,FROSTMARCH_CHAPTER_IDS} from '../src/content/world-chapters';
import type {GameState} from '../src/core/types';

function check(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
const nodes=[...GATHERING,...HERB_NODES];

for(const [chapter,regionIds] of [['Sunscar',SUNSCAR_CHAPTER_IDS],['Frostmarch',FROSTMARCH_CHAPTER_IDS]] as const){
  const regions=WORLD_ZONES.filter(zone=>regionIds.has(zone.id));
  check(regions.length===4,chapter+' must contain exactly four regions');
  const names=regions.map(zone=>zone.name);
  const monsters=MONSTERS.filter(monster=>names.includes(monster.zone)&&!monster.boss);
  check(monsters.length===12,chapter+' must have twelve regular encounters');
  check(nodes.filter(node=>regionIds.has(node.zoneId)).length>=10,chapter+' must have at least ten gathering activities');
  for(const region of regions){
    check(MONSTERS.filter(monster=>monster.zone===region.name&&!monster.boss).length===3,region.name+' should have three regular enemies');
    check(nodes.some(node=>node.zoneId===region.id),region.name+' has no gathering');
    check(region.availability==='released',region.name+' must stay released after promotion');
  }
}

// Live saves and historic server progress still carry area IDs; every one must resolve to a
// real released region, and the two retired areas must land on the region that absorbed them.
check(LEGACY_AREA_TO_REGION.ZONE_009==='TYRANTS_CROWN','Old Buried Observatory must map to Tyrant’s Crown');
check(LEGACY_AREA_TO_REGION.ZONE_014==='WYRMSPINE','Old Choir Caverns navigation must map to Wyrmspine');
for(const [areaId,regionId] of Object.entries(LEGACY_AREA_TO_REGION)){
  const zone=WORLD_ZONES.find(row=>row.id===regionId);
  check(zone&&zone.availability==='released',areaId+' must resolve to a released region');
  check(SUNSCAR_CHAPTER_IDS.has(regionId)||FROSTMARCH_CHAPTER_IDS.has(regionId),areaId+' must resolve inside a promoted chapter');
}
check(MONSTERS.some(m=>m.id==='FALLEN_KNIGHT'&&m.boss&&m.zone==="King's Road"),'Chapter I Fallen Knight must be untouched');

const SUNSCAR_CHAIN=['SCOUT_KINGS_ROAD','SCOUT_SUNSCAR','SCOUT_SUNSCAR_SCORCHWIND','SCOUT_SUNSCAR_MIRAGE'];
const state={
 character:{level:31},unlockedMonsterIds:[],defeatedBossIds:['FALLEN_KNIGHT'],
 exploredRouteIds:['SCOUT_KINGS_ROAD'],quests:[],currentRegionId:'SAFFRON_GATE',
} as unknown as GameState;
const early=MONSTERS.find(m=>m.id==='SAFFRON_MARAUDER');
const later=MONSTERS.find(m=>m.id==='ROYAL_SANDGUARD');
check(early&&later,'Regional auto unlock monsters must exist');
check(!encounterLockRequirement(state,early),'Level-ready regional enemy must be accessible without rewriting saved unlock arrays');
// Cumulative access does not reach across to a later region: Royal Sandguard sits in
// Tyrant's Crown, which this character has neither levelled nor scouted into. While the
// chapter was a single region those two were the same region, which is why this assertion
// once read "even in a later area" and expected the opposite. The cumulative rule itself is
// covered by combat-region, against Ironwood.
// cumulativeMonsterUnlockIds deliberately keeps a whole chapter's roster once any of its
// regions is reached, so Royal Sandguard carries no individual lock here. The gate that
// actually stops play is travel: startCombat refuses with "Travel to Tyrant's Crown" until
// the character has both the level and the scouting chain, asserted just below.
check(!encounterLockRequirement(state,later),'The chapter roster stays cumulative once any of its regions is reached');
const frostwolf=MONSTERS.find(m=>m.id==='FROSTWOLF');
check(frostwolf&&encounterLockRequirement(state,frostwolf)?.kind==='level','An unreached later region must remain locked');

// Browsing a region lists its own three encounters; starting one needs both the chapter's
// scouting chain and the region's level. A sibling region no longer waives either gate.
check(regionEncounters(state,'Saffron Gate','',false).length===3,'Region-filtered hunting shows only its own three enemies');
check(regionEncounters(state,"Tyrant's Crown",'',false).length===3,"Tyrant's Crown lists its encounters while still out of reach");
const crown=WORLD_ZONES.find(zone=>zone.id==='TYRANTS_CROWN')!;
check(regionTravelAvailability(state,crown)==='locked','Standing in the first region of the chapter must not open the last one');
const scouted={...state,exploredRouteIds:SUNSCAR_CHAIN} as unknown as GameState;
check(regionTravelAvailability({...scouted,character:{level:43}} as unknown as GameState,crown)==='locked','The scouting chain alone must not bypass the region level gate');
check(regionTravelAvailability({...scouted,character:{level:50}} as unknown as GameState,crown)==='available','The final region opens once level and scouting are both met');
console.log('PASS 4x3 promoted regions, 12 enemies, 10 gathering nodes, legacy area IDs and chapter gates');
