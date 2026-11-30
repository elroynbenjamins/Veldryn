/** Private UI projection from one locked combined state. No account IDs or
 * raw ownership catalog. Locked presets remain saved, not editable. */
import {assertChoiceLoadoutStateV2,type ChoiceLoadoutStateV2,type ChoiceLoadoutContextV2} from './choice-loadout-review';
import {makeView} from './choice-allocation-service';
import {projectChoiceTreeV2} from './choice-tree-view';
import {validateBuildV2} from './build-contract';
export function projectChoiceLoadoutsV2(state:ChoiceLoadoutStateV2,ctx:ChoiceLoadoutContextV2){
 assertChoiceLoadoutStateV2(state,ctx);
 const {builds,classId,policyVersion}=state;
 return {characterId:builds.characterId,classId,version:policyVersion,revision:builds.revision,level:ctx.verified.level,busy:!!ctx.busyReason,activeSlot:builds.selectedSlot,
  slots:([0,1] as const).map(slot=>{
   const preset=builds.presets[slot],ids=state.trees[slot],allowed=ctx.allowedSlots.includes(slot);
   if(!preset||!ids)return {slot,allowed,name:null,skillCount:0,activationAllowed:false,tree:null};
   const tree=allowed?{...projectChoiceTreeV2(makeView({accountId:state.accountId,characterId:builds.characterId,classId,combatLevel:ctx.verified.level,busy:!!ctx.busyReason},{accountId:state.accountId,characterId:builds.characterId,classId,policyVersion,revision:builds.revision,selectedNodeIds:ids})),loadoutSlot:slot}:null;
   return {slot,allowed,name:preset.name,skillCount:preset.selected.activeSkills.length,activationAllowed:allowed&&!ctx.busyReason&&validateBuildV2(ctx.verified,preset.selected,ctx.catalog).valid,tree};
  })};
}
