/** Review-only starter upgrade path projection.
 * The future authenticated host must derive recipe, inventory/bank counts and
 * material sources from canonical released content for the same committed
 * account/character revision. This module never invents a source, starts an
 * activity, crafts/equips an item, spends resources or grants rewards.
 */
type Scope={accountId:string;characterId:string;revision:number};
type Bound<T>=Scope&{value:T};
export type StarterMaterialSourceKind='gathering'|'combat'|'quest'|'processing';
export type StarterMaterialSource={
 kind:StarterMaterialSourceKind;
 sourceId:string;
 released:boolean;
 accessible:boolean;
};
export type StarterRecipeInputEvidence={
 itemId:string;
 required:number;
 inventory:number;
 bank:number;
 sources:readonly StarterMaterialSource[];
};
export type StarterUpgradePathEvidence={
 recipeId:string;
 outputItemId:string;
 recipeAvailable:boolean;
 recipeAffordable:boolean;
 craftState:'idle'|'running'|'claimable'|'pending'|'failed';
 inputs:readonly StarterRecipeInputEvidence[];
};
const token=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const whole=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const scopeValid=(s:Scope)=>!!s&&token(s.accountId)&&token(s.characterId)&&whole(s.revision);
const same=<T>(s:Scope,e:Bound<T>|undefined):e is Bound<T>=>scopeValid(s)&&!!e&&e.accountId===s.accountId&&e.characterId===s.characterId&&e.revision===s.revision&&!!e.value;
const sourceValid=(s:StarterMaterialSource)=>!!s&&['gathering','combat','quest','processing'].includes(s.kind)&&token(s.sourceId)&&typeof s.released==='boolean'&&typeof s.accessible==='boolean';
const inputValid=(i:StarterRecipeInputEvidence)=>!!i&&token(i.itemId)&&whole(i.required)&&i.required>0&&whole(i.inventory)&&whole(i.bank)&&Array.isArray(i.sources)&&i.sources.every(sourceValid);
const result=<T extends string>(id:T)=>({id,authorizesAction:false as const,grantsReward:false as const});

export function starterUpgradePathReview(scope:Scope,evidence?:Bound<StarterUpgradePathEvidence>){
 if(!same(scope,evidence))return result('review_pending' as const);
 const v=evidence.value;
 if(!token(v.recipeId)||!token(v.outputItemId)||typeof v.recipeAvailable!=='boolean'||typeof v.recipeAffordable!=='boolean'||
    !['idle','running','claimable','pending','failed'].includes(v.craftState)||!Array.isArray(v.inputs)||!v.inputs.length||
    v.inputs.some(i=>!inputValid(i))||new Set(v.inputs.map(i=>i.itemId)).size!==v.inputs.length)return result('review_pending' as const);

 if(v.craftState==='pending')return result('review_pending' as const);
 if(v.craftState==='running')return {...result('craft_running' as const),recipeId:v.recipeId,outputItemId:v.outputItemId};
 if(v.craftState==='claimable')return {...result('claim_craft' as const),recipeId:v.recipeId,outputItemId:v.outputItemId};
 if(v.craftState==='failed')return {...result('recover_craft' as const),recipeId:v.recipeId,outputItemId:v.outputItemId};

 if(!v.recipeAvailable)return {...result('recipe_locked' as const),recipeId:v.recipeId,outputItemId:v.outputItemId};

 const missing=v.inputs.flatMap(input=>{
  const held=input.inventory+input.bank,needed=Math.max(0,input.required-held);
  if(!needed)return [];
  const sources=input.sources.filter((source:StarterMaterialSource)=>source.released&&source.accessible).map((source:StarterMaterialSource)=>({...source}));
  return [{itemId:input.itemId,required:input.required,held,needed,sources}];
 });
 if(missing.length){
  // Never send the player toward a hidden/locked source. When one material has
  // no current route, fail closed and let the host present a neutral blocker.
  if(missing.some(input=>input.sources.length===0))
   return {...result('missing_source' as const),recipeId:v.recipeId,outputItemId:v.outputItemId,missing};
  return {...result('collect_materials' as const),recipeId:v.recipeId,outputItemId:v.outputItemId,missing};
 }
 if(!v.recipeAffordable)return {...result('insufficient_gold' as const),recipeId:v.recipeId,outputItemId:v.outputItemId};
 return {...result('craft_ready' as const),recipeId:v.recipeId,outputItemId:v.outputItemId};
}
