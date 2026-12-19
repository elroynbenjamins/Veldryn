/**
 * Joins the authored Skills 2.0 presentation catalogue to the server's build
 * catalogue, so the skills screen can keep rendering from authored copy and
 * icons while every saved choice is an id the server issued.
 *
 * The authored catalogue and the server catalogue are copies of one source, so
 * labels and order agree. This module still refuses to translate a selection it
 * cannot map rather than silently dropping a skill from a saved build.
 */
import type {LoadoutSkillOptionsV2,LoadoutSkillsV2} from './choice-loadout-repository-v2';
import type {ClassV2Preview} from '../content/skills-v2-preview';

/** Index-based selection used by the screen's presentation. */
export type SkillsDraftV2={
 specialization:number;
 capstoneEquipped:boolean;
 equipped:(number|null)[];
 variants:Record<number,number>;
 talentRanks:Record<string,number>;
 signatureIds:string[];
};
export const skillsNodeIdV2=(branch:number,index:number)=>String(branch)+':'+String(index);

const specOptionFor=(content:ClassV2Preview,options:LoadoutSkillOptionsV2,index:number)=>{
 const authored=content.specializations[index];
 return authored?options.specializations.find(x=>x.label===authored.name):undefined;
};
const skillOptionFor=(content:ClassV2Preview,options:LoadoutSkillOptionsV2,index:number)=>{
 const authored=content.skills[index];
 return authored?options.skills.find(x=>x.label===authored.name):undefined;
};
const talentOptionFor=(options:LoadoutSkillOptionsV2,key:string)=>{
 const [branch,index]=key.split(':').map(Number);
 return options.talents.find(t=>t.branch===branch&&t.index===index);
};

/**
 * Translates the screen's selection into the server's id-only selection.
 * Returns null when any equipped skill, variant or invested talent has no
 * server id, so the caller refuses the save instead of writing a partial build.
 */
export function skillsDraftToServerV2(
 draft:SkillsDraftV2,content:ClassV2Preview,options:LoadoutSkillOptionsV2,
):LoadoutSkillsV2|null{
 const spec=specOptionFor(content,options,draft.specialization);
 if(options.specializations.some(s=>s.unlocked)&&!spec?.unlocked)return null;
 const activeSkills:{skillId:string;variantId:string}[]=[];
 for(const index of draft.equipped){
  if(index===null||index===undefined)continue;
  const option=skillOptionFor(content,options,index),authored=content.skills[index];
  if(!option?.unlocked||!authored)return null;
  const label=authored.variants[draft.variants[index]??0];
  const variant=option.variants.find(v=>v.label===label&&v.unlocked);
  if(!variant)return null;
  activeSkills.push({skillId:option.id,variantId:variant.id});
 }
 const talentRanks:Record<string,number>={};
 for(const [key,rank] of Object.entries(draft.talentRanks)){
  if(rank<=0)continue;
  const talent=talentOptionFor(options,key);
  if(!talent?.unlocked||!Number.isInteger(rank)||rank>talent.maxRank)return null;
  talentRanks[talent.id]=rank;
 }
 const signaturePassiveIds:string[]=[];
 for(const key of draft.signatureIds){
  const talent=talentOptionFor(options,key);
  if(!talent?.unlocked||!talentRanks[talent.id])return null;
  signaturePassiveIds.push(talent.id);
 }
 return {
  specializationId:spec?.unlocked?spec.id:null,
  capstoneId:draft.capstoneEquipped&&spec?.unlocked&&spec.capstoneUnlocked?spec.capstoneId:null,
  activeSkills,talentRanks,signaturePassiveIds,
 };
}

/**
 * A stable signature for a selection, used to tell an edit apart from the
 * server echoing back what was just saved. Active skills keep their slot order;
 * talents and signatures are order-insensitive.
 */
export function skillsSelectionSignatureV2(selected:LoadoutSkillsV2):string{
 return JSON.stringify({
  specializationId:selected.specializationId,
  capstoneId:selected.capstoneId,
  activeSkills:selected.activeSkills.map(x=>x.skillId+'|'+x.variantId),
  talentRanks:Object.keys(selected.talentRanks).sort().map(k=>k+'='+selected.talentRanks[k]),
  signaturePassiveIds:[...selected.signaturePassiveIds].sort(),
 });
}

/** Rebuilds the screen's selection from a saved server build. */
export function skillsDraftFromServerV2(
 selected:LoadoutSkillsV2,content:ClassV2Preview,options:LoadoutSkillOptionsV2,
):SkillsDraftV2|null{
 const serverSpec=options.specializations.find(x=>x.id===selected.specializationId);
 const specLabel=serverSpec?.label;
 if(selected.capstoneId!==null&&(!serverSpec?.capstoneUnlocked||serverSpec.capstoneId!==selected.capstoneId))return null;
 const specIndex=content.specializations.findIndex(x=>x.name===specLabel);
 if(selected.specializationId!==null&&specIndex<0)return null;
 const specialization=Math.max(0,specIndex);
 const equipped:(number|null)[]=[];
 const variants:Record<number,number>={};
 for(const entry of selected.activeSkills){
  const option=options.skills.find(s=>s.id===entry.skillId);
  if(!option)return null;
  const index=content.skills.findIndex(s=>s.name===option.label);
  if(index<0)return null;
  equipped.push(index);
  const variantLabel=option.variants.find(v=>v.id===entry.variantId)?.label;
  const variantIndex=content.skills[index].variants.findIndex(v=>v===variantLabel);
  if(variantIndex<0)return null;
  if(variantIndex>0)variants[index]=variantIndex;
 }
 const talentRanks:Record<string,number>={};
 for(const [id,rank] of Object.entries(selected.talentRanks)){
  const talent=options.talents.find(t=>t.id===id);
  if(!talent||!Number.isInteger(rank)||rank<1||rank>talent.maxRank)return null;
  talentRanks[skillsNodeIdV2(talent.branch,talent.index)]=rank;
 }
 const signatureIds:string[]=[];
 for(const id of selected.signaturePassiveIds){
  const talent=options.talents.find(t=>t.id===id);
  if(!talent||!selected.talentRanks[id])return null;
  signatureIds.push(skillsNodeIdV2(talent.branch,talent.index));
 }
 return {specialization,capstoneEquipped:selected.capstoneId!==null,equipped,variants,talentRanks,signatureIds};
}
