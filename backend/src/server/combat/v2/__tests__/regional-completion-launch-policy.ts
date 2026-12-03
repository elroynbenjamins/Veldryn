/** Explicit launch-only completion policy; historical simulations remain intact. */
import {SUNSCAR_STORY_BOSS_V2,FINAL_STORY_BOSS_V2} from '../../../progression/v2/combat-launch-scope';
import {COMBAT_LEVEL_CAP_V2} from '../../../progression/v2/combat-xp-curve';
import {COMPLETION_BOSSES_REVIEW_V2,type CompletionBossIdV2} from './regional-completion-boss-review';
export const LAUNCH_COMPLETION_RULESET='completion-v2-launch60-review' as const;
export type CompletionReviewRuleset='completion-v2-review'|typeof LAUNCH_COMPLETION_RULESET;
export function completionReviewProfile(id:CompletionBossIdV2,ruleset:CompletionReviewRuleset){
 const historical=COMPLETION_BOSSES_REVIEW_V2.find(p=>p.id===id);
 if(!historical)return undefined;
 if(ruleset==='completion-v2-review')return {...historical,cap:100,requiredQuest:null};
 if(ruleset!==LAUNCH_COMPLETION_RULESET)return undefined;
 if(id==='BOSS_002')return {...historical,level:SUNSCAR_STORY_BOSS_V2.requiredCombatLevel,tier:SUNSCAR_STORY_BOSS_V2.preparationTier,cap:COMBAT_LEVEL_CAP_V2,requiredQuest:SUNSCAR_STORY_BOSS_V2.requiredQuest};
 if(id==='BOSS_003')return {...historical,level:FINAL_STORY_BOSS_V2.requiredCombatLevel,tier:FINAL_STORY_BOSS_V2.preparationTier,cap:COMBAT_LEVEL_CAP_V2,requiredQuest:FINAL_STORY_BOSS_V2.requiredQuest,nextRegion:null};
 return {...historical,cap:COMBAT_LEVEL_CAP_V2,requiredQuest:null};
}
export function completionQuestBindingValid(requiredQuest:string|null,questId?:string,receiptId?:string){
 return requiredQuest===null?questId===undefined&&receiptId===undefined:
  questId===requiredQuest&&typeof receiptId==='string'&&receiptId.trim().length>0;
}
