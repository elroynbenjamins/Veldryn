import type {ItemDef} from './items';
import type {ItemStack} from '../core/types';
import {EQ2_ALCHEMY_RECIPES} from './equipment-v2-materials';
import {increasedCraftingGoldCost} from './crafting-gold-cost';

export type PotionTier=1|2|3;
export const POTION_TIER_UNLOCK_LEVELS:Record<PotionTier,number>={1:1,2:25,3:60};
export type PotionEffect = {kind:'healing';maxHpFraction:number} |
  {kind:'preparation';attackFraction:number;damageDealtFraction:number;damageReductionFraction:number;healingStrengthFraction:number;shieldStrengthFraction:number;abilityPowerFraction:number;encounters:number}; // encounters is retained only for old save compatibility; tonics no longer affect hunts.
export interface PotionDefinition {id:string;name:string;tier:PotionTier;effect:PotionEffect;description:string;}
export interface AlchemyRecipe {
  id:string;name:string;skillId:'alchemy';level:number;seconds:number;xp:number;gold:number;
  inputs:ItemStack[];output:ItemStack;
}
// One start reserves a full AFK run, bounded by resources, Gold and the AFK cap.
export const MAX_ALCHEMY_BATCHES=10_000;
/** All dungeon/boss consumables (heals and preparation tonics) use the same premium crafting economy. */
export const COMBAT_POTION_CRAFT_COST_MULTIPLIER=5;
export const COMBAT_POTION_XP_MULTIPLIER=3;
/** Compatibility exports used by older balancing tests/content. */
export const HEALING_POTION_CRAFT_COST_MULTIPLIER=COMBAT_POTION_CRAFT_COST_MULTIPLIER;
export const HEALING_POTION_XP_MULTIPLIER=COMBAT_POTION_XP_MULTIPLIER;
export const POTIONS:readonly PotionDefinition[]=[
  {id:'DEWLEAF_DRAUGHT',name:'Dewleaf Draught',tier:1,effect:{kind:'healing',maxHpFraction:.20},description:'Restore 20% max HP in boss fights or dungeons. Not usable in ordinary hunts.'},
  {id:'RIVERHEART_DRAUGHT',name:'Riverheart Draught',tier:2,effect:{kind:'healing',maxHpFraction:.35},description:'Restore 35% max HP in boss fights or dungeons. Not usable in ordinary hunts.'},
  {id:'OATHBLOOM_DRAUGHT',name:'Oathbloom Draught',tier:3,effect:{kind:'healing',maxHpFraction:.50},description:'Restore 50% max HP in boss fights or dungeons. Not usable in ordinary hunts.'},
  {id:'VIGOR_TONIC',name:'Vigor Tonic',tier:1,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:.05,damageReductionFraction:0,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:0,encounters:30},description:'+5% damage throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'GREATER_VIGOR_TONIC',name:'Greater Vigor Tonic',tier:2,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:.10,damageReductionFraction:0,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:0,encounters:45},description:'+10% damage throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'OATH_VIGOR_TONIC',name:'Oath Vigor Tonic',tier:3,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:.15,damageReductionFraction:0,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:0,encounters:60},description:'+15% damage throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'WARD_TONIC',name:'Ward Tonic',tier:1,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:0,damageReductionFraction:.05,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:0,encounters:30},description:'5% less damage taken throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'GREATER_WARD_TONIC',name:'Greater Ward Tonic',tier:2,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:0,damageReductionFraction:.10,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:0,encounters:45},description:'10% less damage taken throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'OATH_WARD_TONIC',name:'Oath Ward Tonic',tier:3,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:0,damageReductionFraction:.15,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:0,encounters:60},description:'15% less damage taken throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'HARMONY_TONIC',name:'Harmony Tonic',tier:1,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:.02,damageReductionFraction:0,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:.1,encounters:30},description:'+2% damage and +10% ability power (class skills hit, heal and shield harder) throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'GREATER_HARMONY_TONIC',name:'Greater Harmony Tonic',tier:2,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:.04,damageReductionFraction:0,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:.2,encounters:45},description:'+4% damage and +20% ability power (class skills hit, heal and shield harder) throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
  {id:'OATH_HARMONY_TONIC',name:'Oath Harmony Tonic',tier:3,effect:{kind:'preparation',attackFraction:0,damageDealtFraction:.06,damageReductionFraction:0,healingStrengthFraction:0,shieldStrengthFraction:0,abilityPowerFraction:.3,encounters:60},description:'+6% damage and +30% ability power (class skills hit, heal and shield harder) throughout one dungeon run or boss fight. One tonic per run or boss attempt, consumed even on failure.'},
];
/** Regional infusion reagents turn Alchemy into a deliberate part of the gear
 * loop. They are consumed for initial assembly and naturally reappear in the
 * existing regional-upgrade costs through the equipment recipe itself. */
export const ALCHEMY_EQUIPMENT_INFUSIONS=Object.freeze([
  {id:'VERDANT_BINDING_RESIN',name:'Verdant Binding Resin',rarity:'rare' as const,value:70,description:'A dewleaf resin that binds first-tier gear.'},
  {id:'IRONWOOD_BINDING_RESIN',name:'Ironwood Binding Resin',rarity:'rare' as const,value:115,description:'A thorn-infused resin made with Ironwood resources for second-tier gear.'},
  {id:'OATHGLASS_SOLVENT',name:'Oathglass Solvent',rarity:'rare' as const,value:310,description:'An Asterfall solvent that can be refined into Sunscar binders.'},
  {id:'SUNSCAR_DUNE_BINDER',name:'Dune Binding Resin',rarity:'rare' as const,value:350,description:'An early Sunscar resin used in third-tier equipment.'},
  {id:'GLASSBOUND_BINDER',name:'Glassbound Binding Resin',rarity:'epic' as const,value:640,description:'A reinforced resin made from late-Sunscar Glassbound cores for fourth-tier equipment.'},
  {id:'SUNFUSED_FIXATIVE',name:'Sunfused Fixative',rarity:'epic' as const,value:720,description:'A heat-stable fixative for Sunscar equipment.'},
  {id:'RIMEWARD_DISTILLATE',name:'Rimeward Distillate',rarity:'epic' as const,value:1320,description:'A frostbound distillate for Frostmarch equipment.'},
  {id:'CINDERHEART_ELIXIR',name:'Cinderheart Elixir',rarity:'legendary' as const,value:1600,description:'A volatile Ashlands elixir for capstone equipment.'},
] as const);
const potionDefById=(itemId:string)=>POTIONS.find(p=>p.id===itemId);
const recipe=(potionId:string,level:number,seconds:number,xp:number,gold:number,inputs:ItemStack[],suffix=''):AlchemyRecipe=>({
  id:`BREW_${potionId}${suffix}`,name:POTIONS.find(p=>p.id===potionId)!.name,skillId:'alchemy',level,seconds,xp,gold,inputs,output:{itemId:potionId,quantity:1},
});
export const ALCHEMY_RECIPES:readonly AlchemyRecipe[]=([
  recipe('DEWLEAF_DRAUGHT',1,60,60,4,[{itemId:'DEWLEAF',quantity:2}]),
  recipe('VIGOR_TONIC',1,75,115,8,[{itemId:'DEWLEAF',quantity:4}]),
  recipe('WARD_TONIC',1,90,195,12,[{itemId:'DEWLEAF',quantity:5}]),
  recipe('HARMONY_TONIC',1,100,220,14,[{itemId:'DEWLEAF',quantity:6}]),
  recipe('RIVERHEART_DRAUGHT',25,105,315,18,[{itemId:'RIVER_MINT',quantity:5}]),
  recipe('GREATER_VIGOR_TONIC',25,120,475,28,[{itemId:'RIVER_MINT',quantity:3},{itemId:'IRONBLOOM',quantity:2}]),
  recipe('GREATER_WARD_TONIC',25,135,700,40,[{itemId:'IRONBLOOM',quantity:3},{itemId:'RIVER_MINT',quantity:3}]),
  recipe('GREATER_HARMONY_TONIC',25,145,760,46,[{itemId:'RIVER_MINT',quantity:3},{itemId:'IRONBLOOM',quantity:4}]),
  recipe('OATHBLOOM_DRAUGHT',60,150,1075,60,[{itemId:'DEWLEAF',quantity:4},{itemId:'OATHBLOSSOM',quantity:2}]),
  recipe('OATH_VIGOR_TONIC',60,165,1550,90,[{itemId:'CAVELICHEN',quantity:3},{itemId:'OATHBLOSSOM',quantity:3}]),
  recipe('OATH_WARD_TONIC',60,180,2000,120,[{itemId:'CROWN_SAGE',quantity:3},{itemId:'OATHBLOSSOM',quantity:3}]),
  recipe('OATH_HARMONY_TONIC',60,190,2150,135,[{itemId:'CROWN_SAGE',quantity:4},{itemId:'OATHBLOSSOM',quantity:3}]),
  recipe('GREATER_VIGOR_TONIC',25,132,550,32,[{itemId:'SUNSCALE',quantity:2},{itemId:'RIVER_MINT',quantity:2}],'_SUNSCAR'),
  recipe('OATH_VIGOR_TONIC',60,174,1700,98,[{itemId:'WINTERMINT',quantity:2},{itemId:'OATHBLOSSOM',quantity:2}],'_FROSTMARCH'),
  recipe('OATH_WARD_TONIC',60,190,2150,128,[{itemId:'ASHEN_MYRRH',quantity:2},{itemId:'FROSTBLOOM',quantity:2}],'_ASHLANDS'),
  {id:'BREW_VERDANT_BINDING_RESIN',name:'Verdant Binding Resin',skillId:'alchemy',level:1,seconds:90,xp:95,gold:18,inputs:[{itemId:'DEWLEAF',quantity:5},{itemId:'MOSS_FIBER',quantity:12},{itemId:'WISP_DUST',quantity:3},{itemId:'ASTERFALL_BOTANICAL_ESSENCE',quantity:1}],output:{itemId:'VERDANT_BINDING_RESIN',quantity:1}},
  // Five-resin optional batch: 20% less rare Essence, modestly more common supplies; no XP or time shortcut.
  {id:'BREW_VERDANT_BINDING_RESIN_BULK',name:'Bulk Verdant Binding Resin',skillId:'alchemy',level:1,seconds:450,xp:475,gold:91,inputs:[{itemId:'DEWLEAF',quantity:35},{itemId:'MOSS_FIBER',quantity:60},{itemId:'WISP_DUST',quantity:20},{itemId:'ASTERFALL_BOTANICAL_ESSENCE',quantity:4}],output:{itemId:'VERDANT_BINDING_RESIN',quantity:5}},
  // Available at the start of T2: all inputs come from Ironwood hunts or woodcutting, without backtracking to Greenfields.
  {id:'BREW_IRONWOOD_BINDING_RESIN',name:'Ironwood Binding Resin',skillId:'alchemy',level:8,seconds:115,xp:200,gold:35,inputs:[{itemId:'IRONWOOD_LOG',quantity:6},{itemId:'THORN_SAP',quantity:6},{itemId:'IRONWOOD_FANG',quantity:2}],output:{itemId:'IRONWOOD_BINDING_RESIN',quantity:1}},
  {id:'BREW_OATHGLASS_SOLVENT',name:'Oathglass Solvent',skillId:'alchemy',level:20,seconds:135,xp:420,gold:55,inputs:[{itemId:'IRONBLOOM',quantity:4},{itemId:'OATHGLASS_SHARD',quantity:4},{itemId:'ECHO_QUARTZ',quantity:2},{itemId:'ASTERFALL_BOTANICAL_ESSENCE',quantity:1}],output:{itemId:'OATHGLASS_SOLVENT',quantity:1}},
  // T3 can be assembled entirely from the first Sunscar monster and local gathering.
  {id:'BREW_SUNSCAR_DUNE_BINDER',name:'Dune Binding Resin',skillId:'alchemy',level:20,seconds:135,xp:360,gold:60,inputs:[{itemId:'DUNEWOOD',quantity:4},{itemId:'SUNSCALE',quantity:2},{itemId:'SUNSTONE_ORE',quantity:3}],output:{itemId:'SUNSCAR_DUNE_BINDER',quantity:1}},
  // T4 needs the level-40 Glassbound Sentinel; no King's Road trophies are mandatory.
  {id:'BREW_GLASSBOUND_BINDER',name:'Glassbound Binding Resin',skillId:'alchemy',level:34,seconds:160,xp:700,gold:95,inputs:[{itemId:'SUNSTONE_ORE',quantity:4},{itemId:'ASTRAL_SCRIPT',quantity:1},{itemId:'GLASSBOUND_CORE',quantity:1}],output:{itemId:'GLASSBOUND_BINDER',quantity:1}},
  // Legacy Oathglass Solvent remains valuable without being mandatory for T3 or T4.
  {id:'REFINE_OATHGLASS_TO_DUNE_BINDER',name:'Refine Oathglass into Dune Binder',skillId:'alchemy',level:20,seconds:140,xp:360,gold:60,inputs:[{itemId:'OATHGLASS_SOLVENT',quantity:1},{itemId:'DUNEWOOD',quantity:3},{itemId:'AMBERGLASS',quantity:1}],output:{itemId:'SUNSCAR_DUNE_BINDER',quantity:1}},
  {id:'REFINE_OATHGLASS_TO_GLASSBOUND_BINDER',name:'Refine Oathglass into Glassbound Binder',skillId:'alchemy',level:34,seconds:160,xp:700,gold:95,inputs:[{itemId:'OATHGLASS_SOLVENT',quantity:1},{itemId:'SUNSTONE_ORE',quantity:4},{itemId:'GLASSBOUND_CORE',quantity:1}],output:{itemId:'GLASSBOUND_BINDER',quantity:1}},
  {id:'BREW_SUNFUSED_FIXATIVE',name:'Sunfused Fixative',skillId:'alchemy',level:49,seconds:165,xp:950,gold:110,inputs:[{itemId:'SUNSCALE',quantity:3},{itemId:'AMBERGLASS',quantity:2},{itemId:'SCORPION_VENOM',quantity:2}],output:{itemId:'SUNFUSED_FIXATIVE',quantity:1}},
  {id:'BREW_RIMEWARD_DISTILLATE',name:'Rimeward Distillate',skillId:'alchemy',level:76,seconds:195,xp:1750,gold:220,inputs:[{itemId:'WINTERMINT',quantity:3},{itemId:'RIMEGLASS',quantity:2},{itemId:'RIME_RESIN',quantity:3}],output:{itemId:'RIMEWARD_DISTILLATE',quantity:1}},
  {id:'BREW_CINDERHEART_ELIXIR',name:'Cinderheart Elixir',skillId:'alchemy',level:96,seconds:225,xp:3000,gold:420,inputs:[{itemId:'ASHEN_MYRRH',quantity:4},{itemId:'BLACKGLASS_CORE',quantity:2},{itemId:'CINDER_HEART',quantity:1}],output:{itemId:'CINDERHEART_ELIXIR',quantity:1}},
  // Late-game sinks for Asterfall essences that accumulate once early equipment demand is met.
  {id:'CONCENTRATE_BOTANICAL_ESSENCE',name:'Concentrated Botanical Essence',skillId:'alchemy',level:25,seconds:120,xp:280,gold:40,inputs:[{itemId:'ASTERFALL_BOTANICAL_ESSENCE',quantity:5}],output:{itemId:'SUNSCAR_BOTANICAL_ESSENCE',quantity:1}},
  {id:'REFINE_MINERAL_ESSENCE',name:'Refined Mineral Core',skillId:'alchemy',level:25,seconds:130,xp:320,gold:50,inputs:[{itemId:'ASTERFALL_MINERAL_ESSENCE',quantity:5}],output:{itemId:'TEMPERING_CORE',quantity:1}},
  {id:'DISTILL_ASTERFALL_ESSENCES',name:'Asterfall Essence Distillation',skillId:'alchemy',level:10,seconds:90,xp:150,gold:25,inputs:[{itemId:'ASTERFALL_BOTANICAL_ESSENCE',quantity:3},{itemId:'ASTERFALL_MINERAL_ESSENCE',quantity:3}],output:{itemId:'GEM_DUST',quantity:4}},
  // Equipment 2.0 alchemical components (Wisp Polish, Dune Resin, Winter Oil, Venom-Treated Grip).
  ...EQ2_ALCHEMY_RECIPES,
] as AlchemyRecipe[]).map(recipe=>{
  const combatPotion=POTIONS.some(potion=>potion.id===recipe.output.itemId);
  const costMultiplier=combatPotion?COMBAT_POTION_CRAFT_COST_MULTIPLIER:1;
  const isTonic=potionDefById(recipe.output.itemId)?.effect.kind==='preparation';
  return {...recipe,
    xp:recipe.xp*(combatPotion?COMBAT_POTION_XP_MULTIPLIER:1),
    gold:increasedCraftingGoldCost(recipe.gold)*costMultiplier,
    inputs:[...recipe.inputs.map(input=>({...input,quantity:input.quantity*costMultiplier})),
      ...(isTonic?[{itemId:'HOLY_WATER',quantity:3},{itemId:'TEMPERING_DUST',quantity:2}]:[])]};
});
/** Vendor value of a brewed consumable, by tier and kind.
 *
 * These were previously a flat 4/8/20/32 ladder matched on the item's name, authored before
 * COMBAT_POTION_CRAFT_COST_MULTIPLIER multiplied every potion's inputs and Gold by five and
 * before tonics gained their Holy Water and Tempering Dust rider. The result was an Oath tonic
 * costing roughly 1,500 Gold of inputs and selling for 32 - about 2% of its cost, where every
 * other crafted good in the game vendors for 25-65% of what went into it.
 *
 * Each row is about 30% of its recipe's input value plus Gold, which keeps brewing-to-vendor a
 * clear loss (the no-vendor-arbitrage invariant in tests/herbalism-alchemy.ts still holds with a
 * wide margin) while putting a sold potion in the same range as every other crafted item.
 * Tonics sit above draughts of the same tier because of that same rider.
 */
const POTION_VENDOR_VALUE:Readonly<Record<PotionEffect['kind'],Readonly<Record<PotionTier,number>>>>={
  healing:{1:12,2:60,3:215},
  preparation:{1:45,2:105,3:460},
};
export const POTION_ITEMS:ItemDef[]=POTIONS.map(potion=>({id:potion.id,name:potion.name,type:'potion',
  value:POTION_VENDOR_VALUE[potion.effect.kind][potion.tier],
  // Rarity is deliberately left on its original name match: retiering it here would flip
  // Riverheart Draught from common to uncommon, which is a separate presentation change.
  rarity:potion.id.includes('OATH')?'rare':potion.id.includes('GREATER')?'uncommon':'common',passive:potion.description}));
export const ALCHEMY_EQUIPMENT_INFUSION_ITEMS:ItemDef[]=ALCHEMY_EQUIPMENT_INFUSIONS.map(infusion=>({id:infusion.id,name:infusion.name,type:'material',value:infusion.value,rarity:infusion.rarity,passive:infusion.description}));
export const potionDef=(id:string|undefined)=>POTIONS.find(p=>p.id===id);
/** Present potions in a single scrolling list with tier separators; never add a tier tab. */
export const potionTier=(id:string|undefined):PotionTier|undefined=>potionDef(id)?.tier;
/** Accept both canonical brew IDs and item/output IDs used by older deep links and shortcuts.
 * Reserve with the canonical recipe ID so claims and save validation stay deterministic. */
export const alchemyRecipeDef=(id:string)=>ALCHEMY_RECIPES.find(recipe=>recipe.id===id)
  ??ALCHEMY_RECIPES.find(recipe=>recipe.output.itemId===id);
