/** Private combined build/choice transition candidate. No route, migration or
 * storage binding. A future adapter must commit this entire state atomically,
 * recheck ownership, inventory, entitlement and busy state under the same lock,
 * and persist an idempotency receipt. Do not mix with character-scoped v1 rows. */
import {planBuildMutationV2,type BuildSlotV2,type BuildMutationV2,type CharacterBuildStateV2,type AuthorizedBuildContextV2} from './build-mutations';
import {validateBuildV2,type ClassIdV2} from './build-contract';
import {CHOICE_POLICY_VERSION,compileChoiceNodesV2,type ChoicePlayerSource} from './choice-progression-engine-authority';
import type {ChoiceOperationV2} from './choice-allocation-service';
export interface ChoiceLoadoutStateV2 {
 readonly schema:'choice-loadout-review-v1';
 readonly accountId:string;
 readonly classId:ClassIdV2;
 readonly policyVersion:string;
 readonly builds:CharacterBuildStateV2;
 readonly trees:readonly [readonly string[]|null,readonly string[]|null];
}
export type ChoiceLoadoutContextV2=AuthorizedBuildContextV2&{
 readonly authenticatedAccountId:string;
 /** Server-owned entitlement list, never supplied by client. */
 readonly allowedSlots:readonly BuildSlotV2[];
};
export type ChoiceLoadoutMutationV2=BuildMutationV2|{readonly action:'tree';readonly slot:BuildSlotV2;readonly expectedRevision:number;readonly operation:ChoiceOperationV2};
const fail=(code:string):never=>{throw Error('choice_loadout_'+code);};
export function assertChoiceLoadoutStateV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2){
 if(!ctx.authenticatedAccountId||!ctx.authenticatedCharacterId||state.accountId!==ctx.authenticatedAccountId||state.builds.characterId!==ctx.authenticatedCharacterId||state.classId!==ctx.verified.classId)fail('ownership');
 if(state.schema!=='choice-loadout-review-v1'||state.policyVersion!==CHOICE_POLICY_VERSION||state.trees.length!==2||state.builds.presets.length!==2||state.builds.schemaVersion!==1||!(state.builds.selectedSlot===null||state.builds.selectedSlot===0||state.builds.selectedSlot===1))fail('schema');
 if(!Number.isSafeInteger(state.builds.revision)||state.builds.revision<0||state.builds.revision>=Number.MAX_SAFE_INTEGER)fail('revision');
 if(!Array.isArray(ctx.allowedSlots)||ctx.allowedSlots.some(s=>s!==0&&s!==1))fail('entitlement');
 for(const slot of [0,1] as const){
  const tree=state.trees[slot],preset=state.builds.presets[slot];
  if((tree===null)!==(preset===null))fail('tree_preset_mismatch');
  if(tree!==null)compileChoiceNodesV2(state.classId,ctx.verified.level,tree);
 }
}
const frozenTrees=(trees:readonly [readonly string[]|null,readonly string[]|null]):ChoiceLoadoutStateV2['trees']=>Object.freeze(trees.map(t=>t===null?null:Object.freeze([...t].sort()))) as ChoiceLoadoutStateV2['trees'];
/** Explicit candidate migration. Never silently clone one old tree into all
 * presets. The caller must choose its destination, or prove old tree empty. */
export function initializeChoiceLoadoutsV2(ctx:ChoiceLoadoutContextV2,builds:CharacterBuildStateV2,legacy:readonly string[]=[],destination:BuildSlotV2|null=null):ChoiceLoadoutStateV2{
 if(builds.characterId!==ctx.authenticatedCharacterId||!ctx.authenticatedAccountId)fail('ownership');
 if(ctx.busyReason)fail('busy');
 if(legacy.length&&(destination===null||(destination!==0&&destination!==1)||!builds.presets[destination]||!ctx.allowedSlots.includes(destination)))fail('migration_destination_required');
 const trees:[readonly string[]|null,readonly string[]|null]=[builds.presets[0]?[]:null,builds.presets[1]?[]:null];
 if(destination!==null&&legacy.length)trees[destination]=[...legacy];
 const state:ChoiceLoadoutStateV2={schema:'choice-loadout-review-v1',accountId:ctx.authenticatedAccountId,classId:ctx.verified.classId,policyVersion:CHOICE_POLICY_VERSION,builds:structuredClone(builds),trees:frozenTrees(trees)};
 assertChoiceLoadoutStateV2(state,ctx);return Object.freeze(state);
}
export function planChoiceLoadoutMutationV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2,request:ChoiceLoadoutMutationV2):ChoiceLoadoutStateV2{
 assertChoiceLoadoutStateV2(state,ctx);
 if(ctx.busyReason)fail('busy');
 if(request.expectedRevision!==state.builds.revision)fail('stale_revision');
 if((request.slot!==0&&request.slot!==1)||!ctx.allowedSlots.includes(request.slot))fail('slot_locked');
 const slot=request.slot,trees:[readonly string[]|null,readonly string[]|null]=[...state.trees];
 if(request.action==='tree'){
  const existing=trees[slot];
  if(existing===null)return fail('empty_slot');
  const op=request.operation;let selected:readonly string[];
  if(op.kind==='allocate'){
   if(existing.includes(op.nodeId))fail('duplicate_node');
   selected=[...existing,op.nodeId];
  }else if(op.kind==='refund'){
   if(!existing.includes(op.nodeId))fail('missing_node');
   selected=existing.filter(id=>id!==op.nodeId);
  }else if(op.kind==='reset'){
   if(!existing.length)fail('empty_reset');selected=[];
  }else return fail('operation');
  compileChoiceNodesV2(state.classId,ctx.verified.level,selected);
  trees[slot]=selected;
  return Object.freeze({...state,builds:{...state.builds,revision:state.builds.revision+1},trees:frozenTrees(trees)});
 }
 const planned=planBuildMutationV2(state.builds,ctx,request);
 if(!planned.ok)fail(planned.issues.map(i=>i.code).join(','));
 if(request.action==='save'&&trees[slot]===null)trees[slot]=[];
 if(request.action==='delete')trees[slot]=null;
 return Object.freeze({...state,builds:planned.next,trees:frozenTrees(trees)});
}
/** An encounter must bind both the chosen preset and its exact tree from one
 * locked read. Never sum trees or accept a client-selected combat slot. */
export function selectedChoiceLoadoutV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2,actorId:string){
 assertChoiceLoadoutStateV2(state,ctx);
 const slot=state.builds.selectedSlot;
 if(slot===null||!ctx.allowedSlots.includes(slot))return fail('active_slot_required');
 const preset=state.builds.presets[slot],tree=state.trees[slot];
 if(!preset||!tree)return fail('active_slot_required');
 if(!validateBuildV2(ctx.verified,preset.selected,ctx.catalog).valid)fail('active_build_invalid');
 if(!actorId)fail('actor');
 const source:ChoicePlayerSource=Object.freeze({actorId,accountId:state.accountId,characterId:state.builds.characterId,classId:state.classId,level:ctx.verified.level,revision:state.builds.revision+1,policyVersion:state.policyVersion,selectedNodeIds:Object.freeze([...tree])});
 return {slot,revision:state.builds.revision,selected:structuredClone(preset.selected),source,effects:compileChoiceNodesV2(state.classId,ctx.verified.level,tree),releaseActivation:false as const};
}
