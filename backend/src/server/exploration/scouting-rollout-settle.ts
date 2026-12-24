// 2.0.7 rollout settle for scouting 2: every active camp assignment is claimed at full reward at
// its end time before the account's next scouting request. Idempotent: a claimed assignment leaves
// the active set, and a failing record is skipped so normal play can handle it.
import type {ScoutingRepository} from './scouting-persistence';
import type {ScoutingClaimResult,ScoutingSnapshotProjection} from './scouting-types';

export const SCOUTING_ROLLOUT_SETTLEMENT='2.0.7';
export interface ScoutingRolloutSettlement{settled:string[];snapshot?:ScoutingSnapshotProjection}

const requestIdFor=(assignmentId:string)=>`rollout_${SCOUTING_ROLLOUT_SETTLEMENT.replace(/\./g,'_')}_${assignmentId}`.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,128);

export async function settleScoutingForRollout(repository:ScoutingRepository,accountId:string,characterId:string,nowMs:number):Promise<ScoutingRolloutSettlement>{
 const before=await repository.snapshot(accountId,characterId);
 const settled:string[]=[];
 for(const assignment of before.assignments.filter(row=>row.status==='active')){
  try{
   // Unfinished camps are treated as ended: the claim clock is pushed to their end time.
   await repository.claim({accountId,characterId,assignmentId:assignment.assignmentId,requestId:requestIdFor(assignment.assignmentId),nowMs:Math.max(nowMs,Date.parse(assignment.endsAt))});
   settled.push(assignment.assignmentId);
  }catch{
   // Leave this record for normal play.
  }
 }
 return settled.length?{settled,snapshot:await repository.snapshot(accountId,characterId)}:{settled};
}

/** A claim for an assignment the rollout already paid out: success with no new reward. */
export function alreadySettledClaimResult(requestId:string,assignmentId:string,snapshot:ScoutingSnapshotProjection):ScoutingClaimResult{
 return {requestId,assignmentId,idempotentReplay:true,explorationXpAwarded:0,reward:null,snapshot};
}
