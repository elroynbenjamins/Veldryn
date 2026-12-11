import type {Drop} from '../../items/loot';
import {GEM_SOURCE_POOLS_V1,gemPoolForSourceV1,type GemSourcePoolV1,type GemSourceSettlementV1} from './gem-acquisition-v1';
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
