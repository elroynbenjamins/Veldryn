/** Hidden read-only presentation contract, no combat authority or mutations. */
import type {ClassId} from './types';
import {projectCombinedClassMasteryUiV2,type CombinedClassMasteryEvidenceV2} from './combined-class-mastery-preview-v2';
export type CharacterProgressionEvidenceV2={
 version:1;characterId:string;classId:ClassId;bankRevision:number;
 overallCharacterXp:number;overallCharacterLevel:number;combatLevel:number;overallProgressXp:number;overallNextLevelXp:number;
 mastery:CombinedClassMasteryEvidenceV2&{bankRevision:number};
 professions:readonly {skillId:string;xp:number;level:number}[];
};
const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const levelValid=(n:unknown):n is number=>valid(n)&&n>=1&&n<=100;
const known=new Set(['mining','woodcutting','fishing','herbalism','smithing','tailoring','cooking','alchemy','enchanting','exploration','faith','forge']);
const overallNeed=(l:number)=>200+50*l+5*l*l;
const professionNeed=(l:number)=>150+45*l+8*l*l;
function meter(xp:number,need:(l:number)=>number){
 let floor=0,l=1;
 for(;l<100;l++){const n=need(l);if(xp<floor+n)break;floor+=n;}
 const maxed=l===100,next=maxed?0:need(l),current=maxed?0:xp-floor;
 return {level:l,current,need:next,ratio:maxed?1:current/next,maxed};
}
export function projectCharacterProgressionUiV2(evidence:CharacterProgressionEvidenceV2|undefined,characterId:string,classId:ClassId){
 if(!evidence||evidence.version!==1||evidence.characterId!==characterId||evidence.classId!==classId||
   !valid(evidence.bankRevision)||!valid(evidence.overallCharacterXp)||!levelValid(evidence.combatLevel)||
   !Array.isArray(evidence.professions)||evidence.mastery?.bankRevision!==evidence.bankRevision)return null;
 const mastery=projectCombinedClassMasteryUiV2(evidence.mastery,characterId,classId);
 if(!mastery)return null;
 const overall=meter(evidence.overallCharacterXp,overallNeed);
 if(overall.level!==evidence.overallCharacterLevel||overall.current!==evidence.overallProgressXp||overall.need!==evidence.overallNextLevelXp)return null;
 const seen=new Set<string>(),professions=[];
 for(const p of evidence.professions){
  if(!p||!known.has(p.skillId)||seen.has(p.skillId)||!valid(p.xp))return null;
  const m=meter(p.xp,professionNeed);
  if(m.level!==p.level||(m.maxed&&p.xp>Array.from({length:99},(_,i)=>professionNeed(i+1)).reduce((a,b)=>a+b,0)))return null;
  seen.add(p.skillId);professions.push({skillId:p.skillId,...m});
 }
 return {characterId,overall,combatLevel:evidence.combatLevel,mastery,professions};
}
