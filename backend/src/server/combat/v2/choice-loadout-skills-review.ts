/** Private ID-only skill editor. Existing gear is never accepted from this
 * command. The combined transaction revalidates the entire saved build. */
import {BUILD_RULES_V2,talentPointsAtLevelV2,type BuildSelectionV2} from './build-contract';
import {CLASS_NAMES_V2,SKILL_CONCEPT_IDENTITY_V2,SKILL_IDENTITIES_V2,SKILLS_V2,specializationIdV2,passiveIdV2} from './skill-catalog';
import type {ChoiceLoadoutContextV2} from './choice-loadout-review';
import type {LoadoutSkillsV2} from '../skill-selection-contract';
export {parseLoadoutSkillsV2,type LoadoutSkillsV2} from '../skill-selection-contract';
export function projectLoadoutSkillsV2(selected:BuildSelectionV2):LoadoutSkillsV2{
 return {specializationId:selected.specializationId,capstoneId:selected.capstoneId,activeSkills:selected.activeSkills.map(x=>({...x})),talentRanks:{...selected.talentRanks},signaturePassiveIds:[...selected.signaturePassiveIds]};
}
export function projectLoadoutSkillOptionsV2(ctx:ChoiceLoadoutContextV2){
 const {classId,level}=ctx.verified,c=SKILL_CONCEPT_IDENTITY_V2[CLASS_NAMES_V2[classId] as keyof typeof SKILL_CONCEPT_IDENTITY_V2];
 return {activeSlots:level>=10?BUILD_RULES_V2.activeSlots:BUILD_RULES_V2.earlyActiveSlots,talentPoints:talentPointsAtLevelV2(level),signatureSlots:level>=BUILD_RULES_V2.signaturePassiveLevel?BUILD_RULES_V2.signaturePassiveSlots:0,
  specializations:c.s.flatMap(([label,capstoneLabel])=>{const id=specializationIdV2(classId,label),row=ctx.catalog.specializationsById[id];return row?.classId===classId?[{id,label,unlocked:level>=BUILD_RULES_V2.specializationLevel,capstoneId:row.capstoneId,capstoneLabel,capstoneUnlocked:level>=BUILD_RULES_V2.capstoneLevel}]:[];}),
  skills:SKILLS_V2.filter(s=>s.classId===classId).flatMap(row=>SKILL_IDENTITIES_V2.filter(s=>s.id===row.id)).flatMap(s=>{const r=ctx.catalog.skillsById[s.id];return r?.classId===classId?[{id:s.id,label:s.name,unlockLevel:r.unlockLevel,unlocked:level>=r.unlockLevel,baseCooldownMs:s.cooldownMs,defaultVariantId:r.defaultVariantId,variants:s.variants.filter(v=>r.variantIds.includes(v.id)).map(v=>({id:v.id,label:v.name,unlocked:level>=BUILD_RULES_V2.variantLevel||v.id===r.defaultVariantId}))}]:[];}),
  talents:c.p.flatMap((branch,b)=>branch.flatMap((label,index)=>{const id=passiveIdV2(classId,label),r=ctx.catalog.passivesById[id];return r?.classId===classId?[{id,label,branch:b,index,unlockLevel:r.unlockLevel,unlocked:level>=r.unlockLevel,maxRank:r.maxRank,prerequisite:r.prerequisite?{...r.prerequisite}:null}]:[];}))
 };
}
