/** Private ID-only skill editor. Existing gear is never accepted from this
 * command. The combined transaction revalidates the entire saved build. */
import {BUILD_RULES_V2,talentPointsAtLevelV2,type BuildSelectionV2} from './build-contract';
import {CLASS_NAMES_V2,SKILL_CONCEPT_IDENTITY_V2,SKILL_IDENTITIES_V2,specializationIdV2,passiveIdV2} from './skill-catalog';
import type {ChoiceLoadoutContextV2} from './choice-loadout-review';
export type LoadoutSkillsV2=Omit<BuildSelectionV2,'equipment'>;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseLoadoutSkillsV2(v:unknown):LoadoutSkillsV2|null{
 if(!record(v)||!exact(v,['specializationId','activeSkills','talentRanks','signaturePassiveIds','capstoneId'])||!(v.specializationId===null||id(v.specializationId))||!(v.capstoneId===null||id(v.capstoneId))||!Array.isArray(v.activeSkills)||v.activeSkills.length>3||!record(v.talentRanks)||Object.keys(v.talentRanks).length>9||!Array.isArray(v.signaturePassiveIds)||v.signaturePassiveIds.length>2)return null;
 const activeSkills:{skillId:string;variantId:string}[]=[];
 for(const a of v.activeSkills){if(!record(a)||!exact(a,['skillId','variantId'])||!id(a.skillId)||!id(a.variantId))return null;activeSkills.push({skillId:a.skillId,variantId:a.variantId});}
 const talentRanks:Record<string,number>={};
 for(const [k,n] of Object.entries(v.talentRanks)){if(!id(k)||typeof n!=='number'||!Number.isSafeInteger(n)||n<1||n>3)return null;talentRanks[k]=n;}
 if(!v.signaturePassiveIds.every(id))return null;
 return {specializationId:v.specializationId,capstoneId:v.capstoneId,activeSkills,talentRanks,signaturePassiveIds:[...v.signaturePassiveIds]};
}
export function projectLoadoutSkillsV2(selected:BuildSelectionV2):LoadoutSkillsV2{
 return {specializationId:selected.specializationId,capstoneId:selected.capstoneId,activeSkills:selected.activeSkills.map(x=>({...x})),talentRanks:{...selected.talentRanks},signaturePassiveIds:[...selected.signaturePassiveIds]};
}
export function projectLoadoutSkillOptionsV2(ctx:ChoiceLoadoutContextV2){
 const {classId,level}=ctx.verified,c=SKILL_CONCEPT_IDENTITY_V2[CLASS_NAMES_V2[classId] as keyof typeof SKILL_CONCEPT_IDENTITY_V2];
 return {activeSlots:level>=10?BUILD_RULES_V2.activeSlots:BUILD_RULES_V2.earlyActiveSlots,talentPoints:talentPointsAtLevelV2(level),signatureSlots:level>=BUILD_RULES_V2.signaturePassiveLevel?BUILD_RULES_V2.signaturePassiveSlots:0,
  specializations:c.s.flatMap(([label,capstoneLabel])=>{const id=specializationIdV2(classId,label),row=ctx.catalog.specializationsById[id];return row?.classId===classId?[{id,label,unlocked:level>=BUILD_RULES_V2.specializationLevel,capstoneId:row.capstoneId,capstoneLabel,capstoneUnlocked:level>=BUILD_RULES_V2.capstoneLevel}]:[];}),
  skills:SKILL_IDENTITIES_V2.filter(s=>s.classId===classId).flatMap(s=>{const r=ctx.catalog.skillsById[s.id];return r?.classId===classId?[{id:s.id,label:s.name,unlockLevel:r.unlockLevel,unlocked:level>=r.unlockLevel,baseCooldownMs:s.cooldownMs,defaultVariantId:r.defaultVariantId,variants:s.variants.filter(v=>r.variantIds.includes(v.id)).map(v=>({id:v.id,label:v.name,unlocked:level>=BUILD_RULES_V2.variantLevel||v.id===r.defaultVariantId}))}]:[];}),
  talents:c.p.flatMap((branch,b)=>branch.flatMap((label,index)=>{const id=passiveIdV2(classId,label),r=ctx.catalog.passivesById[id];return r?.classId===classId?[{id,label,branch:b,index,unlockLevel:r.unlockLevel,unlocked:level>=r.unlockLevel,maxRank:r.maxRank,prerequisite:r.prerequisite?{...r.prerequisite}:null}]:[];}))
 };
}
