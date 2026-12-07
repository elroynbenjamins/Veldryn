/** Sunscar and Frostmarch sub-areas have been promoted to full regions.
 * This file is kept for the interface and legacy area alias resolution. */
export interface RegionAreaDef {
  id:string; regionId:string; name:string; minLevel:number; maxLevel:number;
  identity:string; activities:readonly string[]; hazards:readonly string[];
}
export const REGIONAL_AREAS:readonly RegionAreaDef[]=[];
const LEGACY_AREA_ALIASES:Readonly<Record<string,string>>={
  ZONE_009:'ZONE_010',
  ZONE_014:'ZONE_015',
};
export const LEGACY_AREA_TO_REGION:Readonly<Record<string,string>>={
  ZONE_006:'SAFFRON_GATE',ZONE_007:'SCORCHWIND_FLATS',ZONE_008:'MIRAGE_BASIN',ZONE_009:'TYRANTS_CROWN',ZONE_010:'TYRANTS_CROWN',
  ZONE_011:'THAWGATE',ZONE_012:'WHITEPINE_REACH',ZONE_013:'SHIVERLAKE',ZONE_014:'WYRMSPINE',ZONE_015:'WYRMSPINE',
};
export const regionAreas=(regionId:string):readonly RegionAreaDef[]=>REGIONAL_AREAS.filter(area=>area.regionId===regionId);
export function regionalArea(regionId:string,areaId:string|undefined):RegionAreaDef|undefined{
  if(!areaId)return undefined;
  const normalized=LEGACY_AREA_ALIASES[areaId]??areaId;
  return REGIONAL_AREAS.find(area=>area.regionId===regionId&&area.id===normalized);
}
export function areaLevelUnlocked(regionId:string,areaId:string,characterLevel:number){
  const area=regionalArea(regionId,areaId);
  return !!area&&characterLevel>=area.minLevel;
}
