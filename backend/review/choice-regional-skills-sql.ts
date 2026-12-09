/** Disposable SQL integration for regional saved-skills combat. No production
 * host imports this file. Reuses the existing regional receipt, access, cadence
 * and result writers instead of adding a second gameplay reward ledger. */
import {createHash} from 'node:crypto';
import {rebasedCombatLevelFromLegacyLevel} from '../../apps/mobile/src/core/progression';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {transactionalChoiceLoadoutsV2,type ChoiceLoadoutSqlDepsV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {CombatV2SqlPool,CombatV2RewardSqlTransaction} from '../src/server/combat/v2/solo-reward-transactional-store';
import {regionalCombatCatalogEntryV1,resolveRegionalCombatV1,type RegionalCombatReservationV1,type RegionalCombatStoredResultV1} from '../src/server/combat/regional-combat-runtime-v1';
import type {RegionalGemSettlementRpcV1} from '../src/server/equipment/gems/regional-gem-settlement-v1';
import {prepareRegionalChoicePlayerReviewV2,createRegionalChoiceSkillPortReviewV2,REGIONAL_SKILLS_REVIEW_POLICY} from './choice-regional-skills-runtime';

const fail=(reason:string):never=>{throw Error('regional_choice_sql_'+reason);};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
type Start={accountId:string;characterId:string;requestId:string;encounterId:string};
type Row={reservation:RegionalCombatReservationV1;result:RegionalCombatStoredResultV1|null};
type Issuer={randomId:()=>string;randomSeed:()=>string};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const projection=`select jsonb_build_object(
 'receiptId',receipt_id,'accountId',account_id,'characterId',character_id,
 'requestId',request_id,'requestHash',request_hash,'encounterId',encounter_id,
 'zoneId',zone_id,'kind',encounter_kind,'contentId',content_id,'serverSeed',server_seed,
 'player',player_definition,'createdAtMs',floor(extract(epoch from created_at)*1000)
 ) as reservation,result from public.regional_combat_receipts_v1`;
const requestHash=(request:Start)=>createHash('sha256').update(JSON.stringify({characterId:request.characterId,encounterId:request.encounterId})).digest('hex');
function checkScope(accountId:string,id:string){if(!uuid.test(accountId)||!uuid.test(id))fail('scope');}
function checkReview(reviewOnly:boolean){if(reviewOnly!==true||process.env.NODE_ENV==='production')fail('disabled');}
async function readRow(tx:CombatV2RewardSqlTransaction,accountId:string,where:'request_id'|'receipt_id',value:string){
 const sql=projection+(where==='request_id'?' where account_id=$1::uuid and request_id=$2':' where account_id=$1::uuid and receipt_id=$2::uuid');
 const q=await tx.query<Row>(sql,[accountId,value]);
 if(q.rows.length>1)fail('duplicate_receipt');
 const row=q.rows[0];
 if(row&&(row.reservation.accountId!==accountId||!uuid.test(row.reservation.receiptId)||!uuid.test(row.reservation.characterId)))fail('scope');
 return row?clone(row):null;
}
async function withClient<T>(pool:CombatV2SqlPool,run:(tx:CombatV2RewardSqlTransaction)=>Promise<T>){
 const client=await pool.connect();try{return await run(client);}finally{client.release();}
}
/** Acquire the legacy regional lock BEFORE the choice store takes its
 * account/game locks, matching the existing tonic reservation lock order.
 * The wrapper does not own any commit; the choice store retains that boundary. */
function regionalPool(pool:CombatV2SqlPool,accountId:string):CombatV2SqlPool{
 return {async connect(){
  const client=await pool.connect();
  return {async query<Row>(sql:string,args:readonly unknown[]=[]){
   const result=await client.query<Row>(sql,args);
   if(sql==='BEGIN')try{
    await client.query("select pg_advisory_xact_lock(hashtextextended('regional-combat:'||$1::uuid,0))",[accountId]);
   }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
   return result;
  },release:()=>client.release()};
 }};
}
export function createRegionalChoiceSqlReviewV2(deps:ChoiceLoadoutSqlDepsV2,issuer:Issuer,rewards:RegionalGemSettlementRpcV1,reviewOnly=false){
 checkReview(reviewOnly);
 if(!deps?.pool||typeof issuer?.randomId!=='function'||typeof issuer.randomSeed!=='function'||typeof rewards?.rpc!=='function')return fail('dependencies');
 const byRequest=(r:Start)=>withClient(deps.pool,tx=>readRow(tx,r.accountId,'request_id',r.requestId));
 const byReceipt=(a:string,r:string)=>withClient(deps.pool,tx=>readRow(tx,a,'receipt_id',r));
 function matching(row:Row,request:Start){
  if(row.reservation.requestId!==request.requestId||row.reservation.requestHash!==requestHash(request)||
   row.reservation.characterId!==request.characterId||row.reservation.encounterId!==request.encounterId)fail('request_conflict');
  return clone(row.reservation);
 }
 return {
  async reserve(input:Start){
   checkReview(reviewOnly);const request=clone(input);
   checkScope(request.accountId,request.characterId);
   if(!/^[A-Za-z0-9_-]{8,128}$/.test(request.requestId))return fail('request_id');
   const encounter=regionalCombatCatalogEntryV1(request.encounterId);
   if(!encounter||encounter.kind==='regional_boss')return fail('encounter_unsupported');
   // A retry retrieves the original receipt before reading the current build.
   // Deleting/resetting a preset or changing gear cannot block a lost reply.
   const prior=await byRequest(request);if(prior)return {reservation:matching(prior,request),duplicate:true};
   const receiptId=issuer.randomId(),seed=issuer.randomSeed();checkScope(request.accountId,receiptId);
   if(typeof seed!=='string'||!seed||seed.length>128)return fail('seed');
   const choices=transactionalChoiceLoadoutsV2({...deps,pool:regionalPool(deps.pool,request.accountId)});
   let reserved:RegionalCombatReservationV1|undefined;
   try{
    await choices.freezeSelectedForEncounter(request.accountId,request.characterId,{reservationId:receiptId,actorId:request.characterId,async persist(tx,frozen,game){
     const existing=await readRow(tx,request.accountId,'request_id',request.requestId);
     if(existing){matching(existing,request);return fail('concurrent_retry');}
     // The actual released catalog/access function is checked inside the
     // same transaction as the choice and canonical equipment snapshot.
     const access=await tx.query<{access:{allowed:boolean;reason?:string}}>('select public.regional_combat_access_server_v1($1::uuid,$2::uuid,$3,$4,$5) as access',
      [request.accountId,request.characterId,encounter.zoneId,encounter.contentId,rebasedCombatLevelFromLegacyLevel(encounter.level)]);
     if(access.rows.length!==1||access.rows[0].access?.allowed!==true)return fail('encounter_locked');
     const projected=prepareRegionalChoicePlayerReviewV2(game,frozen,request.accountId,encounter.encounterId,seed,true);
     const player=projected.reservedSkillPlayer;if(!player)return fail('player');
     // Lock already held. Existing cadence and idempotency remain authoritative.
     // The choice transaction has already locked this exact gameplay revision.
     await tx.query('select public.reserve_regional_combat_server_v1($1::uuid,$2::uuid,$3,$4,$5::uuid,$6,$7,$8,$9,$10,$11::jsonb)',
      [request.accountId,request.characterId,request.requestId,requestHash(request),receiptId,encounter.encounterId,encounter.zoneId,encounter.kind,encounter.contentId,seed,JSON.stringify(player)]);
     const stored=await readRow(tx,request.accountId,'receipt_id',receiptId);
     if(!stored||stored.result!==null||stored.reservation.receiptId!==receiptId||stored.reservation.serverSeed!==seed||
       digest(stored.reservation.player)!==digest(player))return fail('reservation_readback');
     reserved=matching(stored,request);
     const port=createRegionalChoiceSkillPortReviewV2(()=>false,true);port.validate(reserved,encounter);
     return frozen;
    }});
   }catch(error){
    const raced=await byRequest(request);
    if(raced)return {reservation:matching(raced,request),duplicate:true};
    throw error;
   }
   if(!reserved)return fail('reservation_missing');
   return {reservation:clone(reserved),duplicate:false};
  },
  async resolve(accountId:string,receiptId:string){
   checkReview(reviewOnly);checkScope(accountId,receiptId);
   const row=await byReceipt(accountId,receiptId);if(!row)return fail('not_found');
   const frozen=clone(row.reservation),hash=digest(frozen);
   const port=createRegionalChoiceSkillPortReviewV2((receipt,evidence)=>
    digest(receipt)===hash&&digest(frozen.player.regionalSkillEvidence)===digest(evidence),true);
   if(frozen.player.regionalSkillPolicy===REGIONAL_SKILLS_REVIEW_POLICY){
    const encounter=regionalCombatCatalogEntryV1(frozen.encounterId);if(!encounter)return fail('catalog');
    port.validate(frozen,encounter);
   }
   // The independent proof is the actual persisted immutable receipt read
   // above, not a caller callback. Result commit uses the existing unique
   // regional receipt; the existing reward handoff retains its receipt key.
   return resolveRegionalCombatV1({reservedSkills:port,
    store:{async reserve(){return fail('resolve_only');},
     async load(id){if(id!==receiptId)return fail('scope');return clone(frozen);},
     async readResult(id){if(id!==receiptId)return fail('scope');return row.result?clone(row.result):undefined;},
     async commitResult(result){
      if(result.receiptId!==receiptId)return fail('scope');
      return withClient(deps.pool,async tx=>{
       // Preserve the existing receipt lock order, then lock the immutable
       // input row before committing the simulated outcome. A damaged or
       // replaced snapshot must not be paid using a previously read actor.
       await tx.query('BEGIN');
       try{
        await tx.query("select pg_advisory_xact_lock(hashtextextended('regional-combat-receipt:'||$1::uuid,0))",[receiptId]);
        const locked=await tx.query<Row>(projection+' where account_id=$1::uuid and receipt_id=$2::uuid for update',[accountId,receiptId]);
        if(locked.rows.length!==1||digest(clone(locked.rows[0].reservation))!==hash)return fail('reservation_changed');
        const q=await tx.query<{outcome:{duplicate:boolean;result:RegionalCombatStoredResultV1}}>('select public.commit_regional_combat_result_server_v1($1::uuid,$2::uuid,$3::jsonb) as outcome',[accountId,receiptId,JSON.stringify(result)]);
        if(q.rows.length!==1||q.rows[0].outcome?.result?.receiptId!==receiptId||digest(q.rows[0].outcome.result)!==digest(result))return fail('result_readback');
        await tx.query('COMMIT');
        return q.rows[0].outcome;
       }catch(error){await tx.query('ROLLBACK').catch(()=>{});throw error;}
      });
     }},
    authorizer:{async assertEncounterUnlocked(){return fail('resolve_only');},async loadVerifiedPlayer(){return fail('resolve_only');}},
    rewards,randomId:issuer.randomId,randomSeed:issuer.randomSeed,nowMs:Date.now,
   },{accountId,receiptId});
  },
 };
}
