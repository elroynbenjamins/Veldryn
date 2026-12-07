import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../core/progression';
export type WorldZoneAvailability='released'|'inDevelopment';
export interface WorldZoneDef{id:string;name:string;subtitle:string;minLevel:number;maxLevel:number;x:number;y:number;accent:string;symbol:string;availability:WorldZoneAvailability;developmentNote?:string;plannedActivities?:string[];}
export function worldZoneInDevelopment(zone:WorldZoneDef){return zone.availability==='inDevelopment';}
const SUNSCAR_FROSTMARCH_REGION_IDS=new Set(['SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN','THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE']);
export const WORLD_ZONES:WorldZoneDef[]=([
  {availability:'released',id:'GREENFIELDS',name:'Greenfields',subtitle:'First hunts and a tougher return encounter',minLevel:1,maxLevel:20,x:.18,y:.76,accent:'#79b88a',symbol:'✦'},
  {availability:'released',id:'SILVERBROOK',name:'Silverbrook',subtitle:'River paths and drowned secrets',minLevel:5,maxLevel:22,x:.56,y:.70,accent:'#6aaed6',symbol:'≈'},
  {availability:'released',id:'IRONWOOD',name:'Ironwood Forest',subtitle:'Deep timber and ancient roots',minLevel:7,maxLevel:15,x:.28,y:.46,accent:'#4f9868',symbol:'♠'},
  {availability:'released',id:'OLD_MINES',name:'Old Mines',subtitle:'Ore veins and runebound tunnels',minLevel:16,maxLevel:19,x:.68,y:.42,accent:'#a68b72',symbol:'◆'},
  {availability:'released',id:'KINGS_ROAD',name:"King's Road",subtitle:'Oathglass and the Fallen Knight',minLevel:20,maxLevel:25,x:.73,y:.16,accent:'#c69b55',symbol:'♛'},
  {availability:'released',id:'SAFFRON_GATE',name:'Saffron Gate',subtitle:'Caravan roads and the first settlements beyond Asterfall.',minLevel:26,maxLevel:33,x:.85,y:.38,accent:'#d4a05a',symbol:'☼'},
  {availability:'released',id:'SCORCHWIND_FLATS',name:'Scorchwind Flats',subtitle:'Open glass-sand plains and fierce exposure.',minLevel:32,maxLevel:39,x:.91,y:.31,accent:'#c98744',symbol:'◈'},
  {availability:'released',id:'MIRAGE_BASIN',name:'Mirage Basin',subtitle:'Mirage pools and reflections that mislead travelers.',minLevel:38,maxLevel:45,x:.88,y:.24,accent:'#d58b54',symbol:'≋'},
  {availability:'released',id:'TYRANTS_CROWN',name:"Tyrant's Crown",subtitle:'Royal ruins, the buried observatory and the Sand Tyrant.',minLevel:44,maxLevel:50,x:.93,y:.17,accent:'#b87a3e',symbol:'♛'},
  {availability:'released',id:'THAWGATE',name:'Thawgate',subtitle:'Fortified northern gate and the last dependable shelter.',minLevel:51,maxLevel:58,x:.48,y:.16,accent:'#91c7dc',symbol:'❄'},
  {availability:'released',id:'WHITEPINE_REACH',name:'Whitepine Reach',subtitle:'Snow forest with false trails and ancient frozen treants.',minLevel:57,maxLevel:64,x:.40,y:.10,accent:'#7bb8d2',symbol:'♠'},
  {availability:'released',id:'SHIVERLAKE',name:'Shiverlake',subtitle:'Frozen lake and the resonant ruins beneath its ice.',minLevel:63,maxLevel:70,x:.35,y:.05,accent:'#a3d4e8',symbol:'≈'},
  {availability:'released',id:'WYRMSPINE',name:'Wyrmspine',subtitle:'High mountain lair of the Frost Wyrm; Choir Caverns remain a dungeon.',minLevel:69,maxLevel:75,x:.44,y:.02,accent:'#6aabc8',symbol:'◆'},
  {availability:'inDevelopment',id:'ASHLANDS',name:'Ashlands',subtitle:'Blackglass marshes and the crucible at the edge of the known road',minLevel:71,maxLevel:90,x:.12,y:.22,accent:'#a77972',symbol:'◇',developmentNote:'Ashlands is in development. The region is visible as a preview, but travel, enemies, gathering routes and rewards are not yet available.',plannedActivities:['Blackglass marshes','Cinderwood gathering','Crucible expeditions','High-tier equipment']},
  {availability:'inDevelopment',id:'VEILLANDS',name:'The Veillands',subtitle:'A reality-thin frontier beyond the known road',minLevel:91,maxLevel:110,x:.82,y:.08,accent:'#8a6bc9',symbol:'◈',developmentNote:'The Veillands is a future high-level region. Its travel preview is visible now, while enemies, gathering routes and progression rewards remain in development.',plannedActivities:['High-level combat','Regional gathering','Elite encounters','Region progression']},
] as WorldZoneDef[]).map(zone=>({...zone,
  // Sunscar/Frostmarch sub-regions use authored XP-rebased levels directly.
  // Older chapters and unreleased regions continue to use legacy mapping.
  minLevel:SUNSCAR_FROSTMARCH_REGION_IDS.has(zone.id)?zone.minLevel:rebaseLevel(zone.minLevel),
  maxLevel:SUNSCAR_FROSTMARCH_REGION_IDS.has(zone.id)?zone.maxLevel:rebaseLevel(zone.maxLevel),
}));
