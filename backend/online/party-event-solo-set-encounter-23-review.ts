/** Private, nonpaying fresh solo combat review using the actual published
 * build and canonical regional encounter catalogue. Does not replace idle
 * hunt simulation, story-boss resolver or released regional reward paths.
 * A reservation freezes equipment and seed exactly once; result replay
 * never reloads current gear or runs the RNG again.
 */
import {randomUUID} from 'node:crypto';
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {CombatInput} from '../src/server/combat/types';
import {simulateCombatWithServerAuthoritiesV2} from '../src/server/combat/engine-v2-review';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {issueEquipmentV2TraitAuthority,type VerifiedV2EquipmentEffectSource} from '../src/server/combat/v2/equipment-trait-engine-authority';
import {issueSoloPartyReactiveSetAuthority23,type PartyReactiveSetSource23} from '../src/server/party/weekly-party-set-runtime-23-review';
import {regionalCombatCatalogEntryV1,buildRegionalCombatEnemyV1} from '../src/server/combat/regional-combat-runtime-v1';
import {readOrdinaryPartyPublishedLoadout23} from './party-event-published-loadout-23-review';
export const PARTY_SOLO_SET_ENCOUNTER_23_RELEASED=false;
const version='party-solo-set-encounter-23-review' as const;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
function fail(reason:string):never{throw Error('party_solo_set_encounter_23_'+reason);}
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
interface Scope{readonly accountId:string;readonly characterId:string;readonly revision:number;readonly encounterId:string;readonly requestId:string}
interface Snapshot extends Scope{version:typeof version;id:string;input:CombatInput;equipment:VerifiedV2EquipmentEffectSource;reactiveSet:PartyReactiveSetSource23|null}
interface Row extends Record<string,unknown>{id:string;character_id:string;encounter_id:string;game_revision:string;snapshot:unknown;snapshot_digest:string}
interface Result{
 version:typeof version;reservationId:string;reason:'victory'|'wipe'|'timeout';durationMs:number;victory:boolean;
 playerHp:number;enemyHp:number;damageDone:number;healingDone:number;
 eventDigest:string;setTriggers:number;
}
export async function reviewFreshSoloPartySetEncounter23(pool:ChestPoolV70,ports:{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 resolveEntropyKey(version:string):Uint8Array;
},scope:Scope,qaEnabled=false){
 if(!qaEnabled||PARTY_SOLO_SET_ENCOUNTER_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope||!uuid(scope.accountId)||!uuid(scope.characterId)||!Number.isSafeInteger(scope.revision)||scope.revision<1||
  typeof scope.requestId!=='string'||!/^[A-Za-z0-9:_-]{8,128}$/.test(scope.requestId)||
  typeof scope.encounterId!=='string'||typeof ports?.verifyDisposableFixture!=='function'||
  typeof ports.resolveEntropyKey!=='function')fail('invalid_scope');
 const entry=regionalCombatCatalogEntryV1(scope.encounterId);
 // Regional boss rewards use a separate story engine; do not imply that
 // reviewing its fallback enemy would validate the live boss mode.
 if(!entry||!['standard','elite'].includes(entry.kind))fail('unsupported_fresh_encounter');
 const tx=await pool.connect();let began=false;
 try{
  await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
  await tx.query("SET LOCAL lock_timeout='5s'");
  await tx.query("SET LOCAL statement_timeout='15s'");
  if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
  await tx.query('INSERT INTO private.chest_account_fence_v70(account_id) SELECT id FROM auth.users WHERE id=$1::uuid ON CONFLICT DO NOTHING',[scope.accountId]);
  const fence=(await tx.query<{account_id:string}>('SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[scope.accountId])).rows;
  if(fence.length!==1||fence[0].account_id!==scope.accountId)fail('missing_account_fence');
  const read=async()=> (await tx.query<Row>(
   'SELECT id::text AS id,character_id::text AS character_id,encounter_id,game_revision::text AS game_revision,snapshot,snapshot_digest FROM private.party_event_solo_set_encounters_23_review WHERE account_id=$1::uuid AND request_id=$2 FOR SHARE',[scope.accountId,scope.requestId])).rows;
  let rows=await read();
  if(rows.length>1)fail('ambiguous_reservation');
  const replayed=rows.length===1;
  if(!replayed){
   const captured=await readOrdinaryPartyPublishedLoadout23(tx,scope,true,v=>ports.resolveEntropyKey(v));
   const id=randomUUID(),input:CombatInput={seed:'party-solo-set-23:'+id,players:[captured.actor],enemies:[buildRegionalCombatEnemyV1(entry)],maxDurationMs:180000};
   const snapshot:Snapshot={version,id,...scope,input,equipment:captured.equipmentSource,reactiveSet:captured.reactiveSetSource};
   const hash=digest(snapshot);
   await tx.query('INSERT INTO private.party_event_solo_set_encounters_23_review(id,account_id,character_id,request_id,encounter_id,game_revision,snapshot,snapshot_digest) VALUES($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7::jsonb,$8)',[id,scope.accountId,scope.characterId,scope.requestId,scope.encounterId,scope.revision,JSON.stringify(snapshot),hash]);
   rows=await read();
   if(rows.length!==1||rows[0].id!==id||rows[0].snapshot_digest!==hash)fail('reservation_readback_failed');
  }
  const r=rows[0],s=decode<Snapshot>(r.snapshot);
  if(!s||s.version!==version||!uuid(r.id)||s.id!==r.id||r.character_id!==scope.characterId||
   r.encounter_id!==scope.encounterId||Number(r.game_revision)!==scope.revision||
   s.accountId!==scope.accountId||s.characterId!==scope.characterId||s.requestId!==scope.requestId||
   s.encounterId!==scope.encounterId||s.revision!==scope.revision||!sha(r.snapshot_digest)||
   digest(s)!==r.snapshot_digest||s.input.seed!=='party-solo-set-23:'+r.id||
   s.input.maxDurationMs!==180000||Object.keys(s.input).some(k=>!['seed','players','enemies','maxDurationMs'].includes(k))||
   s.input.players.length!==1||s.input.players[0].id!==scope.characterId||
   s.input.enemies.length!==1||digest(s.input.enemies[0])!==digest(buildRegionalCombatEnemyV1(entry))||
   s.equipment.accountId!==scope.accountId||s.equipment.characterId!==scope.characterId||
   s.equipment.actorId!==scope.characterId||s.equipment.revision!==scope.revision)fail('reservation_scope_conflict');
  const old=(await tx.query<{snapshot_digest:string;result:unknown;result_digest:string}>('SELECT snapshot_digest,result,result_digest FROM private.party_event_solo_set_results_23_review WHERE reservation_id=$1::uuid FOR SHARE',[s.id])).rows;
  if(old.length>1)fail('ambiguous_result');
  let result:Result;
  if(old.length){
   result=decode<Result>(old[0].result);
   if(!result||result.version!==version||result.reservationId!==s.id||old[0].snapshot_digest!==r.snapshot_digest||
    !sha(old[0].result_digest)||digest(result)!==old[0].result_digest)fail('result_digest_mismatch');
  }else{
   const inputDigest=digest(s.input),equipmentDigest=digest([s.equipment]);
   const equipmentTrait=issueEquipmentV2TraitAuthority(s.input,[s.equipment],(sources,hash)=>
    hash===inputDigest&&digest(sources)===equipmentDigest&&digest(s)===r.snapshot_digest);
   const sets=s.reactiveSet===null?[]:[s.reactiveSet];
   const expected=digest({version:'party-reactive-set-solo-23-review',inputDigest,equipmentDigest,sources:sets});
   const partyReactiveSet=sets.length?issueSoloPartyReactiveSetAuthority23(s.input,[s.equipment],sets,
    hash=>hash===expected&&digest(s)===r.snapshot_digest,true):undefined;
   const combat=simulateCombatWithServerAuthoritiesV2(s.input,{equipmentTrait,...(partyReactiveSet?{partyReactiveSet}:{})});
   if(digest(s)!==r.snapshot_digest||!['victory','wipe','timeout'].includes(combat.reason)||
    combat.durationMs<0||combat.durationMs>180000)fail('invalid_combat_result');
   const chunks:string[]=[];
   for(let i=0;i<combat.events.length;i+=256)chunks.push(digest(combat.events.slice(i,i+256)));
   result={version,reservationId:s.id,reason:combat.reason,victory:combat.victory,durationMs:combat.durationMs,
    playerHp:combat.players[0].hp,enemyHp:combat.enemies[0].hp,damageDone:combat.players[0].damageDone,
    healingDone:combat.players[0].healingDone,eventDigest:digest(chunks),
    setTriggers:combat.events.filter(e=>e.type==='equipment_trait_trigger'&&e.abilityId?.startsWith('V2_PARTY_SET:')).length};
   const hash=digest(result);
   await tx.query('INSERT INTO private.party_event_solo_set_results_23_review(reservation_id,snapshot_digest,result,result_digest) VALUES($1::uuid,$2,$3::jsonb,$4)',[s.id,r.snapshot_digest,JSON.stringify(result),hash]);
   const stored=(await tx.query<{result:unknown;result_digest:string;snapshot_digest:string}>('SELECT result,result_digest,snapshot_digest FROM private.party_event_solo_set_results_23_review WHERE reservation_id=$1::uuid',[s.id])).rows;
   if(stored.length!==1||stored[0].snapshot_digest!==r.snapshot_digest||stored[0].result_digest!==hash||digest(decode(stored[0].result))!==hash)fail('result_readback_failed');
  }
  await tx.query('COMMIT');began=false;
  return {result,replayed:old.length===1,reviewOnly:true as const,rewardsGranted:false as const,idleProgressChanged:false as const};
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}
