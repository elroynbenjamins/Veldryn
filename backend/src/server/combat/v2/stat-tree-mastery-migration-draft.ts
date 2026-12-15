/** Private 2.1 migration candidate for the actual combined two-slot store.
 * No route, database write, live policy switch, or automatic player reset.
 * Source graph topology verified against pinned 2.0 commit
 * 024ee37b3d1f9bb5d8b3f08c30fadf3f2da170be (stable node IDs/links).
 */
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import type {ChoiceLoadoutStateV2} from './choice-loadout-review';
import {compileConstellationV2} from './stat-tree-constellation-authority';
import {statTreeV2,statTreePointsV2,statTreeSanitizeV2,statTreeMasteryMissingV2} from './stat-tree-constellation.generated';

export const LEGACY_MASTERY_POLICY='stat-constellation-v2-20261209' as const;
export const CANDIDATE_MASTERY_POLICY='stat-constellation-v2-20261215-mastery' as const;
export const MASTERY_MIGRATION_RELEASE_ENABLED:boolean=false;
export interface LockedMasteryMigrationContextDraft{
 readonly accountId:string;readonly characterId:string;readonly classId:ClassIdV2;
 /** Combined class combat-skill level, NOT character XP level. */
 readonly treeLevel:number;
 readonly storedRevision:number;readonly activityVerified:true;
 /** Current entitlements are checked for a player reset, not used to erase parked presets. */
 readonly allowedSlots:readonly (0|1)[];
 /** Includes solo, offline unsettled activity and all cooperative reservations. */
 readonly busyReason:string|null;
}
export interface MasterySlotMigrationDraft{
 readonly slot:0|1;readonly allocatedBefore:number;readonly allocatedAfter:number;
 readonly refundedNodeIds:readonly string[];readonly availableBefore:number;readonly availableAfter:number;
}
export type MasteryMigrationPlanDraft=
 {readonly status:'deferred_busy'|'already_current';readonly revision:number;readonly write:false}|
 {readonly status:'ready';readonly write:false;readonly expectedRevision:number;readonly next:ChoiceLoadoutStateV2;
  readonly slots:readonly MasterySlotMigrationDraft[];readonly refundedPoints:number;readonly freeResetAvailable:true};
const fail=(reason:string):never=>{throw Error('mastery_migration_'+reason);};
const id=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(s);
const sort=(ids:readonly string[])=>[...ids].sort();
function checkedTree(cls:ClassIdV2,level:number,selected:readonly string[],candidate:boolean){
 if(!Array.isArray(selected)||selected.length>statTreePointsV2(level))return fail('point_budget');
 const tree=statTreeV2(cls),taken=new Set(selected);
 if(taken.size!==selected.length||selected.some(n=>typeof n!=='string'||!tree.byId.has(n)))return fail('node_identity');
 if(statTreeSanitizeV2(tree,selected,level,candidate).length!==selected.length)return fail(candidate?'candidate_invalid':'legacy_disconnected');
 return tree;
}
export function compileMasteryCandidateAllocationDraft(cls:ClassIdV2,level:number,policy:string,selected:readonly string[]){
 if(policy!==CANDIDATE_MASTERY_POLICY||!Object.hasOwn(CLASS_ROLES_V2,cls)||!Number.isSafeInteger(level)||level<1||level>60)return fail('candidate_policy_or_level');
 checkedTree(cls,level,selected,true);
 return compileConstellationV2(cls,level,selected);
}
/** Plan only. Fail closed on unknown versions, malformed or over-budget data.
 * Never silently clear an invalid legacy tree. The old geometry is identical;
 * only insufficiently invested terminal Keystones may be removed.
 */
export function planMasteryLoadoutMigrationDraft(state:ChoiceLoadoutStateV2,ctx:LockedMasteryMigrationContextDraft):MasteryMigrationPlanDraft{
 if(!ctx||ctx.activityVerified!==true||!id(ctx.accountId)||!id(ctx.characterId)||
  !Object.hasOwn(CLASS_ROLES_V2,ctx.classId)||!Number.isSafeInteger(ctx.treeLevel)||ctx.treeLevel<1||ctx.treeLevel>60||
  !Array.isArray(ctx.allowedSlots)||ctx.allowedSlots.some(s=>s!==0&&s!==1)||new Set(ctx.allowedSlots).size!==ctx.allowedSlots.length||
  !(ctx.busyReason===null||typeof ctx.busyReason==='string'&&ctx.busyReason.length>0))return fail('context');
 if(!state||state.schema!=='choice-loadout-review-v1'||state.accountId!==ctx.accountId||state.classId!==ctx.classId||
  state.builds?.characterId!==ctx.characterId||state.builds.schemaVersion!==1)return fail('ownership_or_schema');
 const revision=state.builds.revision;
 if(!Number.isSafeInteger(revision)||revision<1||revision>=Number.MAX_SAFE_INTEGER-1||revision!==ctx.storedRevision)return fail('revision');
 if(!Array.isArray(state.trees)||state.trees.length!==2||!Array.isArray(state.builds.presets)||state.builds.presets.length!==2||
  ![null,0,1].includes(state.builds.selectedSlot)||state.extras!==undefined&&(!Array.isArray(state.extras)||state.extras.length!==2))return fail('slots');
 if(state.builds.selectedSlot!==null&&!state.builds.presets[state.builds.selectedSlot])return fail('selected_slot');
 const current=state.policyVersion===CANDIDATE_MASTERY_POLICY;
 if(!current&&state.policyVersion!==LEGACY_MASTERY_POLICY)return fail('unsupported_policy');
 const slots:MasterySlotMigrationDraft[]=[];
 const trees:[readonly string[]|null,readonly string[]|null]=[null,null];
 for(const slot of [0,1] as const){
  const selected=state.trees[slot],preset=state.builds.presets[slot];
  if((selected===null)!==(preset===null)||selected===null&&state.extras?.[slot]!=null||
   preset!==null&&(!preset||typeof preset!=='object'||!preset.selected||typeof preset.name!=='string'))return fail('slot_mismatch');
  if(selected===null)continue;
  const tree=checkedTree(ctx.classId,ctx.treeLevel,selected,current);
  const taken=new Set(selected);
  const refunded=current?[]:sort(selected.filter(n=>statTreeMasteryMissingV2(tree,taken,n)>0));
  const kept=sort(selected.filter(n=>!refunded.includes(n)));
  // Check again after removal. If a future topology change ever makes a
  // Keystone nonterminal, reject rather than cascading refunds.
  compileMasteryCandidateAllocationDraft(ctx.classId,ctx.treeLevel,CANDIDATE_MASTERY_POLICY,kept);
  trees[slot]=kept;
  const budget=statTreePointsV2(ctx.treeLevel);
  slots.push({slot,allocatedBefore:selected.length,allocatedAfter:kept.length,refundedNodeIds:refunded,
   availableBefore:budget-selected.length,availableAfter:budget-kept.length});
 }
 if(current)return {status:'already_current',revision,write:false};
 if(ctx.busyReason!==null)return {status:'deferred_busy',revision,write:false};
 // Clone the entire persisted row to preserve names, presets, gear, skills,
 // extras, selected slot, savedAtRevision and any forward-compatible fields.
 // Do not call default completion or reseed a vacant slot during migration.
 const next:ChoiceLoadoutStateV2={...structuredClone(state),policyVersion:CANDIDATE_MASTERY_POLICY,
  builds:{...structuredClone(state.builds),revision:revision+1},trees};
 return {status:'ready',write:false,expectedRevision:revision,next,slots,
  refundedPoints:slots.reduce((n,s)=>n+s.refundedNodeIds.length,0),freeResetAvailable:true};
}
/** A free reset already costs no currency in the existing tree operation.
 * Candidate validation is kept separate until the coordinated policy switch.
 * This pure transition preserves all non-tree state and never activates a slot.
 */
export function planMasteryFreeResetDraft(state:ChoiceLoadoutStateV2,ctx:LockedMasteryMigrationContextDraft,slot:0|1,expectedRevision:number){
 const plan=planMasteryLoadoutMigrationDraft(state,ctx);
 if(plan.status!=='already_current'||ctx.busyReason!==null||expectedRevision!==state.builds.revision||
  expectedRevision>=Number.MAX_SAFE_INTEGER-1||(slot!==0&&slot!==1)||!ctx.allowedSlots.includes(slot)||!state.trees[slot]?.length)return fail('reset_unavailable');
 const trees:[readonly string[]|null,readonly string[]|null]=[...structuredClone(state.trees)];
 trees[slot]=[];
 return {...structuredClone(state),builds:{...structuredClone(state.builds),revision:expectedRevision+1},trees};
}

/** Bounded, read-only operator preview over independently verified snapshots.
 * Duplicate characters and invalid rows are held for manual review. This
 * summary is not a write list: re-read/re-plan under the account lock at apply.
 * Refund totals are per preset, not shared account currency.
 */
export function reviewMasteryMigrationBatchDraft(rows:readonly {state:ChoiceLoadoutStateV2;context:LockedMasteryMigrationContextDraft}[]){
 if(!Array.isArray(rows)||rows.length>1000)return fail('batch_size');
 const counts=new Map<string,number>();
 for(const {context} of rows){
  const key=context?.characterId;
  counts.set(key,(counts.get(key)??0)+1);
 }
 const summary={ready:0,alreadyCurrent:0,deferredBusy:0,blocked:0,occupiedPresets:0,refundedPresetPoints:0};
 const results=rows.map(({state,context})=>{
  const characterId=context?.characterId;
  try{
   if(counts.get(characterId)!>1)fail('duplicate_character');
   const plan=planMasteryLoadoutMigrationDraft(state,context);
   if(plan.status==='ready'){
    summary.ready++;summary.occupiedPresets+=plan.slots.length;summary.refundedPresetPoints+=plan.refundedPoints;
    return {characterId,status:plan.status,expectedRevision:plan.expectedRevision,slots:plan.slots,refundedPoints:plan.refundedPoints};
   }
   if(plan.status==='already_current')summary.alreadyCurrent++;else summary.deferredBusy++;
   return {characterId,status:plan.status,revision:plan.revision};
  }catch(error){
   summary.blocked++;
   const reason=error instanceof Error&&/^mastery_migration_[a-z_]+$/.test(error.message)?error.message:'mastery_migration_validation_failed';
   return {characterId,status:'blocked' as const,reason};
  }
 });
 return {write:false as const,policyVersion:CANDIDATE_MASTERY_POLICY,summary,results};
}
