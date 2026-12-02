/**
 * PRIVATE, UNMOUNTED Combat 2.0 solo reward store.
 *
 * PostgreSQL client MUST be a single pinned, privileged server connection.
 * Every grant writer and Inbox writer receives that SAME connection, never
 * a URL, service-role REST RPC, background queue, or its own connection.
 *
 * SQL ledger schema is REVIEW ONLY until release approval. At present this
 * adapter fails closed on missing tables/writers and cannot mint live rewards.
 */
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import type {TrustedSoloIdentityV2} from './solo-encounter-persistence';
import type {
 SoloRewardReceiptV2,SoloRewardGrantV2,SoloRewardSettlementStoreV2,
} from './solo-reward-settlement';

export interface CombatV2SqlQueryResult<Row> { readonly rows:readonly Row[]; }
export interface CombatV2RewardSqlTransaction {
 query<Row=Record<string,unknown>>(sql:string,params?:readonly unknown[]):Promise<CombatV2SqlQueryResult<Row>>;
}
export interface CombatV2PinnedSqlClient extends CombatV2RewardSqlTransaction {
 release():void;
}
export interface CombatV2SqlPool {
 connect():Promise<CombatV2PinnedSqlClient>;
}
export interface CombatV2RewardGrantWriteProof {
 readonly grantSourceId:string;
 readonly kind:SoloRewardGrantV2['kind'];
 readonly resourceId:string;
 readonly amount:number;
}
export interface CombatV2RewardInboxWriteProof {
 readonly sourceKey:string;
 readonly accountId:string;
 readonly characterId:string;
}
export interface CombatV2RewardWriters {
 /** Implement with audited transaction-local source-unique grant ledgers.
  * Each call must return the exact durable grant-source write/readback proof.
  * Any error or missing proof MUST rollback; never silently succeed. */
 applyGrant(tx:CombatV2RewardSqlTransaction,scope:TrustedSoloIdentityV2,
  grant:SoloRewardGrantV2):Promise<CombatV2RewardGrantWriteProof>;
 /** Exactly one Inbox message under receipt.sourceKey, in the SAME transaction. */
 appendInbox(tx:CombatV2RewardSqlTransaction,scope:TrustedSoloIdentityV2,
  receipt:SoloRewardReceiptV2):Promise<CombatV2RewardInboxWriteProof>;
}
export interface CombatV2RewardSqlStoreDeps {
 readonly pool:CombatV2SqlPool;
 readonly writers:CombatV2RewardWriters;
 /** Explicitly server-approved policy versions; no implicit defaults. */
 readonly approvedPolicyIds:readonly string[];
 /** Hidden active-character Gold-only projection rehearsal; never enabled by public routes. */
 readonly canonicalGoldReviewOnly?:true;
}
interface LockedSnapshotRow {
 readonly account_id:string; readonly character_id:string;
 readonly snapshot_digest:string;readonly payload:unknown;
}
interface LockedRewardRow {readonly receipt:SoloRewardReceiptV2;}
const identifier=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&
 x.length<=128&&/^[a-zA-Z0-9:_-]+$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=(reason:string):never=>{throw Error('combat_v2_reward_sql_'+reason);};
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x)) as T;
function validateReceipt(scope:TrustedSoloIdentityV2,receipt:SoloRewardReceiptV2){
 if(!receipt||receipt.schemaVersion!==1||
  receipt.encounterId!==scope.encounterId||
  receipt.accountId!==scope.accountId||
  receipt.characterId!==scope.characterId||
  receipt.sourceKey!=='combat-v2:solo:'+scope.encounterId||
  !identifier(receipt.policyId)||
  !sha(receipt.snapshotDigest)||!sha(receipt.outcomeDigest)||
  !sha(receipt.grantDigest)||!sha(receipt.receiptDigest)||
  !Array.isArray(receipt.grants)||receipt.grants.length<1||receipt.grants.length>32)
  fail('invalid_receipt');
 const {receiptDigest,...body}=receipt;
 if(enemyV2SnapshotDigest(body)!==receiptDigest||
  enemyV2SnapshotDigest(receipt.grants)!==receipt.grantDigest)
  fail('invalid_digest');
 const unique=new Set<string>();
 receipt.grants.forEach((g,i)=>{
  if(!g||!['gold','skill_xp','companion_essence','material'].includes(g.kind)||
   !identifier(g.resourceId)||!Number.isSafeInteger(g.amount)||g.amount<1||
   g.grantSourceId!==receipt.sourceKey+':'+i)
   fail('invalid_grant');
  const key=g.kind+':'+g.resourceId;
  if(unique.has(key))fail('duplicate_grant');
  unique.add(key);
 });
}
function validateScope(scope:TrustedSoloIdentityV2){
 if(!scope||!identifier(scope.encounterId)||
  !identifier(scope.accountId)||!identifier(scope.characterId))
  fail('invalid_scope');
}
function checkSnapshot(scope:TrustedSoloIdentityV2,row:LockedSnapshotRow|undefined,
 receipt:SoloRewardReceiptV2){
 if(!row)throw Error('combat_v2_reward_sql_snapshot_missing');
 if(row.account_id!==scope.accountId||row.character_id!==scope.characterId||
  row.snapshot_digest!==receipt.snapshotDigest||
  !row.payload||typeof row.payload!=='object'||
  (row.payload as {snapshotDigest?:string}).snapshotDigest!==receipt.snapshotDigest)
  fail('snapshot_provenance_conflict');
}
// Match the deployed legacy account-save lock before taking any encounter lock.
// UUID normalization matches the deployed function's uuid parameter rendering.
const LOCK_ACCOUNT=
 `select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::uuid,0))`;
const SELECT_SNAPSHOT=
`select account_id::text as account_id, character_id::text as character_id,
        snapshot_digest,payload
   from private.combat_v2_solo_snapshots_v1
  where encounter_id=$1 for update`;
const SELECT_EXISTING=
`select receipt from private.combat_v2_solo_reward_receipts_v1
  where encounter_id=$1 for update`;
const SELECT_READ=
`select r.receipt from private.combat_v2_solo_reward_receipts_v1 r
  join private.combat_v2_solo_snapshots_v1 s
    on s.encounter_id=r.encounter_id
 where r.encounter_id=$1 and r.account_id=$2::uuid
   and r.character_id=$3::uuid
   and s.account_id=$2::uuid and s.character_id=$3::uuid`;
// Review-only: use the same three projections as the existing market settlement.
 // The enclosing encounter receipt is the unique source ledger for this Gold-only path.
 // No standalone credit API exists. Every write and Inbox/receipt must share this transaction.
const GOLD_STATE=`select character_id::text as character_id, revision::text as revision,
 state#>>'{character,id}' as snapshot_id,
 jsonb_typeof(state#>'{character,gold}') as gold_type,
 state#>>'{character,gold}' as gold
 from public.online_game_states where account_id=$1::uuid for update`;
const GOLD_WALLET=`select gold::text as gold from public.character_wallets
 where character_id=$1::uuid for update`;
const GOLD_PROFILE=`select gold::text as gold from public.characters
 where id=$1::uuid and account_id=$2::uuid for update`;
const GOLD_WALLET_WRITE=`update public.character_wallets set gold=$2::bigint,updated_at=now()
 where character_id=$1::uuid and gold=$3::bigint returning gold::text as gold`;
const GOLD_PROFILE_WRITE=`update public.characters set gold=$3::bigint,updated_at=now()
 where id=$1::uuid and account_id=$2::uuid and gold=$4::bigint returning gold::text as gold`;
const GOLD_STATE_WRITE=`update public.online_game_states
 set state=jsonb_set(state,'{character,gold}',to_jsonb($3::bigint),false),
 revision=revision+1,updated_at=now()
 where account_id=$1::uuid and character_id=$2::uuid and revision=$4::bigint
 and state#>>'{character,id}'=$2::text and state#>>'{character,gold}'=$5
 returning state#>>'{character,gold}' as gold,revision::text as revision`;
type GoldRow={gold:string};
type GoldStateRow=GoldRow&{character_id:string;snapshot_id:string;gold_type:string;revision:string};
const MAX_SAFE=BigInt(Number.MAX_SAFE_INTEGER);
function checkedGold(value:unknown):bigint{
 if(typeof value!=='string'||! /^(0|[1-9][0-9]{0,15})$/.test(value))
  throw Error('combat_v2_reward_sql_gold_invalid_numeric');
 const n=BigInt(value);
 if(n>MAX_SAFE)fail('gold_unsafe_numeric');
 return n;
}
async function creditCanonicalGoldReview(
 tx:CombatV2RewardSqlTransaction,scope:TrustedSoloIdentityV2,grant:SoloRewardGrantV2,
):Promise<CombatV2RewardGrantWriteProof>{
 if(grant.kind!=='gold'||grant.resourceId!=='gold'||grant.grantSourceId!=='combat-v2:solo:'+scope.encounterId+':0')
  fail('gold_review_requires_single_canonical_grant');
 const state=await tx.query<GoldStateRow>(GOLD_STATE,[scope.accountId]);
 const row=state.rows[0];
 if(state.rows.length!==1||!row||row.character_id!==scope.characterId||
  row.snapshot_id!==scope.characterId||row.gold_type!=='number')
  throw Error('combat_v2_reward_sql_gold_active_identity_unverified');
 const previous=checkedGold(row.gold),revision=checkedGold(row.revision);
 const next=previous+BigInt(grant.amount);
 if(next>MAX_SAFE||revision>=MAX_SAFE)fail('gold_overflow');
 const wallet=await tx.query<GoldRow>(GOLD_WALLET,[scope.characterId]);
 const profile=await tx.query<GoldRow>(GOLD_PROFILE,[scope.characterId,scope.accountId]);
 if(wallet.rows.length!==1||profile.rows.length!==1||
    checkedGold(wallet.rows[0].gold)!==previous||checkedGold(profile.rows[0].gold)!==previous)
  fail('gold_projection_mismatch');
 const amount=String(next),before=String(previous);
 const w=await tx.query<GoldRow>(GOLD_WALLET_WRITE,[scope.characterId,amount,before]);
 if(w.rows.length!==1||w.rows[0].gold!==amount)fail('gold_wallet_write_mismatch');
 const p=await tx.query<GoldRow>(GOLD_PROFILE_WRITE,[scope.characterId,scope.accountId,amount,before]);
 if(p.rows.length!==1||p.rows[0].gold!==amount)fail('gold_character_write_mismatch');
 const g=await tx.query<GoldStateRow>(GOLD_STATE_WRITE,[scope.accountId,scope.characterId,amount,String(revision),before]);
 if(g.rows.length!==1||g.rows[0].gold!==amount||g.rows[0].revision!==String(revision+1n))
  fail('gold_snapshot_write_mismatch');
 return {grantSourceId:grant.grantSourceId,kind:grant.kind,resourceId:grant.resourceId,amount:grant.amount};
}
const INSERT_RECEIPT=
`insert into private.combat_v2_solo_reward_receipts_v1
 (encounter_id,account_id,character_id,source_key,snapshot_digest,
  outcome_digest,grant_digest,receipt_digest,policy_id,receipt)
 values ($1,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9,$10::jsonb)`;
/** Pinned transaction. Never implement this with sequential Supabase REST RPCs. */
export function transactionalSoloRewardStoreV2(
 deps:CombatV2RewardSqlStoreDeps,
):SoloRewardSettlementStoreV2{
 if(!deps?.pool||typeof deps.pool.connect!=='function'||
  !deps.writers||typeof deps.writers.applyGrant!=='function'||
  typeof deps.writers.appendInbox!=='function'||
  !Array.isArray(deps.approvedPolicyIds)||!deps.approvedPolicyIds.length||
  deps.approvedPolicyIds.some(value=>!identifier(value)))
  fail('missing_approved_transaction_dependencies');
 // Snapshot server configuration before any asynchronous transaction work.
 const approvedPolicyIds=new Set(deps.approvedPolicyIds);
 const pool=deps.pool;
 const canonicalGoldReviewOnly=deps.canonicalGoldReviewOnly===true;
 const applyGrant=deps.writers.applyGrant.bind(deps.writers);
 const appendInbox=deps.writers.appendInbox.bind(deps.writers);
 return {
  async load(requestScope){
   validateScope(requestScope);
   const scope=clone(requestScope);
   validateScope(scope);
   const tx=await pool.connect();
   try{
    const r=await tx.query<LockedRewardRow>(SELECT_READ,[
     scope.encounterId,scope.accountId,scope.characterId]);
    if(r.rows.length>1)fail('duplicate_ledger_rows');
    if(!r.rows.length)return null;
    validateReceipt(scope,r.rows[0].receipt);
    return clone(r.rows[0].receipt);
   }finally{tx.release();}
  },
  async commitOnce(requestScope,requestReceipt){
   validateScope(requestScope);
   validateReceipt(requestScope,requestReceipt);
   // A mutable caller object must never change the validated plan during an await.
   const scope=clone(requestScope),receipt=clone(requestReceipt);
   validateScope(scope);
   validateReceipt(scope,receipt);
   const tx=await pool.connect();
   let transactionStarted=false;
   try{
    await tx.query('BEGIN');
    transactionStarted=true;
    // Serialize with the existing account save and cross-character writers first.
    // Never acquire the encounter row before this account lock.
    await tx.query(LOCK_ACCOUNT,[scope.accountId]);
    // Every contender for the same encounter then locks this row.
    const snapshots=await tx.query<LockedSnapshotRow>(SELECT_SNAPSHOT,[scope.encounterId]);
    if(snapshots.rows.length!==1)fail('snapshot_missing_or_duplicate');
    checkSnapshot(scope,snapshots.rows[0],receipt);
    const previous=await tx.query<LockedRewardRow>(SELECT_EXISTING,[scope.encounterId]);
    if(previous.rows.length>1)fail('duplicate_ledger_rows');
    if(previous.rows.length){
     const saved=previous.rows[0].receipt;
     validateReceipt(scope,saved);
     if(saved.snapshotDigest!==receipt.snapshotDigest||
      saved.outcomeDigest!==receipt.outcomeDigest)
      fail('conflicting_outcome');
     await tx.query('COMMIT');
     transactionStarted=false;
     return clone(saved); // preserve original policy after rotations/retries
    }
    if(!approvedPolicyIds.has(receipt.policyId))
     fail('policy_not_approved');
    // Expose only a scoped query facade: grant writers cannot release the
    // pinned client or control transaction lifetime (BEGIN/COMMIT/ROLLBACK).
    const grantTx:CombatV2RewardSqlTransaction={
     query:<Row=Record<string,unknown>>(sql:string,params?:readonly unknown[])=>{
       if(typeof sql!=='string'||!sql.trim()||
         /(?:;|--|\/\*|\*\/)/.test(sql)||
         /^\s*(?:begin|commit|rollback|abort|end|savepoint|release|start\s+transaction|prepare\s+transaction|set\s+(?:local\s+|session\s+)?transaction)\b/i.test(sql))
       fail('writer_transaction_control_forbidden');
      return tx.query<Row>(sql,params);
     },
    };
    // The review path is deliberately Gold-only: never mix real projection writes
    // with an unapproved XP/Essence/material writer. The receipt is the unique source.
    if(canonicalGoldReviewOnly&&(receipt.grants.length!==1||receipt.grants[0].kind!=='gold'||receipt.grants[0].resourceId!=='gold'))
     fail('gold_review_requires_single_canonical_grant');
    // Every grant + Inbox call MUST use the same pinned transaction.
    for(const grant of receipt.grants){
     const proof=canonicalGoldReviewOnly
      ?await creditCanonicalGoldReview(grantTx,scope,grant)
      :await applyGrant(grantTx,clone(scope),clone(grant));
     if(!proof||proof.grantSourceId!==grant.grantSourceId||
      proof.kind!==grant.kind||proof.resourceId!==grant.resourceId||
      proof.amount!==grant.amount)
      fail('grant_write_not_verified');
    }
    const inboxProof=await appendInbox(grantTx,clone(scope),clone(receipt));
    if(!inboxProof||inboxProof.sourceKey!==receipt.sourceKey||
     inboxProof.accountId!==scope.accountId||
     inboxProof.characterId!==scope.characterId)
     fail('inbox_write_not_verified');
    await tx.query(INSERT_RECEIPT,[
     receipt.encounterId,receipt.accountId,receipt.characterId,
     receipt.sourceKey,receipt.snapshotDigest,receipt.outcomeDigest,
     receipt.grantDigest,receipt.receiptDigest,receipt.policyId,
     JSON.stringify(receipt),
    ]);
    await tx.query('COMMIT');
    transactionStarted=false;
    return clone(receipt);
   }catch(error){
    if(transactionStarted)try{await tx.query('ROLLBACK');}catch{
     // Preserve original failure; never report a successful settlement.
    }
    throw error;
   }finally{
    tx.release();
   }
  },
 };
}
