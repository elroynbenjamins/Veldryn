/** Hidden presentation only; never authorizes gameplay or mutation.
 * Candidate combined thresholds match the server review. No fallback from
 * character Combat Level to Mastery Level or from one legacy discipline.
 */
import type {ClassId} from './types';
import {classCombatSkillTotalXpAtLevel} from './progression';
export interface CombinedClassMasteryEvidenceV2{
 readonly characterId:string;
 readonly version:1;
 readonly skillId:'class_combat';
 readonly classId:ClassId;
 readonly xp:number;
 readonly level:number;
 readonly fractionalXp:number;
}
const threshold=(level:number)=>2*classCombatSkillTotalXpAtLevel(level);
export function projectCombinedClassMasteryUiV2(
 evidence:CombinedClassMasteryEvidenceV2|undefined,characterId:string|undefined,classId:ClassId,
){
 if(!characterId||!evidence||evidence.characterId!==characterId||evidence.classId!==classId||
    evidence.version!==1||evidence.skillId!=='class_combat'||!Number.isSafeInteger(evidence.xp)||
    evidence.xp<0||evidence.xp>threshold(100)||!Number.isSafeInteger(evidence.level)||
    evidence.level<1||evidence.level>100||!Number.isFinite(evidence.fractionalXp)||
    evidence.fractionalXp<0||evidence.fractionalXp>=1)return null;
 const {level,xp,fractionalXp}=evidence;
 const floor=threshold(level),next=level===100?floor:threshold(level+1);
 if(xp<floor||(level<100&&xp>=next)||(level===100&&(xp!==floor||fractionalXp!==0)))return null;
 const current=xp-floor+fractionalXp,need=next-floor;
 return {level,current,need,ratio:level===100?1:Math.max(0,Math.min(1,current/need)),maxed:level===100};
}

/** A private authenticated transport must bind its principal outside this DTO. */
export type CombinedMasteryReadV2=(characterId:string)=>Promise<CombinedClassMasteryEvidenceV2&{bankRevision:number}>;
