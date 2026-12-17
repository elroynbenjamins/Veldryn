/** Private UI projection from one locked combined state. No account IDs or
 * raw ownership catalog. Locked presets remain saved, not editable. */
import {assertChoiceLoadoutStateV2,choiceSlotActivatableV2,choiceTreeLevelV2,type ChoiceLoadoutStateV2,type ChoiceLoadoutContextV2} from './choice-loadout-review';
import {CONSTELLATION_POLICY_VERSION_V2} from './stat-tree-constellation-authority';
import {projectConstellationViewV2} from './stat-tree-constellation-view';
import {makeView} from './choice-allocation-service';
import {projectChoiceTreeV2} from './choice-tree-view';
import {projectLoadoutGearOptionsV2,checkLoadoutGearHandsV2} from './choice-loadout-gear-review';
import {projectLoadoutSkillsV2,projectLoadoutSkillOptionsV2} from './choice-loadout-skills-review';
import {checkLoadoutExtrasV2} from './choice-loadout-extras-review';
export function projectChoiceLoadoutsV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2){
 assertChoiceLoadoutStateV2(state,ctx);
 const {builds,classId,policyVersion}=state;
 return {characterId:builds.characterId,classId,version:policyVersion,revision:builds.revision,level:ctx.verified.level,busy:!!ctx.busyReason,busyReason:ctx.busyReason??null,...(ctx.busyReason==='combat'&&ctx.deferredSkillEdit===true?{deferredSkillEdit:true as const}:{}),activeSlot:builds.selectedSlot,skillOptions:{...projectLoadoutSkillOptionsV2(ctx),...(ctx.inheritedCombatGear!==undefined?{requireFullActiveSlots:true as const}:{})},gearOptions:projectLoadoutGearOptionsV2(ctx),extrasOptions:ctx.extrasCatalog?{faith:ctx.extrasCatalog.faith.map(({id,category,label})=>({id,category,label})),pets:ctx.extrasCatalog.pets.map(({id,label})=>({id,label})),companions:ctx.extrasCatalog.companions.map(({id,label,available})=>({id,label,available}))}:null,
  slots:([0,1] as const).map(slot=>{
   const preset=builds.presets[slot],ids=state.trees[slot],allowed=ctx.allowedSlots.includes(slot);
   if(!preset||!ids)return {slot,allowed,name:null,skillCount:0,activationAllowed:false,tree:null,gear:null,skills:null,extras:null,extrasIssue:null};
   const row={accountId:state.accountId,characterId:builds.characterId,classId,policyVersion,revision:builds.revision,selectedNodeIds:ids};
   const statTreeBusy=ctx.busyReason!==undefined&&ctx.busyReason!=='combat';
   const tree=allowed?{...(policyVersion===CONSTELLATION_POLICY_VERSION_V2?projectConstellationViewV2(row,choiceTreeLevelV2(ctx),statTreeBusy):projectChoiceTreeV2(makeView({accountId:state.accountId,characterId:builds.characterId,classId,combatLevel:ctx.verified.level,busy:statTreeBusy},row))),loadoutSlot:slot,busyReason:statTreeBusy?ctx.busyReason:null}:null;
   const extras=allowed?state.extras?.[slot]??null:null;
   const extrasIssue=allowed?(extras?checkLoadoutExtrasV2(extras,ctx.extrasCatalog,true):ctx.extrasCatalog?'extras_unresolved':null):null;
   return {slot,allowed,gear:allowed?{...preset.selected.equipment}:null,skills:allowed?projectLoadoutSkillsV2(preset.selected):null,extras,extrasIssue,name:preset.name,skillCount:preset.selected.activeSkills.length,// Judged on the selection activation would actually use, so the screen
   // never offers an Equip the planner refuses, nor hides one it would allow.
   activationAllowed:allowed&&!extrasIssue&&checkLoadoutGearHandsV2(preset.selected.equipment,ctx)&&choiceSlotActivatableV2(preset,ctx),tree};
  })};
}
