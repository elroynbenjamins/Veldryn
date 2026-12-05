/** Presentation adapter for an explicitly enabled, authenticated Skills 2.0 host.
 * No legacy XP fallback, progression writes, or activation decisions. */
import type {ClassId} from './types';
import {projectCombinedClassMasteryUiV2,type CombinedClassMasteryEvidenceV2} from './combined-class-mastery-preview-v2';
export type CombatSkillScopeV2={characterId:string;classId:ClassId;bankRevision:number};
export type CombatSkillHubV2Host={
 readonly evidence?:CombinedClassMasteryEvidenceV2&{bankRevision:number};
 readonly onOpenStats?:(scope:CombatSkillScopeV2)=>void;
 readonly onOpenAbilities?:(scope:CombatSkillScopeV2)=>void;
};
export function projectCombatSkillHubV2(host:CombatSkillHubV2Host,character:{id:string;classId:ClassId}|null|undefined){
 const evidence=host.evidence;
 if(!character||!evidence||!Number.isSafeInteger(evidence.bankRevision)||evidence.bankRevision<0)return null;
 const progress=projectCombinedClassMasteryUiV2(evidence,character.id,character.classId);
 if(!progress)return null;
 return {progress,scope:{characterId:character.id,classId:character.classId,bankRevision:evidence.bankRevision}};
}
