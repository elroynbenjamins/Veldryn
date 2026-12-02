/**
 * PRIVATE, UNMOUNTED, pure XP projection review. Not a reward writer.
 * Mirrors mobile progression.ts and class-skills.ts at the reviewed revision.
 * CI compares with actual source, not a second hand-authored oracle.
 * No relational persistence, reward policy, or public route is authorized here.
 */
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
export function projectClassXpReviewV2(raw:unknown,pool:number){
 amount(pool);
 if(!object(raw)||typeof raw.classId!=='string'||!Object.prototype.hasOwnProperty.call(PAIRS,raw.classId))
  throw Error('combat_v2_xp_review_class_unverified');
 const ids=PAIRS[raw.classId];
 if(!Array.isArray(raw.classSkills)||raw.classSkills.length!==2)throw Error('combat_v2_xp_review_class_skills_unverified');
 const skills=raw.classSkills;
 if(raw.trainingFocus!==undefined&&!['balanced','primary','secondary'].includes(String(raw.trainingFocus)))reject('focus_unverified');
 const shares=raw.trainingFocus==='primary'?[.75,.25]:raw.trainingFocus==='secondary'?[.25,.75]:[.5,.5];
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
