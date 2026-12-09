/** Private persisted solo encounter review. Reservation compilation occurs
 * inside the existing account/save/build lock. Settlement reads ONLY the
 * immutable reservation, never a new choice, current gear or caller outcome.
 * This module is not mounted. The schema deliberately cannot credit players. */
import {createHash} from 'node:crypto';
import {projectFrozenChoiceLiveEquipmentV2} from './choice-loadout-live-equipment';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {prepareChoiceEncounterV2,type ChoiceEnemySource} from '../src/server/combat/v2/choice-progression-engine-authority';
import {simulateCombatWithServerAuthoritiesV2} from '../src/server/combat/engine-v2-review';
import {transactionalChoiceLoadoutsV2,type ChoiceLoadoutSqlDepsV2,type LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {CombatV2RewardSqlTransaction} from '../src/server/combat/v2/solo-reward-transactional-store';
import type {CombatInput} from '../src/server/combat/types';

const fail=(code:string):never=>{throw Error('choice_encounter_ledger_'+code);};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id=/^[A-Za-z0-9_:-]{1,128}$/;
const sha=/^[0-9a-f]{64}$/;
type Scope={accountId:string;characterId:string;reservationId:string};
type Request=Scope&{actorId:string;encounter:Omit<CombatInput,'players'>;enemySources:readonly ChoiceEnemySource[]};
type Frozen={schema:'choice-encounter-review-v1';requestDigest:string;source:LockedChoiceEncounterV2;
 input:CombatInput;enemySources:readonly ChoiceEnemySource[];equipmentDigest:string;compiledDigest:string;effectDigest:string;digest:string};
type Receipt=Scope&{snapshotDigest:string;victory:boolean;reason:string;durationMs:number;eventDigest:string;
 playerHp:number;playerMaxHp:number;enemyHp:number;rewardStatus:'not_granted';digest:string};
type Row={request_digest:string;snapshot_digest:string;payload:Frozen};
type OutcomeRow={outcome_digest:string;receipt:Receipt};
const cloneJson=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
function assertScope(scope:Scope){if(!uuid.test(scope.accountId)||!uuid.test(scope.characterId)||!id.test(scope.reservationId))fail('scope');}
function verifyFrozen(row:Row,scope:Scope){
 const f=row?.payload;if(!f)return fail('not_found');
 const {digest:hash,...body}=f;
 if(f.schema!=='choice-encounter-review-v1'||!sha.test(hash)||hash!==row.snapshot_digest||f.requestDigest!==row.request_digest||
  digest(body)!==hash||f.source.reservationId!==scope.reservationId||f.source.accountId!==scope.accountId||f.source.characterId!==scope.characterId||
  f.input.players.length!==1||f.input.players[0].id!==f.source.selected.source.actorId||
  !sha.test(f.equipmentDigest)||!sha.test(f.compiledDigest)||!sha.test(f.effectDigest))return fail('snapshot_integrity');
 const {digest:sourceDigest,...source}=f.source;if(digest(source)!==sourceDigest)return fail('choice_integrity');
 return f;
}
function verifyReceipt(row:OutcomeRow,f:Frozen,scope:Scope){
 const r=row.receipt,{digest:hash,...body}=r;
 if(hash!==row.outcome_digest||digest(body)!==hash||r.accountId!==scope.accountId||r.characterId!==scope.characterId||r.reservationId!==scope.reservationId||
  r.snapshotDigest!==f.digest||r.rewardStatus!=='not_granted'||!sha.test(r.eventDigest))return fail('receipt_integrity');
 return r;
}
export function createChoiceEncounterReviewLedgerV2(deps:ChoiceLoadoutSqlDepsV2,reviewOnly=false){
 if(reviewOnly!==true||process.env.NODE_ENV==='production')return fail('disabled');
 const choices=transactionalChoiceLoadoutsV2(deps);
 async function locked<T>(scope:Scope,run:(tx:CombatV2RewardSqlTransaction)=>Promise<T>){
  assertScope(scope);const tx=await deps.pool.connect();let open=false;
  try{await tx.query('BEGIN');open=true;
   await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::uuid,0))",[scope.accountId]);
   const owner=await tx.query('select id from public.characters where id=$1::uuid and account_id=$2::uuid for update',[scope.characterId,scope.accountId]);
   if(owner.rows.length!==1)fail('ownership');
   const result=await run(tx);await tx.query('COMMIT');open=false;return cloneJson(result);
  }catch(e){if(open)try{await tx.query('ROLLBACK');}catch{}throw e;}finally{tx.release();}
 }
 async function readFrozen(tx:CombatV2RewardSqlTransaction,scope:Scope){
  const q=await tx.query<Row>('select request_digest,snapshot_digest,payload from private.combat_v2_choice_encounters_review_v1 where reservation_id=$1 and account_id=$2::uuid and character_id=$3::uuid for update',[scope.reservationId,scope.accountId,scope.characterId]);
  if(q.rows.length>1)return fail('duplicate_snapshot');
  return q.rows.length?verifyFrozen(q.rows[0],scope):null;
 }
 const retry=async(scope:Scope,requestDigest:string)=>locked(scope,async tx=>{
  const existing=await readFrozen(tx,scope);if(existing&&existing.requestDigest!==requestDigest)fail('request_conflict');return existing;
 });
 return {
  /** All encounter content and the seed must come from the trusted server's
   * catalog and random source, not a public request. Stable reservation IDs
   * allow a lost response to retrieve the original frozen build. */
  async reserve(request:Request){
   const req=cloneJson(request);assertScope(req);
   if(!id.test(req.actorId)||!req.encounter.seed||req.encounter.seed.length>256||req.encounter.enemies.length!==1||req.enemySources.length!==1||
    !Number.isSafeInteger(req.encounter.maxDurationMs)||req.encounter.maxDurationMs!<1000||req.encounter.maxDurationMs!>180000||
    req.encounter.initialPlayerState!==undefined||req.encounter.enemyDamageProfile!==undefined)return fail('encounter_scope');
   const requestDigest=digest(req);
   const prior=await retry(req,requestDigest);if(prior)return {reservation:prior,duplicate:true};
   let frozen:Frozen|undefined;
   try{
    await choices.freezeSelectedForEncounter(req.accountId,req.characterId,{reservationId:req.reservationId,actorId:req.actorId,
     async persist(tx,source,game){
      const projection=projectFrozenChoiceLiveEquipmentV2(game,source,req.accountId);
      const input:CombatInput={...req.encounter,players:[projection.actor]};
      // Compile using the persisted source, recording the exact post-tree
      // and effect digests. Nothing is exposed or credited here.
      let compiledDigest='',effectDigest='';
      prepareChoiceEncounterV2(input,[projection.source],req.enemySources,(_i,_p,_e,c,_g,e)=>{compiledDigest=c;effectDigest=e;return true;});
      const body={schema:'choice-encounter-review-v1' as const,requestDigest,source,input,enemySources:req.enemySources,
       equipmentDigest:projection.evidenceDigest,compiledDigest,effectDigest};
      const snapshot:Frozen=cloneJson({...body,digest:digest(body)});
      const result=await tx.query<Row>('insert into private.combat_v2_choice_encounters_review_v1(reservation_id,account_id,character_id,request_digest,snapshot_digest,payload) values($1,$2::uuid,$3::uuid,$4,$5,$6::jsonb) on conflict(reservation_id) do nothing returning request_digest,snapshot_digest,payload',
       [req.reservationId,req.accountId,req.characterId,requestDigest,snapshot.digest,JSON.stringify(snapshot)]);
      if(result.rows.length!==1)return fail('reservation_conflict');
      frozen=verifyFrozen(result.rows[0],req);
      return frozen.source;
     }});
   }catch(e){
    // Concurrent identical requests can encounter the unique key. Return
    // only the matching committed row, not an arbitrary previous outcome.
    const committed=await retry(req,requestDigest);if(committed)return {reservation:committed,duplicate:true};throw e;
   }
   if(!frozen)return fail('reservation_write');return {reservation:frozen,duplicate:false};
  },
  async resolve(scope:Scope){
   return locked(scope,async tx=>{
    const f=await readFrozen(tx,scope);if(!f)return fail('not_found');
    const existing=await tx.query<OutcomeRow>('select outcome_digest,receipt from private.combat_v2_choice_outcomes_review_v1 where reservation_id=$1 and account_id=$2::uuid and character_id=$3::uuid',[scope.reservationId,scope.accountId,scope.characterId]);
    if(existing.rows.length>1)return fail('duplicate_outcome');
    if(existing.rows.length)return {receipt:verifyReceipt(existing.rows[0],f,scope),duplicate:true};
    const prepared=prepareChoiceEncounterV2(cloneJson(f.input),[cloneJson(f.source.selected.source)],cloneJson(f.enemySources),
     (_i,_p,_e,c,_g,e)=>c===f.compiledDigest&&e===f.effectDigest);
    const combat=simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:prepared.authority,aiPolicy:'tactical'});
    const body={reservationId:scope.reservationId,accountId:scope.accountId,characterId:scope.characterId,snapshotDigest:f.digest,
     victory:combat.victory,reason:combat.reason,durationMs:combat.durationMs,eventDigest:createHash('sha256').update(JSON.stringify(combat.events)).digest('hex'),
     playerHp:combat.players[0].hp,playerMaxHp:combat.players[0].definition.stats.maxHp,enemyHp:combat.enemies[0].hp,rewardStatus:'not_granted' as const};
    const receipt={...body,digest:digest(body)};
    const inserted=await tx.query<OutcomeRow>('insert into private.combat_v2_choice_outcomes_review_v1(reservation_id,account_id,character_id,snapshot_digest,outcome_digest,receipt) values($1,$2::uuid,$3::uuid,$4,$5,$6::jsonb) returning outcome_digest,receipt',
     [scope.reservationId,scope.accountId,scope.characterId,f.digest,receipt.digest,JSON.stringify(receipt)]);
    if(inserted.rows.length!==1)return fail('outcome_write');
    return {receipt:verifyReceipt(inserted.rows[0],f,scope),duplicate:false};
   });
  },
 };
}
