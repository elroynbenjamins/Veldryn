import type {GatherDef} from './skills';
import type {ItemDef} from './items';
import {EQ2_HERB_NODES} from './equipment-v2-materials';

export type HerbalismMethodId='balanced'|'quick'|'careful'|'bountiful';
export interface HerbalismMethodDef{id:HerbalismMethodId;name:string;unlockLevel:number;description:string;actionTimeMultiplier:number;yieldMultiplier:number;xpMultiplier:number;rareFindMultiplier:number;}
export const HERBALISM_METHODS:readonly HerbalismMethodDef[]=[
  {id:'balanced',name:'Balanced Picking',unlockLevel:1,description:'Standard pace, yield, XP and rare-find chance.',actionTimeMultiplier:1,yieldMultiplier:1,xpMultiplier:1,rareFindMultiplier:1},
  {id:'quick',name:'Quick Harvest',unlockLevel:20,description:'Harvest faster, but sacrifice some normal yield and rare-find chance.',actionTimeMultiplier:.85,yieldMultiplier:.90,xpMultiplier:.95,rareFindMultiplier:.75},
  {id:'careful',name:'Careful Harvest',unlockLevel:45,description:'Slower hand-picking with better XP and a much higher rare botanical chance.',actionTimeMultiplier:1.18,yieldMultiplier:1,xpMultiplier:1.05,rareFindMultiplier:1.5},
  {id:'bountiful',name:'Bountiful Harvest',unlockLevel:70,description:'Take extra time to maximize ordinary herb yield.',actionTimeMultiplier:1.12,yieldMultiplier:1.20,xpMultiplier:.90,rareFindMultiplier:1},
] as const;
export function herbalismMethod(id:unknown,level=1){const row=HERBALISM_METHODS.find(method=>method.id===id&&level>=method.unlockLevel);return row??HERBALISM_METHODS[0];}
export function herbalismMethodUnlocked(id:HerbalismMethodId,level:number){return level>=(HERBALISM_METHODS.find(row=>row.id===id)?.unlockLevel??999);}
export function herbalismInsightMultiplier(level:number){return level>=100?1.5:level>=75?1.35:level>=50?1.2:level>=25?1.1:1;}

export const HERBALISM_ESSENCE_BY_ZONE:Readonly<Record<string,{itemId:string;baseChance:number}>>={
  // Verdant Binding Resin is required by every T1 class kit. Double only the
  // underlying Asterfall rare botanical drop; T2+ essences remain unchanged.
  GREENFIELDS:{itemId:'ASTERFALL_BOTANICAL_ESSENCE',baseChance:.020},SILVERBROOK:{itemId:'ASTERFALL_BOTANICAL_ESSENCE',baseChance:.020},IRONWOOD:{itemId:'ASTERFALL_BOTANICAL_ESSENCE',baseChance:.020},OLD_MINES:{itemId:'ASTERFALL_BOTANICAL_ESSENCE',baseChance:.020},KINGS_ROAD:{itemId:'ASTERFALL_BOTANICAL_ESSENCE',baseChance:.025},
  // The four Sunscar zones deliberately have no rare botanical find. Every other regional essence
  // has a consumer -- Asterfall feeds Verdant Binding Resin and Oathglass Solvent, Frostmarch the
  // Regional Catalyst, Ashlands the Radiant Catalyst -- but no recipe ever consumed
  // SUNSCAR_BOTANICAL_ESSENCE, so harvesting Saffron Gate, Scorchwind Flats, Mirage Basin and
  // Tyrant's Crown only accumulated a dead item. At .015 on 92-124s nodes it arrives about once
  // per 1.7 hours, which is far too scarce for any sink to be worth farming for, so the drop is
  // retired rather than given a rate it would need to be useful.
  // SUNSCAR_BOTANICAL_ESSENCE itself stays a registered item (see HERB_ITEMS): offline-first saves
  // may still hold stacks that have not synced, and it remains sellable.
  THAWGATE:{itemId:'FROSTMARCH_BOTANICAL_ESSENCE',baseChance:.0175},WHITEPINE_REACH:{itemId:'FROSTMARCH_BOTANICAL_ESSENCE',baseChance:.0175},SHIVERLAKE:{itemId:'FROSTMARCH_BOTANICAL_ESSENCE',baseChance:.0175},WYRMSPINE:{itemId:'FROSTMARCH_BOTANICAL_ESSENCE',baseChance:.0175},ASHLANDS:{itemId:'ASHLANDS_BOTANICAL_ESSENCE',baseChance:.020},
};

/** Regional nodes continue the same hand-picking activity lane beyond Asterfall. */
const HERB_NODES_LEGACY:GatherDef[]=([
  {id:'DEWLEAF_PATCH',name:'Dewleaf Patch',itemId:'DEWLEAF',zoneId:'GREENFIELDS',unlockLevel:1,seconds:30,xp:9},
  {id:'RIVER_MINT_BED',name:'River Mint Bed',itemId:'RIVER_MINT',zoneId:'SILVERBROOK',unlockLevel:8,seconds:40,xp:20},
  {id:'IRONBLOOM_THICKET',name:'Ironbloom Thicket',itemId:'IRONBLOOM',zoneId:'IRONWOOD',unlockLevel:18,seconds:50,xp:38},
  {id:'CAVELICHEN_COLONY',name:'Cavelichen Colony',itemId:'CAVELICHEN',zoneId:'OLD_MINES',unlockLevel:30,seconds:60,xp:68},
  {id:'CROWN_SAGE_GROVE',name:'Crown Sage Grove',itemId:'CROWN_SAGE',zoneId:'KINGS_ROAD',unlockLevel:45,seconds:70,xp:110},
  {id:'OATHBLOSSOM_PATCH',name:'Oathblossom Patch',itemId:'OATHBLOSSOM',zoneId:'KINGS_ROAD',unlockLevel:60,seconds:80,xp:170},
  {id:'SUNSCALE_BLOOM',name:'Sunscale Bloom',itemId:'SUNSCALE',zoneId:'SAFFRON_GATE',unlockLevel:26,seconds:92,xp:215},
  {id:'FROSTBELL_FLOWER',name:'Frostbell Flower',itemId:'FROSTBLOOM',zoneId:'THAWGATE',unlockLevel:46,seconds:118,xp:310},
{id:'WINTERMINT_PATCH',name:'Wintermint Patch',itemId:'WINTERMINT',zoneId:'THAWGATE',unlockLevel:48,seconds:122,xp:325},
  {id:'MIRAGE_SALTBLOOM',name:'Mirage Saltbloom',itemId:'SUNSCALE',zoneId:'MIRAGE_BASIN',unlockLevel:36,seconds:108,xp:250},
  {id:'ASTRAL_SAGE',name:'Observatory Astral Sage',itemId:'SUNSCALE',zoneId:'TYRANTS_CROWN',unlockLevel:43,seconds:124,xp:305},
  {id:'WHITEPINE_FROSTBELL',name:'Whitepine Frostbell Thicket',itemId:'FROSTBLOOM',zoneId:'WHITEPINE_REACH',unlockLevel:53,seconds:132,xp:340},
  {id:'ASHEN_MYRRH_GROVE',name:'Ashen Myrrh Grove',itemId:'ASHEN_MYRRH',zoneId:'ASHLANDS',unlockLevel:71,seconds:145,xp:440},
  ...EQ2_HERB_NODES,
  {id:'ASHEN_MYRRH_CROWN',name:'Ashen Myrrh Crown',itemId:'ASHEN_MYRRH',zoneId:'ASHLANDS',unlockLevel:86,seconds:164,xp:560},
] as Omit<GatherDef,'skillId'|'min'|'max'|'difficultyMultiplier'|'recommendedToolTier'>[]).map(node=>{
  const difficultyMultiplier=node.unlockLevel>=15?1.5:node.unlockLevel>=7?1.2:1;
  const recommendedToolTier=node.unlockLevel>=46?4:node.unlockLevel>=20?3:node.unlockLevel>=10?2:1;
  const xpMultiplier=node.unlockLevel>=15?1.45:node.unlockLevel>=7?1.35:1;
  return {...node,skillId:'herbalism' as const,min:1,max:1,seconds:Math.ceil(node.seconds*2),xp:Math.round(node.xp*xpMultiplier),difficultyMultiplier,recommendedToolTier};
});

/** Sunscar onward: twice as many completions for roughly the same XP/hour.
 * Keep exact pre-update definitions for already-reserved work; no offline claim
 * can retroactively earn the new material rate. Earlier Asterfall nodes and
 * all per-completion drops, yields and modifiers are unchanged. */
const FASTER_HERB_ZONES=new Set(['SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN','THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE','ASHLANDS']);
export const HERB_NODES:GatherDef[]=HERB_NODES_LEGACY.map(node=>FASTER_HERB_ZONES.has(node.zoneId)
  ?{...node,seconds:node.seconds/2,xp:Math.round(node.xp/2)}:node);
export function herbalismNodeForActivity(targetId:string,paceVersion?:2){
  return (paceVersion===2?HERB_NODES:HERB_NODES_LEGACY).find(node=>node.id===targetId);
}

export const HERB_ITEMS:ItemDef[]=[
  {id:'DEWLEAF',name:'Dewleaf',type:'material',value:2,rarity:'common'},
  {id:'RIVER_MINT',name:'River Mint',type:'material',value:4,rarity:'common'},
  {id:'IRONBLOOM',name:'Ironbloom',type:'material',value:8,rarity:'uncommon'},
  {id:'CAVELICHEN',name:'Cavelichen',type:'material',value:14,rarity:'uncommon'},
  {id:'CROWN_SAGE',name:'Crown Sage',type:'material',value:22,rarity:'rare'},
  {id:'OATHBLOSSOM',name:'Oathblossom',type:'material',value:32,rarity:'rare'},
  {id:'SUNSCALE',name:'Sunscale Bloom',type:'material',value:48,rarity:'rare'},
  {id:'FROSTBLOOM',name:'Frostbell Flower',type:'material',value:72,rarity:'rare'},
  {id:'ASHEN_MYRRH',name:'Ashen Myrrh',type:'material',value:105,rarity:'epic'},
  {id:'ASTERFALL_BOTANICAL_ESSENCE',name:'Asterfall Botanical Essence',type:'material',value:55,rarity:'rare',passive:'A rare concentrated botanical reagent from Asterfall harvesting.'},
  {id:'SUNSCAR_BOTANICAL_ESSENCE',name:'Sunscar Botanical Essence',type:'material',value:110,rarity:'rare',passive:'A rare concentrated botanical reagent from Sunscar harvesting.'},
  {id:'FROSTMARCH_BOTANICAL_ESSENCE',name:'Frostmarch Botanical Essence',type:'material',value:180,rarity:'epic',passive:'A rare concentrated botanical reagent from Frostmarch harvesting.'},
  {id:'ASHLANDS_BOTANICAL_ESSENCE',name:'Ashlands Botanical Essence',type:'material',value:300,rarity:'epic',passive:'A rare concentrated botanical reagent from Ashlands harvesting.'},
];
