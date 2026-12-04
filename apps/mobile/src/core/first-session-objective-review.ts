/** Review-only, unmounted projection of the existing story ladder.
 * Do not use for the coordinated 2.0 story/scouting cutover until its adapter
 * has been verified. This module cannot complete quests, issue rewards or navigate.
 */
import {firstSessionTutorialStep,normalizeFirstSessionTutorialCompleted,type FirstSessionTutorialHost,type FirstSessionTutorialStep} from './first-session-tutorial';

export interface FirstSessionObjectiveReview{
 objective:FirstSessionTutorialStep;
 /** Popup eligibility still follows the existing acknowledgement rules. */
 automaticPrompt?:FirstSessionTutorialStep;
 /** Preparation is a contextual instruction, not the underlying story goal. */
 preparation?:FirstSessionTutorialStep;
 questStatus:'active'|'complete';
 progress:number;
}

export function firstSessionObjectiveReview(
 state:FirstSessionTutorialHost,
 acknowledged:readonly string[]=[],
):FirstSessionObjectiveReview|undefined{
 // Food setup is a preparation prompt. Suppress it only for the objective
 // projection, not for the existing popup eligibility or gameplay.
 const objective=firstSessionTutorialStep(state,['food_setup']);
 if(!objective)return;
 const quest=state.quests.find(row=>row.questId===objective.questId);
 if(!quest||(quest.status!=='active'&&quest.status!=='complete'))return;
 const prompt=firstSessionTutorialStep(state,normalizeFirstSessionTutorialCompleted(acknowledged));
 const preparation=prompt?.id==='food_setup'?{...prompt}:undefined;
 return {
  objective:{...objective},
  automaticPrompt:prompt?{...prompt}:undefined,
  preparation,
  questStatus:quest.status,
  progress:quest.progress,
 };
}
