/** Shared cross-system guard for idle parked lanes. Never claim or reprice an
 * inactive hero's elapsed work. Active parked bonus isolation is a separate
 * prerequisite; this candidate does not assume it from an unchanged save. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {isMixedQueueEntryV163} from './world-boss-mixed-queue-v163';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
function parked(state:GameState){
 const rows=state.otherCharacters??[];
 if(!state.character||!Array.isArray(rows)||rows.some(p=>!p?.character||typeof p.character.id!=='string')||new Set([state.character.id,...rows.map(p=>p.character.id)]).size!==rows.length+1)return fail('cross_system_roster_unverified');
 return rows;
}
export async function assertDormantParkedLanesV165(sql:WorldBossSqlV110,accountId:string,state:GameState){
 const rows=parked(state);
 for(const p of rows){
  if(p.activity!==null||p.character.classTraining||p.character.activityQueue!==undefined&&!Array.isArray(p.character.activityQueue)||p.character.activityQueue?.some(e=>!isMixedQueueEntryV163(e)))return fail('cross_system_parked_requires_settlement');
 }
 // Account-wide lock is already held. No snapshot may be orphaned, attached
 // to an unknown character, or retained by a supposedly dormant lane.
 const snapshots=await sql.query<{character_id:string}>('select character_id::text from world_boss_v110.gathering_activity_snapshots where account_id=$1::uuid for update',[accountId]);
 if(snapshots.rows.some(r=>r.character_id!==state.character!.id)||snapshots.rows.length>1)return fail('cross_system_parked_snapshot_unverified');
}
export function assertDormantParkedUnchangedV165(before:GameState,after:GameState){
 const a=parked(before),b=parked(after);
 if(before.character?.id!==after.character?.id||digest(a)!==digest(b))return fail('cross_system_parked_lane_changed');
}
export function assertRegionalIdleQueueV165(state:GameState,before?:GameState){
 const c=state.character;
 if(!c||state.activity!==null||c.classTraining||c.activityQueue!==undefined&&!Array.isArray(c.activityQueue)||c.activityQueue?.some(e=>!isMixedQueueEntryV163(e)))return fail('regional_recovery_requires_settlement');
 if(before&&(before.character?.id!==c.id||digest(before.character.activityQueue)!==digest(c.activityQueue)||digest(before.character.activityQueueCombatRecovery)!==digest(c.activityQueueCombatRecovery)||before.character.activityQueuePausedReason!==c.activityQueuePausedReason||before.character.equippedCombatCompanionId!==c.equippedCombatCompanionId))return fail('regional_idle_queue_changed');
}
