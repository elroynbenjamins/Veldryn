import type {ClassId,GearSlot} from '../core/types';
import type {ItemRarity} from '../core/item-rarity';
import {LAUNCH_CATALOGUE_PIECES_V2} from './equipment-v2-launch-catalogue';
import {workshopProfileV2,workshopStatsV2} from '../core/equipment-v2-base-stats';
import {eq2BlueprintKnowledgeId,eq2RareSetRecipe,eq2RuntimeSetId,eq2TierScaledRecipe,isEq2LivePiece,isEq2RareSet,isEq2DungeonPiece,isEq2PartyEventPiece} from './equipment-v2-ids';

/** Live Equipment 2.0 gear, recipes and master blueprints, generated from the launch catalogue.
 *
 * - Item stats are the neutral (Q50, Common) roll of the 2.0 foundation model, so a crafted
 *   instance's quality (×0.75–1.25) and 2.0 rarity multiplier apply on top exactly as the
 *   Workshop shows them.
 * - Pieces in a set carry `equipmentSetId = eq2RuntimeSetId(tier, setId)` for the set runtime;
 *   every piece carries `equipmentTier` so bonus rolls work for weapons and off-hands too.
 * - Set-less armour and jewellery are not live (see isEq2LivePiece).
 * - Rare sets of T1-T4 have stronger base stats and a costlier recipe with a rare hunt drop (see isEq2RareSet).
 * - Blueprint recipes use the live knowledge-unlock pattern (requiredKnowledgeId + knowledgeItemId):
 *   the first reserved craft consumes one blueprint and teaches the whole set permanently.
 */

export interface Eq2GearItemDef{
 id:string;name:string;type:'gear';slot:GearSlot;attack:number;defense:number;hp:number;readiness:number;value:number;
 rarity:ItemRarity;requiredLevel:number;equipmentTier:number;classRestriction?:ClassId; classRestrictions?:readonly ClassId[];equipmentSetId?:string;
}
export interface Eq2BlueprintItemDef{id:string;name:string;type:'quest';value:number;rarity:ItemRarity;knowledgeUnlockId:string;passive:string}
export interface Eq2GearRecipe{
 id:string;name:string;skillId:'smithing'|'tailoring';level:number;xp:number;gold:number;seconds:number;
 inputs:{itemId:string;quantity:number}[];output:{itemId:string;quantity:number};characterLevel:number;
 classId?:ClassId;requiredKnowledgeId?:string;knowledgeItemId?:string;
}

const round=(n:number)=>Math.round(n);
// Small permanent entry-recipe adjustment, shared by Workshop, gameplay and salvage.
// Only the two ordinary starter glove recipes are discounted; no legacy gear is revived.
const STARTER_GLOVE_INPUT_REDUCTIONS:Readonly<Record<string,Readonly<Record<string,number>>>>={
 EQ2_FIELDBORN_TRAIL_GLOVES:{EQ2_STARTER_SOFT_LEATHER:1},
 EQ2_LAUNCH_T1_BLOODSTEEL_GLOVES:{COPPER_INGOT:1},
};
const pieces=LAUNCH_CATALOGUE_PIECES_V2.map(([id,name,tier,slot,role,classRestriction,setId,setName,acquisition,wearLevel,recipe,classRestrictions])=>
 ({id,name,tier,slot,role,classRestriction,setId,setName,acquisition,wearLevel:wearLevel??1,recipe,classRestrictions})).filter(isEq2LivePiece);

export const EQ2_GEAR_ITEMS:Eq2GearItemDef[]=pieces.map(p=>{
 const stats=workshopStatsV2({id:p.id,tier:p.tier,slot:p.slot,profile:workshopProfileV2(p),rare:isEq2RareSet(p.setId),dungeon:isEq2DungeonPiece(p.acquisition),partyEvent:isEq2PartyEventPiece(p.acquisition)},50);
 return {
  id:p.id,name:p.name,type:'gear',slot:p.slot,attack:round(stats.attack),defense:round(stats.defense),hp:round(stats.hp),
  readiness:Math.max(1,Math.ceil(p.wearLevel/4)),value:Math.max(10,p.wearLevel*p.tier*12),
  // Base rarity is Common: the Forge's 2.0 roll supplies the instance rarity.
  rarity:'common',requiredLevel:p.wearLevel,equipmentTier:p.tier,
  ...(p.classRestriction?{classRestriction:p.classRestriction}:{}),
  ...(p.classRestrictions?{classRestrictions:p.classRestrictions}:{}),
  ...(p.setId?{equipmentSetId:eq2RuntimeSetId(p.tier,p.setId)}:{}),
 };
});

const blueprintSets=new Map<string,{setName:string;tier:number;pieces:number}>();
for(const p of pieces){const bp=p.recipe?.[6];if(!bp)continue;const row=blueprintSets.get(bp);
 blueprintSets.set(bp,{setName:p.setName??p.name,tier:p.tier,pieces:(row?.pieces??0)+1});}

export const EQ2_BLUEPRINT_ITEMS:Eq2BlueprintItemDef[]=[...blueprintSets].map(([id,row])=>({
 id,name:`${row.setName} Blueprint`,type:'quest',value:0,rarity:'epic',knowledgeUnlockId:eq2BlueprintKnowledgeId(id),
 passive:`Master blueprint. Crafting any ${row.setName} piece learns all ${row.pieces} pieces for your account and uses this copy.`,
}));

export const EQ2_GEAR_RECIPES:Eq2GearRecipe[]=pieces.flatMap(p=>{
 if(!p.recipe)return [];
 const [,profession,level,baseGold,baseXp,seconds,blueprintId,tupleInputs]=p.recipe;
 const catalogueRecipe={gold:baseGold,xp:baseXp,inputs:tupleInputs.map(([itemId,quantity])=>({itemId,quantity}))};
 // Rare sets (T1-T4) and the Tier 5 capstone multiplier are disjoint, so the order is immaterial.
 const {gold,xp,inputs}=eq2TierScaledRecipe(p.tier,isEq2RareSet(p.setId)?eq2RareSetRecipe(p.tier,catalogueRecipe):catalogueRecipe);
 return [{
  id:'CRAFT_'+p.id,name:p.name,skillId:profession,level,xp,gold,seconds,
  inputs:inputs.map(({itemId,quantity})=>({itemId,quantity:STARTER_GLOVE_INPUT_REDUCTIONS[p.id]?.[itemId]??quantity})),output:{itemId:p.id,quantity:1},
  characterLevel:1,...(p.classRestriction?{classId:p.classRestriction}:{}),
  ...(blueprintId?{requiredKnowledgeId:eq2BlueprintKnowledgeId(blueprintId),knowledgeItemId:blueprintId}:{}),
 }];
});

/** Master blueprints drop from Frostmarch hunts (rolled only while unknown and unowned). */
export const EQ2_BLUEPRINT_MONSTER_DROPS:Readonly<Record<string,{itemId:string;chance:number;min:number;max:number}[]>>={
 WYRMSPINE_GUARDIAN:[{itemId:'EQ2_BP_RARE_T5_CITADEL',chance:.004,min:1,max:1}],
 STORMGLASS_COLOSSUS:[{itemId:'EQ2_BP_RARE_T5_CITADEL',chance:.005,min:1,max:1}],
 RIME_BERSERKER:[{itemId:'EQ2_BP_RARE_T5_BLOODSTEEL',chance:.004,min:1,max:1}],
 CHOIR_DEFILER:[{itemId:'EQ2_BP_RARE_T5_BLOODSTEEL',chance:.005,min:1,max:1}],
 FROSTNEEDLE_BROOD:[{itemId:'EQ2_BP_RARE_T5_SHARDRUNNER',chance:.004,min:1,max:1}],
 LAKEBOUND_SPECTER:[{itemId:'EQ2_BP_RARE_T5_SHARDRUNNER',chance:.004,min:1,max:1}],
 BELLWRAITH:[{itemId:'EQ2_BP_RARE_T5_DAWNSPIRE',chance:.004,min:1,max:1}],
 CHOIR_HUNTER:[{itemId:'EQ2_BP_RARE_T5_DAWNSPIRE',chance:.004,min:1,max:1}],
};
export function eq2BlueprintSources(blueprintId:string):string[]{
 return Object.entries(EQ2_BLUEPRINT_MONSTER_DROPS).filter(([,drops])=>drops.some(d=>d.itemId===blueprintId)).map(([monsterId])=>monsterId);
}
export const isEq2ItemId=(id:string)=>id.startsWith('EQ2_');
