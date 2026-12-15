import type {Drop} from '../../items/loot';
import {GEM_SOURCE_POOLS_V1,gemPoolForSourceV1,settleGemSourceV1,gemRecipeKnowledgeIdV1,GEM_RECIPE_DUPLICATE_CONVERSION_DUST_V1,type GemAcquisitionProgressV1,type GemSourcePoolV1,type GemSourceSettlementV1} from './gem-acquisition-v1';
import {findStatGemV2,findEffectGemV2,rawGemItemIdV2,V1_TO_V2_GEM_CONVERSION} from './gem-catalog-v2';

/**
 * Candidate reward identity adapter. This is intentionally not called by live
 * settlement yet: V2 custody, recipes, sockets, and combat must all support
 * the new IDs before enabling grants. No historical inventory is converted.
 * Keep source-level odds, pity and grade; merged families inherit the sum of
 * their old selection weights, rather than silently redistributing rare loot.
 */
export interface GemSourceFamilyWeightV2{familyId:string;weight:number;}
export type GemSourcePoolV2=Omit<GemSourcePoolV1,'families'>&{families:readonly GemSourceFamilyWeightV2[]};

function mappedFamily(legacy:string):string{
 const familyId=V1_TO_V2_GEM_CONVERSION[legacy];
 if(!familyId||(!findStatGemV2(familyId)&&!findEffectGemV2(familyId)))throw new Error('unmapped_legacy_gem_family:'+legacy);
 return familyId;
}

export function projectGemSourcePoolV2(source:GemSourcePoolV1):GemSourcePoolV2{
 if(!source.families.length)throw new Error('empty_gem_source');
 const counts=new Map<string,number>();
 for(const legacy of source.families){
  const familyId=mappedFamily(legacy);
  counts.set(familyId,(counts.get(familyId)??0)+1);
 }
 return {...source,families:Array.from(counts,([familyId,count])=>({familyId,weight:count/source.families.length}))};
}

export const GEM_SOURCE_POOLS_V2:readonly GemSourcePoolV2[]=GEM_SOURCE_POOLS_V1.map(projectGemSourcePoolV2);

export function gemPoolForSourceV2(sourceId:string):GemSourcePoolV2|undefined{
 return GEM_SOURCE_POOLS_V2.find(pool=>pool.id===sourceId);
}

/** Candidate previews only. No client-supplied roll is accepted by a live route. */
export function buildGemDropsForSourceV2(sourceId:string):Drop[]{
 const pool=gemPoolForSourceV2(sourceId);
 if(!pool)return [];
 return pool.families.map(({familyId,weight})=>({itemId:rawGemItemIdV2(familyId,pool.grade),chance:pool.chance*weight,min:1,max:1}));
}

/** Project only a server-generated V1 roll result, not a stored reward receipt.
 * Keep recipe knowledge in its original namespace until V2 recipe authority
 * is available; deliberately do not return a grantable settlement object.
 */
export function projectNewGemRewardV2(settlement:GemSourceSettlementV1){
 const source=gemPoolForSourceV1(settlement.sourceId);
 if(!source)throw new Error('unknown_gem_source');
 const gem=settlement.gem;
 if(!gem)return undefined;
 if(gem.grade!==source.grade||!source.families.includes(gem.familyId)||gem.itemId!==`raw_gem:${gem.familyId}:g${gem.grade}`)throw new Error('invalid_gem_source_reward');
 const familyId=mappedFamily(gem.familyId);
 return {familyId,grade:gem.grade,itemId:rawGemItemIdV2(familyId,gem.grade),pityTriggered:gem.pityTriggered};
}

export const nativeGemRecipeKnowledgeIdV2=(familyId:string)=>'recipe_gem_v2_'+familyId;
/** Reuse the exact V1 roll stream, preserving source pity, the original
 * weighted selection, catalyst roll and recipe chance. Only a fresh roll
 * is projected: existing persisted results are returned unchanged by their
 * owner before this function is called. No state or database writes here. */
export function settleNewGemSourcePreviewV2(sourceId:string,seed:string,progress:GemAcquisitionProgressV1){
 const rolled=settleGemSourceV1(sourceId,seed,{...progress,unlockedRecipeIds:[]});
 const gem=projectNewGemRewardV2(rolled);
 let recipeUnlockedId:string|undefined,duplicateRecipeDust=0;
 if(rolled.recipeUnlockedId){
  const old=Object.keys(V1_TO_V2_GEM_CONVERSION).find(id=>id.startsWith('effect_')&&gemRecipeKnowledgeIdV1(id)===rolled.recipeUnlockedId);
  if(!old)throw Error('unmapped_gem_recipe');
  const successor=mappedFamily(old),id=nativeGemRecipeKnowledgeIdV2(successor);
  const known=progress.unlockedRecipeIds.includes(id)||Object.entries(V1_TO_V2_GEM_CONVERSION).some(([legacy,next])=>next===successor&&progress.unlockedRecipeIds.includes(gemRecipeKnowledgeIdV1(legacy)));
  if(known)duplicateRecipeDust=GEM_RECIPE_DUPLICATE_CONVERSION_DUST_V1;else recipeUnlockedId=id;
 }
 return {...rolled,gem,recipeUnlockedId,duplicateRecipeDust,releaseEnabled:false as const};
}
/** An ordered list of old selection tickets (already deterministically
 * shuffled by server RNG) maps to three DISTINCT successor choices.
 * Do not change already stored choices; this is for a newly earned cache. */
export function nativeResonanceCacheChoicesV2(orderedLegacyFamilies:readonly string[]){
 const pool=gemPoolForSourceV1('LIVE_COOP_RESONANCE_CACHE')!;
 if(orderedLegacyFamilies.length!==pool.families.length||new Set(orderedLegacyFamilies).size!==pool.families.length||orderedLegacyFamilies.some(f=>!pool.families.includes(f)))throw Error('invalid_cache_selection_tickets');
 return [...new Set(orderedLegacyFamilies.map(mappedFamily))].slice(0,3);
}
