/** Hidden launch overlay for NEW non-equipment crafts only.
 * Never mutate live RECIPES, previously reserved jobs, owned tools or guild
 * construction requirements. No mint/consumption/activation authority here.
 */
export const FABRIC_UTILITY_RELEASED=false as const;
export const FABRIC_UTILITY_POLICY='eq2-fabric-utility-v1' as const;
export interface FabricUtilityRecipe {
 readonly id:string;
 readonly level:number;
 readonly inputs:readonly {readonly itemId:string;readonly quantity:number}[];
 readonly output:Readonly<{itemId:string;quantity:number}>;
}
type Replacement=Readonly<{remove:string;expected:number;quantity:number;component:string;units:number;minTailoringLevel:number}>;
type Consumer=Readonly<{recipeId:string;outputId:string;kind:'tool'|'guild_construction';purpose:string;expectedLevel:number;replacements:readonly Replacement[]}>;
const replace=(remove:string,expected:number,quantity:number,component:string,units:number,minTailoringLevel:number):Replacement=>
 Object.freeze({remove,expected,quantity,component,units,minTailoringLevel});
const consumer=(recipeId:string,outputId:string,kind:Consumer['kind'],purpose:string,expectedLevel:number,replacements:readonly Replacement[]):Consumer=>
 Object.freeze({recipeId,outputId,kind,purpose,expectedLevel,replacements:Object.freeze([...replacements])});
/** Tool quantities are FINAL after existing 3/5/7/9x cost scaling.
 * Guild quantities follow the actual current component definitions, not the
 * historical multiplier comment. Preserve all blueprint/rare prerequisites.
 * Cross-profession stock can come from the same account; no Market required.
 */
export const FABRIC_UTILITY_CONSUMERS:readonly Consumer[]=Object.freeze([
 consumer('CRAFT_GREENWOOD_HATCHET','GREENWOOD_HATCHET','tool','Handle wrap',3,[replace('MOSS_FIBER',36,8,'EQ2_MOSS_CLOTH',1,1)]),
 consumer('CRAFT_REEDLINE_ROD','REEDLINE_ROD','tool','Rod grip',3,[replace('MOSS_FIBER',30,8,'EQ2_MOSS_CLOTH',1,1)]),
 consumer('CRAFT_ASTER_IRON_HATCHET','ASTER_IRON_HATCHET','tool','Reinforced handle grip',10,[replace('IRONWOOD_LOG',150,30,'EQ2_THORN_CLOTH',2,8)]),
 consumer('CRAFT_IRONWOOD_ROD','IRONWOOD_ROD','tool','Rod bindings',10,[replace('IRONWOOD_LOG',180,30,'EQ2_THORN_CLOTH',2,8)]),
 // Legacy Frostiron tools are tier 4 TOOL upgrades in region Frostmarch;
 // that is not the equipment T4 material ladder. Both cloth gates precede 46.
 consumer('CRAFT_FROSTIRON_HATCHET','FROSTIRON_HATCHET','tool','Reinforced thermal grip',46,[replace('FROSTIRON',270,18,'EQ2_SOULWEAVE_CLOTH',2,34)]),
 consumer('CRAFT_RIMEGLASS_ROD','RIMEGLASS_ROD','tool','Insulated rod grip',46,[replace('FROSTIRON',198,16,'EQ2_FROSTFLAX_WEAVE',2,46)]),
 consumer('GUILD_TAILOR_BANNERWEAVE','GUILD_BANNERWEAVE','guild_construction','Banner fabric',4,[replace('MOSS_FIBER',25,16,'EQ2_MOSS_CLOTH',3,1)]),
 consumer('GUILD_TAILOR_DYE','GUILD_HERALDIC_DYE','guild_construction','Dye cloth swatches',18,[replace('WOLF_PELT',15,4,'EQ2_THORN_CLOTH',1,8)]),
 consumer('GUILD_TAILOR_WAX','GUILD_SEAL_WAX','guild_construction','Wax straining cloth and seal wrapping',35,[
  replace('TORN_OATHCLOTH',10,4,'EQ2_DUNE_CLOTH',1,26),
  replace('TORN_OATHCLOTH',10,4,'EQ2_SOULWEAVE_CLOTH',1,34),
 ]),
 consumer('GUILD_TAILOR_BEACON_OIL','GUILD_BEACON_OIL','guild_construction','Beacon wick',60,[replace('ECHO_TOUCHED_PELT',10,3,'EQ2_FROSTFLAX_WEAVE',1,46)]),
]);
const byId=new Map(FABRIC_UTILITY_CONSUMERS.map(row=>[row.recipeId,row]));
if(byId.size!==FABRIC_UTILITY_CONSUMERS.length)throw Error('eq2_fabric_duplicate_recipe');
const positive=(n:number)=>Number.isSafeInteger(n)&&n>0;
const fail=(reason:string):never=>{throw Error('eq2_fabric_utility_'+reason);};
/** effectiveAccessLevel is the source-owned tool gathering gate (not the
 * tool recipe's Smithing level 1), or the guild recipe's profession gate.
 * This is a pure launch candidate, not an eligibility or inventory check.
 */
export function projectFabricUtilityRecipe<T extends FabricUtilityRecipe>(
 original:T,effectiveAccessLevel:number,
):T{
 const rule=byId.get(original.id);
 if(!rule)return original;
 if(original.output.itemId!==rule.outputId||original.output.quantity!==1||
  effectiveAccessLevel!==rule.expectedLevel||
  rule.kind==='guild_construction'&&original.level!==effectiveAccessLevel)
  return fail('source_drift');
 const inputs=new Map<string,number>();
 for(const row of original.inputs){
  if(!row.itemId||!positive(row.quantity)||inputs.has(row.itemId))fail('invalid_source_inputs');
  inputs.set(row.itemId,row.quantity);
 }
 const removed=new Map<string,number>(),added=new Map<string,number>();
 for(const change of rule.replacements){
  if(inputs.get(change.remove)!==change.expected||inputs.has(change.component)||
   !positive(change.quantity)||!positive(change.units)||change.minTailoringLevel>effectiveAccessLevel)
   fail('ingredient_drift');
  removed.set(change.remove,(removed.get(change.remove)??0)+change.quantity);
  added.set(change.component,(added.get(change.component)??0)+change.units);
 }
 for(const [id,q] of removed){
  const remaining=inputs.get(id)!-q;
  // Preserve a positive amount of all historical inputs (including rarity gates).
  if(!positive(remaining))fail('removed_required_input');
  inputs.set(id,remaining);
 }
 for(const [id,q] of added)inputs.set(id,q);
 return {...original,inputs:[...inputs].map(([itemId,quantity])=>({itemId,quantity}))};
}
export function assertFabricUtilityReleased(){
 if(!FABRIC_UTILITY_RELEASED)fail('not_released');
}
