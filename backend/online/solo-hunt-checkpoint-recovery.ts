import type {GameState} from '../../apps/mobile/src/core/types';
import type {GameCommandResult} from '../../apps/mobile/src/core/game-commands';

export type HuntRecoveryDiagnostic='attempt'|'simulated'|'failed';
export function soloHuntCheckpointReason(error:unknown):'invalid_solo_retaliation_history'|'solo_retaliation_incomplete_encounter'|undefined{
 const message=error instanceof Error?error.message:'';
 return message==='invalid_solo_retaliation_history'||message==='solo_retaliation_incomplete_encounter'?message:undefined;
}

/** Never repair a normal save or grant an encounter that did not actually finish.
 * A failed pure settlement has not committed. For an eligible partial ordinary
 * encounter, retry from full enemy HP at the existing last-claim cursor.
 * The unfinished encounter's prior damage is sacrificed, but all elapsed time
 * since the last authoritative claim is simulated again by the normal engine.
 * Keep player HP, consumed food, cooldowns, rolling retaliation budget, seed,
 * session kills, queue and pending build intact. No second retry, no invariant
 * bypass, no fabricated rewards. Checkpoint-native lanes remain fail-closed.
 */
export function executeWithPartialHuntRecovery(
 state:GameState,commandType:string,run:(input:GameState)=>GameCommandResult,
 diagnostic:(event:HuntRecoveryDiagnostic)=>void=()=>{},
):GameCommandResult{
 try{return run(state);}catch(error){
  if(soloHuntCheckpointReason(error)!=='solo_retaliation_incomplete_encounter')throw error;
  const a=state.activity;
  if((commandType!=='claim'&&commandType!=='stop')||!state.character||a?.kind!=='combat'||
    !a.soloHuntTreeV2||!(Number(a.soloHuntTreeV2.effects.retaliationBps)>0)||
    a.guardCheckpointReviewV2||a.nativeSoloDefenseCheckpointV2||a.nativeSoloSupportCheckpointV2||a.nativeSustenanceCheckpointV2||
    a.queueGoalCompletedAtMs!==undefined||typeof a.progressFraction!=='number'||!(a.progressFraction>0&&a.progressFraction<1)||
    typeof a.combatEnemyHp!=='number'||!Number.isFinite(a.combatEnemyHp)||a.combatEnemyHp<=0||
    !Number.isFinite(a.startedAtMs)||!Number.isFinite(a.lastClaimAtMs)||a.lastClaimAtMs<a.startedAtMs)throw error;
  // Do not change the original input, the receipt key or any authoritative
  // player/resource data. With no saved enemy HP, the engine derives it from
  // the same encounter seed at zero progress.
  const activity={...a,progressFraction:0};
  delete activity.combatEnemyHp;
  diagnostic('attempt');
  try{
   const result=run({...state,activity});
   diagnostic('simulated');
   return {...result,message:result.message??'An interrupted encounter was restarted. Previously saved rewards were preserved.'};
  }catch{
   diagnostic('failed');
   throw error;
  }
 }
}
