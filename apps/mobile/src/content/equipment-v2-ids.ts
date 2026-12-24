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
/** Base stats of a rare-set piece relative to an ordinary piece of the same tier and slot. */
export const EQ2_RARE_SET_STAT_MULTIPLIER=1.06;
/** Set-bonus magnitude of a rare set relative to an ordinary set of the same tier and role. */
export const EQ2_RARE_SET_BONUS_MULTIPLIER=1.5;

/** Dungeon-drop sets: harder to acquire than crafted gear, so they carry stronger stats. */
export function isEq2DungeonSet(catalogueSetId:string|null|undefined):boolean{
 return !!catalogueSetId&&catalogueSetId.startsWith('eq2_dungeon_');
}
/** Any dungeon-drop piece (set armour, standalone weapons or off-hands). */
export function isEq2DungeonPiece(acquisition:string|null|undefined):boolean{
 return acquisition==='dungeon_drop_candidate';
}
/** Any Party Event piece (set armour or class weapons), earned from tier chests. */
export function isEq2PartyEventPiece(acquisition:string|null|undefined):boolean{
 return acquisition==='party_event_drop';
}
/** Base stats of a dungeon-set piece relative to an ordinary piece of the same tier and slot (~22% stronger). */
export const EQ2_DUNGEON_SET_STAT_MULTIPLIER=1.22;
/** Set-bonus magnitude of a dungeon set relative to an ordinary set of the same tier and role. */
export const EQ2_DUNGEON_SET_BONUS_MULTIPLIER=1.25;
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
/** Extra demand for reagents that outpaced their recipes. Applied after the tier scale. */
const EQ2_INPUT_USE_MULTIPLIER:Readonly<Record<string,number>>={EQ2_WISP_POLISH:2};
/** A catalogue recipe rewritten with its tier's material multiplier (see EQ2_TIER_INPUT_SCALE). */
export function eq2TierScaledRecipe<T extends {inputs:readonly {itemId:string;quantity:number}[]}>(tier:number,recipe:T):T{
 const scale=EQ2_TIER_INPUT_SCALE[tier]??1;
 return {...recipe,inputs:recipe.inputs.map(i=>({itemId:i.itemId,quantity:Math.ceil(i.quantity*scale)*(EQ2_INPUT_USE_MULTIPLIER[i.itemId]??1)}))};
}
