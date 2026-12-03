/** PRIVATE, UNMOUNTED, review-only transaction adapter. Caller must supply
 * the original trusted server simulation AND a privileged gameplay commit
 * on this exact pinned SQL connection. No REST, public route or delayed award.
 * Legacy gameplay's skill awards are NOT credited again in this adapter.
 */
import type {CombatV2SqlPool,CombatV2RewardSqlTransaction} from '../../combat/v2/solo-reward-transactional-store';
import {previewOnlineGameCareerBatchV2,type TrustedCareerBatchOriginalResultV2,type OnlineCareerBatchAwardPreviewV2} from './online-career-batch-review';
import type {TrustedCombinedGameCommandV2} from './combined-game-proofs-v2';
import {recoverCommittedCareerProofV2,type PersistedCareerProofRowV2} from './committed-game-proof-v2';
import {projectServerSettlementV2} from './settlement-journal-preview';
const fail=(r:string):never=>{throw Error('career_batch_sql_v2_'+r);};
const safe=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const readInt=(v:unknown):number=>{
 if(typeof v!=='string'||! /^(0|[1-9][0-9]*)$/.test(v)||!safe(Number(v)))throw Error('career_batch_sql_v2_invalid_numeric');
 return Number(v);
};
type LinkedReceipt={account_id:string;action:string;idempotency_key:string;request_hash:string;version:string;character_id:string;account_echo:string;version_type:string};
type SourceRow=PersistedCareerProofRowV2&{post_activation:boolean};
type AwardRow={character_id:string;xp:string;profession_id:string|null;profession_xp:string;fingerprint:string;progression_version:number};
export async function settleOnlineCareerBatchSqlReviewV2(
 pool:CombatV2SqlPool,command:TrustedCombinedGameCommandV2,original:TrustedCareerBatchOriginalResultV2,
 commitGameplay:(tx:CombatV2RewardSqlTransaction)=>Promise<void>,enabled=false,
){
 if(enabled!==true)fail('disabled');
 // Freeze the independently validated source plan before starting any awaits
 // against the database. All numeric awards are derived, never caller deltas.
 const plan=await previewOnlineGameCareerBatchV2(command,original);
 if(!plan.awards.length)fail('no_reward_sources');
 const tx=await pool.connect();let started=false;
 try{
  await tx.query('BEGIN');started=true;
  await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::uuid,0))",[plan.accountId]);
  const game=await tx.query<{revision:string;character_id:string;snapshot_id:string}>(`select revision::text,character_id::text,state#>>'{character,id}' as snapshot_id from public.online_game_states
    where account_id=$1::uuid for update`,[plan.accountId]);
  const g=game.rows[0];
  if(game.rows.length!==1||!g)throw Error('career_batch_sql_v2_save_missing');
  const owner=await tx.query(`select id from public.characters where id=$1::uuid and account_id=$2::uuid for update`,[plan.characterId,plan.accountId]);
  if(owner.rows.length!==1)fail('owner_mismatch');
  const bank=await tx.query<{xp:string;activation_valid:boolean}>(`select o.overall_character_xp::text as xp,
    (o.progression_version=1 and o.activated_at=b.activated_at and b.activated_at=m.activated_at and o.activated_at<=clock_timestamp()
     and b.migration_game_revision<=$3::bigint and m.source_revision=b.migration_game_revision
     and a.fingerprint=m.receipt_digest and a.overall_character_xp_delta<=o.overall_character_xp) as activation_valid
    from private.character_career_progress_v2 o
    join private.character_skill_banks_v2 b on b.character_id=o.character_id
    join private.character_skill_bank_backfills_v2 m on m.account_id=$2::uuid
    join private.character_career_awards_v2 a on a.character_id=o.character_id and a.source_kind='migration_backfill'
      and a.source_id='skill-bank-backfill:'||o.character_id::text
    where o.character_id=$1::uuid for update of o`,[plan.characterId,plan.accountId,String(plan.expectedGameRevision-1)]);
  const balance=bank.rows[0];
  if(bank.rows.length!==1||!balance||balance.activation_valid!==true)throw Error('career_batch_sql_v2_bank_not_activated');
  const priorXp=readInt(balance.xp);
  const readLink=()=>tx.query<LinkedReceipt>(`select account_id::text,action,idempotency_key,response->>'requestHash' as request_hash,
    response#>>'{result,version}' as version,jsonb_typeof(response#>'{result,version}') as version_type,
    response#>>'{result,state,character,id}' as character_id,response#>>'{result,accountId}' as account_echo
    from public.server_action_receipts where account_id=$1::uuid and action='online_game_v1' and idempotency_key=$2 for update`,[plan.accountId,plan.requestId]);
  const prior=await readLink();
  if(prior.rows.length>1)fail('duplicate_game_receipt');
  const replay=prior.rows.length===1;
  if(!replay){
   if(g.character_id!==plan.characterId||g.snapshot_id!==plan.characterId||readInt(g.revision)!==plan.expectedGameRevision-1)fail('stale_game_revision');
   // The callback is a trusted internal commit port, not a user-supplied SQL
   // endpoint. Scope facade disallows transaction control and multi-statements.
   const facade:CombatV2RewardSqlTransaction={query:<Row=Record<string,unknown>>(sql:string,params?:readonly unknown[])=>{
    if(typeof sql!=='string'||!sql.trim()||/;|--|\/\*|\*\//.test(sql)||/^\s*(begin|commit|rollback|abort|end|savepoint|release|start|prepare|set)\b/i.test(sql))fail('commit_control_forbidden');
    return tx.query<Row>(sql,params);
   }};
   await commitGameplay(facade);
   const after=await tx.query<{revision:string;character_id:string;snapshot_id:string}>(`select revision::text,character_id::text,state#>>'{character,id}' as snapshot_id from public.online_game_states where account_id=$1::uuid`,[plan.accountId]);
   const a=after.rows[0];
   if(after.rows.length!==1||!a||a.revision!==String(plan.expectedGameRevision)||a.character_id!==plan.characterId||a.snapshot_id!==plan.characterId)
    fail('game_commit_not_verified');
  }else if(readInt(g.revision)<plan.expectedGameRevision)fail('replay_revision_invalid');
  const linked=await readLink(),l=linked.rows[0];
  if(linked.rows.length!==1||!l||l.account_id!==plan.accountId||l.account_echo!==plan.accountId||
    l.action!=='online_game_v1'||l.idempotency_key!==plan.requestId||l.request_hash!==plan.requestHash||
    l.version_type!=='number'||l.version!==String(plan.expectedGameRevision)||l.character_id!==plan.characterId)
    throw Error('career_batch_sql_v2_game_receipt_mismatch');
  if(!replay){
   for(const a of plan.awards){
    // No ON CONFLICT: partial or colliding proof/award must roll back gameplay.
    await tx.query(`insert into private.online_career_reward_sources_v2
      (source_kind,source_id,account_id,request_id,request_hash,segment_index,expected_game_revision,character_id,profession_id,claimed_elapsed_seconds,base_effort_seconds,difficulty_basis_points)
      values ($1,$2,$3::uuid,$4,$5,$6,$7::bigint,$8::uuid,$9,$10,$11,$12)`,
      [a.sourceKind,a.sourceId,plan.accountId,plan.requestId,plan.requestHash,a.segmentIndex,String(plan.expectedGameRevision),plan.characterId,a.professionId,a.claimedElapsedSeconds,a.baseEffortSeconds,a.difficultyBasisPoints]);
   }
  }
  const sources=await tx.query<SourceRow>(`select s.source_kind,s.source_id,s.account_id::text,s.request_id,s.request_hash,s.segment_index,
    s.expected_game_revision::text,s.character_id::text,s.profession_id,s.claimed_elapsed_seconds,s.base_effort_seconds,s.difficulty_basis_points,
    s.completed_at::text,(s.completed_at>o.activated_at and s.completed_at<=clock_timestamp()) as post_activation
    from private.online_career_reward_sources_v2 s join private.character_career_progress_v2 o on o.character_id=s.character_id
    where s.account_id=$1::uuid and s.request_id=$2 order by s.segment_index for update of s`,[plan.accountId,plan.requestId]);
  if(sources.rows.length!==plan.awards.length)fail('source_batch_incomplete');
  let total=0;
  for(let i=0;i<plan.awards.length;i++){
   const a:OnlineCareerBatchAwardPreviewV2=plan.awards[i],s=sources.rows[i];
   if(!s||s.post_activation!==true||s.source_kind!==a.sourceKind||s.source_id!==a.sourceId||
      s.segment_index!==a.segmentIndex||s.profession_id!==a.professionId||s.claimed_elapsed_seconds!==a.claimedElapsedSeconds||
      s.base_effort_seconds!==a.baseEffortSeconds||s.difficulty_basis_points!==a.difficultyBasisPoints)
    fail('source_mismatch');
   const recovered=recoverCommittedCareerProofV2({...s,expected_game_revision:readInt(s.expected_game_revision)},{
     accountId:l.account_id,action:'online_game_v1',requestId:l.idempotency_key,requestHash:l.request_hash,
     committedRevision:readInt(l.version),committedCharacterId:l.character_id});
   const award=projectServerSettlementV2(recovered);
   if(award.award.overallCharacterXp!==a.proposedOverallCharacterXp||award.characterId!==plan.characterId)fail('award_mismatch');
   if(!replay)await tx.query(`insert into private.character_career_awards_v2
    (source_kind,source_id,character_id,progression_version,overall_character_xp_delta,profession_id,profession_xp_delta,fingerprint)
    values ($1,$2,$3::uuid,1,$4::bigint,$5,0,$6)`,[a.sourceKind,a.sourceId,plan.characterId,String(a.proposedOverallCharacterXp),a.professionId,a.sourceFingerprint]);
   const verified=await tx.query<AwardRow>(`select character_id::text,overall_character_xp_delta::text as xp,profession_id,
     profession_xp_delta::text as profession_xp,fingerprint,progression_version
     from private.character_career_awards_v2 where source_kind=$1 and source_id=$2 for update`,[a.sourceKind,a.sourceId]);
   const v=verified.rows[0];
   if(verified.rows.length!==1||!v||v.character_id!==plan.characterId||v.xp!==String(a.proposedOverallCharacterXp)||
     v.profession_id!==a.professionId||v.profession_xp!=='0'||v.fingerprint!==a.sourceFingerprint||v.progression_version!==1)fail('award_readback_mismatch');
   total+=a.proposedOverallCharacterXp;
  }
  if(total!==plan.totalOverallCharacterXp||!safe(total))fail('total_mismatch');
  if(!replay){
   if(!safe(priorXp+total))fail('overall_xp_overflow');
   const write=await tx.query<{xp:string}>(`update private.character_career_progress_v2 set overall_character_xp=$2::bigint,updated_at=now()
    where character_id=$1::uuid and overall_character_xp=$3::bigint returning overall_character_xp::text as xp`,
    [plan.characterId,String(priorXp+total),String(priorXp)]);
   if(write.rows.length!==1||write.rows[0].xp!==String(priorXp+total))fail('overall_readback_mismatch');
  }
  await tx.query('COMMIT');started=false;
  return {status:replay?'replayed' as const:'applied' as const,overallXpAwarded:total,sourceCount:plan.awards.length};
 }catch(e){if(started)try{await tx.query('ROLLBACK')}catch{}throw e;}finally{tx.release();}
}
