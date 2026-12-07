import {MONSTERS} from '../src/content/monsters';
import {GATHERING} from '../src/content/skills';
import {HERB_NODES} from '../src/content/herbalism';
import {WORLD_ZONES} from '../src/content/world-map';
import {regionalAreaActivityCounts,validateRegionalAreaContent} from '../src/core/region-area-activities';
import {encounterLockRequirement,regionEncounters} from '../src/core/world-navigation';
import type {GameState} from '../src/core/types';

// The four Sunscar and four Frostmarch play areas are promoted to regions of
// their own. Each keeps its three regular enemies and its gathering.
function check(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
check(validateRegionalAreaContent().length===0,validateRegionalAreaContent().join(', '));
const CHAPTERS={
 Sunscar:['SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN'],
 Frostmarch:['THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE'],
} as const;
for(const [chapter,regionIds] of Object.entries(CHAPTERS)){
  let enemies=0,gathering=0,previousMin=0;
  for(const regionId of regionIds){
    const zone=WORLD_ZONES.find(entry=>entry.id===regionId);
    check(zone&&zone.availability==='released',regionId+' must be a released region');
    check(zone.minLevel>previousMin,regionId+' must start later than the region before it');previousMin=zone.minLevel;
    const monsters=MONSTERS.filter(monster=>monster.zone===zone.name&&!monster.boss);
    const nodes=[...GATHERING,...HERB_NODES].filter(node=>node.zoneId===regionId);
    check(monsters.length===3,zone.name+' should have three enemies');
    check(nodes.length>0,zone.name+' has no gathering');
    const counts=regionalAreaActivityCounts(regionId);
    check(counts.gathering===nodes.length,zone.name+' gathering count must match its nodes');
    enemies+=monsters.length;gathering+=nodes.length;
  }
  check(enemies===12,chapter+' must have twelve regular encounters');
  check(gathering>=10,chapter+' must have at least ten gathering activities');
}
check(MONSTERS.some(m=>m.id==='FALLEN_KNIGHT'&&m.boss&&m.zone==="King's Road"),'Chapter I Fallen Knight must be untouched');
const state={
 character:{level:31},unlockedMonsterIds:[],defeatedBossIds:['FALLEN_KNIGHT'],
 exploredRouteIds:['SCOUT_KINGS_ROAD'],quests:[],
} as unknown as GameState;
const early=MONSTERS.find(m=>m.id==='SAFFRON_MARAUDER');
check(early,'Regional auto unlock monster must exist');
check(!encounterLockRequirement(state,early),'Level-ready regional enemy must be accessible without rewriting saved unlock arrays');
const frostmarch=MONSTERS.find(m=>m.id==='FROSTWOLF');
check(frostmarch&&encounterLockRequirement(state,frostmarch)?.kind==='level','An unreached later region must remain locked');
check(regionEncounters(state,'Saffron Gate','',false).length===3,'A promoted region lists only its own three enemies');
check(regionEncounters(state,"Tyrant's Crown",'',false).length===3,'The final Sunscar region lists its own three enemies');
console.log('PASS promoted Sunscar and Frostmarch regions: 4x3 enemies, gathering per region and level gates');
