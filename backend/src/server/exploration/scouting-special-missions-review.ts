/** Special mission and landmark proposal. Separate from legacy expedition
 * definitions so no old assignment, reward seed or claim changes.
 * Material IDs refer to the shared disabled equipment QA registry.
 * No dispatch, custody, payout, combat gate or achievement grant. */
export const SPECIAL_SCOUTING_RELEASED=false as const;
export type SpecialMission={id:string;routeId:string;zoneId:string;region:'ASTERFALL'|'SUNSCAR'|'FROSTMARCH';name:string;level:number;minutes:number;camp:number;gold:number;materials:readonly {itemId:string;quantity:number}[];landmark:{id:string;name:string;kind:'landmark'|'cache'|'ruin';description:string}};
export const SPECIAL_SCOUTING_MISSIONS:readonly Readonly<SpecialMission>[]=Object.freeze(([
 {id:'SCOUT_SPECIAL_GREENFIELDS',routeId:'SCOUT_GREENFIELDS',zoneId:'GREENFIELDS',region:'ASTERFALL',name:'Forgotten trail markers',level:6,minutes:120,camp:1,gold:100,materials:[{itemId:'GREENWOOD_LOG',quantity:8},{itemId:'COPPER_ORE',quantity:6}],landmark:{id:'SCOUT_LANDMARK_WAYSTONE',name:'The Mossbound Waystone',kind:'landmark',description:'An old marker used by the first travelers.'}},
 {id:'SCOUT_SPECIAL_MINES',routeId:'SCOUT_OLD_MINES',zoneId:'OLD_MINES',region:'ASTERFALL',name:'Lost miners’ cache',level:15,minutes:240,camp:1,gold:220,materials:[{itemId:'ASTER_IRON_ORE',quantity:10},{itemId:'IRONWOOD_LOG',quantity:6}],landmark:{id:'SCOUT_LANDMARK_MINERS_CACHE',name:'The Lantern Cache',kind:'cache',description:'Supplies left behind by a vanished mining crew.'}},
 {id:'SCOUT_SPECIAL_SCORCHWIND',routeId:'SCOUT_SUNSCAR_SCORCHWIND',zoneId:'SUNSCAR',region:'SUNSCAR',name:'Caravan trail recovery',level:22,minutes:240,camp:1,gold:350,materials:[{itemId:'CHARBARK',quantity:8},{itemId:'SUNSTONE_ORE',quantity:8}],landmark:{id:'SCOUT_LANDMARK_CARAVAN',name:'The Silent Caravan',kind:'cache',description:'Remnants of an abandoned desert trade route.'}},
 {id:'SCOUT_SPECIAL_MIRAGE',routeId:'SCOUT_SUNSCAR_MIRAGE',zoneId:'SUNSCAR',region:'SUNSCAR',name:'Mirage inscriptions',level:35,minutes:360,camp:2,gold:500,materials:[{itemId:'MIRAGE_BLOOM',quantity:6},{itemId:'SAFFRON_REED',quantity:8}],landmark:{id:'SCOUT_LANDMARK_MIRAGE',name:'The Glass Archive',kind:'ruin',description:'Ancient inscriptions hidden within shimmering stone.'}},
 {id:'SCOUT_SPECIAL_WHITEPINE',routeId:'SCOUT2_FROST_WHITEPINE',zoneId:'FROSTMARCH',region:'FROSTMARCH',name:'Whitepine waymarkers',level:42,minutes:360,camp:2,gold:650,materials:[{itemId:'WHITEPINE_LOG',quantity:10},{itemId:'WINTERMINT',quantity:6}],landmark:{id:'SCOUT_LANDMARK_WHITEPINE',name:'The Winter Lantern',kind:'landmark',description:'A sheltered beacon on an old mountain trail.'}},
 {id:'SCOUT_SPECIAL_WYRMSPINE',routeId:'SCOUT2_FROST_WYRMSPINE',zoneId:'FROSTMARCH',region:'FROSTMARCH',name:'Frozen reliquary',level:55,minutes:480,camp:2,gold:850,materials:[{itemId:'FROSTIRON',quantity:10},{itemId:'WINTERMINT',quantity:8}],landmark:{id:'SCOUT_LANDMARK_RELIQUARY',name:'The Rimebound Reliquary',kind:'ruin',description:'A buried sanctuary preserved beneath the ice.'}},
] satisfies SpecialMission[]).map(m=>Object.freeze({...m,materials:Object.freeze(m.materials.map(r=>Object.freeze(r))),landmark:Object.freeze(m.landmark)})));
export type LandmarkEvidence={accountId:string;characterId:string;missionId:string;landmarkId:string;completionId:string;settled:boolean;discovered:boolean};
export function specialScoutingCollection(accountId:string,evidence:readonly LandmarkEvidence[]){
 return SPECIAL_SCOUTING_MISSIONS.map(m=>{
  const found=evidence.some(e=>e.accountId===accountId&&e.missionId===m.id&&e.landmarkId===m.landmark.id&&e.settled===true&&e.discovered===true&&/^[A-Za-z0-9:_-]{1,128}$/.test(e.completionId)&&!!e.characterId);
  return {id:m.landmark.id,region:m.region,kind:m.landmark.kind,discovered:found,name:found?m.landmark.name:null,description:found?m.landmark.description:null,rewardGranted:false as const};
 });
}
