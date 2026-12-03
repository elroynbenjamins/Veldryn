/** Disposable bridge from a persisted solo encounter to shared save ownership.
 * The upstream snapshot compiler and reward replay remain authoritative.
 * No live route, independent reward grant or production database mount.
 */
import {createHash} from 'node:crypto';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import type {TrustedSoloIdentityV2} from '../combat/v2/solo-encounter-persistence';
import type {SoloRewardReceiptV2} from '../combat/v2/solo-reward-settlement';
import type {CombatV2RewardSqlTransaction} from '../combat/v2/solo-reward-transactional-store';
import {beginExternalActivityQA,closeExternalActivityQA} from './equipment-crafting-v2-external-activity-save-sql';
import {lockSaveTrainingOwner} from './equipment-crafting-v2-training-save-sql';
import type {StarterSqlDatabase,StarterSqlTransaction} from './equipment-crafting-v2-starter-material-sql-adapter';
export const SAVE_COMBAT_ACTIVITY_RELEASED=false as const;
const fail=(s:string):never=>{throw Error('eq2_combat_activity_'+s);};
const one=<T>(rows:T[],reason:string):T=>rows.length===1?rows[0]:fail(reason);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const scoped=(tx:StarterSqlTransaction):StarterSqlDatabase=>({transaction:fn=>fn(tx)});
type Binding={activity_id:string;account_id:string;character_id:string;snapshot_digest:string;source_revision:string};
async function persistedSnapshot(tx:StarterSqlTransaction,scope:TrustedSoloIdentityV2){
 const r=one((await tx.query<{account_id:string;character_id:string;snapshot_digest:string;payload:Record<string,unknown>}>('select account_id::text,character_id::text,snapshot_digest,payload from private.combat_v2_solo_snapshots_v1 where encounter_id=$1 for update',[scope.encounterId])).rows,'snapshot_missing');
 const payload=r.payload;
 if(!payload||r.account_id!==scope.accountId||r.character_id!==scope.characterId||payload.accountId!==scope.accountId||payload.characterId!==scope.characterId||payload.encounterId!==scope.encounterId||payload.snapshotDigest!==r.snapshot_digest||!int(payload.gameRevision)||!/^[a-f0-9]{64}$/.test(r.snapshot_digest))return fail('snapshot_scope');
 const {snapshotDigest,...body}=payload;
 if(enemyV2SnapshotDigest(body)!==snapshotDigest)return fail('snapshot_digest');
 return {digest:r.snapshot_digest,revision:payload.gameRevision};
}
/** Bind the exact existing persisted snapshot, not a client-supplied digest.
 * Snapshot creation itself remains in the upstream persistence service.
 */
export async function bindSavedCombatActivityQA(db:StarterSqlDatabase,scope:TrustedSoloIdentityV2,expectedRevision:number,now:number){
 if(!int(expectedRevision)||!int(now))return fail('invalid_request');
 return db.transaction(async tx=>{
  await lockSaveTrainingOwner(tx,scope);
  const snapshot=await persistedSnapshot(tx,scope);
  if(snapshot.revision!==expectedRevision)return fail('snapshot_revision');
  const previous=(await tx.query<Binding>('select activity_id,account_id,character_id,snapshot_digest,source_revision::text from eq2_save_qa.combat_activity_bindings where activity_id=$1',[scope.encounterId])).rows[0];
  if(previous&&(previous.account_id!==scope.accountId||previous.character_id!==scope.characterId||previous.snapshot_digest!==snapshot.digest||previous.source_revision!==String(expectedRevision)))return fail('binding_collision');
  const lease=await beginExternalActivityQA(scoped(tx),scope,scope.encounterId,'combat',expectedRevision,now);
  if(Boolean(previous)!==lease.replayed)return fail('binding_missing_or_orphan');
  if(!previous)one((await tx.query('insert into eq2_save_qa.combat_activity_bindings values($1,$2,$3,$4,$5) returning activity_id',[scope.encounterId,scope.accountId,scope.characterId,snapshot.digest,expectedRevision])).rows,'binding_write');
  return lease;
 });
}
/** Install only into the explicit disposable reward store. A valid replay
 * receipt has already been checked by that store. Its later grants, inbox
 * and receipt INSERT must all succeed or the lease and evidence roll back.
 */
export function savedCombatActivitySettlementHookQA(allow=false,now=0){
 if(!allow||!int(now)||now<1)return fail('disabled');
 return async(raw:CombatV2RewardSqlTransaction,scope:TrustedSoloIdentityV2,receipt:SoloRewardReceiptV2)=>{
  const tx:StarterSqlTransaction={async query<Row>(sql:string,params?:unknown[]){return {rows:[...(await raw.query<Row>(sql,params)).rows]};}};
  await lockSaveTrainingOwner(tx,scope);
  const snapshot=await persistedSnapshot(tx,scope);
  const binding=one((await tx.query<Binding>('select activity_id,account_id,character_id,snapshot_digest,source_revision::text from eq2_save_qa.combat_activity_bindings where activity_id=$1 for update',[scope.encounterId])).rows,'binding_missing');
  if(binding.account_id!==scope.accountId||binding.character_id!==scope.characterId||binding.snapshot_digest!==snapshot.digest||binding.source_revision!==String(snapshot.revision)||receipt.snapshotDigest!==snapshot.digest||receipt.accountId!==scope.accountId||receipt.characterId!==scope.characterId||receipt.encounterId!==scope.encounterId)return fail('binding_collision');
  const lease=one((await tx.query<{status:string;lane:string;start_revision:string}>('select status,lane,start_revision::text from eq2_save_qa.external_activity_leases where activity_id=$1 and account_id=$2 and character_id=$3 for update',[scope.encounterId,scope.accountId,scope.characterId])).rows,'lease_missing');
  if(lease.status!=='active'||lease.lane!=='combat'||lease.start_revision!==String(snapshot.revision+1))return fail('lease_not_active');
  const completionId='combat-'+createHash('sha256').update(receipt.sourceKey).digest('hex');
  one((await tx.query("insert into eq2_save_qa.external_activity_completions(completion_id,activity_id,account_id,character_id,lane,completed_at_ms,outcome) values($1,$2,$3,$4,'combat',$5,'completed') returning completion_id",[completionId,scope.encounterId,scope.accountId,scope.characterId,now])).rows,'completion_write');
  await closeExternalActivityQA(scoped(tx),scope,scope.encounterId,completionId,snapshot.revision+1,now);
 };
}
