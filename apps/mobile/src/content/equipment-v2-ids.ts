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
