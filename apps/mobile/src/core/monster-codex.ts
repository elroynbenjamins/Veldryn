import {MONSTERS,type MonsterDef} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {SUNSCAR_CHAPTER_ZONE_NAMES,FROSTMARCH_CHAPTER_ZONE_NAMES} from '../content/world-chapters';
import type {BestiaryEntryProjection,BestiaryProjection} from './bestiary-v40';

export interface MonsterCodexRow {monster:MonsterDef;entry:BestiaryEntryProjection}
export interface MonsterCodexZone {id:string;name:string;monsters:MonsterCodexRow[]}
export interface MonsterCodexRegion {
 id:string;name:string;minLevel:number;maxLevel:number;available:boolean;
 zones:MonsterCodexZone[];discovered:number;total:number;
}
const ASTERFALL_ZONE_NAMES=['Greenfields','Silverbrook','Ironwood Forest','Old Mines',"King's Road"] as const;
const REGION_ORDER=['ASTERFALL','SUNSCAR','FROSTMARCH','ASHLANDS'] as const;
const monsterById=new Map(MONSTERS.map(monster=>[monster.id,monster]));

export function monsterCodexRegionForLocation(locationId:string|undefined):string {
 if(!locationId)return 'ASTERFALL';
 if(SUNSCAR_CHAPTER_ZONE_NAMES.has(locationId)||locationId==='SUNSCAR')return 'SUNSCAR';
 if(FROSTMARCH_CHAPTER_ZONE_NAMES.has(locationId)||locationId==='FROSTMARCH')return 'FROSTMARCH';
 return locationId==='ASHLANDS'||locationId==='Ashlands'?'ASHLANDS':'ASTERFALL';
}
function regionIdFor(monster:MonsterDef):string {
 return SUNSCAR_CHAPTER_ZONE_NAMES.has(monster.zone)?'SUNSCAR':FROSTMARCH_CHAPTER_ZONE_NAMES.has(monster.zone)?'FROSTMARCH':monster.zone==='Ashlands'?'ASHLANDS':'ASTERFALL';
}
function regionLabel(id:string):string{
 return id==='ASTERFALL'?'Asterfall':id==='SUNSCAR'?'Sunscar':id==='FROSTMARCH'?'Frostmarch':WORLD_ZONES.find(zone=>zone.id===id)?.name??id;
}
function locationFor(monster:MonsterDef,_regionId:string):{id:string;name:string}{
 return {id:monster.zone,name:monster.zone};
}
/** Group the canonical Bestiary projection without creating new progression state.
 * Unreleased monsters are excluded from the visible region tree and totals.
 */
export function monsterCodexRegions(projection:BestiaryProjection):MonsterCodexRegion[]{
 return REGION_ORDER.map(id=>{
  const chapterZones=id==='ASTERFALL'?WORLD_ZONES.filter(z=>ASTERFALL_ZONE_NAMES.includes(z.name as any))
   :id==='SUNSCAR'?WORLD_ZONES.filter(z=>SUNSCAR_CHAPTER_ZONE_NAMES.has(z.name))
   :id==='FROSTMARCH'?WORLD_ZONES.filter(z=>FROSTMARCH_CHAPTER_ZONE_NAMES.has(z.name))
   :WORLD_ZONES.filter(z=>z.id==='ASHLANDS');
  const available=id==='ASTERFALL'||chapterZones.some(z=>z.availability==='released');
  const grouped=new Map<string,MonsterCodexZone>();
  if(available){
   for(const entry of projection.entries){
    const monster=monsterById.get(entry.id);
    if(!monster||regionIdFor(monster)!==id)continue;
    const local=locationFor(monster,id),zone=grouped.get(local.id)??{id:local.id,name:local.name,monsters:[]};
    zone.monsters.push({monster,entry});grouped.set(local.id,zone);
   }
  }
  const sortOrder=chapterZones.map(z=>z.name);
  const zones=[...grouped.values()].sort((a,b)=>{
   const ai=sortOrder.indexOf(a.name),bi=sortOrder.indexOf(b.name);
   return (ai<0?100:ai)-(bi<0?100:bi)||a.name.localeCompare(b.name);
  });
  for(const zone of zones)zone.monsters.sort((a,b)=>a.monster.level-b.monster.level||a.monster.name.localeCompare(b.monster.name));
  const all=zones.flatMap(zone=>zone.monsters);
  const minLvl=chapterZones.length?Math.min(...chapterZones.map(z=>z.minLevel)):0;
  const maxLvl=chapterZones.length?Math.max(...chapterZones.map(z=>z.maxLevel)):0;
  return {id,name:regionLabel(id),minLevel:id==='ASTERFALL'?1:minLvl,
   maxLevel:id==='ASTERFALL'?25:maxLvl,available:!!available,
   zones,discovered:all.filter(row=>row.entry.status!=='unknown'||row.entry.masteryPoints>0).length,total:all.length};
 });
}
