import assert from 'node:assert/strict';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {statTreeV2,statTreeRouteV2,statTreeTotalsV2} from '../stat-tree-constellation.generated';
import {CONSTELLATION_POLICY_VERSION_V2,compileConstellationV2,constellationCapV2} from '../stat-tree-constellation-authority';
import {CHOICE_POLICY_VERSION,compileVersionedChoiceNodesV2,classChoiceTreeV2} from '../choice-progression-engine-authority';
import {projectConstellationViewV2} from '../stat-tree-constellation-view';
import {initializeChoiceLoadoutsV2,planChoiceLoadoutMutationV2,selectedChoiceLoadoutV2,type ChoiceLoadoutContextV2} from '../choice-loadout-review';
import {emptyCharacterBuildStateV2} from '../build-mutations';
import {serverBuildCatalogV2,SPECIALIZATIONS_V2} from '../skill-catalog';
for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 const tree=statTreeV2(classId);
 assert.equal(tree.nodes.length,108);assert.equal(tree.paths.length,3);assert.equal(tree.nodes.filter(n=>n.root).length,3);
 assert.equal(new Set(tree.nodes.map(n=>n.id)).size,108);
 for(const node of tree.nodes)for(const neighbor of node.neighbors)assert.ok(tree.byId.get(neighbor)?.neighbors.includes(node.id));
 for(const path of [0,1,2]){
  const ids=tree.nodes.filter(n=>n.path===path&&!n.bridge).map(n=>n.id);
  assert.equal(ids.length,31);
  const compiled=compileConstellationV2(classId,32,ids);
  for(const row of statTreeTotalsV2(tree,ids))assert.equal(compiled[row.stat],Math.min(constellationCapV2(row.stat),row.amount));
  assert.deepEqual(compileVersionedChoiceNodesV2(CONSTELLATION_POLICY_VERSION_V2,classId,32,ids),compiled);
  assert.throws(()=>compileConstellationV2(classId,31,ids),/budget_or_class/);
  const view=projectConstellationViewV2({accountId:'A',characterId:'C',classId,policyVersion:CONSTELLATION_POLICY_VERSION_V2,revision:7,selectedNodeIds:ids},32,false);
  assert.equal(view.pointsSpent,31);assert.equal(view.pointsAvailable,0);
  assert.equal(view.nodes.filter(n=>n.allocated).length,31);
  assert.ok(view.nodes.find(n=>n.id===classId+':'+path+':k')!.authoredEffects.length===3);
 }
 const root=tree.nodes.find(n=>n.root)!;
 assert.throws(()=>compileConstellationV2(classId,60,[root.id,root.id]),/node_identity/);
 assert.throws(()=>compileConstellationV2(classId,60,[tree.nodes.find(n=>n.kind==='keystone')!.id]),/disconnected_nodes/);
 assert.throws(()=>compileVersionedChoiceNodesV2(CONSTELLATION_POLICY_VERSION_V2,classId,60,[classChoiceTreeV2(classId).roots[0]]),/node_identity/);
 assert.throws(()=>compileVersionedChoiceNodesV2(CHOICE_POLICY_VERSION,classId,60,[root.id]),/node_identity/);
}
const cls='WAYFINDER' as const,tree=statTreeV2(cls),ctx:ChoiceLoadoutContextV2={authenticatedAccountId:'A',authenticatedCharacterId:'C',policyVersion:CONSTELLATION_POLICY_VERSION_V2,verified:{classId:cls,level:32,ownedInstanceIds:new Set()},catalog:serverBuildCatalogV2({},{}),allowedSlots:[0,1]};
let state=initializeChoiceLoadoutsV2(ctx,emptyCharacterBuildStateV2('C'));
const selected={specializationId:SPECIALIZATIONS_V2.find(s=>s.classId===cls)!.id,equipment:{},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null};
state=planChoiceLoadoutMutationV2(state,ctx,{action:'create',slot:0,expectedRevision:0,name:'Combat',selected});
const route=statTreeRouteV2(tree,new Set(),cls+':1:k');
assert.ok(route.length>1);
const allocated=planChoiceLoadoutMutationV2(state,ctx,{action:'tree_route',slot:0,expectedRevision:1,nodeIds:route});
assert.equal(allocated.builds.revision,2);assert.equal(allocated.trees[0]?.length,route.length);assert.equal(allocated.trees[1],null);
assert.throws(()=>planChoiceLoadoutMutationV2(state,ctx,{action:'tree_route',slot:0,expectedRevision:1,nodeIds:[cls+':1:k']}),/tree_invalid/);
assert.throws(()=>planChoiceLoadoutMutationV2(state,ctx,{action:'tree_route',slot:0,expectedRevision:1,nodeIds:[route[0],route[0]]}),/tree_invalid/);
assert.throws(()=>planChoiceLoadoutMutationV2(state,{...ctx,busyReason:'combat'},{action:'tree_route',slot:0,expectedRevision:1,nodeIds:route}),/busy/);
assert.deepEqual(state.trees[0],[]);
state=planChoiceLoadoutMutationV2(allocated,ctx,{action:'activate',slot:0,expectedRevision:2});
const source=selectedChoiceLoadoutV2(state,ctx,'P');
assert.equal(source.source.policyVersion,CONSTELLATION_POLICY_VERSION_V2);assert.deepEqual(source.effects,compileConstellationV2(cls,32,route));
assert.throws(()=>selectedChoiceLoadoutV2(state,{...ctx,policyVersion:CHOICE_POLICY_VERSION},'P'),/schema/);
console.log('PASS: all nine visible graphs, 27 full paths, capped multi-stat effects, isolated policies, atomic route and active-only source');
