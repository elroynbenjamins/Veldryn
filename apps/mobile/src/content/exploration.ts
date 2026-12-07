import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../core/progression';

/** Each survey remains a repeatable Exploration training activity.
 * Completed IDs persist, so the original SCOUT_SUNSCAR also counts as Saffron Gate. */
export interface ExplorationRoute {
 id:string;zoneId:string;areaId?:string;name:string;seconds:number;xp:number;
 unlockMonsterId?:string;unlockZoneId?:string;prerequisiteRouteId?:string;
 requiredLevel:number;requiredExplorationLevel:number;
}
const SUNSCAR_FROST_ZONE_IDS=new Set(['SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN','THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE']);
export const EXPLORATION_ROUTES:ExplorationRoute[]=[
 {id:'SCOUT_GREENFIELDS',zoneId:'GREENFIELDS',name:'Scout the Greenfields',seconds:48,xp:24,unlockMonsterId:'FIELD_WISP',requiredLevel:1,requiredExplorationLevel:1},
 {id:'SCOUT_SILVERBROOK',zoneId:'SILVERBROOK',name:'Map Silverbrook',seconds:72,xp:42,unlockMonsterId:'SILVERFIN_SWARM',requiredLevel:5,requiredExplorationLevel:1},
 {id:'SCOUT_IRONWOOD',zoneId:'IRONWOOD',name:'Trace Ironwood paths',seconds:96,xp:68,unlockMonsterId:'IRONWOOD_WOLF',unlockZoneId:'OLD_MINES',requiredLevel:7,requiredExplorationLevel:3},
 {id:'SCOUT_OLD_MINES',zoneId:'OLD_MINES',name:'Survey the Old Mines',seconds:120,xp:110,unlockMonsterId:'CAVE_SKITTER',unlockZoneId:'KINGS_ROAD',requiredLevel:16,requiredExplorationLevel:4},
 {id:'SCOUT_KINGS_ROAD',zoneId:'KINGS_ROAD',name:"Survey the King's Road",seconds:144,xp:160,unlockMonsterId:'LANTERN_WRETCH',unlockZoneId:'SAFFRON_GATE',requiredLevel:20,requiredExplorationLevel:5},
 {id:'SCOUT_SUNSCAR',zoneId:'SAFFRON_GATE',name:'Chart Saffron Gate',seconds:168,xp:250,unlockMonsterId:'SUNSCAR_SCORPION',unlockZoneId:'SCORCHWIND_FLATS',requiredLevel:26,requiredExplorationLevel:8},
 {id:'SCOUT_SUNSCAR_SCORCHWIND',zoneId:'SCORCHWIND_FLATS',name:'Survey Scorchwind Flats',seconds:180,xp:290,unlockMonsterId:'DUNE_ORACLE',unlockZoneId:'MIRAGE_BASIN',prerequisiteRouteId:'SCOUT_SUNSCAR',requiredLevel:32,requiredExplorationLevel:9},
 {id:'SCOUT_SUNSCAR_MIRAGE',zoneId:'MIRAGE_BASIN',name:'Trace Mirage Basin',seconds:192,xp:340,unlockMonsterId:'GLASSBOUND_SENTINEL',unlockZoneId:'TYRANTS_CROWN',prerequisiteRouteId:'SCOUT_SUNSCAR_SCORCHWIND',requiredLevel:38,requiredExplorationLevel:10},
 {id:'SCOUT_SUNSCAR_CROWN',zoneId:'TYRANTS_CROWN',name:"Chart Tyrant's Crown",seconds:204,xp:390,unlockZoneId:'THAWGATE',prerequisiteRouteId:'SCOUT_SUNSCAR_MIRAGE',requiredLevel:44,requiredExplorationLevel:11},
 {id:'SCOUT_FROSTMARCH',zoneId:'THAWGATE',name:'Follow the Frostmarch bells',seconds:240,xp:480,unlockMonsterId:'FROSTWOLF',unlockZoneId:'WHITEPINE_REACH',requiredLevel:51,requiredExplorationLevel:12},
 {id:'SCOUT_FROSTMARCH_WHITEPINE',zoneId:'WHITEPINE_REACH',name:'Survey Whitepine Reach',seconds:252,xp:530,unlockMonsterId:'BELLWRAITH',unlockZoneId:'SHIVERLAKE',prerequisiteRouteId:'SCOUT_FROSTMARCH',requiredLevel:57,requiredExplorationLevel:13},
 {id:'SCOUT_FROSTMARCH_SHIVERLAKE',zoneId:'SHIVERLAKE',name:'Chart Shiverlake',seconds:264,xp:590,unlockMonsterId:'RIME_STALKER',unlockZoneId:'WYRMSPINE',prerequisiteRouteId:'SCOUT_FROSTMARCH_WHITEPINE',requiredLevel:63,requiredExplorationLevel:14},
 {id:'SCOUT_FROSTMARCH_WYRMSPINE',zoneId:'WYRMSPINE',name:'Map Wyrmspine',seconds:276,xp:650,unlockMonsterId:'CHOIR_HUNTER',unlockZoneId:'ASHLANDS',prerequisiteRouteId:'SCOUT_FROSTMARCH_SHIVERLAKE',requiredLevel:69,requiredExplorationLevel:15},
 {id:'SCOUT_ASHLANDS',zoneId:'ASHLANDS',name:'Read the Ashlands smoke',seconds:288,xp:720,unlockMonsterId:'BLACKGLASS_MIRELING',requiredLevel:71,requiredExplorationLevel:16},
].map(route=>({
 ...route,
 requiredLevel:SUNSCAR_FROST_ZONE_IDS.has(route.zoneId)?route.requiredLevel:rebaseLevel(route.requiredLevel),
}));

export const explorationRoute=(id:string)=>EXPLORATION_ROUTES.find(route=>route.id===id);
export function unmetScoutingPrerequisite(route:ExplorationRoute,completed:readonly string[]=[]){
 return route.prerequisiteRouteId&&!completed.includes(route.prerequisiteRouteId)?explorationRoute(route.prerequisiteRouteId):undefined;
}
/** Trailcraft: 1% gathering pace per 10 Exploration levels, max 10% at level 100. */
export function explorationGatheringSpeedBonus(level:number){return Math.min(10,Math.max(0,Math.floor(level/10)))/100;}
/** Fieldcraft: 2% faster scouting per 10 Exploration levels, max 20%. */
export function explorationScoutingSpeedMultiplier(level:number){return 1+2*Math.min(10,Math.max(0,Math.floor(level/10)))/100;}
