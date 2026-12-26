import * as constellationPolicy from '../stat-tree-constellation-authority';
import * as constellation from '../stat-tree-constellation.generated';
import * as treeView from '../choice-loadout-view-review';
import {strict as assert} from 'node:assert';
import {emptyCharacterBuildStateV2} from '../build-mutations';
import {CLASS_ROLES_V2,validateBuildV2,type ClassIdV2,type BuildSelectionV2} from '../build-contract';
import {serverBuildCatalogV2,SKILL_IDENTITIES_V2,SPECIALIZATIONS_V2} from '../skill-catalog';
import {completePersistedChoiceSkillsV2,completePersistedChoiceSlotsV2,defaultChoiceLoadoutsV2,initializeChoiceLoadoutsV2,planChoiceLoadoutMutationV2,selectedChoiceLoadoutV2,type ChoiceLoadoutContextV2,type ChoiceLoadoutStateV2,type ChoiceLoadoutMutationV2} from '../choice-loadout-review';
const cls='DAWNKEEPER' as const,characterId='C',accountId='A';
const ctx:ChoiceLoadoutContextV2={authenticatedAccountId:accountId,authenticatedCharacterId:characterId,verified:{classId:cls,level:75,ownedInstanceIds:new Set()},treeLevel:60,catalog:serverBuildCatalogV2({},{}),allowedSlots:[0,1]};
// A level-75 character with a level-60 tree: character level and the level that
// funds Stat Tree points are separate facts, and the tree stops at 59 points.
const rootsOf=(classId:ClassIdV2)=>constellation.statTreeV2(classId).nodes.filter(n=>n.root).map(n=>n.id);
const skill=(name:string)=>{const s=SKILL_IDENTITIES_V2.find(x=>x.classId===cls&&x.name===name)!;return {skillId:s.id,variantId:s.variants[0].id};};
const specs=SPECIALIZATIONS_V2.filter(s=>s.classId===cls);
const selection=(i:0|1,names:string[]):BuildSelectionV2=>({specializationId:specs[i].id,equipment:{},activeSkills:names.map(skill),talentRanks:{},signaturePassiveIds:[],capstoneId:specs[i].capstoneId});
const full=selection(0,['Dawn Mend','Sunthread','Solar Hymn']),hybrid=selection(1,['Dawn Mend','Sun Smite','Solar Hymn']);
let state=initializeChoiceLoadoutsV2(ctx,emptyCharacterBuildStateV2(characterId));
const apply=(request:ChoiceLoadoutMutationV2)=>{state=planChoiceLoadoutMutationV2(state,ctx,request);};
apply({action:'save',slot:0,expectedRevision:0,name:'Full support',selected:full});
apply({action:'save',slot:1,expectedRevision:1,name:'Solo damage',selected:hybrid});
assert.deepEqual(state.trees,[[],[]]);
const graph={roots:rootsOf(cls),nodes:constellation.statTreeV2(cls).nodes},by=constellation.statTreeV2(cls).byId;
const paths:[string[],string[]]=[[],[]];
for(const slot of [0,1] as const){
 const chosen=new Set<string>();
 const root=graph.roots[slot];assert.ok(root);
 for(let i=0;i<59;i++){
  const frontier=new Set(i===0?[root]:[...chosen].flatMap(id=>by.get(id)!.neighbors));
  const options=[...frontier].filter(id=>!chosen.has(id)).sort();
  const next=slot===0?options[0]:options.at(-1);assert.ok(next);
  apply({action:'tree',slot,expectedRevision:state.builds.revision,operation:{kind:'allocate',nodeId:next}});chosen.add(next);paths[slot].push(next);
 }
 assert.equal(state.trees[slot]!.length,59);
}
assert.notDeepEqual(state.trees[0],state.trees[1]);
assert.equal(state.trees[0]!.length+state.trees[1]!.length,118);
for(const slot of [0,1] as const){
 apply({action:'activate',slot,expectedRevision:state.builds.revision});
 const active=selectedChoiceLoadoutV2(state,ctx,'P');
 assert.equal(active.slot,slot);assert.equal(active.source.selectedNodeIds.length,59);
 assert.deepEqual(active.effects,constellationPolicy.compileConstellationV2(cls,60,paths[slot]));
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
apply(reset);assert.deepEqual(state.trees[0],[]);assert.equal(state.trees[1]!.length,59);
apply({action:'save',slot:1,expectedRevision:state.builds.revision,name:'Renamed',selected:hybrid});assert.equal(state.trees[1]!.length,59);
apply({action:'delete',slot:1,expectedRevision:state.builds.revision});assert.equal(state.trees[1],null);assert.equal(state.builds.selectedSlot,null);
apply({action:'save',slot:1,expectedRevision:state.builds.revision,name:'New',selected:hybrid});assert.deepEqual(state.trees[1],[]);
assert.throws(()=>initializeChoiceLoadoutsV2(ctx,saved.builds,paths[0]),/migration_destination_required/);
const migrated=initializeChoiceLoadoutsV2(ctx,saved.builds,paths[0],0);
assert.deepEqual(migrated.trees[0],[...paths[0]].sort());assert.deepEqual(migrated.trees[1],[]);
assert.throws(()=>selectedChoiceLoadoutV2(saved,{...ctx,allowedSlots:[0]},'P'),/active_slot_required/);
assert.throws(()=>selectedChoiceLoadoutV2({...saved,trees:[null,saved.trees[1]]} as ChoiceLoadoutStateV2,ctx,'P'),/tree_preset_mismatch/);
console.log('PASS: independent full 59-point trees per prototype preset, selected-only effects, skill selections, revision/ownership/entitlement/busy guards, reset/delete/recreate and explicit migration.');

const extrasCtx:ChoiceLoadoutContextV2={...ctx,extrasCatalog:{faith:[{id:'heal',category:'support',label:'Heal'},{id:'ward',category:'support',label:'Ward'},{id:'fire',category:'offense',label:'Fire'}],pets:[{id:'pet1',label:'Pet 1'},{id:'pet2',label:'Pet 2'}],companions:[{id:'comp1',label:'Comp 1',available:true},{id:'comp2',label:'Comp 2',available:true},{id:'busy',label:'Busy',available:false}]}};
let extended=saved;
const change=(slot:0|1,selected:import('../choice-loadout-extras-review').LoadoutExtrasV2)=>{extended=planChoiceLoadoutMutationV2(extended,extrasCtx,{action:'extras',slot,expectedRevision:extended.builds.revision,selected});};
const supportExtras={faith:{support:'heal'},petId:'pet1',companionId:'comp1'};
const soloExtras={faith:{support:'ward',offense:'fire'},petId:'pet2',companionId:'comp2'};
assert.throws(()=>selectedChoiceLoadoutV2(extended,extrasCtx,'P'),/extras_unresolved/);
change(0,supportExtras);change(1,soloExtras);
assert.deepEqual(extended.trees,saved.trees);
assert.deepEqual(selectedChoiceLoadoutV2(extended,extrasCtx,'P').extras,soloExtras);
extended=planChoiceLoadoutMutationV2(extended,extrasCtx,{action:'activate',slot:0,expectedRevision:extended.builds.revision});
assert.deepEqual(selectedChoiceLoadoutV2(extended,extrasCtx,'P').extras,supportExtras);
assert.throws(()=>change(0,{...supportExtras,petId:'unknown'}),/pet_not_owned/);
assert.throws(()=>change(0,{...supportExtras,faith:{offense:'heal'}}),/faith_not_unlocked/);
assert.throws(()=>change(0,{...supportExtras,companionId:'unknown'}),/companion_not_owned/);
assert.throws(()=>change(0,{...supportExtras,companionId:'busy'}),/companion_busy/);
change(1,{...soloExtras,companionId:'busy'});
assert.throws(()=>planChoiceLoadoutMutationV2(extended,extrasCtx,{action:'activate',slot:1,expectedRevision:extended.builds.revision}),/companion_busy/);
assert.deepEqual(selectedChoiceLoadoutV2(extended,extrasCtx,'P').extras,supportExtras);
assert.throws(()=>selectedChoiceLoadoutV2(extended,ctx,'P'),/extras_context_unavailable/);
extended=planChoiceLoadoutMutationV2(extended,extrasCtx,{action:'delete',slot:1,expectedRevision:extended.builds.revision});
assert.equal(extended.extras?.[1],null);assert.deepEqual(extended.extras?.[0],supportExtras);
console.log('PASS: independent auxiliary selections, explicit initialization, category and ownership checks, companion availability, selected-only extraction and deletion.');

const skillOnly=({equipment,...rest}:import('../build-contract').BuildSelectionV2)=>rest;
const edited=planChoiceLoadoutMutationV2(extended,extrasCtx,{action:'skills',slot:0,expectedRevision:extended.builds.revision,selected:skillOnly(hybrid)});
assert.deepEqual(edited.builds.presets[0]?.selected.activeSkills,hybrid.activeSkills);
assert.deepEqual(edited.builds.presets[0]?.selected.equipment,extended.builds.presets[0]?.selected.equipment);
assert.deepEqual(edited.trees,extended.trees);assert.deepEqual(edited.extras,extended.extras);
assert.equal(edited.builds.selectedSlot,extended.builds.selectedSlot);
assert.equal(edited.builds.presets[1],extended.builds.presets[1]);
assert.throws(()=>planChoiceLoadoutMutationV2(edited,extrasCtx,{action:'skills',slot:0,expectedRevision:edited.builds.revision,selected:{...skillOnly(full),activeSkills:[{skillId:'unowned',variantId:'unknown'}]}}),/skills_validation/);
assert.throws(()=>planChoiceLoadoutMutationV2(edited,extrasCtx,{action:'skills',slot:0,expectedRevision:edited.builds.revision,selected:{...full}}),/skills_invalid/);
assert.throws(()=>planChoiceLoadoutMutationV2(edited,extrasCtx,{action:'skills',slot:1,expectedRevision:edited.builds.revision,selected:skillOnly(full)}),/empty_slot/);
console.log('PASS: skill-only edit preserves gear, passive allocations and auxiliary choices; invalid skills and injected equipment rejected.');

const deferRequest={action:'skills',slot:0,expectedRevision:edited.builds.revision,selected:skillOnly(full)} as const;
const deferredCtx:ChoiceLoadoutContextV2={...extrasCtx,busyReason:'combat',deferredSkillEdit:true};
const deferred=planChoiceLoadoutMutationV2(edited,deferredCtx,deferRequest);
assert.equal(deferred.builds.revision,edited.builds.revision+1);
assert.deepEqual(deferred.builds.presets[0]?.selected.activeSkills,full.activeSkills);
assert.equal(deferred.builds.selectedSlot,edited.builds.selectedSlot,'deferred save never switches the active build');
assert.equal(deferred.builds.presets[1],edited.builds.presets[1]);
assert.deepEqual(deferred.trees,edited.trees);
assert.deepEqual(deferred.extras,edited.extras);
assert.equal(treeView.projectChoiceLoadoutsV2(edited,deferredCtx).deferredSkillEdit,true);
assert.equal(treeView.projectChoiceLoadoutsV2(edited,deferredCtx).slots[0].activationAllowed,false);
assert.throws(()=>planChoiceLoadoutMutationV2(edited,{...extrasCtx,busyReason:'combat'},deferRequest),/busy/);
for(const busyReason of ['dungeon','world_boss','party_event','guild_pve','equipment_transfer'] as const){
 const locked={...deferredCtx,busyReason};
 assert.throws(()=>planChoiceLoadoutMutationV2(edited,locked,deferRequest),/busy/);
 assert.equal(treeView.projectChoiceLoadoutsV2(edited,locked).deferredSkillEdit,undefined);
}
for(const action of ['activate','delete'] as const)assert.throws(()=>planChoiceLoadoutMutationV2(edited,deferredCtx,{action,slot:0,expectedRevision:edited.builds.revision}),/busy/);
assert.throws(()=>planChoiceLoadoutMutationV2(edited,deferredCtx,{...deferRequest,expectedRevision:0}),/stale_revision/);
assert.throws(()=>planChoiceLoadoutMutationV2(edited,deferredCtx,{...deferRequest,selected:{...deferRequest.selected,activeSkills:[{skillId:'unknown',variantId:'unknown'}]}}),/skills_validation/);
console.log('PASS deferred ordinary hunt saves retain active slot and other choices; stale, unsupported and encounter locks remain enforced.');

const gearItems:Record<string,import('../build-contract').EquipmentInstanceV2>={
 one:{instanceId:'one',slot:'weapon',eligibleRoles:['support'],tier:'T1',requiredLevel:1},
 two:{instanceId:'two',slot:'weapon',eligibleRoles:['support'],tier:'T1',requiredLevel:1},
 shield:{instanceId:'shield',slot:'offhand',eligibleRoles:['support'],tier:'T1',requiredLevel:1},
 wrong:{instanceId:'wrong',slot:'helmet',eligibleRoles:['tank'],tier:'T1',requiredLevel:1},
 locked:{instanceId:'locked',slot:'chest',eligibleRoles:['support'],tier:'T5',requiredLevel:80},
 foreign:{instanceId:'foreign',slot:'ring',eligibleRoles:['support'],tier:'T1',requiredLevel:1}
};
const display=(instanceId:string,hands?:'one')=>({instanceId,label:instanceId,rarity:'common',quality:50,hands,primary:[{key:'attack',label:'Attack',value:10,unit:'flat' as const}],bonus:[],innate:[]});
const gearCtx:ChoiceLoadoutContextV2={...extrasCtx,verified:{...extrasCtx.verified,ownedInstanceIds:new Set(['one','two','shield','wrong','locked'])},catalog:serverBuildCatalogV2(gearItems,{}),gearDisplayById:{one:display('one','one'),two:display('two','one'),shield:display('shield')}};
const chooseGear=(selected:unknown)=>planChoiceLoadoutMutationV2(edited,gearCtx,{action:'gear',slot:0,expectedRevision:edited.builds.revision,selected:selected as BuildSelectionV2['equipment']});
const equipped=chooseGear({weapon:'one',offhand:'shield'});
assert.deepEqual(equipped.builds.presets[0]?.selected.equipment,{weapon:'one',offhand:'shield'});
assert.deepEqual(equipped.trees,edited.trees);assert.deepEqual(equipped.extras,edited.extras);
assert.deepEqual(equipped.builds.presets[0]?.selected.activeSkills,edited.builds.presets[0]?.selected.activeSkills);
assert.equal(equipped.builds.selectedSlot,edited.builds.selectedSlot);
// {weapon:'two',offhand:'shield'} now valid since all weapons are one-handed.
assert.deepEqual(chooseGear({weapon:'two',offhand:'shield'}).builds.presets[0]?.selected.equipment,{weapon:'two',offhand:'shield'});
assert.throws(()=>chooseGear({offhand:'shield'}),/gear_hands/);
for(const selection of [{ring:'foreign'},{helmet:'wrong'},{chest:'locked'},{weapon:'shield'}])assert.throws(()=>chooseGear(selection),/gear_validation/);
for(const selection of [{weapon:'one',offhand:'one'},{power:100},{weapon:{id:'one',attack:100}}])assert.throws(()=>chooseGear(selection),/gear_invalid/);
assert.deepEqual(selectedChoiceLoadoutV2(equipped,gearCtx,'P').selected.equipment,{weapon:'one',offhand:'shield'});
console.log('PASS: independent gear edits preserve all other choices; ownership, role, level, slot, duplicate and grip checks.');

 // Single-slot production saves activate atomically, while the multi-slot
 // review flow above continues to require explicit activation.
const liveCtx:ChoiceLoadoutContextV2={...ctx,allowedSlots:[0],inheritedCombatGear:{}};
const liveEmpty=initializeChoiceLoadoutsV2(liveCtx,emptyCharacterBuildStateV2(characterId));
const liveCreated=planChoiceLoadoutMutationV2(liveEmpty,liveCtx,{action:'create',slot:0,expectedRevision:0,name:'Combat',selected:full});
assert.equal(liveCreated.builds.selectedSlot,0);
assert.equal(liveCreated.builds.revision,1);
assert.deepEqual(selectedChoiceLoadoutV2(liveCreated,liveCtx,'P').selected,full);
const inactive={...liveCreated,builds:{...liveCreated.builds,selectedSlot:null}};
const liveTree=planChoiceLoadoutMutationV2(inactive,liveCtx,{action:'tree',slot:0,expectedRevision:1,operation:{kind:'allocate',nodeId:graph.roots[0]}});
assert.equal(liveTree.builds.selectedSlot,0);
assert.equal(liveTree.builds.revision,2);
assert.deepEqual(selectedChoiceLoadoutV2(liveTree,liveCtx,'P').effects,constellationPolicy.compileConstellationV2(cls,60,[graph.roots[0]]));
const liveSkills=planChoiceLoadoutMutationV2({...liveTree,builds:{...liveTree.builds,selectedSlot:null}},liveCtx,{action:'skills',slot:0,expectedRevision:2,selected:skillOnly(hybrid)});
assert.equal(liveSkills.builds.selectedSlot,0);
assert.equal(liveSkills.builds.revision,3);
assert.deepEqual(liveSkills.trees,liveTree.trees);
assert.deepEqual(selectedChoiceLoadoutV2(liveSkills,liveCtx,'P').selected,hybrid);
assert.throws(()=>planChoiceLoadoutMutationV2(liveEmpty,liveCtx,{action:'create',slot:1,expectedRevision:0,name:'Locked',selected:full}),/slot_locked/);
const reviewCreated=planChoiceLoadoutMutationV2( initializeChoiceLoadoutsV2(ctx,emptyCharacterBuildStateV2(characterId)),ctx,{action:'create',slot:0,expectedRevision:0,name:'Combat',selected:full});
assert.equal(reviewCreated.builds.selectedSlot,null);
console.log('PASS: production single-slot create, tree and skill saves activate in one revision; review presets and entitlement guards unchanged.');

 // A build saved before level 10 has no specialization and two skills. It stays
 // valid where it was saved, but at level 10 and above validateBuildV2 demands
 // a specialization, so the stored preset became unactivatable as the character
 // levelled: its stat tree could never reach the character sheet again, and no
 // screen could say why. Activation now completes the unlocked specialization
 // and active skills and persists them, exactly as slot 0's seed does.
const earlyCtx:ChoiceLoadoutContextV2={...ctx,verified:{...ctx.verified,level:9}};
const earlySelection:BuildSelectionV2={specializationId:null,equipment:{},activeSkills:[skill('Sun Smite'),skill('Sunthread')],talentRanks:{},signaturePassiveIds:[],capstoneId:null};
let dead=initializeChoiceLoadoutsV2(ctx,emptyCharacterBuildStateV2(characterId));
dead=planChoiceLoadoutMutationV2(dead,ctx,{action:'save',slot:0,expectedRevision:0,name:'Main',selected:full});
 // Slot 1 was saved while the character was still below the specialization level.
dead=planChoiceLoadoutMutationV2(dead,earlyCtx,{action:'save',slot:1,expectedRevision:dead.builds.revision,name:'Spare',selected:earlySelection});
assert.ok(validateBuildV2(earlyCtx.verified,earlySelection,earlyCtx.catalog).valid);
 // The same stored preset, read by the levelled character, no longer validates.
assert.equal(validateBuildV2(ctx.verified,dead.builds.presets[1]!.selected,ctx.catalog).valid,false);
 // The player spends a stat point in that loadout; the live build is left alone.
const spareRoot=graph.roots[1];
dead=planChoiceLoadoutMutationV2(dead,ctx,{action:'tree',slot:1,expectedRevision:dead.builds.revision,operation:{kind:'allocate',nodeId:spareRoot}});
assert.equal(dead.builds.selectedSlot,null);
assert.deepEqual(dead.trees[1],[spareRoot]);
 // The screen may now offer Equip, and the planner honours it.
assert.equal(treeView.projectChoiceLoadoutsV2(dead,ctx).slots[1].activationAllowed,true);
const revived=planChoiceLoadoutMutationV2(dead,ctx,{action:'activate',slot:1,expectedRevision:dead.builds.revision});
assert.equal(revived.builds.selectedSlot,1);
const completed=revived.builds.presets[1]!.selected;
assert.ok(completed.specializationId);
assert.equal(completed.activeSkills.length,3);
assert.ok(validateBuildV2(ctx.verified,completed,ctx.catalog).valid);
 // Both skills the player chose survive the completion, in their original order.
assert.deepEqual(completed.activeSkills.slice(0,2),earlySelection.activeSkills);
 // The other loadout and both trees are untouched by that completion.
assert.deepEqual(revived.builds.presets[0],dead.builds.presets[0]);
assert.deepEqual(revived.trees,dead.trees);
 // The active slot's tree is what the encounter reads.
assert.deepEqual(selectedChoiceLoadoutV2(revived,ctx,'P').effects,constellationPolicy.compileConstellationV2(cls,60,[spareRoot]));
 // An already complete preset is activated unchanged.
const untouched=planChoiceLoadoutMutationV2(dead,ctx,{action:'activate',slot:0,expectedRevision:dead.builds.revision});
assert.deepEqual(untouched.builds.presets[0],dead.builds.presets[0]);
 // A busy character still cannot switch builds, completion or not.
assert.throws(()=>planChoiceLoadoutMutationV2(dead,{...ctx,busyReason:'dungeon'},{action:'activate',slot:1,expectedRevision:dead.builds.revision}),/busy/);
const dungeonBlocked=treeView.projectChoiceLoadoutsV2(dead,{...ctx,busyReason:'dungeon'});
assert.equal(dungeonBlocked.slots[1].activationAllowed,false);
assert.equal(dungeonBlocked.busyReason,'dungeon');
assert.equal(dungeonBlocked.slots[1].tree?.busy,true);
assert.equal(treeView.projectChoiceLoadoutsV2(dead,ctx).busyReason,null);
console.log('PASS: a loadout saved without skills can be equipped, its completion persists, and other slots, trees and busy guards are unchanged.');

 // Defaults use only the trusted catalogue; all nine classes start with two
 // skills, gain a third at level 10, and retain the established unlock rules.
for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 for(const level of [1,9,10,20,60]){
  const seedCtx:ChoiceLoadoutContextV2={...liveCtx,verified:{...liveCtx.verified,classId,level}};
  const seed=defaultChoiceLoadoutsV2(seedCtx);
  assert.equal(seed.builds.revision,0);
  assert.equal(seed.builds.selectedSlot,0);
  assert.deepEqual(seed.trees,[[],null]);
  const preset=seed.builds.presets[0]!;
  assert.equal(preset.selected.activeSkills.length,level<10?2:3);
  assert.equal(preset.selected.specializationId===null,level<10);
  assert.ok(validateBuildV2(seedCtx.verified,preset.selected,seedCtx.catalog).valid);
  assert.deepEqual(defaultChoiceLoadoutsV2({...seedCtx,busyReason:'combat'}),seed);
  assert.throws(()=>planChoiceLoadoutMutationV2(seed,{...seedCtx,busyReason:'combat'},{action:'activate',slot:0,expectedRevision:0}),/busy/);
  if(level>1){
   const combatTree=planChoiceLoadoutMutationV2(seed,{...seedCtx,busyReason:'combat'},{action:'tree',slot:0,expectedRevision:0,operation:{kind:'allocate',nodeId:rootsOf(classId)[0]}});
   assert.equal(combatTree.builds.revision,1);
  }
  assert.equal(treeView.projectChoiceLoadoutsV2(seed,{...seedCtx,busyReason:'combat'}).slots[0].tree?.busy,false);
  assert.equal(treeView.projectChoiceLoadoutsV2(seed,{...seedCtx,busyReason:'combat'}).busyReason,'combat');
 }
}
const seed=defaultChoiceLoadoutsV2(liveCtx);
const firstAllocation=planChoiceLoadoutMutationV2(seed,liveCtx,{action:'tree',slot:0,expectedRevision:0,operation:{kind:'allocate',nodeId:graph.roots[0]}});
assert.equal(firstAllocation.builds.revision,1);
assert.deepEqual(firstAllocation.builds.presets,seed.builds.presets);
assert.equal(firstAllocation.builds.selectedSlot,0);
assert.throws(()=>defaultChoiceLoadoutsV2(ctx),/default_slot_policy/);
console.log('PASS: all-class default builds, early unlocks, virtual busy reads, first allocation and unchanged write guards.');

 // The actual constellation uses class-skill XP, not character XP.
 // A high character level cannot spend points its class skills have not earned.

const rootId=constellation.statTreeV2(cls).nodes.find(n=>n.root)!.id;
const noTreePoints:ChoiceLoadoutContextV2={...liveCtx,policyVersion:constellationPolicy.CONSTELLATION_POLICY_VERSION_V2,treeLevel:1};
const noPointsSeed=defaultChoiceLoadoutsV2(noTreePoints);
assert.equal(treeView.projectChoiceLoadoutsV2(noPointsSeed,noTreePoints).slots[0].tree?.pointsTotal,0);
const firstRoot={action:'tree',slot:0,expectedRevision:0,operation:{kind:'allocate',nodeId:rootId}} as const;
assert.throws(()=>planChoiceLoadoutMutationV2(noPointsSeed,noTreePoints,firstRoot),/tree_invalid/);
const hasTreePoints:ChoiceLoadoutContextV2={...noTreePoints,verified:{...noTreePoints.verified,level:1},treeLevel:10};
const lowCharacter=defaultChoiceLoadoutsV2(hasTreePoints);
const rootAllocated=planChoiceLoadoutMutationV2(lowCharacter,hasTreePoints,firstRoot);
const projected=treeView.projectChoiceLoadoutsV2(rootAllocated,hasTreePoints);
assert.equal(projected.level,1);
assert.equal(projected.slots[0].tree?.level,10);
assert.equal(projected.slots[0].tree?.pointsTotal,9);
assert.equal(projected.skillOptions.activeSlots,2);
assert.equal(projected.slots[0].skills?.activeSkills.length,2);
const confirmed=selectedChoiceLoadoutV2(rootAllocated,hasTreePoints,'P');
// The encounter source keeps both facts apart: the character is level 1 (what
// the engine matches against the actor) and its tree is funded at level 10.
assert.equal(confirmed.source.level,1);assert.equal(confirmed.source.treeLevel,10);
assert.deepEqual(confirmed.effects,constellationPolicy.compileConstellationV2(cls,10,[rootId]));
const refunded=planChoiceLoadoutMutationV2(rootAllocated,hasTreePoints,{action:'tree',slot:0,expectedRevision:1,operation:{kind:'refund',nodeId:rootId}});
assert.deepEqual(refunded.trees,[[],null]);
assert.deepEqual(selectedChoiceLoadoutV2(refunded,hasTreePoints,'P').effects,constellationPolicy.compileConstellationV2(cls,10,[]));
console.log('PASS: constellation point budget, saved effect readback and refunds use class-skill level; skill unlocks still use character level.');

 // Crossing level 10 must not invalidate an already saved level-9 build.
const atNine={...liveCtx,verified:{...liveCtx.verified,level:9}};
const atTen={...liveCtx,verified:{...liveCtx.verified,level:10}};
const earlySeed=defaultChoiceLoadoutsV2(atNine);
const earlySaved=planChoiceLoadoutMutationV2(earlySeed,atNine,{action:'skills',slot:0,expectedRevision:0,selected:skillOnly(earlySeed.builds.presets[0]!.selected)});
const levelled=completePersistedChoiceSkillsV2(earlySaved,atTen);
assert.equal(levelled.builds.revision,1);
assert.deepEqual(levelled.trees,earlySaved.trees);
assert.equal(levelled.builds.presets[0]!.selected.activeSkills.length,3);
assert.deepEqual(levelled.builds.presets[0]!.selected.activeSkills.slice(0,2),earlySaved.builds.presets[0]!.selected.activeSkills);
assert.ok(validateBuildV2(atTen.verified,levelled.builds.presets[0]!.selected,atTen.catalog).valid);
assert.equal(earlySaved.builds.presets[0]!.selected.specializationId,null);
assert.equal(treeView.projectChoiceLoadoutsV2(levelled,atTen).skillOptions.requireFullActiveSlots,true);
const levelledSkills=skillOnly(levelled.builds.presets[0]!.selected);
assert.throws(()=>planChoiceLoadoutMutationV2(levelled,atTen,{action:'skills',slot:0,expectedRevision:1,selected:{...levelledSkills,activeSkills:levelledSkills.activeSkills.slice(0,2)}}),/skills_validation/);
const savedThree=planChoiceLoadoutMutationV2(levelled,atTen,{action:'skills',slot:0,expectedRevision:1,selected:levelledSkills});
assert.equal(savedThree.builds.revision,2);
assert.deepEqual(savedThree.builds.presets[0]!.selected.activeSkills,levelledSkills.activeSkills);
const custom={...hybrid,activeSkills:hybrid.activeSkills.map((s,i)=>i===0?{...s,variantId:SKILL_IDENTITIES_V2.find(x=>x.id===s.skillId)!.variants[1].id}:s)};
const customBuild=planChoiceLoadoutMutationV2(liveEmpty,liveCtx,{action:'create',slot:0,expectedRevision:0,name:'Custom',selected:custom});
assert.deepEqual(completePersistedChoiceSkillsV2(customBuild,liveCtx),customBuild);
console.log('PASS: level-10 skill unlock, preserved skill/variant IDs, full production slot validation and unchanged stored revisions.');

 // The second build slot: a row written under the opening single-slot
 // entitlement leaves preset 1 null, so the second tab had no tree to edit.
const {inheritedCombatGear:_inherited,...withoutInheritance}=hasTreePoints;
const twoSlots:ChoiceLoadoutContextV2={...withoutInheritance,allowedSlots:[0,1]};
assert.equal(rootAllocated.builds.presets[1],null);
assert.equal(rootAllocated.trees[1],null);
const seeded=completePersistedChoiceSlotsV2(rootAllocated,twoSlots);
assert.ok(seeded.builds.presets[1],'second slot is seeded once entitled');
assert.deepEqual(seeded.trees[1],[]);
// The saved build and the active slot are untouched: seeding never equips.
assert.deepEqual(seeded.builds.presets[0],rootAllocated.builds.presets[0]);
assert.deepEqual(seeded.trees[0],rootAllocated.trees[0]);
assert.equal(seeded.builds.selectedSlot,rootAllocated.builds.selectedSlot);
assert.equal(seeded.builds.revision,rootAllocated.builds.revision);
// Both tabs now project their own editable tree, and they are independent.
const bothTabs=treeView.projectChoiceLoadoutsV2(seeded,twoSlots);
assert.ok(bothTabs.slots[0].tree&&bothTabs.slots[1].tree,'both slots project a tree');
assert.equal(bothTabs.slots[1].allowed,true);
assert.equal(bothTabs.slots[1].tree?.loadoutSlot,1);
assert.deepEqual(bothTabs.slots[0].tree?.nodes.filter(n=>n.allocated).map(n=>n.id),[rootId]);
assert.deepEqual(bothTabs.slots[1].tree?.nodes.filter(n=>n.allocated),[]);
const editedSecond=planChoiceLoadoutMutationV2(seeded,twoSlots,{action:'tree',slot:1,expectedRevision:seeded.builds.revision,operation:{kind:'allocate',nodeId:rootId}});
assert.deepEqual(editedSecond.trees[1],[rootId]);
assert.deepEqual(editedSecond.trees[0],seeded.trees[0],'editing slot 1 leaves slot 0 alone');
assert.equal(editedSecond.builds.selectedSlot,rootAllocated.builds.selectedSlot,'editing slot 1 does not equip it');
// Refunding slot 1 back to empty leaves slot 0's saved tree intact.
const refundedSecond=planChoiceLoadoutMutationV2(editedSecond,twoSlots,{action:'tree',slot:1,expectedRevision:editedSecond.builds.revision,operation:{kind:'refund',nodeId:rootId}});
assert.deepEqual(refundedSecond.trees,[[rootId],[]]);
// Normalization is idempotent and never disturbs a slot that already exists.
assert.equal(completePersistedChoiceSlotsV2(seeded,twoSlots),seeded);
assert.equal(completePersistedChoiceSlotsV2(editedSecond,twoSlots),editedSecond);
// Still a single slot while the account is only entitled to one.
assert.equal(completePersistedChoiceSlotsV2(rootAllocated,hasTreePoints),rootAllocated);
console.log('PASS: the second build slot is seeded once entitled, stays independent and never equips itself.');


// A previously saved sub-10 support default is read through the trusted
// catalogue transition, never accepted as a fresh client selection. The
// original row and revision stay intact until the next real CAS edit.
for(const [classId,former,offense,retained] of [
 ['DAWNKEEPER','dawn_mend','sun_smite','sunthread'],
 ['STONECALLER','resonant_armor','thunder_totem','river_stone'],
] as const){
 const low={...liveCtx,verified:{...liveCtx.verified,classId,level:4}};
 const initial=defaultChoiceLoadoutsV2(low);
 const active=(name:string)=>{const s=low.catalog.skillsById['v2:skill:'+classId.toLowerCase()+':'+name];return {skillId:s.id,variantId:s.defaultVariantId};};
 const saved=planChoiceLoadoutMutationV2(initial,low,{action:'skills',slot:0,expectedRevision:0,selected:skillOnly(initial.builds.presets[0]!.selected)});
 const old=structuredClone(saved);
 const previous=[active(former),active(retained)];
 const raw={...old,builds:{...old.builds,presets:[{...old.builds.presets[0]!,selected:{...old.builds.presets[0]!.selected,activeSkills:previous}},old.builds.presets[1]] as typeof old.builds.presets}};
 const normalized=completePersistedChoiceSkillsV2(raw,low);
 assert.equal(normalized.builds.revision,1);
 assert.deepEqual(normalized.builds.presets[0]!.selected.activeSkills,[active(offense),active(retained)]);
 assert.deepEqual(raw.builds.presets[0]!.selected.activeSkills,previous);
 assert.equal(completePersistedChoiceSkillsV2(normalized,low),normalized);
 assert.deepEqual(treeView.projectChoiceLoadoutsV2(normalized,low).slots[0].skills?.activeSkills,[active(offense),active(retained)]);
 assert.throws(()=>planChoiceLoadoutMutationV2(normalized,low,{action:'skills',slot:0,expectedRevision:1,selected:skillOnly(raw.builds.presets[0]!.selected)}),/skills_validation/);
 const request={action:'skills' as const,slot:0 as const,expectedRevision:1,selected:skillOnly(normalized.builds.presets[0]!.selected)};
 assert.throws(()=>planChoiceLoadoutMutationV2(normalized,low,{...request,expectedRevision:0}),/stale_revision/);
 const edited=planChoiceLoadoutMutationV2(normalized,low,request);
 assert.equal(edited.builds.revision,2);
 assert.deepEqual(edited.builds.presets[0]!.selected.activeSkills,[active(offense),active(retained)]);
 const ten={...low,verified:{...low.verified,level:10}};
 const later=completePersistedChoiceSkillsV2(raw,ten);
 assert.deepEqual(later.builds.presets[0]!.selected.activeSkills,[...previous,active(offense)]);
}
console.log('PASS: support starter normalization, immutable previous receipt, idempotent readback, strict write validation and revision CAS.');
