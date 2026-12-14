/** Shared id conventions for live Equipment 2.0 content.
 *
 * The live set runtime and crafted bonus rolls key off `T<tier>_` prefixed set ids, so every
 * 2.0 set (EQ2_EQUIPMENT_SETS, resolved by equipmentSetDef) and every EQ2 piece's `equipmentSetId` use this mapping
 * from the launch catalogue's set id (e.g. `EQ2_SET_FIELDBORN_GUARD`, `eq2_t1_citadel`).
 */
export function eq2RuntimeSetId(tier:number,catalogueSetId:string):string{
 return 'T'+tier+'_'+catalogueSetId.toUpperCase();
}

/** Equipment 2.0 gear recipes live in the Workshop (Forge 2.0); legacy recipe browsers skip them. */
export function isEq2GearRecipeId(recipeId:string):boolean{return recipeId.startsWith('CRAFT_EQ2_');}

/** Knowledge id unlocked by a 2.0 blueprint item (stored in account.unlockedKnowledgeIds). */
export function eq2BlueprintKnowledgeId(blueprintId:string):string{
 return 'KNOW_'+blueprintId.toUpperCase();
}

/** Which launch-catalogue pieces exist in the live game.
 *
 * Armour and jewellery only ship as part of a set: the set-less pieces in those slots cost the
 * same level and materials as a set piece but carry no set bonus, so they are left in the
 * design catalogue and never registered as items or recipes. Weapons and off-hands have no
 * sets, so every one of them stays.
 */
export function isEq2LivePiece(piece:{slot:string;setId?:string|null}):boolean{
 return !!piece.setId||piece.slot==='weapon'||piece.slot==='offhand';
}

/** Rare sets of Tiers 1-4: one six-piece set per role in every tier.
 *
 * A rare set is slightly stronger (base stats and set bonus) and deliberately harder to make:
 * every piece costs more of its ordinary materials and gold, plus a rare hunt drop of its region.
 * Tier 5 keeps its own rare sets, which are gated by a master blueprint instead.
 */
export function isEq2RareSet(catalogueSetId:string|null|undefined):boolean{
 return !!catalogueSetId&&/^eq2_t[1-4]_(citadel|breakerforge|rootshield)$/.test(catalogueSetId);
}
/** A dungeon-drop piece: its catalogue acquisition, not its set name.
 *
 * Class armaments from a dungeon carry no setId, so the acquisition tag is the
 * only reliable marker and this reads that rather than matching an id pattern. */
/**
 * A dungeon-drop piece, which the dungeon premium applies to in full.
 *
 * Acquisition is read rather than an id pattern, because the Tier 5 class
 * armaments are dungeon loot too and carry no set id. They take the premium like
 * every other dungeon piece: they are chest-only gear, and exempting them would
 * quietly make the one slot a player cannot craft the weakest part of the set.
 * See the balance note in docs for what that costs the tuned Frostmarch
 * encounters.
 */
export function isEq2DungeonPiece(acquisition:string|null|undefined):boolean{
 return acquisition==='dungeon_drop_candidate';
}
/** Base stats of a rare-set piece relative to an ordinary piece of the same tier and slot.
 *
 * Raised from 1.06 for 2.1 alongside the dungeon tier below. Rare sets cost 1.5x
 * materials plus a rare hunt drop, and at T5 a blueprint that drops at 0.4-0.5%,
 * so they stay the craftable near-equal of dungeon gear rather than being retired
 * by it. The gap to a dungeon piece is 2%, not 6%. */
export const EQ2_RARE_SET_STAT_MULTIPLIER=1.10;
/** Base stats of a dungeon-drop piece, the best in its tier.
 *
 * Dungeon pieces cannot be crafted or targeted: a chest rolls a random piece of
 * the region's sets, so a specific slot takes far longer to obtain than crafting
 * it. The 12% repays that, and the roll multipliers (quality 0.75-1.25, rarity
 * 1-2, stat roll +/-5%) apply on top exactly as they do for crafted gear. */
export const EQ2_DUNGEON_SET_STAT_MULTIPLIER=1.12;
/** Set-bonus magnitude of a rare set relative to an ordinary set of the same tier and role. */
export const EQ2_RARE_SET_BONUS_MULTIPLIER=1.5;
/** Ordinary materials, gold and craft XP of a rare-set piece relative to its catalogue recipe. */
export const EQ2_RARE_SET_COST_MULTIPLIER=1.5;
/** The rare hunt drop each rare-set piece needs, by tier. None is an ordinary armour input. */
export const EQ2_RARE_SET_MATERIAL:Readonly<Record<number,{itemId:string;quantity:number}>>={
 1:{itemId:'TEMPERING_DUST',quantity:1},
 2:{itemId:'RUNEBOUND_CORE',quantity:1},
 3:{itemId:'SCORPION_VENOM',quantity:2},
 4:{itemId:'GLASSBOUND_CORE',quantity:2},
};
/** A catalogue recipe rewritten for a rare-set piece: more of everything, plus the tier's rare drop. */
export function eq2RareSetRecipe<T extends {gold:number;xp:number;inputs:readonly {itemId:string;quantity:number}[]}>(tier:number,recipe:T):T{
 const rare=EQ2_RARE_SET_MATERIAL[tier];
 if(!rare)return recipe;
 return {...recipe,gold:Math.round(recipe.gold*EQ2_RARE_SET_COST_MULTIPLIER),xp:Math.round(recipe.xp*EQ2_RARE_SET_COST_MULTIPLIER),
  inputs:[...recipe.inputs.map(i=>({itemId:i.itemId,quantity:Math.ceil(i.quantity*EQ2_RARE_SET_COST_MULTIPLIER)})),{...rare}]};
}

/** Catalogue material quantities per tier, relative to the launch catalogue's own numbers.
 *
 * Measured against the live acquisition rates (gather node yields and post-normalisation hunt
 * chances), a full ten-slot ordinary set costs roughly 1 / 3.8 / 10.6 / 30.5 / 31.5 hours of
 * farming at Tiers 1-5. Every step is about a 3x increase except the last, where Tier 5 lands
 * within 3% of Tier 4 and the capstone tier is effectively free once Tier 4 is reachable.
 *
 * Tier 5 therefore carries a material multiplier, restoring a real final step (~60 hours, about
 * 1.9x Tier 4) while staying below the ~3x of the earlier steps because Tier 5 sets are also
 * gated behind a master blueprint drop. Gold and craft XP are deliberately NOT scaled: materials
 * are the binding constraint at this tier, and leaving XP alone keeps Tier 5 from doubling as a
 * crafting-XP shortcut. Earlier tiers keep the catalogue's authored quantities exactly.
 */
export const EQ2_TIER_INPUT_SCALE:Readonly<Record<number,number>>={5:1.9};
/** A catalogue recipe rewritten with its tier's material multiplier (see EQ2_TIER_INPUT_SCALE). */
export function eq2TierScaledRecipe<T extends {inputs:readonly {itemId:string;quantity:number}[]}>(tier:number,recipe:T):T{
 const scale=EQ2_TIER_INPUT_SCALE[tier];
 if(!scale||scale===1)return recipe;
 return {...recipe,inputs:recipe.inputs.map(i=>({itemId:i.itemId,quantity:Math.ceil(i.quantity*scale)}))};
}
