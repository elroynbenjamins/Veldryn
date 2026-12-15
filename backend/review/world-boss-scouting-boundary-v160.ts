/** Staging-only World Boss / Scouting shared transaction boundary.
 * The caller already holds party-account and canonical save locks. */
import {isDeepStrictEqual} from 'node:util';
import type {ScoutingCandidatePrepareWrite} from '../online/scouting-sql-store-review';
import type {WorldBossGameplayDispatchV145} from '../online/gameplay';
import type {createWorldBossNormalGameplayV138} from './world-boss-normal-gameplay-v138';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {createWorldBossScoutingFenceV159} from './world-boss-scouting-fence-v159';
import {assertParkedGatheringIsolationV166,assertParkedSharedInputsV166} from './world-boss-parked-isolation-v166';
import {assertDormantParkedLanesV165} from './world-boss-cross-system-v165';
type Config={enabled:boolean;crossSystemQueues?:boolean;parkedGatheringScouting?:boolean;rosterSettlementScouting?:boolean;settleRoster?:ReturnType<typeof createWorldBossNormalGameplayV138>['settleRosterForScouting'];select:WorldBossGameplayDispatchV145['selectAccount'];settle:ReturnType<typeof createWorldBossNormalGameplayV138>['settleForScouting']};
export function createWorldBossScoutingBoundaryV160(config:Config):ScoutingCandidatePrepareWrite{
 const legacy=createWorldBossScoutingFenceV159(config.select);
 return async(sql,accountId,input)=>{
  const mode=await config.select(accountId);
  if(mode==='normal')return;
  if(mode!=='candidate')throw Error('world_boss_scouting_scope_unverified');
  if(!config.enabled){await legacy(sql,accountId,input.state);return;}
  const state=input.state,c=state.character,parked=state.otherCharacters??[];
  if(!c||!Array.isArray(parked)||parked.some(p=>!p?.character))throw Error('world_boss_scouting_scope_unverified');
  // Account-wide inventory, companion mastery and food may affect parked
  // characters' unsettled time. Do not silently advance or reprice them.
  const sameConnection:WorldBossSqlV110={query:<T extends object>(statement:string,parameters:readonly unknown[])=>sql.query<T>(statement,[...parameters])};
  if(config.crossSystemQueues===true&&config.rosterSettlementScouting===true&&parked.some(p=>p.activity!==null)){
   if(!config.settleRoster)throw Error('world_boss_roster_settlement_unavailable');
   return config.settleRoster(sameConnection,{accountId,characterId:c.id},{state,revision:input.revision,now:input.now,walletGold:input.walletGold});
  }
  const isolate=config.crossSystemQueues===true&&config.parkedGatheringScouting===true&&parked.some(p=>p.activity!==null);
  if(isolate){
   await assertParkedGatheringIsolationV166(sameConnection,accountId,state,input.now);
   assertParkedSharedInputsV166(state,input.proposed);
   input.registerFinalCheck(assertParkedSharedInputsV166);
  }else if(config.crossSystemQueues===true)await assertDormantParkedLanesV165(sameConnection,accountId,state);
  else if(parked.some(p=>p.activity||p.character.classTraining||p.character.activityQueue?.length||p.character.activityQueueCombatRecovery))throw Error('world_boss_scouting_parked_requires_settlement');
  return config.settle(sameConnection,{accountId,characterId:c.id},{state,revision:input.revision,now:input.now,walletGold:input.walletGold,settle:!isDeepStrictEqual(state,input.proposed),...(isolate?{isolatedParkedGathering:true as const}:{})});
 };
}
