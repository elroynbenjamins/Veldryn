import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../core/progression';
import { ClassId,GatheringSkillId,GearSlot,GemEffectId,GemSocketKind,GemStat } from '../core/types';
import {ItemRarity} from '../core/item-rarity';
import {NOVICE_ITEMS} from './novice-sets';
import {GUILD_COMPONENT_ITEMS} from './guild-components';
import {CROSS_PROFESSION_COMPONENT_ITEMS} from './cross-profession-components';
import {TOOL_BLUEPRINT_ITEMS,TOOL_ITEMS} from './gathering-tools';
import {HERB_ITEMS} from './herbalism';
import {ALCHEMY_EQUIPMENT_INFUSION_ITEMS,POTION_ITEMS} from './alchemy';
import {EQUIPMENT_ITEMS_V33} from './equipment-items-v33';
import {EQ2_MATERIAL_ITEMS} from './equipment-v2-materials';
import {EQ2_BLUEPRINT_ITEMS,EQ2_GEAR_ITEMS} from './equipment-v2-items';
import {GEM_ITEMS_V1,RAW_GEM_ITEMS_V1,type MobileGemGradeV1} from './gems-v1';
import {GEM_ITEMS_V2,RAW_GEM_ITEMS_V2} from './gems-v2';
import {gatheringEquipmentDefinitionReview} from './world-boss-gathering-catalog-review';
export interface ItemDef {
  id:string; name:string; guildOnly?:boolean; type:'material'|'gear'|'quest'|'food'|'tool'|'gem'|'potion'; slot?:GearSlot;
  attack?:number; defense?:number; hp?:number; heal?:number; readiness?:number;
  toolSkillId?:GatheringSkillId;toolTier?:number;actionTimeMultiplier?:number;
  rarity?:ItemRarity; passive?:string; knowledgeUnlockId?:string;
  value:number; salvage?:{itemId:string;quantity:number};
  classRestriction?:ClassId; requiredLevel?:number; noviceSetId?:string; equipmentSetId?:string; /** Equipment 2.0 tier (1–5); used where no `T<n>_` set id exists. */ equipmentTier?:number; rawGemFamilyId?:string; rawGemGrade?:MobileGemGradeV1;
  gemStat?:GemStat; gemPercent?:number; gemTier?:MobileGemGradeV1; gemKind?:GemSocketKind; gemEffect?:GemEffectId; gemEffectValue?:number;
  /** Canonical five-grade gem identity. Legacy shards/sigils omit these fields and remain migration-compatible. */
  gemFamilyId?:string; gemGrade?:MobileGemGradeV1;
}

const BASE_ITEMS:ItemDef[]=[
...NOVICE_ITEMS,
{id:'HOLY_WATER',name:'Holy Water',type:'material',value:0,rarity:'uncommon'},
...TOOL_ITEMS,
...TOOL_BLUEPRINT_ITEMS,
...HERB_ITEMS,
...POTION_ITEMS,
...ALCHEMY_EQUIPMENT_INFUSION_ITEMS,
// Enhancement economy. Gems are intentionally scarce drops; tempering materials are universal.
{id:'GEM_DUST',name:'Gem Dust',type:'material',value:18,rarity:'uncommon'},
{id:'REGIONAL_CATALYST',name:'Regional Catalyst',type:'material',value:650,rarity:'epic'},
{id:'RADIANT_CATALYST',name:'Radiant Catalyst',type:'material',value:2400,rarity:'mythic'},
...RAW_GEM_ITEMS_V1,
...GEM_ITEMS_V1,
{id:'TEMPERING_DUST',name:'Tempering Dust',type:'material',value:22,rarity:'uncommon'},
{id:'ASTERFALL_MINERAL_ESSENCE',name:'Asterfall Mineral Essence',type:'material',value:75,rarity:'rare',passive:'Rare concentrated ore resonance from Mining in Greenfields and the Old Mines. Used for early equipment enchanting.'},
{id:'TEMPERING_CORE',name:'Tempering Core',type:'material',value:180,rarity:'rare'},
{id:'EMBER_SHARD',name:'Ember Shard',type:'gem',gemStat:'attack',gemPercent:.02,gemTier:1,value:320,rarity:'rare'},
{id:'EMBERHEART_GEM',name:'Emberheart Gem',type:'gem',gemStat:'attack',gemPercent:.05,gemTier:2,value:1900,rarity:'legendary'},
{id:'WARD_SHARD',name:'Ward Shard',type:'gem',gemStat:'defense',gemPercent:.02,gemTier:1,value:320,rarity:'rare'},
{id:'WARDHEART_GEM',name:'Wardheart Gem',type:'gem',gemStat:'defense',gemPercent:.05,gemTier:2,value:1900,rarity:'legendary'},
{id:'VITALITY_SHARD',name:'Vitality Shard',type:'gem',gemStat:'hp',gemPercent:.02,gemTier:1,value:320,rarity:'rare'},
{id:'VITALITY_HEART_GEM',name:'Vitality Heart Gem',type:'gem',gemStat:'hp',gemPercent:.05,gemTier:2,value:1900,rarity:'legendary'},
// Effect Gems occupy the dedicated Effect socket. They modify combat behavior rather than primary stats.
{id:'SWIFT_SIGIL',name:'Swift Sigil',type:'gem',gemKind:'effect',gemEffect:'combat_speed',gemEffectValue:.02,gemTier:1,value:520,rarity:'rare',passive:'+2% combat speed while equipped'},
{id:'BOSSBANE_SIGIL',name:'Bossbane Sigil',type:'gem',gemKind:'effect',gemEffect:'boss_power',gemEffectValue:.03,gemTier:1,value:620,rarity:'rare',passive:'+3% combat power against bosses'},
{id:'BULWARK_SIGIL',name:'Bulwark Sigil',type:'gem',gemKind:'effect',gemEffect:'damage_reduction',gemEffectValue:.02,gemTier:1,value:620,rarity:'rare',passive:'-2% incoming combat damage'},
// Runtime pack weapon identities; numeric budgets retained from the prior primary weapons.
{id:'basic_sword',name:'Basic Sword',type:'gear',slot:'weapon',attack:4,readiness:1,value:10},
{id:'basic_tower_shield',name:'Basic Tower Shield',type:'gear',slot:'weapon',attack:3,defense:1,readiness:1,value:10},
{id:'basic_chained_weapon',name:'Basic Chained Weapon',type:'gear',slot:'weapon',attack:5,readiness:1,value:10},
{id:'basic_mace',name:'Basic Mace',type:'gear',slot:'weapon',attack:3,defense:1,readiness:1,value:10},
{id:'basic_bow',name:'Basic Bow',type:'gear',slot:'weapon',attack:5,readiness:1,value:10},
{id:'basic_two_handed_weapon',name:'Basic Two-Handed Weapon',type:'gear',slot:'weapon',attack:6,defense:-1,readiness:1,value:10},
{id:'basic_wand',name:'Basic Wand',type:'gear',slot:'weapon',attack:4,readiness:1,value:10},
{id:'basic_main_hand_blade',name:'Basic Main-Hand Blade',type:'gear',slot:'weapon',attack:4,readiness:1,value:10},
{id:'basic_staff',name:'Basic Staff',type:'gear',slot:'weapon',attack:4,hp:5,readiness:1,value:10},

{id:'TRAVEL_RATION',name:'Travel Ration',type:'food',heal:15,readiness:1,value:5},
{id:'COOKED_MEADOW_PERCH',name:'Cooked Meadow Perch',type:'food',heal:20,readiness:2,value:10},
{id:'COOKED_SILVERFIN',name:'Cooked Silverfin',type:'food',heal:22,readiness:3,value:15},
{id:'ROASTED_ROOTSTREAM_TROUT',name:'Roasted Rootstream Trout',type:'food',heal:34,readiness:4,value:25},
{id:'SEARED_RIVER_EEL',name:'Seared River Eel',type:'food',heal:44,readiness:5,value:34},
{id:'IRONWOOD_STEW',name:'Ironwood Hunter Stew',type:'food',heal:77,readiness:7,value:62},
{id:'SUNSCAR_SPICED_PLATTER',name:'Sunscar Spiced Platter',type:'food',heal:123,readiness:11,value:175,rarity:'uncommon'},

{id:'COPPER_ORE',name:'Copper Ore',type:'material',value:5},

{id:'OATHSTONE_ORE',name:'Oathstone Ore',type:'material',value:32},
{id:'CROWNWOOD_LOG',name:'Crownwood Log',type:'material',value:30},
{id:'OATHSCALE_PIKE',name:'Oathscale Pike',type:'material',value:32},
{id:'COPPER_INGOT',name:'Copper Ingot',type:'material',value:28},
{id:'ASTER_IRON_INGOT',name:'Aster-Iron Ingot',type:'material',value:64},
{id:'OATHSTONE_INGOT',name:'Oathstone Ingot',type:'material',value:145},
{id:'REINFORCED_FITTING',name:'Reinforced Fitting',type:'material',value:155},
{id:'BAKED_CAVE_LOACH',name:'Baked Cave Loach',type:'food',heal:55,readiness:6,value:58},
{id:'ROASTED_CROWN_CARP',name:'Roasted Crown Carp',type:'food',heal:70,readiness:8,value:82},
{id:'ROASTED_OATHSCALE',name:'Roasted Oathscale Pike',type:'food',heal:81,readiness:8,value:90},


{id:'ASTER_IRON_ORE',name:'Aster-Iron Ore',type:'material',value:14},
{id:'SUNSTONE_ORE',name:'Sunstone Ore',type:'material',value:65},
{id:'AMBERGLASS',name:'Amberglass',type:'material',value:180,rarity:'uncommon'},
{id:'ASTRAL_SCRIPT',name:'Astral Script',type:'material',value:420,rarity:'rare'},
{id:'GLASSBOUND_CORE',name:'Glassbound Core',type:'material',value:540,rarity:'rare',passive:'A crystalline heart recovered from late-Sunscar Glassbound Sentinels.'},
{id:'FROSTIRON',name:'Frostiron',type:'material',value:150},
{id:'BLACKGLASS_ORE',name:'Blackglass Ore',type:'material',value:240,rarity:'rare'},
{id:'RIMEGLASS',name:'Rimeglass',type:'material',value:430,rarity:'rare'},
{id:'CHOIR_BLOOM',name:'Choir Bloom',type:'material',value:480,rarity:'rare'},
// V33 regional resource identities. Source/drop wiring is authoritative on the backend.
{id:'SAFFRON_REED',name:'Saffron Reed',type:'material',value:95,rarity:'uncommon'},
{id:'MIRAGE_BLOOM',name:'Mirage Bloom',type:'material',value:160,rarity:'uncommon'},
{id:'DUNEWOOD',name:'Dunewood',type:'material',value:85,rarity:'uncommon'},
{id:'CHARBARK',name:'Charbark',type:'material',value:140,rarity:'uncommon'},
{id:'CINDERWOOD_LOG',name:'Cinderwood Log',type:'material',value:210,rarity:'rare'},
{id:'BLACKGLASS_INGOT',name:'Blackglass Ingot',type:'material',value:720,rarity:'epic'},
{id:'SUNSTONE_INGOT',name:'Sunstone Ingot',type:'material',value:260,rarity:'rare'},
{id:'FROSTIRON_INGOT',name:'Frostiron Ingot',type:'material',value:480,rarity:'rare'},
{id:'GRILLED_OASIS_CARP',name:'Grilled Oasis Carp',type:'food',heal:111,readiness:10,value:145,rarity:'uncommon'},
{id:'GLASSFIN_FEAST',name:'Amberglass Glassfin Feast',type:'food',heal:162,readiness:12,value:230,rarity:'rare'},
{id:'FROSTED_ICEFIN',name:'Frosted Icefin',type:'food',heal:213,readiness:14,value:340,rarity:'rare'},
{id:'CHARRED_EMBERFIN',name:'Charred Emberfin',type:'food',heal:281,readiness:16,value:455,rarity:'rare'},
{id:'ASHLANDS_EMBER_STEW',name:'Ashlands Ember Stew',type:'food',heal:332,readiness:17,value:520,rarity:'epic'},
{id:'OASIS_CARP',name:'Oasis Carp',type:'material',value:100,rarity:'uncommon'},
{id:'GLASSFIN',name:'Glassfin',type:'material',value:170,rarity:'rare'},
{id:'SCORPION_VENOM',name:'Scorpion Venom',type:'material',value:130,rarity:'rare'},
{id:'ROYAL_CHITIN',name:'Royal Chitin',type:'material',value:300,rarity:'rare'},
{id:'TYRANT_SEAL',name:'Tyrant Seal',type:'material',value:620,rarity:'rare'},
{id:'WHITEPINE_LOG',name:'Whitepine Log',type:'material',value:120,rarity:'uncommon'},
{id:'RIME_RESIN',name:'Rime Resin',type:'material',value:190,rarity:'rare'},
{id:'WINTERMINT',name:'Wintermint',type:'material',value:170,rarity:'uncommon'},
{id:'ICEFIN',name:'Icefin',type:'material',value:180,rarity:'rare'},
{id:'BELLFIN_SCALE',name:'Bellfin Scale',type:'material',value:260,rarity:'rare'},
{id:'WYRMSCALE',name:'Wyrm Scale',type:'material',value:520,rarity:'rare'},
{id:'FROZEN_HEART',name:'Frozen Heart',type:'material',value:900,rarity:'legendary'},
{id:'GREENWOOD_LOG',name:'Greenwood Log',type:'material',value:4},
{id:'IRONWOOD_LOG',name:'Ironwood Log',type:'material',value:13},
{id:'MEADOW_PERCH',name:'Meadow Perch',type:'material',value:4},
{id:'ROOTSTREAM_TROUT',name:'Rootstream Trout',type:'material',value:11},
{id:'CAVE_LOACH',name:'Cave Loach',type:'material',value:24},
{id:'CROWN_CARP',name:'Crown Carp',type:'material',value:40},
{id:'EMBERFIN',name:'Emberfin',type:'material',value:250,rarity:'rare'},
{id:'SILVERFIN',name:'Silverfin',type:'material',value:6},
{id:'RIVER_EEL',name:'River Eel',type:'material',value:15},


{id:'MOSS_FIBER',name:'Moss Fiber',type:'material',value:3},
{id:'WISP_DUST',name:'Wisp Dust',type:'material',value:7},
{id:'BOAR_HIDE',name:'Boar Hide',type:'material',value:8},
{id:'WOLF_PELT',name:'Wolf Pelt',type:'material',value:13},
{id:'IRONWOOD_FANG',name:'Ironwood Fang',type:'material',value:28},
{id:'THORN_SAP',name:'Thorn Sap',type:'material',value:20},
{id:'TROLL_HIDE',name:'Troll Hide',type:'material',value:42},
{id:'OATHGLASS_SHARD',name:'Oathglass Shard',type:'material',value:85},
{id:'ECHO_TOUCHED_PELT',name:'Echo-Touched Pelt',type:'material',value:140},
{id:'TORN_OATHCLOTH',name:'Torn Oathcloth',type:'material',value:95},
{id:'LANTERNSTEEL_SHARD',name:'Lanternsteel Shard',type:'material',value:125},
{id:'BANNER_ASH',name:'Banner Ash',type:'material',value:75},
{id:'BLACKGLASS_CORE',name:'Blackglass Core',type:'material',value:260,rarity:'rare'},
{id:'CINDER_HEART',name:'Cinder Heart',type:'material',value:420,rarity:'rare'},
{id:'REGENT_SIGIL',name:'Regent Sigil',type:'material',value:850,rarity:'legendary'},
{id:'FALLEN_RIVET',name:'Fallen Rivet',type:'material',value:90},
{id:'ECHO_QUARTZ',name:'Echo Quartz',type:'material',value:85},
{id:'OATHGLASS_FRAGMENT',name:'Oathglass Fragment',type:'material',value:130},
{id:'GLOAM_DUST',name:'Gloam Dust',type:'material',value:105},
{id:'EVENT_BONDBLOOM',name:'Event Bondbloom',type:'material',value:175},
{id:'RUNEBOUND_CORE',name:'Runebound Core',type:'material',value:150},
{id:'ECHO_BAT_WING',name:'Echo Bat Wing',type:'material',value:80},
// Retired item ID: retain this catalog entry only so historical saves that
// already contain OATHGLASS_CAPE remain readable. No quest or loot grants it.
{id:'OATHGLASS_CAPE',name:'Oathglass Cape',type:'gear',slot:'cape',attack:2,defense:6,hp:18,readiness:5,rarity:'rare',requiredLevel:25,value:240},
// Retired quest item: preserve only to read historical saved inventories safely; never drop or grant.
{id:'FALLEN_KNIGHT_SIGIL',name:'Fallen Knight Sigil',type:'quest',value:0},

];
export const ITEMS:ItemDef[]=[...BASE_ITEMS.map(item=>item.requiredLevel===undefined?item:{...item,requiredLevel:rebaseLevel(item.requiredLevel)}),...GUILD_COMPONENT_ITEMS,...CROSS_PROFESSION_COMPONENT_ITEMS,...EQUIPMENT_ITEMS_V33,...EQ2_MATERIAL_ITEMS,...EQ2_GEAR_ITEMS,...EQ2_BLUEPRINT_ITEMS,
 // Keep the seasonal item definition available for save/settlement compatibility; presentation and writes are server-window gated.
 {id:'FROSTFALL_CHRISTMAS_LIGHTS_2026',name:'Christmas Lights',type:'material',value:0,rarity:'rare',passive:'Seasonal lights for your guild Winter Hearth Christmas Market. Redeem surplus at the Winter Hearth Exchange in Events.'},
];
const itemsById=new Map(ITEMS.map(item=>[item.id,item]));
// Compatibility lookup only: do not enumerate unreleased gems in the active item catalog.
const mergedGemItemsById=new Map<string,ItemDef>([...GEM_ITEMS_V2,...RAW_GEM_ITEMS_V2].map(item=>[item.id,item]));
if(mergedGemItemsById.size!==GEM_ITEMS_V2.length+RAW_GEM_ITEMS_V2.length||[...mergedGemItemsById.keys()].some(id=>itemsById.has(id)))throw Error('Duplicate merged gem item ID');
export function isMergedGemItemId(id:string){return mergedGemItemsById.has(id);}
export function mergedGemItemDef(id:string):ItemDef|undefined{return mergedGemItemsById.get(id);}
if(itemsById.size!==ITEMS.length)throw new Error('Duplicate item IDs in the item catalog');
// Historical ownership remains sellable at its original value, but is no longer in the active item catalog.
export const RETIRED_PASSIVE_RECOVERY_GEM_ID='RENEWAL_SIGIL';
const RETIRED_RECOVERY_SIGIL:ItemDef={id:RETIRED_PASSIVE_RECOVERY_GEM_ID,name:'Renewal Sigil',type:'gem',gemTier:1,value:560,rarity:'rare',passive:'Retired. Sell for Gold.'};
/**
 * World Boss gathering equipment (hidden, unreleased). The 30 pieces resolve
 * through itemDef so a save or chest receipt that holds one stays readable,
 * but they are deliberately NOT in ITEMS: no shop, loot table, codex, market
 * or crafting list can enumerate them. Rarity, quality and gathering bonuses
 * belong to the rolled copy, never to this definition. Combat stats are zero,
 * and the set is a gathering set, so no combat set bonus is attached.
 */
const worldBossGatheringItems=new Map<string,ItemDef>();
export function worldBossGatheringItemDef(id:string):ItemDef|undefined{
 const known=worldBossGatheringItems.get(id);
 if(known)return known;
 const piece=id.startsWith('WB64_')?gatheringEquipmentDefinitionReview(id):undefined;
 if(!piece)return undefined;
 const item:ItemDef={id:piece.itemId,name:piece.name,type:'gear',slot:piece.slot,attack:0,defense:0,hp:0,value:0,
  passive:`${piece.setName} gathering equipment from World Boss chests. No combat stats.`};
 worldBossGatheringItems.set(id,item);
 return item;
}
export function itemDef(id:string){const x=id===RETIRED_PASSIVE_RECOVERY_GEM_ID?RETIRED_RECOVERY_SIGIL:itemsById.get(id)??mergedGemItemDef(id)??worldBossGatheringItemDef(id); if(!x) throw new Error(`Unknown item ${id}`); return x;}
