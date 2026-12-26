/** Private combined build/choice transition candidate. No route, migration or
 * storage binding. A future adapter must commit this entire state atomically,
 * recheck ownership, inventory, entitlement and busy state under the same lock,
 * and persist an idempotency receipt. Do not mix with character-scoped v1 rows. */
import {emptyCharacterBuildStateV2,planBuildMutationV2,type BuildPresetV2,type BuildSlotV2,type BuildMutationV2,type CharacterBuildStateV2,type AuthorizedBuildContextV2} from './build-mutations';
import {BUILD_RULES_V2,completeUnlockedSkillSlotsV2,validateBuildV2,type ClassIdV2,type BuildSelectionV2} from './build-contract';
import {CHOICE_POLICY_VERSION,type ChoicePlayerSource} from './choice-progression-engine-authority';
import {compileConstellationV2,compileConstellationEffectFamiliesV2} from './stat-tree-constellation-authority';
import {parseLoadoutGearV2,checkLoadoutGearHandsV2,type LoadoutGearV2,type GearDisplayV2} from './choice-loadout-gear-review';
import {parseLoadoutSkillsV2,type LoadoutSkillsV2} from './choice-loadout-skills-review';
import {parseLoadoutExtrasV2,checkLoadoutExtrasV2,type LoadoutExtrasV2,type LoadoutExtrasCatalogV2} from './choice-loadout-extras-review';
import type {ChoiceOperationV2} from './choice-allocation-service';
export interface ChoiceLoadoutStateV2 {
 readonly schema:'choice-loadout-review-v1';
 readonly accountId:string;
 readonly classId:ClassIdV2;
 readonly policyVersion:string;
 readonly builds:CharacterBuildStateV2;
 readonly trees:readonly [readonly string[]|null,readonly string[]|null];
 /** Absent in older review rows: unresolved, not a command to unequip. */
 readonly extras?:readonly [LoadoutExtrasV2|null,LoadoutExtrasV2|null];
}
export type ChoiceLoadoutContextV2=AuthorizedBuildContextV2&{
 readonly authenticatedAccountId:string;
 /** Server-selected policy. Only the live constellation is accepted; any
  * other value fails the schema check rather than selecting another tree. */
 readonly policyVersion?:string;
 /** Combined class-combat skill level funds constellation points. Character
  * level still controls equipment, specialization and active skill unlocks. */
 readonly treeLevel?:number;
 /** Locked canonical evidence of an ordinary hunt, with no external reservation.
  * Skills may be stored for a future hunt; the current combat snapshot is untouched. */
 readonly deferredSkillEdit?:true;
 /** Server-owned entitlement list, never supplied by client. */
 readonly allowedSlots:readonly BuildSlotV2[];
 readonly extrasCatalog?:LoadoutExtrasCatalogV2;
 readonly gearDisplayById?:Readonly<Record<string,GearDisplayV2>>;
 /** Presence means the single-slot production policy inherits equipped copies.
  * Null is an unresolved legacy copy: saving remains available, freeze fails. */
 readonly inheritedCombatGear?:LoadoutGearV2|null;
};
export type ChoiceLoadoutMutationV2=BuildMutationV2|{readonly action:'tree_route';readonly slot:BuildSlotV2;readonly expectedRevision:number;readonly nodeIds:readonly string[]}|{readonly action:'create';readonly slot:BuildSlotV2;readonly expectedRevision:number;readonly name:string;readonly selected:BuildSelectionV2}|{readonly action:'gear';readonly slot:BuildSlotV2;readonly expectedRevision:number;readonly selected:LoadoutGearV2}|{readonly action:'skills';readonly slot:BuildSlotV2;readonly expectedRevision:number;readonly selected:LoadoutSkillsV2}|{readonly action:'extras';readonly slot:BuildSlotV2;readonly expectedRevision:number;readonly selected:LoadoutExtrasV2}|{readonly action:'tree';readonly slot:BuildSlotV2;readonly expectedRevision:number;readonly operation:ChoiceOperationV2};
const fail=(code:string):never=>{throw Error('choice_loadout_'+code);};
// One tree. A stored policy other than the live constellation is not a second
// graph to fall back on; it is refused, so no lattice id can ever be compiled.
const onePolicy=(policy:string)=>{if(policy!==CHOICE_POLICY_VERSION)fail('schema');};
const compileFamilies=(policy:string,classId:ClassIdV2,level:number,ids:readonly string[]):readonly string[]=>{onePolicy(policy);return compileConstellationEffectFamiliesV2(classId,level,ids);};
const compileSelected=(policy:string,classId:ClassIdV2,level:number,ids:readonly string[])=>{onePolicy(policy);return compileConstellationV2(classId,level,ids);};
/** The selection a slot would be activated with: its saved choices, plus the
 * unlocked specialization and active skills it never filled in.
 *
 * A build saved with no skills can never satisfy validateBuildV2, so it could
 * never be activated, so its stat tree and skills never reached the character
 * sheet and no screen could say why. Slot 0 escaped that only because
 * defaultChoiceLoadoutsV2 seeds it through the same completion. Completing on
 * activation gives every slot the same floor; an explicit choice the player
 * already made is preserved except the explicit below-unlock starter default
 * transition. Otherwise completeUnlockedSkillSlotsV2 only fills vacant
 * unlocked slots, and only for the ordinary progression case:
 * progressionOnly leaves a deliberately partial build exactly as saved. */
export function completeChoicePresetForActivationV2(preset:BuildPresetV2,ctx:ChoiceLoadoutContextV2):BuildPresetV2{
 const selected=completeUnlockedSkillSlotsV2(preset.selected,ctx.verified,ctx.catalog,true);
 return selected===preset.selected?preset:{...preset,selected};
}
/** Whether a slot can become the active build, judged on the selection it
 * would actually be activated with. The view and the planner must agree, or a
 * button is offered that the server then refuses. */
export function choiceSlotActivatableV2(preset:BuildPresetV2|null,ctx:ChoiceLoadoutContextV2):boolean{
 if(!preset||ctx.busyReason)return false;
 return validateBuildV2(ctx.verified,completeChoicePresetForActivationV2(preset,ctx).selected,ctx.catalog).valid;
}
export function choiceTreeLevelV2(ctx:ChoiceLoadoutContextV2){
 return ctx.treeLevel??ctx.verified.level;
}
export function assertChoiceLoadoutStateV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2){
 if(!ctx.authenticatedAccountId||!ctx.authenticatedCharacterId||state.accountId!==ctx.authenticatedAccountId||state.builds.characterId!==ctx.authenticatedCharacterId||state.classId!==ctx.verified.classId)fail('ownership');
 if(state.schema!=='choice-loadout-review-v1'||state.policyVersion!==(ctx.policyVersion??CHOICE_POLICY_VERSION)||state.trees.length!==2||state.builds.presets.length!==2||state.builds.schemaVersion!==1||!(state.builds.selectedSlot===null||state.builds.selectedSlot===0||state.builds.selectedSlot===1))fail('schema');
 if(!Number.isSafeInteger(state.builds.revision)||state.builds.revision<0||state.builds.revision>=Number.MAX_SAFE_INTEGER)fail('revision');
 if(!Array.isArray(ctx.allowedSlots)||ctx.allowedSlots.some(s=>s!==0&&s!==1))fail('entitlement');
 if(state.extras!==undefined&&(!Array.isArray(state.extras)||state.extras.length!==2))fail('extras_schema');
 for(const slot of [0,1] as const){
  const tree=state.trees[slot],preset=state.builds.presets[slot];
  if((tree===null)!==(preset===null))fail('tree_preset_mismatch');
  if(tree!==null)compileSelected(state.policyVersion,state.classId,choiceTreeLevelV2(ctx),tree);
  const extra=state.extras?.[slot];if(extra!=null&&(!preset||!parseLoadoutExtrasV2(extra)))fail('extras_schema');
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
 const state:ChoiceLoadoutStateV2={schema:'choice-loadout-review-v1',accountId:ctx.authenticatedAccountId,classId:ctx.verified.classId,policyVersion:ctx.policyVersion??CHOICE_POLICY_VERSION,builds:structuredClone(builds),trees:frozenTrees(trees)};
 assertChoiceLoadoutStateV2(state,ctx);return Object.freeze(state);
}
/** Default first build from trusted class/level/catalogue. Revision zero is
 * virtual: opening the editor never writes or changes an encounter. The first
 * confirmed edit persists revision one using the existing transaction. */
export function defaultChoiceLoadoutsV2(ctx:ChoiceLoadoutContextV2):ChoiceLoadoutStateV2{
 if(ctx.allowedSlots.length!==1||ctx.allowedSlots[0]!==0||ctx.inheritedCombatGear===undefined)fail('default_slot_policy');
 const selected=completeUnlockedSkillSlotsV2<BuildSelectionV2>({specializationId:null,equipment:{},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null},ctx.verified,ctx.catalog);
 const validation=validateBuildV2(ctx.verified,selected,ctx.catalog);
 if(selected.activeSkills.length!==validation.activeSkillSlots||!validation.valid)fail('default_selection_invalid');
 const builds:CharacterBuildStateV2={...emptyCharacterBuildStateV2(ctx.authenticatedCharacterId),selectedSlot:0,presets:[{name:'Combat',selected,savedAtRevision:0},null]};
 // The virtual seed has no write or combat effects, even when viewing a busy
 // character. Real mutations still run all normal busy/ownership checks.
 return initializeChoiceLoadoutsV2({...ctx,busyReason:undefined},builds);
}
/** Normalize only the production single-slot persisted selection, preserving
 * gear, tree, revision, talents and earned variants. The former starter
 * default can be replaced only below its new unlock level. Read-only until
 * a real revision-checked edit; no active encounter snapshot is rewritten. */
export function completePersistedChoiceSkillsV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2):ChoiceLoadoutStateV2{
 if(ctx.inheritedCombatGear===undefined||ctx.allowedSlots.length!==1||ctx.allowedSlots[0]!==0)return state;
 const preset=state.builds.presets[0];
 if(!preset)return state;
 const selected=completeUnlockedSkillSlotsV2(preset.selected,ctx.verified,ctx.catalog,true);
 if(selected===preset.selected)return state;
 return {...state,builds:{...state.builds,presets:[{...preset,selected},state.builds.presets[1]]}};
}
/** Give a character its second build once the account is entitled to it.
 *
 * The opening build is created under a single-slot entitlement, so the row it
 * writes leaves preset 1 null. From the next request the character is entitled
 * to both slots, but a null preset projects no tree, so the second tab had
 * nothing to edit and no screen offered a way to create it: switching tabs
 * looked like it did nothing, and both tabs showed the same tree because the
 * editor fell back to its local draft board.
 *
 * Seed the vacant slot from the same trusted class/level/catalogue default the
 * opening build uses. This is read-only normalization: the seeded preset is
 * persisted by the first real edit to that slot, exactly as the opening build
 * persists revision one. A default that cannot be validated leaves the state
 * alone rather than failing the read, so a character whose level or catalogue
 * cannot fund a build keeps the one slot it already had.
 *
 * Deliberately not an activation: the saved build stays the active one, and
 * the client equips the second slot through the existing activate action. */
export function completePersistedChoiceSlotsV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2):ChoiceLoadoutStateV2{
 if(!ctx.allowedSlots.includes(1)||state.builds.presets[1]!==null||state.trees[1]!==null)return state;
 const base=state.builds.presets[0];
 if(!base)return state;
 const selected=completeUnlockedSkillSlotsV2<BuildSelectionV2>({specializationId:null,equipment:{},activeSkills:[],talentRanks:{},signaturePassiveIds:[],capstoneId:null},ctx.verified,ctx.catalog);
 const validation=validateBuildV2(ctx.verified,selected,ctx.catalog);
 if(selected.activeSkills.length!==validation.activeSkillSlots||!validation.valid)return state;
 const next:ChoiceLoadoutStateV2={...state,
  builds:{...state.builds,presets:[base,{name:'Loadout 2',selected,savedAtRevision:state.builds.revision}]},
  trees:frozenTrees([state.trees[0],[]])};
 assertChoiceLoadoutStateV2(next,ctx);
 return Object.freeze(next);
}
export function planChoiceLoadoutMutationV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2,request:ChoiceLoadoutMutationV2):ChoiceLoadoutStateV2{
 assertChoiceLoadoutStateV2(state,ctx);
 const statTreeEdit=request.action==='tree'||request.action==='tree_route';
 // Stat allocation may be saved during a solo hunt. The current encounter
 // keeps its frozen start snapshot; the new build applies to the next one.
 const deferredSkills=ctx.busyReason==='combat'&&ctx.deferredSkillEdit===true&&request.action==='skills';
 if(ctx.busyReason&&!(ctx.busyReason==='combat'&&statTreeEdit)&&!deferredSkills)fail('busy');
 if(request.expectedRevision!==state.builds.revision)fail('stale_revision');
 if((request.slot!==0&&request.slot!==1)||!ctx.allowedSlots.includes(request.slot))fail('slot_locked');
 const slot=request.slot,trees:[readonly string[]|null,readonly string[]|null]=[...state.trees];
 // The production single-slot build inherits the already equipped gear. Saving
 // its tree or skills is also selecting that build; commit both in one revision.
 // Do not change multi-slot preset semantics or legacy review/staging contexts.
 const productionSlot=ctx.inheritedCombatGear!==undefined&&ctx.allowedSlots.length===1&&ctx.allowedSlots[0]===0&&slot===0;
 const fullSkills=(selected:LoadoutSkillsV2)=>!productionSlot||selected.activeSkills.length===(ctx.verified.level>=BUILD_RULES_V2.specializationLevel?BUILD_RULES_V2.activeSlots:BUILD_RULES_V2.earlyActiveSlots);
 const activateSavedChoice=(builds:CharacterBuildStateV2):CharacterBuildStateV2=>
  productionSlot
   ?{...builds,selectedSlot:0}:builds;
 if(request.action==='create'){
  // Public creation must never overwrite an occupied slot or its passive tree.
  if(state.builds.presets[slot]!==null||trees[slot]!==null)fail('slot_occupied');
  const selected=request.selected;
  if(!fullSkills(selected))fail('create_validation');
  if(!checkLoadoutGearHandsV2(selected.equipment,ctx))fail('gear_hands');
  const planned=planBuildMutationV2(state.builds,ctx,{...request,action:'save'});
  if(!planned.ok)return fail('create_validation');
  trees[slot]=[];
  return Object.freeze({...state,builds:activateSavedChoice(planned.next),trees:frozenTrees(trees)});
 }
 if(request.action==='gear'){
  const preset=state.builds.presets[slot];if(!preset)return fail('empty_slot');
  const selected=parseLoadoutGearV2(request.selected);if(!selected)return fail('gear_invalid');
  if(!checkLoadoutGearHandsV2(selected,ctx))return fail('gear_hands');
  const planned=planBuildMutationV2(state.builds,ctx,{action:'save',slot,expectedRevision:request.expectedRevision,name:preset.name,selected:{...preset.selected,equipment:selected}});
  if(!planned.ok)return fail('gear_validation');
  return Object.freeze({...state,builds:planned.next});
 }
 if(request.action==='skills'){
  const preset=state.builds.presets[slot];if(!preset)return fail('empty_slot');
  const selected=parseLoadoutSkillsV2(request.selected);if(!selected)return fail('skills_invalid');
  if(!fullSkills(selected))return fail('skills_validation');
  // Only this skill-only mutation may bypass the generic busy planner, after
  // the server's ordinary-hunt proof. No switching, equipment, or encounter edits.
  const planned=planBuildMutationV2(state.builds,deferredSkills?{...ctx,busyReason:undefined}:ctx,{action:'save',slot,expectedRevision:request.expectedRevision,name:preset.name,selected:{...selected,equipment:{...preset.selected.equipment}}});
  if(!planned.ok)return fail('skills_validation');
  return Object.freeze({...state,builds:deferredSkills?planned.next:activateSavedChoice(planned.next)});
 }
 if(request.action==='extras'){
  if(!state.builds.presets[slot])fail('empty_slot');
  const selected=parseLoadoutExtrasV2(request.selected);if(!selected)return fail('extras_invalid');
  const problem=checkLoadoutExtrasV2(selected,ctx.extrasCatalog,state.builds.selectedSlot===slot);if(problem)fail(problem);
  const extras:[LoadoutExtrasV2|null,LoadoutExtrasV2|null]=[state.extras?.[0]??null,state.extras?.[1]??null];extras[slot]=selected;
  return Object.freeze({...state,builds:{...state.builds,revision:state.builds.revision+1},extras});
 }
 if(request.action==='activate'&&state.builds.presets[slot]&&!checkLoadoutGearHandsV2(state.builds.presets[slot]!.selected.equipment,ctx))fail('gear_hands');
 // Activating a slot whose skills were never chosen fills its unlocked
 // specialization and active skills first, and persists them, so the build
 // that goes live is the build that was validated. Gear, tree, talents and
 // every skill the player did choose are untouched.
 if(request.action==='activate'&&state.builds.presets[slot]){
  const completed=completeChoicePresetForActivationV2(state.builds.presets[slot]!,ctx);
  if(completed!==state.builds.presets[slot]){
   const presets:[BuildPresetV2|null,BuildPresetV2|null]=[state.builds.presets[0],state.builds.presets[1]];
   presets[slot]=completed;
   state={...state,builds:{...state.builds,presets}};
  }
 }
 if(request.action==='activate'&&ctx.extrasCatalog){
  const selected=state.extras?.[slot];if(!selected)return fail('extras_unresolved');
  const problem=checkLoadoutExtrasV2(selected,ctx.extrasCatalog,true);if(problem)fail(problem);
 }
 if(request.action==='activate'&&state.extras?.[slot]&&!ctx.extrasCatalog)fail('extras_context_unavailable');
 if(request.action==='tree_route'){
  const existing=trees[slot];if(existing===null)return fail('empty_slot');
  if(!Array.isArray(request.nodeIds)||!request.nodeIds.length||request.nodeIds.length>59||new Set(request.nodeIds).size!==request.nodeIds.length||request.nodeIds.some(id=>existing.includes(id)))return fail('tree_invalid');
  // One receipt and one revision for an entire connected route. Every added
  // node must be reachable in the final selection; no partial point spend.
  const selected=[...existing,...request.nodeIds];
  try{compileSelected(state.policyVersion,state.classId,choiceTreeLevelV2(ctx),selected);}catch(e){if(e instanceof Error&&['combat_v2_choice_budget_or_class','combat_v2_choice_node_identity','combat_v2_choice_disconnected_nodes'].includes(e.message))return fail('tree_invalid');throw e;}
  trees[slot]=selected;
  return Object.freeze({...state,builds:activateSavedChoice({...state.builds,revision:state.builds.revision+1}),trees:frozenTrees(trees)});
 }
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
  try{compileSelected(state.policyVersion,state.classId,choiceTreeLevelV2(ctx),selected);}catch(e){
   // Only proposed invalid player choices are definitive. Corrupt stored trees
   // or unknown engine failures must remain recoverable, not clear receipts.
   if(e instanceof Error&&['combat_v2_choice_budget_or_class','combat_v2_choice_node_identity','combat_v2_choice_disconnected_nodes'].includes(e.message))return fail('tree_invalid');
   throw e;
  }
  trees[slot]=selected;
  return Object.freeze({...state,builds:activateSavedChoice({...state.builds,revision:state.builds.revision+1}),trees:frozenTrees(trees)});
 }
 const planned=planBuildMutationV2(state.builds,ctx,request);
 if(!planned.ok)fail(planned.issues.map(i=>i.code).join(','));
 if(request.action==='save'&&trees[slot]===null)trees[slot]=[];
 if(request.action==='delete')trees[slot]=null;
 const extras=state.extras?[...state.extras] as [LoadoutExtrasV2|null,LoadoutExtrasV2|null]:undefined;
 if(extras&&request.action==='delete')extras[slot]=null;
 return Object.freeze({...state,builds:planned.next,trees:frozenTrees(trees),...(extras?{extras}:{})});
}
/** An encounter must bind both the chosen preset and its exact tree from one
 * locked read. Never sum trees or accept a client-selected combat slot. */
export function selectedChoiceLoadoutV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2,actorId:string){
 assertChoiceLoadoutStateV2(state,ctx);
 const inherit=ctx.inheritedCombatGear!==undefined;
 if(inherit&&(ctx.allowedSlots.length!==1||ctx.allowedSlots[0]!==0||state.builds.selectedSlot===1||ctx.inheritedCombatGear===null))return fail('inherited_equipment_unresolved');
 const slot=inherit?0:state.builds.selectedSlot;
 if(slot===null||!ctx.allowedSlots.includes(slot))return fail('active_slot_required');
 const preset=state.builds.presets[slot],tree=state.trees[slot];
 if(!preset||!tree)return fail('active_slot_required');
 const selected=inherit?{...preset.selected,equipment:{...ctx.inheritedCombatGear!}}:preset.selected;
 if(!checkLoadoutGearHandsV2(selected.equipment,ctx))fail('gear_hands');
 if(!validateBuildV2(ctx.verified,selected,ctx.catalog).valid)fail('active_build_invalid');
 const extras=state.extras?.[slot]??null;
 if(ctx.extrasCatalog&&!extras)fail('extras_unresolved');
 if(extras){const problem=checkLoadoutExtrasV2(extras,ctx.extrasCatalog,true);if(problem)fail(problem);}
 if(!actorId)fail('actor');
 const source:ChoicePlayerSource=Object.freeze({actorId,accountId:state.accountId,characterId:state.builds.characterId,classId:state.classId,level:ctx.verified.level,treeLevel:choiceTreeLevelV2(ctx),revision:state.builds.revision+1,policyVersion:state.policyVersion,selectedNodeIds:Object.freeze([...tree])});
 return {slot,revision:state.builds.revision,selected:structuredClone(selected),extras:structuredClone(extras),source,effects:compileSelected(state.policyVersion,state.classId,choiceTreeLevelV2(ctx),tree),effectFamilies:compileFamilies(state.policyVersion,state.classId,choiceTreeLevelV2(ctx),tree),releaseActivation:false as const};
}
