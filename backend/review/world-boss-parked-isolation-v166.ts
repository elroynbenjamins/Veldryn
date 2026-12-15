/** Staging-only, narrow Scouting exception. A parked activity is NOT
 * advanced here. Only permit mutations that leave its shared inputs intact.
 * Unknown shared keys are protected by default. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {projectCharacter} from '../../apps/mobile/src/core/account-roster';
import {accountExplorationProgress,normalizeExplorationGatheringLevel,gatheringActivityKind} from '../../apps/mobile/src/core/account-exploration-progress';
import {characterPermanentMultipliers} from '../../apps/mobile/src/core/permanent-boosts';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {loadSnapshot} from './world-boss-gathering-settlement-v126';
import {assertSwitchActivityV164,readSwitchWalletV164} from './world-boss-roster-switch-v164';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
const LOCAL=new Set(['character','inventory','overflow','activity','outOfCombatSinceMs','outOfCombatRegenRemainder','currentRegionId','quests','unlockedMonsterIds','exploredRouteIds','defeatedBossIds','skills','otherCharacters','account']);
// Only companion-only balances that do not participate in gathering rates;
// no progress, mastery, unlocks, pets, entitlements, boosts, or timed supply.
const ACCOUNT_BALANCES=new Set(['companionMaterials','companionEssence','bondstones']);
const shared=(s:GameState)=>Object.fromEntries(Object.entries(s).filter(([k])=>!LOCAL.has(k)));
const sharedAccount=(s:GameState)=>Object.fromEntries(Object.entries(s.account).filter(([k])=>k!=='explorationProgress'&&!ACCOUNT_BALANCES.has(k)));
function lanes(s:GameState){
 const rows=s.otherCharacters??[];
 if(!s.character||!Array.isArray(rows)||rows.some(p=>!p?.character)||new Set([s.character.id,...rows.map(p=>p.character.id)]).size!==rows.length+1)return fail('parked_isolation_roster_unverified');
 return rows;
}
export async function assertParkedGatheringIsolationV166(sql:WorldBossSqlV110,accountId:string,state:GameState,nowMs:number){
 const rows=lanes(state),progress=accountExplorationProgress(state);
 if(!progress||progress.accountId!==accountId||!Number.isSafeInteger(nowMs)||nowMs<0)return fail('parked_isolation_scope_unverified');
 const snapshots=await sql.query<{character_id:string}>('select character_id::text from world_boss_v110.gathering_activity_snapshots where account_id=$1::uuid for update',[accountId]);
 const ids=snapshots.rows.map(r=>r.character_id);
 if(new Set(ids).size!==ids.length||ids.some(id=>id!==state.character!.id&&!rows.some(p=>p.character.id===id)))return fail('parked_isolation_snapshot_unverified');
 for(const p of rows){
  const c=p.character,a=p.activity;
  const scope={accountId,characterId:c.id},projected=projectCharacter(state,c.id),snapshot=await loadSnapshot(sql,scope);
  assertSwitchActivityV164(projected,snapshot,nowMs);
  await readSwitchWalletV164(sql,scope,projected);
  if(a===null)continue;
  if(!a||!gatheringActivityKind(a.kind)||a.queueManaged||a.queueGoal||c.activityQueue?.length||c.activityQueueCombatRecovery||normalizeExplorationGatheringLevel(a.explorationGatheringLevel)===undefined)return fail('parked_isolation_requires_settlement');
 }
}
export function assertParkedSharedInputsV166(before:GameState,after:GameState){
 const rows=lanes(before),next=lanes(after);
 if(!rows.some(p=>p.activity!==null))return;
 if(before.character?.id!==after.character?.id||digest(rows)!==digest(next)||digest(shared(before))!==digest(shared(after))||digest(sharedAccount(before))!==digest(sharedAccount(after)))return fail('parked_shared_inputs_changed');
 const old=accountExplorationProgress(before),current=accountExplorationProgress(after);
 if(!old||!current||old.accountId!==current.accountId||old.retainedSlots!==current.retainedSlots||current.xp<old.xp)return fail('parked_exploration_scope_changed');
 for(const p of rows){
  if(p.activity===null)continue;
  if(!gatheringActivityKind(p.activity.kind)||normalizeExplorationGatheringLevel(p.activity.explorationGatheringLevel)===undefined)return fail('parked_isolation_requires_settlement');
  // Same real character and its frozen gathering level, even when the
  // account XP increases. Check derived rates in addition to the allowlist.
  const a=projectCharacter(before,p.character.id),b=projectCharacter(after,p.character.id);
  if(digest(characterPermanentMultipliers(a))!==digest(characterPermanentMultipliers(b)))return fail('parked_gathering_multiplier_changed');
 }
}
