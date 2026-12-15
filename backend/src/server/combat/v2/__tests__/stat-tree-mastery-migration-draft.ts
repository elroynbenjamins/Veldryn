/** Private migration planner tests; never connects to player storage. */
import assert from 'node:assert/strict';
import type {ChoiceLoadoutStateV2} from '../choice-loadout-review';
import type {BuildPresetV2} from '../build-mutations';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {statTreeV2,statTreeSanitizeV2} from '../stat-tree-constellation.generated';
import {LEGACY_MASTERY_POLICY,CANDIDATE_MASTERY_POLICY,MASTERY_MIGRATION_RELEASE_ENABLED,
 planMasteryLoadoutMigrationDraft,planMasteryFreeResetDraft,reviewMasteryMigrationBatchDraft,
 compileMasteryCandidateAllocationDraft,type LockedMasteryMigrationContextDraft} from '../stat-tree-mastery-migration-draft';
import {issueTalentAuthorityDraft} from '../stat-tree-talent-authority-draft';

const preset:BuildPresetV2={name:'Existing preset',savedAtRevision:2,selected:{specializationId:'saved-spec',
 equipment:{weapon:'owned-weapon'},activeSkills:[{skillId:'saved-skill',variantId:'saved-variant'}],
 talentRanks:{'saved-talent':2},signaturePassiveIds:[],capstoneId:null}};
const trunk=(cls:ClassIdV2,p:number)=>Array.from({length:6},(_,i)=>cls+':'+p+':t'+(i+1));
const under=(cls:ClassIdV2,p:number)=>[...trunk(cls,p),cls+':'+p+':k'];
const invested=(cls:ClassIdV2,p:number)=>{
 const tree=statTreeV2(cls);
 return tree.nodes.filter(n=>!n.bridge&&n.path===p).map(n=>n.id);
};
const context=(cls:ClassIdV2,characterId='character-a'):LockedMasteryMigrationContextDraft=>({
 accountId:'account-a',characterId,classId:cls,treeLevel:60,storedRevision:7,activityVerified:true,busyReason:null,allowedSlots:[0,1]});
function fixture(cls:ClassIdV2,characterId='character-a'):ChoiceLoadoutStateV2{
 return {schema:'choice-loadout-review-v1',accountId:'account-a',classId:cls,policyVersion:LEGACY_MASTERY_POLICY,
 builds:{characterId,schemaVersion:1,revision:7,selectedSlot:1,presets:[structuredClone(preset),{...structuredClone(preset),name:'Other preset'}]},
 trees:[under(cls,0),invested(cls,1)],extras:[{faith:{devotion:'existing-faith'},petId:'pet-a',companionId:'companion-a'},null]};
}
const ready=(state:ChoiceLoadoutStateV2,ctx:LockedMasteryMigrationContextDraft)=>{
 const plan=planMasteryLoadoutMigrationDraft(state,ctx);
 if(plan.status!=='ready')throw Error('expected_ready');
 return plan;
};
assert.equal(MASTERY_MIGRATION_RELEASE_ENABLED,false);
let cases=0;
for(const cls of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 for(let path=0;path<3;path++){
  const ctx=context(cls);
  const state={...fixture(cls),trees:[under(cls,path),invested(cls,(path+1)%3)] as ChoiceLoadoutStateV2['trees']};
  const before=JSON.stringify(state),plan=ready(state,ctx);
  assert.equal(plan.write,false);
  assert.equal(plan.refundedPoints,1);
  assert.deepEqual(plan.slots[0].refundedNodeIds,[cls+':'+path+':k']);
  assert.equal(plan.slots[0].availableAfter,plan.slots[0].availableBefore+1);
  assert.deepEqual(plan.next.trees[0],[...trunk(cls,path)].sort());
  assert.deepEqual(plan.next.trees[1],[...state.trees[1]!].sort());
  assert.equal(plan.next.policyVersion,CANDIDATE_MASTERY_POLICY);
  assert.equal(plan.next.builds.revision,8);
  assert.equal(plan.next.builds.selectedSlot,1);
  assert.deepEqual(plan.next.builds.presets,state.builds.presets);
  assert.deepEqual(plan.next.extras,state.extras);
  assert.equal(JSON.stringify(state),before);
  for(const ids of plan.next.trees)if(ids)assert.equal(statTreeSanitizeV2(statTreeV2(cls),ids,60,true).length,ids.length);
  assert.equal(planMasteryLoadoutMigrationDraft(plan.next,{...ctx,storedRevision:8}).status,'already_current');
  cases++;
 }
}
const cls='IRONWARDEN' as const,ctx=context(cls),state=fixture(cls);
assert.deepEqual(planMasteryLoadoutMigrationDraft(state,{...ctx,busyReason:'dungeon'}),{status:'deferred_busy',revision:7,write:false});
assert.equal(planMasteryLoadoutMigrationDraft(state,{...ctx,busyReason:'offline_unsettled'}).status,'deferred_busy');
assert.equal(planMasteryLoadoutMigrationDraft(state,{...ctx,busyReason:'combat'}).status,'deferred_busy');
assert.throws(()=>planMasteryLoadoutMigrationDraft(state,{...ctx,accountId:'other'}),/ownership_or_schema/);
assert.throws(()=>planMasteryLoadoutMigrationDraft(state,{...ctx,storedRevision:6}),/revision/);
assert.throws(()=>planMasteryLoadoutMigrationDraft({...state,policyVersion:'unknown'},ctx),/unsupported_policy/);
assert.throws(()=>planMasteryLoadoutMigrationDraft({...state,trees:[[cls+':0:t6'],state.trees[1]]},ctx),/legacy_disconnected/);
assert.throws(()=>planMasteryLoadoutMigrationDraft({...state,trees:[[cls+':0:t1',cls+':0:t1'],state.trees[1]]},ctx),/node_identity/);
assert.throws(()=>planMasteryLoadoutMigrationDraft({...state,trees:[['WAYFINDER:0:t1'],state.trees[1]]},ctx),/node_identity/);
assert.throws(()=>planMasteryLoadoutMigrationDraft(state,{...ctx,treeLevel:5}),/point_budget/);
assert.throws(()=>planMasteryLoadoutMigrationDraft({...state,trees:[null,state.trees[1]]},ctx),/slot_mismatch/);
const single={...state,builds:{...state.builds,selectedSlot:0 as const,presets:[preset,null] as const},trees:[[],null] as const,extras:[null,null] as const};
assert.deepEqual(ready(single,ctx).next.trees,[[],null]);
const both={...state,trees:[under(cls,0),under(cls,2)] as const};
assert.equal(ready(both,ctx).refundedPoints,2);
const three=[...under(cls,0),...under(cls,1),...under(cls,2)];
const multi={...state,trees:[three,state.trees[1]] as const};
assert.equal(ready(multi,ctx).refundedPoints,3);
const locked=ready(state,{...ctx,allowedSlots:[0]});
assert.deepEqual(locked.next.trees[1],[...state.trees[1]!].sort(),'locked preset is preserved');
const migrated=ready(state,ctx).next;
const newCtx={...ctx,storedRevision:8};
const reset=planMasteryFreeResetDraft(migrated,newCtx,0,8);
assert.deepEqual(reset.trees[0],[]);
assert.deepEqual(reset.trees[1],migrated.trees[1]);
assert.equal(reset.builds.selectedSlot,1);
assert.deepEqual(reset.builds.presets,migrated.builds.presets);
assert.equal(reset.builds.revision,9);
assert.throws(()=>planMasteryFreeResetDraft(migrated,{...newCtx,allowedSlots:[1]},0,8),/reset_unavailable/);
assert.throws(()=>planMasteryFreeResetDraft(migrated,{...newCtx,busyReason:'combat'},0,8),/reset_unavailable/);
assert.throws(()=>planMasteryFreeResetDraft(migrated,newCtx,0,7),/reset_unavailable/);
assert.throws(()=>compileMasteryCandidateAllocationDraft(cls,60,LEGACY_MASTERY_POLICY,[]),/candidate_policy_or_level/);
assert.throws(()=>compileMasteryCandidateAllocationDraft(cls,60,CANDIDATE_MASTERY_POLICY,under(cls,0)),/candidate_invalid/);
const allocation={encounterId:'qa-migration',actorId:'hero',accountId:ctx.accountId,characterId:ctx.characterId,classId:cls,
 level:60,revision:8,selectedNodeIds:migrated.trees[0]!};
assert.throws(()=>issueTalentAuthorityDraft({...allocation,policyVersion:LEGACY_MASTERY_POLICY}),/identity_or_revision/);
assert.doesNotThrow(()=>issueTalentAuthorityDraft({...allocation,policyVersion:CANDIDATE_MASTERY_POLICY}));
const batch=reviewMasteryMigrationBatchDraft([
 {state,context:ctx},
 {state:migrated,context:newCtx},
 {state:fixture(cls,'busy'),context:{...context(cls,'busy'),busyReason:'combat'}},
 {state:fixture(cls,'ready'),context:context(cls,'ready')},
 {state:fixture(cls,'invalid'),context:{...context(cls,'invalid'),storedRevision:9}},
]);
assert.deepEqual(batch.summary,{ready:1,alreadyCurrent:0,deferredBusy:1,blocked:3,occupiedPresets:2,refundedPresetPoints:1});
assert.ok(batch.results.every(r=>!('next' in r)),'batch report never contains write state');
console.log('PASS: '+cases+' class/path migration fixtures, two-slot preservation, free reset and batch guards');
