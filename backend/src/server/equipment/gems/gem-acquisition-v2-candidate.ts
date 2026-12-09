import {DUNGEON_BOSS_VARIANTS} from '../../expeditions/content/dungeon-boss-rotation';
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
 if(!source)throw Error('unknown_merged_gem_source');
 return mergedPoolCandidate(sourceId,source);
}
/** Live regional dungeons use their own boss-rotation pools, not the
 * historical COP aliases. Use the actual production settlement odds. */
export function mergedDungeonBossSourceCandidate(expeditionId:string,bossId:string):MergedGemSourceCandidate {
 // EXP_005 and EXP_007 remain unpublished; never infer activation from content.
 if(expeditionId!=='EXP_001'&&expeditionId!=='EXP_003')throw Error('unreleased_merged_dungeon_source');
 const boss=DUNGEON_BOSS_VARIANTS[expeditionId]?.find(row=>row.bossId===bossId);
 if(!boss)throw Error('unknown_merged_dungeon_boss');
 return mergedPoolCandidate(expeditionId,{grade:3,chance:.045,pityAt:32,families:boss.gemFamilies});
}
function mergedPoolCandidate(sourceId:string,source:Pick<GemSourcePoolV1,'grade'|'chance'|'pityAt'|'families'>):MergedGemSourceCandidate {
 if(!source.families.length)throw Error('unknown_merged_gem_source');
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
 return selectMergedPoolCandidate(mergedGemSourceCandidate(sourceId),unitRoll);
}
export function selectMergedPoolCandidate(candidate:MergedGemSourceCandidate,unitRoll:number){
 if(!Number.isFinite(unitRoll)||unitRoll<0||unitRoll>=1)throw Error('invalid_merged_gem_roll');
 let index=Math.floor(unitRoll*candidate.totalWeight);
 for(const option of candidate.options){if(index<option.weight)return option.itemId;index-=option.weight;}
 throw Error('invalid_merged_gem_weights');
}

/** Candidate economy: cut only ordinary Grade I supply relative to production.
 * Do not quarter an already-quarter-rate branch again. Source pity stays
 * under its original key, including dungeon boss rotations. */
export const MERGED_ORDINARY_GEM_CHANCE_V2=.00046875;
export function previewMergedGemDrop(candidate:MergedGemSourceCandidate,priorMisses:number,dropRoll:number,familyRoll:number){
 if(!Number.isSafeInteger(priorMisses)||priorMisses<0||priorMisses>=Number.MAX_SAFE_INTEGER||
  !Number.isFinite(dropRoll)||dropRoll<0||dropRoll>=1||!Number.isFinite(familyRoll)||familyRoll<0||familyRoll>=1)
  throw Error('invalid_merged_drop_input');
 const chance=candidate.sourceId==='ZONE_006'?MERGED_ORDINARY_GEM_CHANCE_V2:candidate.chance;
 const pityTriggered=candidate.pityAt!==undefined&&priorMisses+1>=candidate.pityAt;
 const hit=pityTriggered||dropRoll<chance;
 return {sourceId:candidate.sourceId,chance,grade:candidate.grade,pityTriggered,
  nextMisses:candidate.pityAt===undefined?priorMisses:hit?0:priorMisses+1,
  itemId:hit?selectMergedPoolCandidate(candidate,familyRoll):undefined,releaseEnabled:false as const};
}
/** Asterfall ordinary hunts have exactly one authored stat family per enemy.
 * Quarter the original grade-I rate only once; callers pass the original
 * authored chance, not a rate that has already received the 2.0.1 reduction. */
export function previewMergedAsterfallDrop(legacyFamilyId:string,originalChance:number){
 const familyId=V1_TO_V2_GEM_CONVERSION[legacyFamilyId];
 if(!familyId||!findStatGemV2(familyId)||!Number.isFinite(originalChance)||originalChance<=0||originalChance>1)
  throw Error('invalid_merged_asterfall_source');
 return {itemId:rawGemItemIdV2(familyId,1),chance:originalChance/4,min:1,max:1,releaseEnabled:false as const};
}
/** New caches select distinct merged families, not duplicated aliases.
 * Previously earned choices are NOT converted; this only previews new caches. */
export function previewMergedCacheChoices(unitRolls:readonly number[]){
 const pool=mergedGemSourceCandidate('LIVE_COOP_RESONANCE_CACHE').options.map(o=>o.familyId);
 if(unitRolls.length!==3)throw Error('invalid_merged_cache_roll_count');
 return unitRolls.map(roll=>{
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw Error('invalid_merged_cache_roll');
  return pool.splice(Math.floor(roll*pool.length),1)[0];
 });
}
