/** Candidate catalogue for the new Exploration board only. Not a legacy mission migration or production activation. */
import type {CompanionMissionRequirement} from '../companions/domain';
export type ExpeditionRegion='Asterfall'|'Sunscar'|'Frostmarch'|'Ashlands';
export type ExpeditionKind='foraging'|'hunting'|'patrol'|'training'|'bonding'|'salvage'|'rescue'|'elite'|'legendary';
export type ExpeditionDifficulty='easy'|'normal'|'advanced'|'elite'|'legendary';
export interface ExpeditionTemplate {
 id:string; name:string; region:ExpeditionRegion; originId:string; routeId:string; kind:ExpeditionKind; difficulty:ExpeditionDifficulty;
 minutes:number; minimumCompanions:number; maximumCompanions:number; minimumCompanionLevel:number; minimumExplorationLevel:number; minimumCampLevel:number;
 requiredRole?:'tank'|'damage'|'support'; bonusRegionalAffinity:boolean;
 rewards:{gold:number;essence:number;companionXp:number;bondXp:number;materials:Record<string,number>}; goldCost:number;
 /** Role and affinity slots, frozen into an offer when its board is made. Catalogue rows and boards made for older apps have none. */
 requirements?:CompanionMissionRequirement[];
}
type Row=readonly [string,number,ExpeditionKind,number,number,number,number];
type Group={region:ExpeditionRegion;origin:string;routes:readonly string[];materials:readonly string[];rows:readonly Row[]};
const groups:readonly Group[]=[
  {
    "region": "Asterfall",
    "origin": "REG_001",
    "routes": [
      "SCOUT_GREENFIELDS",
      "SCOUT_SILVERBROOK",
      "SCOUT_IRONWOOD",
      "SCOUT_OLD_MINES",
      "SCOUT_KINGS_ROAD"
    ],
    "materials": [
      "GREENWOOD_LOG",
      "MEADOW_PERCH",
      "MOSS_FIBER",
      "WISP_DUST",
      "IRONWOOD_FANG",
      "COPPER_ORE",
      "SILVERFIN",
      "IRONWOOD_LOG",
      "ROOTSTREAM_TROUT",
      "THORN_SAP",
      "ASTER_IRON_ORE",
      "ECHO_QUARTZ"
    ],
    "rows": [
      [
        "Greenfields Herb Run",
        0,
        "foraging",
        30,
        1,
        1,
        1
      ],
      [
        "Meadow Supply Delivery",
        0,
        "rescue",
        60,
        1,
        1,
        1
      ],
      [
        "Brookside Fishing Run",
        1,
        "foraging",
        60,
        1,
        5,
        3
      ],
      [
        "Forest Edge Practice",
        0,
        "training",
        120,
        1,
        3,
        2
      ],
      [
        "Asterfall Bonding Walk",
        0,
        "bonding",
        120,
        1,
        3,
        2
      ],
      [
        "Greenfields Pest Patrol",
        0,
        "hunting",
        120,
        1,
        5,
        5
      ],
      [
        "Silverbrook Courier",
        1,
        "patrol",
        120,
        1,
        5,
        5
      ],
      [
        "Ironwood Timber Run",
        2,
        "foraging",
        120,
        1,
        8,
        8
      ],
      [
        "Old Mines Prospecting",
        3,
        "salvage",
        180,
        1,
        10,
        12
      ],
      [
        "King's Road Escort",
        4,
        "patrol",
        240,
        2,
        10,
        15
      ],
      [
        "Silverbrook Relief Detail",
        1,
        "rescue",
        240,
        2,
        8,
        10
      ],
      [
        "Ironwood Beast Tracking",
        2,
        "hunting",
        240,
        2,
        10,
        15
      ],
      [
        "Mines Recovery Team",
        3,
        "salvage",
        360,
        2,
        12,
        20
      ],
      [
        "Forest Veteran Training",
        2,
        "training",
        360,
        2,
        12,
        20
      ],
      [
        "Royal Road Bonding Patrol",
        4,
        "bonding",
        360,
        2,
        15,
        25
      ],
      [
        "Deep Mine Watch",
        3,
        "elite",
        480,
        3,
        15,
        30
      ],
      [
        "Asterfall Ranger Company",
        4,
        "elite",
        480,
        3,
        18,
        35
      ],
      [
        "Heartlands Grand Expedition",
        4,
        "legendary",
        720,
        3,
        20,
        45
      ]
    ]
  },
  {
    "region": "Sunscar",
    "origin": "REG_SUNSCAR",
    "routes": [
      "SCOUT_SUNSCAR",
      "SCOUT_SUNSCAR_SCORCHWIND",
      "SCOUT_SUNSCAR_MIRAGE",
      "SCOUT_SUNSCAR_CROWN"
    ],
    "materials": [
      "DUNEWOOD",
      "OASIS_CARP",
      "AMBERGLASS",
      "SUNSTONE_ORE",
      "ASTRAL_SCRIPT"
    ],
    "rows": [
      [
        "Saffron Gate Supplies",
        0,
        "rescue",
        30,
        1,
        5,
        20
      ],
      [
        "Oasis Gathering Run",
        0,
        "foraging",
        60,
        1,
        5,
        20
      ],
      [
        "Desert Trail Practice",
        0,
        "training",
        60,
        1,
        5,
        20
      ],
      [
        "Saffron Evening Patrol",
        0,
        "patrol",
        120,
        1,
        8,
        20
      ],
      [
        "Scorchwind Timber Run",
        1,
        "foraging",
        120,
        1,
        8,
        23
      ],
      [
        "Oasis Bonding Walk",
        0,
        "bonding",
        120,
        1,
        8,
        20
      ],
      [
        "Dune Prowler Hunt",
        1,
        "hunting",
        180,
        1,
        10,
        25
      ],
      [
        "Mirage Basin Recovery",
        2,
        "salvage",
        180,
        1,
        10,
        30
      ],
      [
        "Caravan Supply Escort",
        0,
        "patrol",
        240,
        2,
        12,
        25
      ],
      [
        "Mirage Water Rescue",
        2,
        "rescue",
        240,
        2,
        12,
        30
      ],
      [
        "Scorchwind Training Detail",
        1,
        "training",
        360,
        2,
        15,
        30
      ],
      [
        "Sunscar Bond Patrol",
        2,
        "bonding",
        360,
        2,
        15,
        35
      ],
      [
        "Crown Mine Salvage",
        3,
        "salvage",
        360,
        2,
        16,
        40
      ],
      [
        "Crown Guard Expedition",
        3,
        "elite",
        480,
        3,
        18,
        45
      ],
      [
        "Desert Nightwatch",
        2,
        "elite",
        480,
        3,
        18,
        45
      ],
      [
        "Royal Sand Expedition",
        3,
        "legendary",
        720,
        3,
        20,
        50
      ]
    ]
  },
  {
    "region": "Frostmarch",
    "origin": "REG_FROSTMARCH",
    "routes": [
      "SCOUT_FROSTMARCH",
      "SCOUT_FROSTMARCH_WHITEPINE",
      "SCOUT_FROSTMARCH_SHIVERLAKE",
      "SCOUT_FROSTMARCH_WYRMSPINE"
    ],
    "materials": [
      "WHITEPINE_LOG",
      "ICEFIN",
      "FROSTIRON",
      "RIMEGLASS",
      "CHOIR_BLOOM"
    ],
    "rows": [
      [
        "Snowline Supply Run",
        0,
        "rescue",
        30,
        1,
        8,
        30
      ],
      [
        "Whitepine Foraging",
        1,
        "foraging",
        60,
        1,
        8,
        32
      ],
      [
        "Frost Camp Practice",
        0,
        "training",
        60,
        1,
        8,
        30
      ],
      [
        "Snowline Patrol",
        0,
        "patrol",
        120,
        1,
        10,
        30
      ],
      [
        "Shiverlake Fishing",
        2,
        "foraging",
        120,
        1,
        10,
        35
      ],
      [
        "Warm Hearth Bonding",
        0,
        "bonding",
        120,
        1,
        10,
        30
      ],
      [
        "Whitepine Beast Hunt",
        1,
        "hunting",
        180,
        1,
        12,
        35
      ],
      [
        "Frozen Supply Recovery",
        2,
        "salvage",
        180,
        1,
        12,
        40
      ],
      [
        "Winter Road Escort",
        1,
        "patrol",
        240,
        2,
        14,
        35
      ],
      [
        "Shiverlake Rescue Team",
        2,
        "rescue",
        240,
        2,
        14,
        40
      ],
      [
        "Whiteout Training",
        1,
        "training",
        360,
        2,
        16,
        45
      ],
      [
        "Frozen Camp Bonding",
        2,
        "bonding",
        360,
        2,
        16,
        45
      ],
      [
        "Wyrmspine Salvage",
        3,
        "salvage",
        360,
        2,
        18,
        50
      ],
      [
        "Wyrmspine Watch",
        3,
        "elite",
        480,
        3,
        20,
        55
      ],
      [
        "Northern Ranger Company",
        2,
        "elite",
        480,
        3,
        20,
        55
      ],
      [
        "Frostmarch Grand Traverse",
        3,
        "legendary",
        720,
        3,
        20,
        60
      ]
    ]
  },
  {
    "region": "Ashlands",
    "origin": "REG_ASHLANDS",
    "routes": [
      "SCOUT_ASHLANDS"
    ],
    "materials": [
      "CINDERWOOD_LOG",
      "EMBERFIN",
      "BLACKGLASS_ORE",
      "BANNER_ASH",
      "BLACKGLASS_CORE"
    ],
    "rows": [
      [
        "Cinder Camp Supplies",
        0,
        "rescue",
        30,
        1,
        10,
        60
      ],
      [
        "Emberbank Foraging",
        0,
        "foraging",
        60,
        1,
        10,
        60
      ],
      [
        "Ashfield Practice",
        0,
        "training",
        120,
        1,
        12,
        60
      ],
      [
        "Cinder Road Patrol",
        0,
        "patrol",
        120,
        1,
        12,
        60
      ],
      [
        "Furnace Bonding Walk",
        0,
        "bonding",
        180,
        1,
        14,
        65
      ],
      [
        "Ashland Beast Hunt",
        0,
        "hunting",
        240,
        2,
        15,
        65
      ],
      [
        "Blackglass Recovery",
        0,
        "salvage",
        360,
        2,
        18,
        70
      ],
      [
        "Furnace Rescue Detail",
        0,
        "rescue",
        360,
        2,
        18,
        70
      ],
      [
        "Crucible Watch",
        0,
        "elite",
        480,
        3,
        20,
        75
      ],
      [
        "Ashlands Grand Expedition",
        0,
        "legendary",
        720,
        3,
        20,
        80
      ]
    ]
  }
];
const rate:Record<ExpeditionDifficulty,number>={easy:1,normal:1.1,advanced:1.25,elite:1.4,legendary:1.6};
function difficulty(kind:ExpeditionKind,minutes:number,team:number):ExpeditionDifficulty {
 return kind==='legendary'?'legendary':kind==='elite'?'elite':minutes>=360?'advanced':minutes>120||team>1?'normal':'easy';
}
function materialPair(g:Group,kind:ExpeditionKind,route:number):string[]{
 const m=g.materials;
 if(g.region==='Asterfall'){
  if(kind==='hunting')return [m[3],m[4]];
  if(kind==='salvage')return [m[5],m[10]];
  if(route===1)return [m[6],m[2]];
  if(route===2)return [m[7],m[8]];
  if(route>=3)return [m[10],m[0]];
  return [m[0],m[1]];
 }
 return kind==='salvage'||kind==='hunting'?[m[2],m[3]]:[m[0],m[1]];
}
export const ROTATING_EXPEDITION_TEMPLATES:readonly ExpeditionTemplate[]=groups.flatMap((g,regionIndex)=>g.rows.map((row,i)=>{
 const [name,route,kind,minutes,team,minimumCompanionLevel,minimumExplorationLevel]=row;
 const d=difficulty(kind,minutes,team),hours=minutes/60,regional=1+regionIndex*.15,materialRate=kind==='foraging'?1.5:kind==='salvage'?1.35:1;
 const materials=Object.fromEntries(materialPair(g,kind,route).map((id,j)=>[id,Math.max(1,Math.round(hours*(j===0?5:3)*rate[d]*materialRate))]));
 return {id:'EXP2_'+g.region.toUpperCase()+'_'+String(i+1).padStart(2,'0'),name,region:g.region,originId:g.origin,routeId:g.routes[route],kind,difficulty:d,minutes,minimumCompanions:team,maximumCompanions:Math.min(3,team+1),minimumCompanionLevel,minimumExplorationLevel,minimumCampLevel:1,
 ...(team>1&&kind==='hunting'?{requiredRole:'damage' as const}:team>1&&kind==='rescue'?{requiredRole:'support' as const}:team>1&&kind==='elite'?{requiredRole:'tank' as const}:{}),
 bonusRegionalAffinity:true, goldCost:Math.round(hours*regional*120),
 rewards:{gold:Math.round(hours*regional*175*(kind==='patrol'?1.4:1)),essence:Math.max(1,Math.round(hours*2.5*rate[d]*(kind==='rescue'?1.25:1))),companionXp:Math.max(1,Math.round(hours*55*(kind==='training'?1.35:1))),bondXp:Math.max(1,Math.round(hours*5*(kind==='bonding'?1.5:1))),materials}};
}));
