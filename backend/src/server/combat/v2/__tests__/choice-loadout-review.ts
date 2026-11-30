import {strict as assert} from 'node:assert';
import {emptyCharacterBuildStateV2} from '../build-mutations';
import type {BuildSelectionV2} from '../build-contract';
import {serverBuildCatalogV2,SKILL_IDENTITIES_V2,SPECIALIZATIONS_V2} from '../skill-catalog';
import {classChoiceTreeV2,compileChoiceNodesV2} from '../choice-progression-engine-authority';
import {initializeChoiceLoadoutsV2,planChoiceLoadoutMutationV2,selectedChoiceLoadoutV2,type ChoiceLoadoutContextV2,type ChoiceLoadoutStateV2,type ChoiceLoadoutMutationV2} from '../choice-loadout-review';
const cls='DAWNKEEPER' as const,characterId='C',accountId='A';
const ctx:ChoiceLoadoutContextV2={authenticatedAccountId:accountId,authenticatedCharacterId:characterId,verified:{classId:cls,level:75,ownedInstanceIds:new Set()},catalog:serverBuildCatalogV2({},{}),allowedSlots:[0,1]};
const skill=(name:string)=>{const s=SKILL_IDENTITIES_V2.find(x=>x.classId===cls&&x.name===name)!;return {skillId:s.id,variantId:s.variants[0].id};};
const specs=SPECIALIZATIONS_V2.filter(s=>s.classId===cls);
const selection=(i:0|1,names:string[]):BuildSelectionV2=>({specializationId:specs[i].id,equipment:{},activeSkills:names.map(skill),talentRanks:{},signaturePassiveIds:[],capstoneId:specs[i].capstoneId});
const full=selection(0,['Dawn Mend','Sunthread','Solar Hymn']),hybrid=selection(1,['Dawn Mend','Sun Smite','Solar Hymn']);
let state=initializeChoiceLoadoutsV2(ctx,emptyCharacterBuildStateV2(characterId));
const apply=(request:ChoiceLoadoutMutationV2)=>{state=planChoiceLoadoutMutationV2(state,ctx,request);};
apply({action:'save',slot:0,expectedRevision:0,name:'Full support',selected:full});
apply({action:'save',slot:1,expectedRevision:1,name:'Solo damage',selected:hybrid});
assert.deepEqual(state.trees,[[],[]]);
const graph=classChoiceTreeV2(cls),by=new Map(graph.nodes.map(n=>[n.id,n]));
const paths:[string[],string[]]=[[],[]];
for(const slot of [0,1] as const){
 const chosen=new Set<string>();
 const root=graph.roots[slot];assert.ok(root);
 for(let i=0;i<74;i++){
  const frontier=new Set(i===0?[root]:[...chosen].flatMap(id=>by.get(id)!.neighbors));
  const options=[...frontier].filter(id=>!chosen.has(id)).sort();
  const next=slot===0?options[0]:options.at(-1);assert.ok(next);
  apply({action:'tree',slot,expectedRevision:state.builds.revision,operation:{kind:'allocate',nodeId:next}});chosen.add(next);paths[slot].push(next);
 }
 assert.equal(state.trees[slot]!.length,74);
}
assert.notDeepEqual(state.trees[0],state.trees[1]);
assert.equal(state.trees[0]!.length+state.trees[1]!.length,148);
for(const slot of [0,1] as const){
 apply({action:'activate',slot,expectedRevision:state.builds.revision});
 const active=selectedChoiceLoadoutV2(state,ctx,'P');
 assert.equal(active.slot,slot);assert.equal(active.source.selectedNodeIds.length,74);
 assert.deepEqual(active.effects,compileChoiceNodesV2(cls,75,paths[slot]));
 assert.deepEqual(active.selected,slot===0?full:hybrid);
 assert.equal(active.source.revision,state.builds.revision+1);
}
const saved=state;
const reject=(override:Partial<ChoiceLoadoutContextV2>,request:ChoiceLoadoutMutationV2,re:RegExp)=>assert.throws(()=>planChoiceLoadoutMutationV2(saved,{...ctx,...override},request),re);
const reset={action:'tree',slot:0,expectedRevision:saved.builds.revision,operation:{kind:'reset'}} as const;
reject({busyReason:'dungeon'},reset,/busy/);reject({authenticatedAccountId:'OTHER'},reset,/ownership/);reject({allowedSlots:[1]},reset,/slot_locked/);
reject({}, {...reset,expectedRevision:0},/stale_revision/);
const spare=graph.nodes.find(n=>!saved.trees[0]!.includes(n.id))!;
assert.throws(()=>planChoiceLoadoutMutationV2(saved,ctx,{...reset,operation:{kind:'allocate',nodeId:spare.id}}));
apply(reset);assert.deepEqual(state.trees[0],[]);assert.equal(state.trees[1]!.length,74);
apply({action:'save',slot:1,expectedRevision:state.builds.revision,name:'Renamed',selected:hybrid});assert.equal(state.trees[1]!.length,74);
apply({action:'delete',slot:1,expectedRevision:state.builds.revision});assert.equal(state.trees[1],null);assert.equal(state.builds.selectedSlot,null);
apply({action:'save',slot:1,expectedRevision:state.builds.revision,name:'New',selected:hybrid});assert.deepEqual(state.trees[1],[]);
assert.throws(()=>initializeChoiceLoadoutsV2(ctx,saved.builds,paths[0]),/migration_destination_required/);
const migrated=initializeChoiceLoadoutsV2(ctx,saved.builds,paths[0],0);
assert.deepEqual(migrated.trees[0],[...paths[0]].sort());assert.deepEqual(migrated.trees[1],[]);
assert.throws(()=>selectedChoiceLoadoutV2(saved,{...ctx,allowedSlots:[0]},'P'),/active_slot_required/);
assert.throws(()=>selectedChoiceLoadoutV2({...saved,trees:[null,saved.trees[1]]} as ChoiceLoadoutStateV2,ctx,'P'),/tree_preset_mismatch/);
console.log('PASS: independent full 74-point trees per prototype preset, selected-only effects, skill selections, revision/ownership/entitlement/busy guards, reset/delete/recreate and explicit migration.');
