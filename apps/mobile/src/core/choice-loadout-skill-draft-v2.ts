/** Local draft only. Server validation remains authoritative. */
import type {LoadoutSkillsV2,LoadoutSkillOptionsV2} from './choice-loadout-repository-v2';
export function skillDraftIssuesV2(d:LoadoutSkillsV2,o:LoadoutSkillOptionsV2){
 const issues:string[]=[],spec=o.specializations.find(s=>s.id===d.specializationId&&s.unlocked);
 if(o.specializations.some(s=>s.unlocked)?!spec:d.specializationId!==null)issues.push('Choose an available specialization.');
 if(d.capstoneId!==null&&(!spec?.capstoneUnlocked||spec.capstoneId!==d.capstoneId))issues.push('Review the capstone.');
 if(d.activeSkills.length>o.activeSlots||new Set(d.activeSkills.map(s=>s.skillId)).size!==d.activeSkills.length||d.activeSkills.some(s=>!o.skills.some(x=>x.id===s.skillId&&x.unlocked&&x.variants.some(v=>v.id===s.variantId&&v.unlocked))))issues.push('Review equipped skills.');
 if(o.requireFullActiveSlots&&d.activeSkills.length!==o.activeSlots)issues.push('Choose '+o.activeSlots+' active skills.');
 const spent=Object.values(d.talentRanks).reduce((a,b)=>a+b,0);
 if(spent>o.talentPoints||Object.entries(d.talentRanks).some(([id,rank])=>!o.talents.some(t=>t.id===id&&t.unlocked&&Number.isInteger(rank)&&rank>=1&&rank<=t.maxRank&&(!t.prerequisite||(d.talentRanks[t.prerequisite.id]??0)>=t.prerequisite.rank))))issues.push('Review talent ranks.');
 if(d.signaturePassiveIds.length>o.signatureSlots||new Set(d.signaturePassiveIds).size!==d.signaturePassiveIds.length||d.signaturePassiveIds.some(id=>!d.talentRanks[id]||!o.talents.some(t=>t.id===id&&t.unlocked)))issues.push('Review signature passives.');
 return issues;
}
export function changeTalentDraftV2(d:LoadoutSkillsV2,o:LoadoutSkillOptionsV2,id:string,delta:1|-1):LoadoutSkillsV2|null{
 const t=o.talents.find(x=>x.id===id),old=d.talentRanks[id]??0,n=old+delta;
 if(!t||n<0||n>t.maxRank||delta===1&&!t.unlocked)return null;
 const ranks={...d.talentRanks};if(n===0)delete ranks[id];else ranks[id]=n;
 if(delta===1&&(Object.values(ranks).reduce((a,b)=>a+b,0)>o.talentPoints||t.prerequisite&&(ranks[t.prerequisite.id]??0)<t.prerequisite.rank))return null;
 if(delta===-1&&o.talents.some(x=>x.prerequisite?.id===id&&!!ranks[x.id]&&n<x.prerequisite.rank))return null;
 return {...d,talentRanks:ranks,signaturePassiveIds:n===0?d.signaturePassiveIds.filter(x=>x!==id):d.signaturePassiveIds};
}
export function toggleSkillDraftV2(d:LoadoutSkillsV2,o:LoadoutSkillOptionsV2,id:string):LoadoutSkillsV2|null{
 if(d.activeSkills.some(x=>x.skillId===id))return {...d,activeSkills:d.activeSkills.filter(x=>x.skillId!==id)};
 const skill=o.skills.find(s=>s.id===id&&s.unlocked);
 if(!skill||d.activeSkills.length>=o.activeSlots||!skill.variants.some(v=>v.id===skill.defaultVariantId&&v.unlocked))return null;
 return {...d,activeSkills:[...d.activeSkills,{skillId:id,variantId:skill.defaultVariantId}]};
}
