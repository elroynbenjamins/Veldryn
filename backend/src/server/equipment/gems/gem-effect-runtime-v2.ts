import {findEffectGemV2,V1_TO_V2_GEM_CONVERSION,type GemGradeV2} from './gem-catalog-v2';
import {findEffectGem} from './gem-catalog-v1';

/** Candidate mixed-generation resonance policy. Existing legacy effects
 * continue under their own family and original values. New native installs
 * cannot exceed three copies across their successor group; grandfathered
 * legacy builds are not rejected or altered on read.
 * This module does not execute effect procs or authorize custody writes.
 */
export interface EffectSocketSourceV2{instanceId:string;gemId:string;rollPercent?:number;}
function parse(source:EffectSocketSourceV2){
 const m=/^gem:(effect2?_[a-z_]+):g([1-5])$/.exec(source.gemId);
 if(!m)throw Error('invalid_effect_socket_identity');
 const grade=Number(m[2]) as GemGradeV2,roll=source.rollPercent??100;
 if(!Number.isInteger(roll)||roll<80||roll>120||(roll-80)%5!==0)throw Error('invalid_effect_socket_roll');
 const native=findEffectGemV2(m[1]),legacy=findEffectGem(m[1]);
 if(!native&&!legacy)throw Error('unknown_effect_socket_family');
 const successor=native?.familyId??V1_TO_V2_GEM_CONVERSION[m[1]];
 if(!successor||!findEffectGemV2(successor))throw Error('unknown_effect_successor');
 return {familyId:m[1],successor,native:!!native,grade,roll,value:(native??legacy)!.values[grade]*roll/100};
}
const round=(n:number)=>Math.round(n*1e9)/1e9;
export function summarizeMixedEffectSocketsV2(sockets:readonly EffectSocketSourceV2[]){
 const seen=new Set<string>(),groups=new Map<string,{familyId:string;native:boolean;successor:string;copies:number;totalValue:number;grades:GemGradeV2[]}>();
 const successorCopies:Record<string,number>={};
 for(const socket of sockets){
  if(typeof socket.instanceId!=='string'||!socket.instanceId||seen.has(socket.instanceId))throw Error('duplicate_or_invalid_effect_socket');
  seen.add(socket.instanceId);
  const effect=parse(socket);
  successorCopies[effect.successor]=(successorCopies[effect.successor]??0)+1;
  const group=groups.get(effect.familyId)??{familyId:effect.familyId,native:effect.native,successor:effect.successor,copies:0,totalValue:0,grades:[]};
  group.copies++;group.totalValue+=effect.value;group.grades.push(effect.grade);
  if(group.copies>3)throw Error('effect_gem_resonance_cap');
  groups.set(effect.familyId,group);
 }
 return {groups:[...groups.values()].map(g=>({...g,totalValue:round(g.totalValue),resonance:g.copies as 1|2|3})),successorCopies};
}
/** Candidate gate for the FINAL worn set, after an equip, replacement,
 * gear swap or loadout change. Each old family keeps its own historical
 * resonance cap. A successor containing any native socket must fit within
 * three physical copies, even if the last addition is a legacy gem.
 * Legacy-only successor groups can retain more than three across different
 * predecessor families. Do not silently normalize or burn grandfathered
 * sockets. The caller must independently verify custody of every copy.
 */
export function validateMixedEffectWornSetV2(sockets:readonly EffectSocketSourceV2[]){
 const result=summarizeMixedEffectSocketsV2(sockets);
 for(const group of result.groups){
  if(group.native&&(result.successorCopies[group.successor]??0)>3)
   throw Error('mixed_effect_successor_cap');
 }
 return result;
}

/** Validate either generation of replacement using the final worn set.
 * Native same-ID rerolls retain the existing higher roll. The legacy
 * command paths still own their historical reroll/custody rules.
 * This is a pure candidate, not an equip or loadout authorization token.
 */
export function projectMixedEffectInstallV2(sockets:readonly EffectSocketSourceV2[],incoming:EffectSocketSourceV2){
 const current=summarizeMixedEffectSocketsV2(sockets);
 parse(incoming);
 const old=sockets.find(s=>s.instanceId===incoming.instanceId);
 if(old?.gemId===incoming.gemId&&(old.rollPercent??100)>=120)throw Error('native_effect_already_perfected');
 const remaining=sockets.filter(s=>s.instanceId!==incoming.instanceId);
 const adjusted=old?.gemId===incoming.gemId?{...incoming,rollPercent:Math.max(old.rollPercent??100,incoming.rollPercent??100)}:incoming;
 const projected=validateMixedEffectWornSetV2([...remaining,adjusted]);
 return {before:current,after:projected,installed:adjusted,releaseEnabled:false as const};
}

/** Validates only the proposed native install against a server-owned worn
 * snapshot. Replacing the same physical socket excludes its old contribution.
 * Do not pass client-owned inventory or assume this is a complete equip gate.
 */
export function projectNativeEffectInstallV2(sockets:readonly EffectSocketSourceV2[],incoming:EffectSocketSourceV2){
 if(!parse(incoming).native)throw Error('native_effect_required');
 return projectMixedEffectInstallV2(sockets,incoming);
}
