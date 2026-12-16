/** Versioned authority for the actual constellation visible in the 2.0 app.
 * Keep raw authored effects separate from effective capped combat bonuses.
 * No conversion of older lattice IDs is permitted. */
import {statTreeV2,statTreePointsV2,statTreeTotalsV2,statTreeSanitizeV2,statTreeCanRefundV2,statTreeNodeStateV2} from './stat-tree-constellation.generated';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import policy from './choice-progression-policy.json';
export {CONSTELLATION_POLICY_VERSION_V2} from './stat-tree-constellation.generated';
const caps:Readonly<Record<string,number>>=Object.freeze({...policy.caps});
const fail=(reason:string):never=>{throw Error('combat_v2_choice_'+reason);};
export function compileConstellationV2(classId:ClassIdV2,level:number,selected:readonly string[]){
 if(!Object.hasOwn(CLASS_ROLES_V2,classId)||!Number.isSafeInteger(level)||level<1||level>60||!Array.isArray(selected)||selected.length>statTreePointsV2(level))return fail('budget_or_class');
 const tree=statTreeV2(classId),ids=new Set(selected);
 if(ids.size!==selected.length||selected.some(id=>typeof id!=='string'||!tree.byId.has(id)))return fail('node_identity');
 if(statTreeSanitizeV2(tree,selected,level).length!==selected.length)return fail('disconnected_nodes');
 const result:Record<string,number>=Object.create(null);
 for(const {stat,amount} of statTreeTotalsV2(tree,selected)){
  if(!Object.hasOwn(caps,stat)||!Number.isSafeInteger(amount))return fail('invalid_class_tree');
  result[stat]=Math.min(caps[stat],amount);
 }
 return Object.freeze(result);
}
/** Effect families the selected keystones grant, as bare Gems 2.0 family ids.
 * Compiled through the stat path first, so a build that compiler rejects grants
 * no effect either and the two can never disagree about what is allocated. */
export function compileConstellationEffectFamiliesV2(classId:ClassIdV2,level:number,selected:readonly string[]):readonly string[]{
 compileConstellationV2(classId,level,selected);
 const taken=new Set(selected);
 return Object.freeze(statTreeV2(classId).nodes.filter(node=>node.kind==='keystone'&&node.effect&&taken.has(node.id)).map(node=>node.effect!).sort());
}
export function constellationFrontierV2(classId:ClassIdV2,level:number,selected:readonly string[],busy:boolean){
 const effects=compileConstellationV2(classId,level,selected),tree=statTreeV2(classId),taken=new Set(selected),pointsTotal=statTreePointsV2(level);
 return {effects,tree,pointsTotal,pointsSpent:taken.size,pointsAvailable:pointsTotal-taken.size,
  availableNodeIds:busy||taken.size>=pointsTotal?[]:tree.nodes.filter(n=>statTreeNodeStateV2(tree,taken,n.id)==='available').map(n=>n.id).sort(),
  refundableNodeIds:busy?[]:tree.nodes.filter(n=>statTreeCanRefundV2(tree,taken,n.id)).map(n=>n.id).sort(),
  resetAllowed:!busy&&taken.size>0};
}
export function constellationCapV2(stat:string){return caps[stat];}
