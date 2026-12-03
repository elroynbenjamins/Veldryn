/** Hidden launch catalogue. This is not a live item registration or grant. */
import {requireCoreTrainingEntry} from '../progression/v2/core-profession-entry-review';
export const TRAINING_RELEASED=false as const;
export const TRAINING_POLICY='eq2-fibre-training-v1' as const;
export const FROSTMARCH_SOURCE_IDENTITIES=Object.freeze([
 Object.freeze({draftItemId:'EQ2_T5_FROSTFLAX',itemId:'EQ2_FROSTFLAX',nodeId:'EQ2_T5_FROSTFLAX_PATCH',skill:'herbalism',level:46,zoneId:'FROSTMARCH',areaId:'ZONE_011'}),
 Object.freeze({draftItemId:'EQ2_GATHER_FROST_SALT',itemId:'EQ2_FROSTSALT',nodeId:'EQ2_GATHER_NODE_GATHER_FROST_SALT',skill:'mining',level:46,zoneId:'FROSTMARCH',areaId:'ZONE_011'}),
] as const);
/** Resolve a trusted source catalogue record, never an arbitrary inventory
 * key or a player's submitted alias. Exact node/skill/item tuple required.
 */
export function resolveFrostmarchSourceIdentity(nodeId:string,skill:string,draftItemId:string){
 return FROSTMARCH_SOURCE_IDENTITIES.find(r=>r.nodeId===nodeId&&r.skill===skill&&r.draftItemId===draftItemId)?.itemId??null;
}
const row=(id:string,input:string,quantity:number,output:string,level:number,xp:number,seconds:number,baseGold:number)=>Object.freeze({
 id,input,quantity,output,level,xp,seconds,baseGold,gold:Math.ceil(baseGold*6/5),outputQuantity:1,
 profession:'tailoring' as const,repeatableTraining:true as const,
});
export const TRAINING_RECIPES=Object.freeze([
 row('WEAVE_EQ2_MOSS_CLOTH','MOSS_FIBER',4,'EQ2_MOSS_CLOTH',requireCoreTrainingEntry('tailoring',1,'WEAVE_EQ2_MOSS_CLOTH'),90,32,27),
 row('WEAVE_EQ2_THORN_CLOTH','EQ2_THORN_FIBRE',4,'EQ2_THORN_CLOTH',requireCoreTrainingEntry('tailoring',2,'WEAVE_EQ2_THORN_CLOTH'),165,42,50),
 row('TAILOR_DUNE_CLOTH','EQ2_DUNE_FIBRE',4,'EQ2_DUNE_CLOTH',requireCoreTrainingEntry('tailoring',3,'TAILOR_DUNE_CLOTH'),250,86,134),
 row('WEAVE_EQ2_SOULWEAVE_CLOTH','EQ2_SOUL_FIBRE',5,'EQ2_SOULWEAVE_CLOTH',requireCoreTrainingEntry('tailoring',4,'WEAVE_EQ2_SOULWEAVE_CLOTH'),404,140,218),
 row('WEAVE_EQ2_FROSTFLAX_WEAVE','EQ2_FROSTFLAX',3,'EQ2_FROSTFLAX_WEAVE',requireCoreTrainingEntry('tailoring',5,'WEAVE_EQ2_FROSTFLAX_WEAVE'),432,185,318),
]);
export type TrainingRecipe=typeof TRAINING_RECIPES[number];
const byId=new Map(TRAINING_RECIPES.map(r=>[r.id,r]));
if(byId.size!==5||new Set(TRAINING_RECIPES.map(r=>r.output)).size!==5)throw Error('eq2_training_duplicate_recipe');
export function trainingRecipe(id:string){return byId.get(id);}
export function assertTrainingReleased(){if(!TRAINING_RELEASED)throw Error('eq2_training_not_released');}

/** Dedicated T4 Smithing definition. Multi-input reservation is not mounted
 * in the single-input Tailoring pilot; do not expose this as a craft command. */
export const T4_SMITHING_TRAINING_RECIPE=Object.freeze({
 id:'SMELT_EQ2_GLASSBOUND_ALLOY_BAR',outputId:'EQ2_GLASSBOUND_ALLOY_BAR',
 level:requireCoreTrainingEntry('smithing',4,'SMELT_EQ2_GLASSBOUND_ALLOY_BAR'),
 inputs:Object.freeze([Object.freeze({id:'SUNSTONE_ORE',quantity:2}),Object.freeze({id:'EQ2_GLASSBOUND_DUST',quantity:3})]),
 outputQuantity:1,xp:370,seconds:128,baseGold:200,gold:240,profession:'smithing' as const,repeatableTraining:true as const,releaseEnabled:false as const,
});

/** Versioned multi-input adapter shared by the private processing queue.
 * Keep historical fibre catalogue and receipts readable. */
export const MULTI_TRAINING_POLICY='eq2-multi-training-v1' as const;
export type ProcessingProfession='tailoring'|'smithing';
export type ProcessingInput=Readonly<{id:string;quantity:number}>;
export type ProcessingRecipe=Readonly<{id:string;profession:ProcessingProfession;level:number;inputs:readonly ProcessingInput[];output:string;outputQuantity:number;xp:number;seconds:number;gold:number}>;
export function processingRecipe(id:string):ProcessingRecipe|undefined{
 const fibre=trainingRecipe(id);
 if(fibre)return {...fibre,inputs:[{id:fibre.input,quantity:fibre.quantity}]};
 const metal=T4_SMITHING_TRAINING_RECIPE;
 if(id===metal.id)return {...metal,output:metal.outputId};
 return undefined;
}
