import type {ItemRarity} from '../core/item-rarity';
import {LAUNCH_MATERIALS_V2} from './equipment-v2-launch-preview.generated';
import {EQUIPMENT_V2_LEVEL_FLOORS} from '../core/equipment-crafting-v2-economy';

/** Live Equipment 2.0 materials.
 *
 * The launch catalogue names 80 inputs; 24 are long-standing live resources. The 56 `EQ2_` ids are
 * registered here, each with a real way to get it:
 *  - gather: herbalism fibre beds and mining drifts in the catalogue's region and level band;
 *  - hunt: drops on the live monster that matches the catalogue's (backend) enemy source;
 *  - process: smithing/tailoring processing (planks are sawn at the smithy) and alchemy brews.
 *
 * Kept free of imports from items/skills/monsters so those catalogues can include it without cycles.
 */

type MaterialTuple=(typeof LAUNCH_MATERIALS_V2)[number];
const EQ2_TUPLES:readonly MaterialTuple[]=LAUNCH_MATERIALS_V2.filter(row=>row[0].startsWith('EQ2_'));

const TIER_VALUE=[0,6,14,40,90,160] as const;
const TIER_RARITY:readonly ItemRarity[]=['common','common','common','uncommon','uncommon','rare'];
const crafted=(row:MaterialTuple)=>!!row[8]?.length;

export interface Eq2MaterialItemDef{id:string;name:string;type:'material';value:number;rarity:ItemRarity;passive:string}
export const EQ2_MATERIAL_ITEMS:Eq2MaterialItemDef[]=EQ2_TUPLES.map(row=>{
 const [id,name,region,tier]=row;
 const inputValue=crafted(row)?(row[8]??[]).reduce((sum,[,q])=>sum+q,0):1;
 return {id,name,type:'material',value:Math.round(TIER_VALUE[tier]*(crafted(row)?Math.max(2,inputValue*.8):1)),
  rarity:TIER_RARITY[tier]??'common',passive:`Equipment 2.0 crafting material from ${region}.`};
});
export const EQ2_MATERIAL_IDS:ReadonlySet<string>=new Set(EQ2_MATERIAL_ITEMS.map(item=>item.id));

/** The lowest craft level any tier-5 piece asks for. T5 sits outside EquipmentV2Tier and
 * has a spread of craft levels (42, 43, 44 and 48) rather than one floor, so its materials
 * follow the entry point: clearing the first T5 recipe must also clear its inputs. */
const T5_ENTRY_CRAFT_LEVEL=42;

/** Processing lane by catalogue profession; the level band follows the material's tier.
 *
 * The level IS the tier's gear profession floor, read from the same constant the recipes
 * use, so a tier whose gear you can craft is a tier whose materials you can process.
 * Tier 3 read 26, which is the T3 *character* floor rather than its profession floor of
 * 20: the components feeding T3 gear demanded six profession levels more than the gear
 * itself, so hitting the advertised unlock left the recipe uncraftable. Tiers 1, 2 and 4
 * already matched, which is why only tier 3 stranded players.
 *
 * Tier 5 is outside EquipmentV2Tier, so it cannot read a floor and is pinned instead to
 * 42, the lowest craft level any T5 piece asks for. It read 46, which stranded the 76 T5
 * pieces that unlock at 42, 43 or 44 -- the same fault as tier 3, in a tier whose gear
 * levels are a spread rather than one floor. The 20 pieces at 48 are unaffected either
 * way: gear needing more than its materials costs a player nothing.
 */
const TIER_PROCESS=[
 null,
 {level:EQUIPMENT_V2_LEVEL_FLOORS.profession[1],xp:60,gold:20,seconds:40},
 {level:EQUIPMENT_V2_LEVEL_FLOORS.profession[2],xp:130,gold:40,seconds:48},
 {level:EQUIPMENT_V2_LEVEL_FLOORS.profession[3],xp:340,gold:160,seconds:150},
 {level:EQUIPMENT_V2_LEVEL_FLOORS.profession[4],xp:470,gold:260,seconds:200},
 {level:T5_ENTRY_CRAFT_LEVEL,xp:820,gold:560,seconds:360},
] as const;
const verb:Record<string,string>={smithing:'Forge',tailoring:'Weave',woodcutting:'Saw',alchemy:'Brew'};

export interface Eq2ProcessingRecipe{id:string;name:string;skillId:'smithing'|'tailoring';level:number;xp:number;gold:number;seconds:number;repeatableTraining:true;inputs:{itemId:string;quantity:number}[];output:{itemId:string;quantity:number}}
export interface Eq2AlchemyRecipe{id:string;name:string;skillId:'alchemy';level:number;xp:number;gold:number;seconds:number;inputs:{itemId:string;quantity:number}[];output:{itemId:string;quantity:number}}

const processRows=EQ2_TUPLES.filter(crafted);
const recipeFor=(row:MaterialTuple)=>{
 const [id,name,,tier,profession]=row,band=TIER_PROCESS[tier]!;
 return {id:'EQ2_PROCESS_'+id.slice(4),name:`${verb[profession]??'Make'} ${name}`,level:band.level,xp:band.xp,gold:band.gold,seconds:band.seconds,
  inputs:(row[8]??[]).map(([itemId,quantity])=>({itemId,quantity})),output:{itemId:id,quantity:row[7]??1}};
};
/** Planks ("woodcutting") are sawn at the smithy so every Forge lane stays in one processing queue. */
const EQ2_STANDARD_PROCESSING_RECIPES:Eq2ProcessingRecipe[]=processRows.filter(row=>row[4]!=='alchemy').map(row=>({
 ...recipeFor(row),skillId:row[4]==='tailoring'?'tailoring':'smithing',repeatableTraining:true,
}));
/** Optional late-Asterfall trophy reuse in actual Equipment 2.0 intermediates.
 * Standard regional routes remain first and unchanged; every substitute keeps
 * the original level, output, Gold, time and XP, and retains current-region inputs.
 */
const EQ2_RECLAMATION_ROUTES=[
 {base:'EQ2_PROCESS_DUNE_CLOTH',id:'EQ2_PROCESS_RECYCLED_DUNE_CLOTH',name:'Weave Recycled Dune Cloth',inputs:[["EQ2_DUNE_FIBRE",2],["TORN_OATHCLOTH",3]]},
 {base:'EQ2_PROCESS_SUNSCAR_LEATHER',id:'EQ2_PROCESS_RECYCLED_SUNSCAR_LEATHER',name:'Weave Recycled Sunscar Leather',inputs:[["EQ2_SUNSCAR_HIDE",2],["ECHO_TOUCHED_PELT",2]]},
 {base:'EQ2_PROCESS_GLASSBOUND_RIVETS',id:'EQ2_PROCESS_RECLAIMED_GLASSBOUND_RIVETS',name:'Forge Reclaimed Glassbound Rivets',inputs:[["EQ2_GLASSBOUND_PLATE",1],["SUNSTONE_INGOT",1],["FALLEN_RIVET",2],["LANTERNSTEEL_SHARD",2]]},
 {base:'EQ2_PROCESS_HARDENED_SUNSCAR_LEATHER',id:'EQ2_PROCESS_RECYCLED_HARDENED_SUNSCAR_LEATHER',name:'Weave Recycled Hardened Sunscar Leather',inputs:[["CHARBARK",1],["EQ2_GLASSBOUND_DUST",1],["EQ2_SUNSCAR_LEATHER",2],["BANNER_ASH",3]]},
] as const;
export const EQ2_RECLAMATION_RECIPES:Eq2ProcessingRecipe[]=EQ2_RECLAMATION_ROUTES.map(route=>{
 const base=EQ2_STANDARD_PROCESSING_RECIPES.find(r=>r.id===route.base);
 if(!base)throw new Error('Missing standard processing route '+route.base);
 return {...base,id:route.id,name:route.name,inputs:route.inputs.map(([itemId,quantity])=>({itemId,quantity})),output:{...base.output}};
});
export const EQ2_PROCESSING_RECIPES:Eq2ProcessingRecipe[]=[...EQ2_STANDARD_PROCESSING_RECIPES,...EQ2_RECLAMATION_RECIPES];
export const EQ2_ALCHEMY_RECIPES:Eq2AlchemyRecipe[]=processRows.filter(row=>row[4]==='alchemy').map(row=>({...recipeFor(row),skillId:'alchemy'}));

/** Raw gathering nodes for catalogue "gather candidate" materials. */
export const EQ2_MINING_NODES=[
 {id:'EQ2_MIRAGE_GLASS_DRIFT',skillId:'mining' as const,name:'Glassbound Dust Drift',unlockLevel:34,seconds:54,xp:120,itemId:'EQ2_GLASSBOUND_DUST',min:1,max:2,zoneId:'MIRAGE_BASIN'},
 {id:'EQ2_FROSTSALT_CRUST',skillId:'mining' as const,name:'Frostsalt Crust',unlockLevel:46,seconds:62,xp:180,itemId:'EQ2_FROSTSALT',min:1,max:2,zoneId:'THAWGATE'},
];
export const EQ2_WOODCUTTING_NODES=[
 {id:'EQ2_CHARBARK_STAND',skillId:'woodcutting' as const,name:'Charbark Stand',unlockLevel:33,seconds:53,xp:108,itemId:'CHARBARK',min:1,max:1,zoneId:'SCORCHWIND_FLATS'},
];
export const EQ2_HERB_NODES=[
 {id:'EQ2_THORN_FIBRE_TANGLE',name:'Thorn Fibre Tangle',itemId:'EQ2_THORN_FIBRE',zoneId:'IRONWOOD',unlockLevel:8,seconds:40,xp:20},
 {id:'EQ2_DUNE_FIBRE_TUFT',name:'Dune Fibre Tufts',itemId:'EQ2_DUNE_FIBRE',zoneId:'SAFFRON_GATE',unlockLevel:26,seconds:92,xp:215},
 {id:'EQ2_SOUL_FIBRE_BED',name:'Soul Fibre Bed',itemId:'EQ2_SOUL_FIBRE',zoneId:'SCORCHWIND_FLATS',unlockLevel:34,seconds:104,xp:245},
 {id:'EQ2_SAFFRON_REED_BED',name:'Saffron Reed Bed',itemId:'SAFFRON_REED',zoneId:'MIRAGE_BASIN',unlockLevel:32,seconds:100,xp:235},
 {id:'EQ2_MIRAGE_BLOOM_PATCH',name:'Mirage Bloom Patch',itemId:'MIRAGE_BLOOM',zoneId:'MIRAGE_BASIN',unlockLevel:36,seconds:108,xp:255},
 {id:'EQ2_FROSTFLAX_FIELD',name:'Frostflax Field',itemId:'EQ2_FROSTFLAX',zoneId:'THAWGATE',unlockLevel:46,seconds:118,xp:310},
];

/** Hunt sources: catalogue enemy candidates mapped onto the live monster roster by region and theme.
 * Chances are authored before the monster table's ordinary-material normalisation (×0.5, ×0.95). */
export const EQ2_MONSTER_DROPS:Readonly<Record<string,{itemId:string;chance:number;min:number;max:number}[]>>={
 MOSS_RAT:[{itemId:'EQ2_MOSS_RAT_PELT',chance:.45,min:1,max:1}],
 ROADSIDE_BOAR:[{itemId:'EQ2_MOSS_RAT_PELT',chance:.20,min:1,max:1}],
 VENOM_WEAVER:[{itemId:'EQ2_THORN_FIBRE',chance:.30,min:1,max:2}],
 SUNSCAR_SCORPION:[{itemId:'EQ2_SUNSCAR_SCALE',chance:.22,min:1,max:1},{itemId:'EQ2_SUNSCAR_HIDE',chance:.30,min:1,max:1}],
 SAFFRON_MARAUDER:[{itemId:'EQ2_ASH_FEATHER',chance:.35,min:1,max:1},{itemId:'EQ2_SUNSCAR_HIDE',chance:.30,min:1,max:1}],
 DUSTVEIL_RUNNER:[{itemId:'EQ2_ASH_FEATHER',chance:.35,min:1,max:1},{itemId:'EQ2_SUNSCAR_HIDE',chance:.40,min:1,max:1}],
 DUNE_ORACLE:[{itemId:'EQ2_MIRAGE_ESSENCE',chance:.20,min:1,max:1}],
 GLASS_DUNE_STRIDER:[{itemId:'EQ2_SUNSCAR_SCALE',chance:.22,min:1,max:1}],
 SANDPLATE_JUGGERNAUT:[{itemId:'EQ2_SUNSCAR_SCALE',chance:.24,min:1,max:1}],
 MIRAGE_SHADE:[{itemId:'EQ2_MIRAGE_ESSENCE',chance:.35,min:1,max:1}],
 PRISM_HEXER:[{itemId:'EQ2_MIRAGE_ESSENCE',chance:.35,min:1,max:1}],
 GLASSBOUND_SENTINEL:[{itemId:'EQ2_GLASSBOUND_PLATE',chance:.35,min:1,max:1}],
 OBSERVATORY_KEEPER:[{itemId:'EQ2_GLASSBOUND_DUST',chance:.30,min:1,max:2}],
 ROYAL_SANDGUARD:[{itemId:'EQ2_GLASSBOUND_PLATE',chance:.35,min:1,max:1}],
 CROWN_EXECUTIONER:[{itemId:'EQ2_GLASSBOUND_PLATE',chance:.30,min:1,max:1}],
 FROSTWOLF:[{itemId:'EQ2_RIMEWOLF_HIDE',chance:.40,min:1,max:1},{itemId:'EQ2_RIME_FANG',chance:.25,min:1,max:1}],
 ICEBOUND_RAIDER:[{itemId:'EQ2_SNOWHORN_FUR',chance:.35,min:1,max:2},{itemId:'EQ2_SNOWHORN_HORN',chance:.25,min:1,max:1}],
 RIME_BERSERKER:[{itemId:'EQ2_SNOWHORN_FUR',chance:.35,min:1,max:2},{itemId:'EQ2_SNOWHORN_HORN',chance:.25,min:1,max:1}],
 BELLWRAITH:[{itemId:'EQ2_FROSTCLOTH',chance:.35,min:1,max:1},{itemId:'EQ2_FROSTBOUND_INSIGNIA',chance:.20,min:1,max:1}],
 CHOIR_HUNTER:[{itemId:'EQ2_FROSTCLOTH',chance:.30,min:1,max:1},{itemId:'EQ2_FROSTBOUND_INSIGNIA',chance:.25,min:1,max:1}],
 LAKEBOUND_SPECTER:[{itemId:'EQ2_FROSTCLOTH',chance:.30,min:1,max:1},{itemId:'EQ2_FROSTBOUND_INSIGNIA',chance:.20,min:1,max:1}],
 FROSTNEEDLE_BROOD:[{itemId:'EQ2_NEEDLEFANG_PELT',chance:.40,min:1,max:1}],
 RIME_STALKER:[{itemId:'EQ2_RIMECAP_HEART',chance:.30,min:1,max:1},{itemId:'EQ2_RIME_ESSENCE',chance:.30,min:1,max:1}],
 SNOW_TREANT:[{itemId:'EQ2_RIMECAP_HEART',chance:.25,min:1,max:1},{itemId:'EQ2_RIME_ESSENCE',chance:.30,min:1,max:1}],
};

/** Every EQ2 material must have at least one source: a node, a monster drop or a recipe. */
export function eq2MaterialSourceGaps():string[]{
 const sourced=new Set<string>([
  ...EQ2_MINING_NODES.map(n=>n.itemId),...EQ2_WOODCUTTING_NODES.map(n=>n.itemId),...EQ2_HERB_NODES.map(n=>n.itemId),
  ...Object.values(EQ2_MONSTER_DROPS).flat().map(d=>d.itemId),
  ...EQ2_PROCESSING_RECIPES.map(r=>r.output.itemId),...EQ2_ALCHEMY_RECIPES.map(r=>r.output.itemId),
 ]);
 return [...EQ2_MATERIAL_IDS].filter(id=>!sourced.has(id));
}
