// 2.0.7 rollout: every expedition not yet collected is ended and paid at full reward, once per account,
// before its first command. A failing record is skipped and stays collectable the normal way.
import type {GameState} from './types';
import {executeCompanionActivity} from './companion-runtime';
import {ROLLOUT_SETTLEMENT_ID,startedBeforeRollout} from './rollout-settlement-policy';

export const COMPANION_ROLLOUT_SETTLEMENT=ROLLOUT_SETTLEMENT_ID;

export function settleCompanionExpeditionsForRollout(state:GameState,nowMs:number):{state:GameState;settledIds:string[]}{
 if(!state.character||state.account.companionRolloutSettlement===COMPANION_ROLLOUT_SETTLEMENT)return {state,settledIds:[]};
 // A row that is not a record at all (null) holds nothing to pay and would break every later read of the list.
 const stored=state.account.companionAssignments,assignments=(Array.isArray(stored)?stored:[]).filter(row=>!!row&&typeof row==='object');
 let current=stored&&assignments.length!==stored.length?{...state,account:{...state.account,companionAssignments:assignments}}:state;
 const settledIds:string[]=[];
 for(const assignment of assignments){
  if(assignment.status==='claimed'||assignment.status==='cancelled')continue;
  const endsAtMs=Date.parse(assignment.endsAt),startedAtMs=Date.parse(assignment.startedAt);
  if(!Number.isFinite(endsAtMs)||!startedBeforeRollout(startedAtMs,nowMs))continue;
  try{
   // An unfinished trip is moved back in time instead of moving the clock forward: the full length still
   // counts for Mastery, and weekly limits and other timers keep using the real time.
   const early=Math.max(0,endsAtMs-nowMs);
   const ended=early?{...current,account:{...current.account,companionAssignments:(current.account.companionAssignments??[]).map(row=>row.assignmentId===assignment.assignmentId?{...row,startedAt:new Date(startedAtMs-early).toISOString(),endsAt:new Date(nowMs).toISOString()}:row)}}:current;
   current=executeCompanionActivity(ended,'companion_assignment_claim',{id:assignment.assignmentId},nowMs);
   settledIds.push(assignment.assignmentId);
  }catch{
   // Leave this record for normal play.
  }
 }
 return {state:{...current,account:{...current.account,companionRolloutSettlement:COMPANION_ROLLOUT_SETTLEMENT,...(settledIds.length?{companionRolloutSettledIds:settledIds}:{})}},settledIds};
}
