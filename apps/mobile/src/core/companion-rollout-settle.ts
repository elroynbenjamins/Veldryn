// 2.0.7 rollout settle: every expedition not yet claimed is ended and claimed at full reward,
// once per account, on its first command after deploy. A failing record is skipped and left for
// normal play, so one bad save record cannot block the player's command.
import type {GameState} from './types';
import {executeCompanionActivity} from './companion-runtime';

export const COMPANION_ROLLOUT_SETTLEMENT='2.0.7';

export function settleCompanionExpeditionsForRollout(state:GameState,nowMs:number):{state:GameState;settledIds:string[]}{
 if(state.account.companionRolloutSettlement===COMPANION_ROLLOUT_SETTLEMENT)return {state,settledIds:[]};
 let current=state;
 const settledIds:string[]=[];
 for(const assignment of state.account.companionAssignments??[]){
  if(assignment.status==='claimed'||assignment.status==='cancelled')continue;
  try{
   // Unfinished expeditions are treated as ended: the claim clock is pushed to their end time.
   current=executeCompanionActivity(current,'companion_assignment_claim',{id:assignment.assignmentId},Math.max(nowMs,Date.parse(assignment.endsAt)));
   settledIds.push(assignment.assignmentId);
  }catch{
   // Leave this record for normal play.
  }
 }
 return {state:{...current,account:{...current.account,companionRolloutSettlement:COMPANION_ROLLOUT_SETTLEMENT,companionRolloutSettledIds:settledIds}},settledIds};
}
