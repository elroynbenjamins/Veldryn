import {findEffectGem} from './gem-catalog-v1';
import {findEffectGemV2,V1_TO_V2_GEM_CONVERSION} from './gem-catalog-v2';
import {resolveMixedGemIdentity,type MixedGemIdentity} from './gem-mixed-runtime-candidate';

/** Exact-copy effect aggregation; never used to rewrite inventory or sockets.
 * A pre-existing V1-only build remains legal, even if it wears several old
 * families that map to one V2 family. New overlap is rejected rather than
 * silently disabling an equipped legacy effect. Runtime execution is separate. */
export const MIXED_EFFECT_RELEASE_ENABLED=false as const;
export type MixedEffectCopy={instanceId:string;itemId:string;rollPercent?:number};
export type MixedEffectGroup={
 familyId:string;generation:1|2;copies:number;resonance:1|2|3;totalValue:number;
 effects:readonly {instanceId:string;identity:MixedGemIdentity;rollPercent:number;value:number}[];
 description:string;unlockedResonance:readonly string[];
};
const rounded=(n:number)=>Math.round(n*1e9)/1e9;
export function summarizeMixedEffectGems(copies:readonly MixedEffectCopy[]):readonly MixedEffectGroup[]{
 if(!Array.isArray(copies)||copies.length>10)throw Error('mixed_effect_socket_limit');
 const instances=new Set<string>(),groups=new Map<string,MixedEffectGroup['effects'][number][]>();
 for(const copy of copies){
  const identity=resolveMixedGemIdentity(copy.itemId);
  if(!identity||identity.raw||identity.kind!=='effect'||typeof copy.instanceId!=='string'||!copy.instanceId||instances.has(copy.instanceId))
   throw Error('invalid_mixed_effect_copy');
  instances.add(copy.instanceId);
  const roll=copy.rollPercent===undefined?100:copy.rollPercent;
  if(!Number.isInteger(roll)||roll<80||roll>120||roll%5!==0)throw Error('invalid_mixed_effect_roll');
  const def=identity.generation===1?findEffectGem(identity.familyId)!:findEffectGemV2(identity.familyId)!;
  const rows=groups.get(identity.familyId)??[];
  if(rows.length>=def.maxEquippedCopies)throw Error('mixed_effect_family_cap');
  rows.push({instanceId:copy.instanceId,identity,rollPercent:roll,value:rounded(def.values[identity.grade]*roll/100)});
  groups.set(identity.familyId,rows);
 }
 // Preserve all legal legacy-only configurations. Avoid doubling the same
 // underlying effect via both generations; a user must choose when equipping.
 for(const familyId of groups.keys()){
  if(familyId.startsWith('effect_')&&groups.has(V1_TO_V2_GEM_CONVERSION[familyId]))
   throw Error('mixed_effect_generation_overlap');
 }
 return [...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([familyId,effects])=>{
  const generation=effects[0].identity.generation;
  const def=generation===1?findEffectGem(familyId)!:findEffectGemV2(familyId)!;
  const resonance=effects.length as 1|2|3;
  const ordered=[...effects].sort((a,b)=>a.instanceId.localeCompare(b.instanceId));
  return {familyId,generation,copies:effects.length,resonance,
   totalValue:rounded(ordered.reduce((sum,c)=>sum+c.value,0)),effects:ordered,
   description:def.baseDescription,unlockedResonance:[...(resonance>=2?[def.resonance2]:[]),...(resonance===3?[def.resonance3]:[])]};
 });
}
