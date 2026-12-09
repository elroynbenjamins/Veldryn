/**
 * PRIVATE, UNMOUNTED, pure XP projection review. Not a reward writer.
 * Mirrors mobile progression.ts and class-skills.ts at the reviewed revision.
 * CI compares with actual source, not a second hand-authored oracle.
 * No relational persistence, reward policy, or public route is authorized here.
 */
import {combatLevelFromXpV2} from '../../progression/v2/combat-xp-curve';
import {professionLevelFromXpV2,professionTotalXpForLevelV2} from '../../progression/v2/character-progression';
const reject=(reason:string):never=>{throw Error('combat_v2_xp_review_'+reason);};
const object=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safe=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const PAIRS:Readonly<Record<string,readonly [string,string]>>=Object.freeze({
 IRONWARDEN:['guardcraft','warding'],BASTION:['guardcraft','warding'],DREADGUARD:['might','warding'],
 DAWNKEEPER:['restoration','sanctity'],WAYFINDER:['marksmanship','tracking'],RAVAGER:['might','breaking'],
 HEXWEAVER:['spellcraft','hexcraft'],KNIFE_DANCER:['blade_rhythm','precision'],STONECALLER:['resonance','geomancy'],
});
const PROFESSIONS=new Set(['mining','woodcutting','fishing','herbalism','smithing','cooking','alchemy','tailoring','enchanting']);
const professionNeed=(l:number)=>Math.floor(Math.floor(90*Math.pow(l,1.42)+l*35)*1.6);
const classNeed=(l:number)=>Math.floor(Math.floor(90*Math.pow(l,2.09)+l*35)*1.6);
function thresholds(need:(l:number)=>number){
 const rows=[0];for(let l=1;l<100;l++)rows.push(rows[l-1]+need(l));return rows;
}
const professionThresholds=thresholds(professionNeed),classThresholds=thresholds(classNeed);
function level(xp:number,table:readonly number[]){
 let l=1;while(l<100&&xp>=table[l])l++;return l;
}
function amount(value:number){
 if(!safe(value)||value<1)reject('invalid_amount');
}
function validatedSkill(raw:unknown,id:string,table:readonly number[]){
 if(!object(raw)||raw.skillId!==id||!safe(raw.xp)||raw.xp>table[99]||raw.level!==level(raw.xp,table))
  throw Error('combat_v2_xp_review_skill_state_unverified');
 return {...raw,skillId:id,xp:raw.xp,level:raw.level as number};
}
/** Existing dual-bank parity oracle only. 2.0 retains both stored discipline banks
 * and awards a balanced split regardless of the historical trainingFocus. Never
 * use this strict projection as a new reward writer. */
export function projectClassXpReviewV2(raw:unknown,pool:number){
 amount(pool);
 if(!object(raw)||typeof raw.classId!=='string'||!Object.prototype.hasOwnProperty.call(PAIRS,raw.classId))
  throw Error('combat_v2_xp_review_class_unverified');
 const ids=PAIRS[raw.classId];
 if(!Array.isArray(raw.classSkills)||raw.classSkills.length!==2)throw Error('combat_v2_xp_review_class_skills_unverified');
 const skills=raw.classSkills;
 if(raw.trainingFocus!==undefined&&!['balanced','primary','secondary'].includes(String(raw.trainingFocus)))reject('focus_unverified');
 const shares=[.5,.5] as const;
 if(raw.classSkillRemainders!==undefined&&!object(raw.classSkillRemainders))reject('remainder_unverified');
 const remainders:Record<string,unknown>={...(object(raw.classSkillRemainders)?raw.classSkillRemainders:{})};
 let oldTotal=0,newTotal=0;
 const classSkills=ids.map((id,i)=>{
  const candidates=skills.filter(s=>object(s)&&s.skillId===id);
  if(candidates.length!==1)reject('class_skills_unverified');
  const skill=validatedSkill(candidates[0],id,classThresholds);
  const carry=remainders[id]===undefined?0:remainders[id];
  if(typeof carry!=='number'||!Number.isFinite(carry)||carry<0||carry>.999999)
   throw Error('combat_v2_xp_review_remainder_unverified');
  if(skill.xp===classThresholds[99]&&carry!==0)reject('remainder_at_cap');
  const allocated=pool*shares[i]+carry;
  const whole=Math.floor(allocated+1e-9);
  const xp=skill.xp+whole;
  const nextCarry=Math.max(0,allocated-whole);
  // Do not silently clip XP or discard fractional carry at cap.
  if(!safe(xp)||xp>classThresholds[99]||(xp===classThresholds[99]&&nextCarry>1e-9))reject('class_cap_exceeded');
  remainders[id]=xp===classThresholds[99]?0:nextCarry;
  oldTotal+=skill.xp+carry;newTotal+=xp+Number(remainders[id]);
  return {...skill,xp,level:level(xp,classThresholds)};
 });
 if(Math.abs(newTotal-oldTotal-pool)>1e-7)reject('class_conservation_failed');
 return {...raw,classSkills,classSkillRemainders:remainders};
}
/** LEGACY parity oracle only. 2.0 uses the separate migrated profession bank. */
export function projectProfessionXpReviewV2(raw:unknown,skillId:string,grant:number){
 amount(grant);
 // Faith and Exploration are deliberately not ordinary profession rewards.
 if(!PROFESSIONS.has(skillId))reject('profession_not_approved');
 if(!Array.isArray(raw))throw Error('combat_v2_xp_review_profession_state_unverified');
 const matches=raw.filter(s=>object(s)&&s.skillId===skillId);
 if(matches.length!==1)reject('profession_target_unverified');
 const before=validatedSkill(matches[0],skillId,professionThresholds);
 const xp=before.xp+grant;
 if(!safe(xp)||xp>professionThresholds[99])reject('profession_cap_exceeded');
 return raw.map(s=>s===matches[0]?{...before,xp,level:level(xp,professionThresholds)}:s);
}

/**
 * User-directed 2.0: ONE class skill and ONE derived class skill level.
 * Candidate combined curve doubles each legacy discipline threshold to preserve
 * training effort for equally progressed disciplines. Historical raw balances
 * and fractional carry are conserved exactly; do not sum the displayed levels.
 * The curve is a review decision, not a balance release approval.
 */
export const COMBINED_CLASS_SKILL_VERSION_V2=1 as const;
const combinedThresholds=classThresholds.map(n=>2*n);
export const combinedClassSkillTotalXpAtLevelV2=(l:number)=>{
 if(!Number.isSafeInteger(l)||l<1||l>100)reject('combined_level_invalid');
 return combinedThresholds[l-1];
};
export interface CombinedClassSkillV2{
 readonly version:typeof COMBINED_CLASS_SKILL_VERSION_V2;
 readonly skillId:'class_combat';
 readonly classId:string;
 readonly xp:number;
 readonly level:number;
 readonly fractionalXp:number;
}
export interface CombinedClassSkillMigrationReviewV2{
 readonly combined:CombinedClassSkillV2;
 readonly legacyDisciplines:readonly {skillId:string;xp:number;level:number;fractionalXp:number}[];
 readonly originalClassSkillXpPreserved:true;
 readonly previewOnly:true;
}
function knownClassId(x:unknown):x is string{
 return typeof x==='string'&&Object.prototype.hasOwnProperty.call(PAIRS,x);
}
function combinedState(classId:string,xp:number,fractionalXp:number):CombinedClassSkillV2{
 if(!knownClassId(classId)||!safe(xp)||xp>combinedThresholds[99]||
    typeof fractionalXp!=='number'||!Number.isFinite(fractionalXp)||fractionalXp<0||fractionalXp>=1||
    (xp===combinedThresholds[99]&&fractionalXp!==0))
  reject('combined_state_unverified');
 return {version:COMBINED_CLASS_SKILL_VERSION_V2,skillId:'class_combat',classId,xp,
  level:level(xp,combinedThresholds),fractionalXp};
}
export function previewCombinedClassSkillMigrationV2(raw:unknown):CombinedClassSkillMigrationReviewV2{
 if(!object(raw)||!knownClassId(raw.classId)||!Array.isArray(raw.classSkills)||raw.classSkills.length!==2)
  throw Error('combat_v2_xp_review_combined_legacy_unverified');
 const classId=raw.classId,ids=PAIRS[classId],skills=raw.classSkills;
 if(raw.classSkillRemainders!==undefined&&!object(raw.classSkillRemainders))reject('remainder_unverified');
 const carry=object(raw.classSkillRemainders)?raw.classSkillRemainders:{};
 // Unknown nonzero carry is unresolved historical XP, never silently dropped.
 for(const [id,value] of Object.entries(carry))if(!ids.includes(id)&&value!==0)reject('combined_unknown_remainder');
 const legacyDisciplines=ids.map(id=>{
  const matches=skills.filter(s=>object(s)&&s.skillId===id);
  if(matches.length!==1)reject('class_skills_unverified');
  const skill=validatedSkill(matches[0],id,classThresholds);
  const fraction=carry[id]===undefined?0:carry[id];
  if(typeof fraction!=='number'||!Number.isFinite(fraction)||fraction<0||fraction>=1||
     (skill.xp===classThresholds[99]&&fraction!==0))
   throw Error('combat_v2_xp_review_remainder_unverified');
  return {skillId:id,xp:skill.xp,level:skill.level,fractionalXp:fraction};
 });
 const totalXp=legacyDisciplines.reduce((sum,s)=>sum+s.xp,0);
 const totalFraction=legacyDisciplines.reduce((sum,s)=>sum+s.fractionalXp,0);
 const whole=Math.floor(totalFraction);
 return {combined:combinedState(classId,totalXp+whole,totalFraction-whole),
  legacyDisciplines,originalClassSkillXpPreserved:true,previewOnly:true};
}
/** Validate a saved combined bank without awarding XP or assuming ownership. */
export function validateCombinedClassSkillReviewV2(raw:unknown):CombinedClassSkillV2{
 if(!object(raw)||raw.version!==COMBINED_CLASS_SKILL_VERSION_V2||raw.skillId!=='class_combat'||
    !knownClassId(raw.classId)||!safe(raw.xp)||typeof raw.fractionalXp!=='number')
  throw Error('combat_v2_xp_review_combined_state_unverified');
 const before=combinedState(raw.classId,raw.xp,raw.fractionalXp);
 if(raw.level!==before.level)reject('combined_level_drift');
 return before;
}
/** Direct 100% XP grant, no training focus or legacy discipline split. */
export function projectCombinedClassXpReviewV2(raw:unknown,grant:number):CombinedClassSkillV2{
 amount(grant);
 const before=validateCombinedClassSkillReviewV2(raw);
 const xp=before.xp+grant;
 if(!safe(xp)||xp>combinedThresholds[99]||(xp===combinedThresholds[99]&&before.fractionalXp!==0))
  reject('combined_cap_exceeded');
 return combinedState(before.classId,xp,before.fractionalXp);
}
/** Actual V2 profession bank curve, not the legacy mobile 1.x curve.
 * Call only after migration and server-owned target authorization. */
export function projectMigratedProfessionXpReviewV2(raw:unknown,skillId:string,grant:number){
 amount(grant);
 if(!PROFESSIONS.has(skillId))reject('profession_not_approved');
 if(!object(raw)||!Object.prototype.hasOwnProperty.call(raw,skillId))
  throw Error('combat_v2_xp_review_profession_target_unverified');
 const before=raw[skillId];
 if(!safe(before)||before>professionTotalXpForLevelV2(100))
  throw Error('combat_v2_xp_review_profession_state_unverified');
 const xp=before+grant;
 if(!safe(xp)||xp>professionTotalXpForLevelV2(100))reject('profession_cap_exceeded');
 return {professionXp:{...raw,[skillId]:xp},skillId,level:professionLevelFromXpV2(xp)};
}

/** The live mobile 2.0 Combat skill uses the two discipline integer XP banks
 * with the 60-level combat curve, NOT legacy character.level, discipline
 * displayed levels, or the older proposed 100-level combined mastery curve.
 * Missing, duplicate or out-of-range banks require reconciliation. */
export function savedCombatChoiceLevelV2(raw:unknown):number{
 if(!object(raw)||!knownClassId(raw.classId)||!Array.isArray(raw.classSkills)||raw.classSkills.length!==2)
  throw Error('combat_v2_choice_xp_unverified');
 const rows=raw.classSkills,ids=PAIRS[raw.classId];
 let xp=0;
 for(const id of ids){
  const matches=rows.filter(s=>object(s)&&s.skillId===id);
  const row=matches[0];
  if(matches.length!==1||!object(row)||!safe(row.xp)||row.xp>classThresholds[99])throw Error('combat_v2_choice_xp_unverified');
  xp+=row.xp;
 }
 return combatLevelFromXpV2(xp);
}
