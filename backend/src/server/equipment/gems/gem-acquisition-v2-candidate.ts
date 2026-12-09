import {GEM_SOURCE_POOLS_V1,type GemSourcePoolV1} from './gem-acquisition-v1';
import {V1_TO_V2_GEM_CONVERSION,findStatGemV2,findEffectGemV2,rawGemItemIdV2} from './gem-catalog-v2';

/** Candidate only: never use this to mint an item until both client and server
 * support its ID, recipes, combat effects and custody. No inventory migration. */
export const MERGED_GEM_DROP_RELEASE_ENABLED=false as const;
export interface MergedGemSourceCandidate {
 readonly sourceId:string;
 readonly grade:GemSourcePoolV1['grade'];
 readonly chance:number;
 readonly pityAt?:number;
 /** Preserve original family selection weights; merged aliases are combined. */
 readonly options:readonly {familyId:string;itemId:string;weight:number}[];
 readonly totalWeight:number;
}
export function mergedGemSourceCandidate(sourceId:string):MergedGemSourceCandidate {
 const source=GEM_SOURCE_POOLS_V1.find(p=>p.id===sourceId);
 if(!source||!source.families.length)throw Error('unknown_merged_gem_source');
 const counts=new Map<string,number>();
 for(const legacy of source.families){
  const family=V1_TO_V2_GEM_CONVERSION[legacy];
  if(!family||!(findStatGemV2(family)||findEffectGemV2(family)))throw Error('missing_merged_gem_family');
  counts.set(family,(counts.get(family)??0)+1);
 }
 return {sourceId,grade:source.grade,chance:source.chance,pityAt:source.pityAt,
  totalWeight:source.families.length,
  options:[...counts].map(([familyId,weight])=>({familyId,itemId:rawGemItemIdV2(familyId,source.grade),weight}))};
}
/** A caller supplies the unit roll from its deterministic reward RNG.
 * The output is a preview, not a grant or settlement receipt. */
export function previewMergedGemSelection(sourceId:string,unitRoll:number){
 if(!Number.isFinite(unitRoll)||unitRoll<0||unitRoll>=1)throw Error('invalid_merged_gem_roll');
 const candidate=mergedGemSourceCandidate(sourceId);
 let index=Math.floor(unitRoll*candidate.totalWeight);
 for(const option of candidate.options){if(index<option.weight)return option.itemId;index-=option.weight;}
 throw Error('invalid_merged_gem_weights');
}
