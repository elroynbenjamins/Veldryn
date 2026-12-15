/** Unmounted mixed roster lane validation. No new save or reward writer. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {Snapshot} from './world-boss-gathering-settlement-v126';
import {isMixedQueueActivityV163,isMixedQueueEntryV163} from './world-boss-mixed-queue-v163';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
const skills=['mining','woodcutting','fishing'];
export function assertSwitchActivityV164(state:GameState,snapshot:Snapshot|null,nowMs:number){
 const c=state.character,a=state.activity;
 if(!c||c.classTraining||!Number.isSafeInteger(nowMs)||nowMs<0||c.activityQueue!==undefined&&!Array.isArray(c.activityQueue)||c.activityQueue?.some(e=>!isMixedQueueEntryV163(e)))return fail('roster_switch_activity_unverified');
 if(a&&(!isMixedQueueActivityV163(a)||a.lastClaimAtMs>nowMs))return fail('roster_switch_activity_unverified');
 if(a&&skills.includes(a.kind)){
  const f=snapshot?.frozen;
  if(!f||f.characterId!==c.id||f.skill!==a.kind||f.targetId!==a.targetId||f.startedAtMs!==a.startedAtMs)return fail('gathering_snapshot_required');
 }else if(snapshot)return fail('gathering_snapshot_changed');
 if(a?.kind==='combat'&&a.soloHuntTreeV2&&(a.soloHuntTreeV2.characterId!==c.id||a.soloHuntTreeV2.accountId!==state.account.longTermAccountScopeId))return fail('roster_switch_tree_scope');
}
/** Compare only the actual lane, not account-scoped caches or normal noncombat
 * passive HP recovery. The canonical switch owns personal seasonal views. */
export function assertSwitchLanePreservedV164(before:GameState,after:GameState){
 const a=before.character,b=after.character;
 if(!a||!b||a.id!==b.id||a.gold!==b.gold||digest(before.activity)!==digest(after.activity)||
  digest(a.activityQueue)!==digest(b.activityQueue)||digest(a.activityQueueCombatRecovery)!==digest(b.activityQueueCombatRecovery)||
  a.activityQueuePausedReason!==b.activityQueuePausedReason||digest(a.equipment)!==digest(b.equipment)||
  a.equippedCombatCompanionId!==b.equippedCombatCompanionId||a.xp!==b.xp||a.level!==b.level||
  before.currentRegionId!==after.currentRegionId||digest(before.inventory)!==digest(after.inventory)||
  digest(before.overflow)!==digest(after.overflow)||digest(before.skills)!==digest(after.skills)||
  before.activity?.kind==='combat'&&a.currentHp!==b.currentHp)return fail('roster_switch_lane_changed');
}
export async function readSwitchWalletV164(sql:WorldBossSqlV110,scope:{accountId:string;characterId:string},state:GameState){
 const c=state.character;
 if(!c||c.id!==scope.characterId||!Number.isSafeInteger(c.gold)||c.gold<0)return fail('roster_switch_wallet_unverified');
 const row=await sql.query<{gold:string;wallet:string}>(`select c.gold::text as gold,w.gold::text as wallet from public.characters c
  join public.character_wallets w on w.character_id=c.id where c.account_id=$1::uuid and c.id=$2::uuid for update of c,w`,[scope.accountId,scope.characterId]);
 if(row.rows.length!==1||Number(row.rows[0].gold)!==c.gold||Number(row.rows[0].wallet)!==c.gold)return fail('roster_switch_wallet_unverified');
 return c.gold;
}
