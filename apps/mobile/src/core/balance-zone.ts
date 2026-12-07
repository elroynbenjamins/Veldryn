/**
 * Sunscar and Frostmarch's play areas are world regions of their own, but they
 * keep their chapter's combat balance. Balance tables stay keyed by chapter, so
 * every lookup by a monster's zone goes through this mapping. Import-free: it
 * is part of the shared client/server engine.
 */
const SUNSCAR_ZONES=new Set(['Saffron Gate','Scorchwind Flats','Mirage Basin',"Tyrant's Crown"]);
const FROSTMARCH_ZONES=new Set(['Thawgate','Whitepine Reach','Shiverlake','Wyrmspine']);
export function balanceZone(zone:string):string{
  return SUNSCAR_ZONES.has(zone)?'Sunscar':FROSTMARCH_ZONES.has(zone)?'Frostmarch':zone;
}
