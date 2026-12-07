import {WORLD_ZONES} from '../content/world-map';
import {FROSTMARCH_CHAPTER_IDS} from '../content/world-chapters';
import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from './progression';
export interface RegionZoneCardV21{id:string;name:string;levelRange:string;locked:boolean;identity:string;activities:readonly string[];hazards:readonly string[];}
export interface RegionProgressV21{storyCompleted:number;storyTotal:number;sideQuestsCompleted:number;sideQuestsTotal:number;echoesCompleted:number;echoesTotal:number;dungeonsCompleted:number;dungeonsTotal:number;collectionEntries:number;collectionTotal:number;bossMasteryTier:number;bossMasteryMax:number;}
export interface RegionWeatherV21{name:string;endsInSeconds:number;summary:string;}
const whole=(value:number)=>Number.isSafeInteger(value)&&value>=0;
export function isValidRegionProgressV21(p:RegionProgressV21):boolean{
  if(!p||![p.storyCompleted,p.storyTotal,p.sideQuestsCompleted,p.sideQuestsTotal,p.echoesCompleted,p.echoesTotal,p.dungeonsCompleted,p.dungeonsTotal,p.collectionEntries,p.collectionTotal,p.bossMasteryTier,p.bossMasteryMax].every(whole))return false;
  return p.storyTotal>0&&p.sideQuestsTotal>0&&p.echoesTotal>0&&p.dungeonsTotal>0&&p.collectionTotal>0&&p.bossMasteryMax>0&&p.storyCompleted<=p.storyTotal&&p.sideQuestsCompleted<=p.sideQuestsTotal&&p.echoesCompleted<=p.echoesTotal&&p.dungeonsCompleted<=p.dungeonsTotal&&p.collectionEntries<=p.collectionTotal&&p.bossMasteryTier<=p.bossMasteryMax;
}
export interface RegionDungeonCardV21{id:string;name:string;minLevel:number;locked:boolean;modeAvailability:'live_and_q';}
/** Region journal IDs remain REG_003 and BOSS_003. ZONE_014 is not removed from
 * historic server progress; Choir Caverns remains COP_009 rather than a fifth
 * open-world area. */
/** Authored draws and hazards per Frostmarch region, as the journal cards list them.
 *
 * Promoting the sub-areas to regions moved each area's level range and identity onto the
 * world zone itself (zone.subtitle carries the identity verbatim), but these two lists had
 * nowhere to go and were left empty, so every card shipped with no metadata and
 * validateFrostmarchCardsV21 rejected all four. They are authored content rather than
 * anything derivable from the zone, so they live here keyed by the promoted region ID. */
const FROSTMARCH_ZONE_DRAWS_V21:Readonly<Record<string,{activities:readonly string[];hazards:readonly string[]}>>={
 THAWGATE:{activities:['Frostiron','Whitepine','Icefin'],hazards:['black ice']},
 WHITEPINE_REACH:{activities:['Snowbound timber','Rime herbs'],hazards:['whiteout trails']},
 SHIVERLAKE:{activities:['Under-ice fishing','Frostiron'],hazards:['thin ice']},
 WYRMSPINE:{activities:['Wyrmspine ore','Highland herbs'],hazards:['ice prison','breath lines']},
};
export const FROSTMARCH_ZONE_DEFINITIONS_V21:readonly Omit<RegionZoneCardV21,'locked'>[]=
  WORLD_ZONES.filter(z=>FROSTMARCH_CHAPTER_IDS.has(z.id)).map(zone=>({
    id:zone.id,name:zone.name,levelRange:'Lv '+zone.minLevel+'–'+zone.maxLevel,
    identity:zone.subtitle??'',...(FROSTMARCH_ZONE_DRAWS_V21[zone.id]??{activities:[],hazards:[]}),
  }));
export const FROSTMARCH_DUNGEON_DEFINITIONS_V21:readonly Omit<RegionDungeonCardV21,'locked'>[]=([
 {id:'COP_007',name:'Whitepine Hunt',minLevel:52,modeAvailability:'live_and_q'},
 {id:'COP_008',name:'Shiverlake Descent',minLevel:58,modeAvailability:'live_and_q'},
 {id:'COP_009',name:'Choir Caverns',minLevel:64,modeAvailability:'live_and_q'},
] as Omit<RegionDungeonCardV21,'locked'>[]).map(dungeon=>({...dungeon,minLevel:rebaseLevel(dungeon.minLevel)}));
export function frostmarchCardsV21(level:number){const safeLevel=Number.isFinite(level)?level:0;return {zones:FROSTMARCH_ZONE_DEFINITIONS_V21.map(zone=>({...zone,locked:safeLevel<Number(zone.levelRange.match(/\d+/)?.[0]??45)})),dungeons:FROSTMARCH_DUNGEON_DEFINITIONS_V21.map(dungeon=>({...dungeon,locked:safeLevel<dungeon.minLevel}))};}
export function validateFrostmarchCardsV21():string[]{const errors:string[]=[];if(FROSTMARCH_ZONE_DEFINITIONS_V21.length!==4)errors.push('zones');if(FROSTMARCH_DUNGEON_DEFINITIONS_V21.map(v=>v.id).join(',')!=='COP_007,COP_008,COP_009')errors.push('dungeons');if(new Set(FROSTMARCH_ZONE_DEFINITIONS_V21.map(v=>v.id)).size!==FROSTMARCH_ZONE_DEFINITIONS_V21.length)errors.push('duplicate_zone_ids');if(new Set(FROSTMARCH_DUNGEON_DEFINITIONS_V21.map(v=>v.id)).size!==FROSTMARCH_DUNGEON_DEFINITIONS_V21.length)errors.push('duplicate_dungeon_ids');for(const zone of FROSTMARCH_ZONE_DEFINITIONS_V21){if(zone.hazards.length===0||zone.activities.length===0)errors.push(`${zone.id}:metadata`);if(!/^Lv \d+[–-]\d+$/.test(zone.levelRange))errors.push(`${zone.id}:level_range`);}for(const dungeon of FROSTMARCH_DUNGEON_DEFINITIONS_V21){if(!Number.isSafeInteger(dungeon.minLevel)||dungeon.minLevel<1)errors.push(`${dungeon.id}:min_level`);}return errors;}
export function frostmarchProgressFromState(state:Pick<GameState,'regionalProgressById'|'unlockedMonsterIds'|'defeatedBossIds'>):RegionProgressV21{
 const source=state.regionalProgressById?.REG_003??{};
 const bounded=(value:unknown,max:number)=>{const n=Number(value??0);return Number.isFinite(n)?Math.min(max,Math.max(0,Math.floor(n))):0;};
 const collectionFromState=state.unlockedMonsterIds.filter(id=>/^FRMON_\d{3}$/.test(id)).length;
 const masteryFromState=state.defeatedBossIds.includes('BOSS_003')?1:0;
 return {storyCompleted:bounded(source.storyCompleted,10),storyTotal:10,sideQuestsCompleted:bounded(source.sideQuestsCompleted,8),sideQuestsTotal:8,echoesCompleted:bounded(source.echoesCompleted,4),echoesTotal:4,dungeonsCompleted:bounded(source.dungeonsCompleted,3),dungeonsTotal:3,collectionEntries:Math.min(16,Math.max(bounded(source.collectionEntries,16),collectionFromState)),collectionTotal:16,bossMasteryTier:Math.min(4,Math.max(bounded(source.bossMasteryTier,4),masteryFromState)),bossMasteryMax:4};
}
export function completionPercentV21(p:RegionProgressV21):number{if(!isValidRegionProgressV21(p))return 0;const a=[p.storyCompleted/p.storyTotal,p.sideQuestsCompleted/p.sideQuestsTotal,p.echoesCompleted/p.echoesTotal,p.dungeonsCompleted/p.dungeonsTotal,p.collectionEntries/p.collectionTotal,p.bossMasteryTier/p.bossMasteryMax];return Math.round(a.reduce((x,y)=>x+y,0)/a.length*100);}
export function formatRegionTimerV21(seconds:number):string{const s=Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0;const h=Math.floor(s/3600);const m=Math.floor((s%3600)/60);return h>0?`${h}h ${m}m`:`${m}m`;}
export function nextRegionalGoalV21(p:RegionProgressV21):string{if(!isValidRegionProgressV21(p))return 'Regional progress unavailable';if(p.storyCompleted<p.storyTotal)return 'Continue regional story';if(p.sideQuestsCompleted<p.sideQuestsTotal)return 'Complete regional side quests';if(p.echoesCompleted<p.echoesTotal)return 'Resolve remaining Echo conditions';if(p.dungeonsCompleted<p.dungeonsTotal)return 'Complete regional co-op content';if(p.collectionEntries<p.collectionTotal)return 'Fill the regional collection book';if(p.bossMasteryTier<p.bossMasteryMax)return 'Advance regional boss mastery';return 'Region complete';}
import type {GameState} from './types';
