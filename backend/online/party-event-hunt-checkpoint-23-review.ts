/** Private disposable review only. Freeze an actual verified hunt once;
 * persist two comparison cursors in an append-only chain. No gameplay
 * claims, save writes, client cursor imports or production route.
 */
import {randomUUID} from 'node:crypto';
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {GameState} from '../../apps/mobile/src/core/types';
import {captureOrdinaryHuntReviewOptions23,reviewOrdinaryHuntRunebound23} from '../../apps/mobile/src/core/game';
import {beginHuntSessionReview23,advanceHuntSessionReview23,summarizeHuntSessionReview23,type HuntSessionReview23} from '../../apps/mobile/src/core/party-hunt-session-review-23';
import type {HuntOffensiveSet23} from '../../apps/mobile/src/core/party-hunt-reactive-review-23';
import {verifyEquippedPartyCopies23} from './party-event-ordinary-loadout-23-review';
import {compileEquippedPartyEventSetsV59} from '../src/server/party/weekly-party-event-combat-v59';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
export const PARTY_HUNT_CHECKPOINT_23_RELEASED=false;
const version='party-hunt-checkpoint-23-review' as const;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
function fail(reason:string):never{throw Error('party_hunt_checkpoint_23_'+reason);}
type Scope={accountId:string;characterId:string;expectedRevision:number;requestId:string};
type Request=({kind:'begin';durationMs:number}|{kind:'advance';expectedSequence:number;expectedDigest:string;throughMs:number})&Scope;
type Pair={baseline:HuntSessionReview23;projected:HuntSessionReview23};
type Defensive=ReturnType<typeof reviewOrdinaryHuntRunebound23>;
type Checkpoint=Pair|Defensive;
type FrozenBase={version:typeof version;scope:Scope;monsterId:string;startMs:number;endMs:number;sourceDigest:string;equipmentDigest:string};
type Frozen=(FrozenBase&{setId:HuntOffensiveSet23;initial:Pair})|(FrozenBase&{setId:'PE_RUNEBOUND_VIGIL';initial:Defensive});
const isDefensive=(p:Checkpoint):p is Defensive=>'barrier' in p;
function summarize(p:Checkpoint){
 return isDefensive(p)?{baseline:p.baseline,projected:p.projected,barrier:p.barrier,mode:'defensive_prefix_replay' as const}:
  {baseline:summarizeHuntSessionReview23(p.baseline),projected:summarizeHuntSessionReview23(p.projected),mode:'offensive_incremental' as const};
}
interface Session extends Record<string,unknown>{id:string;character_id:string;source_revision:string;source_digest:string;equipment_digest:string;started_ms:string;end_ms:string;snapshot:unknown;snapshot_digest:string}
interface Step extends Record<string,unknown>{sequence:number;prior_digest:string|null;through_ms:string;checkpoint:unknown;checkpoint_digest:string}
function bounded(x:unknown){
 const json=JSON.stringify(x);
 if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>1024*1024)fail('checkpoint_too_large');
 return json;
}
function checkedStep(s:Session,step:Step,f:Frozen):Checkpoint{
 const p=decode<Checkpoint>(step.checkpoint),at=Number(step.through_ms);
 if(!integer(step.sequence,0,300)||!integer(at,f.startMs,f.endMs)||!sha(step.checkpoint_digest)||
  (step.sequence===0?(step.prior_digest!==null||at!==f.startMs):!sha(step.prior_digest))||
  !p||!p.baseline||!p.projected)fail('invalid_checkpoint');
 bounded(p);
 if(digest({sessionId:s.id,source:s.snapshot_digest,sequence:step.sequence,prior:step.prior_digest,throughMs:at,checkpoint:p})!==step.checkpoint_digest)
  fail('checkpoint_digest_mismatch');
 if(f.setId==='PE_RUNEBOUND_VIGIL'){
  if(!isDefensive(p)||p.reviewOnly!==true||p.startMs!==f.startMs||p.throughMs!==at||!p.barrier||
   !Number.isFinite(p.barrier.granted)||p.barrier.granted<0||!Number.isFinite(p.barrier.absorbed)||p.barrier.absorbed<0||
   p.barrier.absorbed>p.barrier.granted+1e-6)fail('invalid_defensive_checkpoint');
  const b=p.barrier.checkpoint;
  if(!b||b.version!=='hunt-runebound-checkpoint-23-review'||!integer(b.atMs,f.startMs,at)||
   !Number.isFinite(b.barrierRemaining)||b.barrierRemaining<0||b.barrierRemaining>p.barrier.granted+1e-6||
   !integer(b.barrierExpiresAtMs,0,Number.MAX_SAFE_INTEGER)||
   (b.lastProcAtMs===null?(b.barrierRemaining!==0||b.barrierExpiresAtMs!==0):
    (!integer(b.lastProcAtMs,f.startMs,b.atMs)||b.barrierExpiresAtMs!==b.lastProcAtMs+6000))||
   (b.barrierRemaining>0&&b.atMs>=b.barrierExpiresAtMs))fail('invalid_defensive_barrier');
  for(const lane of [p.baseline,p.projected]){
   if(!integer(lane.kills,0,300)||!integer(lane.foodConsumed,0,100000)||
    !Number.isFinite(lane.hp)||lane.hp<0||typeof lane.stoppedReason!=='string'||
    !Number.isFinite(lane.progressFraction)||lane.progressFraction<0||lane.progressFraction>1)
    fail('invalid_defensive_lane');
  }
  if(step.sequence===0&&digest(p)!==digest(f.initial))fail('initial_checkpoint_mismatch');
  return p;
 }
 if(isDefensive(p))fail('checkpoint_mode_mismatch');
 for(const [cursor,initial] of [[p.baseline,f.initial.baseline],[p.projected,f.initial.projected]] as const){
  if(cursor.version!=='party-hunt-session-23-review'||cursor.startMs!==f.startMs||cursor.throughMs!==at||
   cursor.setId!==initial.setId||cursor.seedPrefix!==initial.seedPrefix||cursor.firstIndex!==initial.firstIndex||
   digest(cursor.options)!==digest(initial.options)||!integer(cursor.completed,0,128)||
   !integer(cursor.strikeCursor,0,30000)||!integer(cursor.procCursor,0,10000)||
   !integer(cursor.totalProcs,0,100000)||!integer(cursor.enemySwings,0,1000000)||
   !Number.isFinite(cursor.enemyHp)||cursor.enemyHp<0||cursor.enemyHp>Math.ceil(cursor.options.monsterHp))
   fail('checkpoint_scope_mismatch');
  const e=cursor.encounter;
  if(e){
   if(!Array.isArray(e.plan.strikes)||!Array.isArray(e.procs)||e.plan.strikes.length>30000||e.procs.length>10000||
    !integer(e.startMs,f.startMs,at)||at>=e.startMs+Math.round(e.plan.cycleSeconds*1000)||
    cursor.strikeCursor>e.plan.strikes.length||cursor.procCursor>e.procs.length||
    e.plan.strikes.slice(0,cursor.strikeCursor).some(h=>e.startMs+Math.round(h.atSeconds*1000)>at)||
    e.plan.strikes.slice(cursor.strikeCursor).some(h=>e.startMs+Math.round(h.atSeconds*1000)<=at)||
    e.procs.slice(0,cursor.procCursor).some(h=>h.atMs>at)||e.procs.slice(cursor.procCursor).some(h=>h.atMs<=at))
    fail('partial_encounter_cursor_mismatch');
  }else if(cursor.strikeCursor!==0||cursor.procCursor!==0||cursor.enemyHp!==Math.ceil(cursor.options.monsterHp))fail('boundary_cursor_mismatch');
 }
 if(step.sequence===0&&digest(p)!==digest(f.initial))fail('initial_checkpoint_mismatch');
 return p;
}
export async function reviewPartyHuntCheckpoint23(pool:ChestPoolV70,ports:{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;resolveEntropyKey(version:string):Uint8Array;
},request:Request,qaEnabled=false){
 if(!qaEnabled||PARTY_HUNT_CHECKPOINT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!request||!uuid(request.accountId)||!uuid(request.characterId)||!integer(request.expectedRevision,1,Number.MAX_SAFE_INTEGER)||
  typeof request.requestId!=='string'||!/^[A-Za-z0-9:_-]{8,128}$/.test(request.requestId)||
  (request.kind==='begin'?!integer(request.durationMs,1000,300000):
   request.kind!=='advance'||!integer(request.expectedSequence,0,299)||!sha(request.expectedDigest)||!integer(request.throughMs,0,Number.MAX_SAFE_INTEGER))||
  typeof ports?.verifyDisposableFixture!=='function'||typeof ports.resolveEntropyKey!=='function')fail('invalid_scope');
 const scope:Scope={accountId:request.accountId,characterId:request.characterId,expectedRevision:request.expectedRevision,requestId:request.requestId};
 const tx=await pool.connect();let began=false;
 try{
  await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
  await tx.query("SET LOCAL lock_timeout='5s'");
  await tx.query("SET LOCAL statement_timeout='15s'");
  if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
  const fence=(await tx.query<{account_id:string}>('SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[scope.accountId])).rows;
  if(fence.length!==1||fence[0].account_id!==scope.accountId)fail('missing_account_fence');
  const saves=(await tx.query<{revision:string;state:unknown}>('SELECT s.revision::text AS revision,s.state FROM public.online_game_states s JOIN public.characters c ON c.account_id=s.account_id AND c.id=s.character_id WHERE s.account_id=$1::uuid AND c.id=$2::uuid FOR SHARE OF s,c',[scope.accountId,scope.characterId])).rows;
  if(saves.length!==1||Number(saves[0].revision)!==scope.expectedRevision)fail('stale_character');
  const state=decode<GameState>(saves[0].state),sourceDigest=digest(state);
  if(state.character?.id!==scope.characterId||state.account.longTermAccountScopeId!==scope.accountId)fail('invalid_save');
  const readSession=async()=> (await tx.query<Session>('SELECT id::text AS id,character_id::text AS character_id,source_revision::text AS source_revision,source_digest,equipment_digest,started_ms::text AS started_ms,end_ms::text AS end_ms,snapshot,snapshot_digest FROM private.party_event_hunt_review_sessions_23 WHERE account_id=$1::uuid AND request_id=$2 FOR UPDATE',[scope.accountId,scope.requestId])).rows;
  let rows=await readSession();
  if(rows.length>1)fail('ambiguous_session');
  const created=!rows.length;
  if(created){
   if(request.kind!=='begin')fail('missing_session');
   const {verified}=await verifyEquippedPartyCopies23(tx,state,scope.accountId,scope.characterId,v=>ports.resolveEntropyKey(v),true);
   const sets=compileEquippedPartyEventSetsV59({characterId:scope.characterId,verifiedEquipped:verified.map(v=>v.piece),combatV2Enabled:true},true);
   const setId=sets.hooks[0]?.setId;
   if(sets.hooks.length!==1||(setId!=='PE_WAYFARERS_PACT'&&setId!=='PE_MOONFANG_PURSUIT'&&setId!=='PE_ECHOHEART_VESTMENT'&&setId!=='PE_RUNEBOUND_VIGIL'))fail('signature_set_required');
   const {options,monsterId,startMs}=captureOrdinaryHuntReviewOptions23(state);
   const equipmentDigest=digest(verified),endMs=startMs+request.durationMs;
   const common:FrozenBase={version,scope,monsterId,startMs,endMs,sourceDigest,equipmentDigest};
   const f:Frozen=setId==='PE_RUNEBOUND_VIGIL'?
    {...common,setId,initial:reviewOrdinaryHuntRunebound23(state,0,request.durationMs)}:
    {...common,setId,initial:{baseline:beginHuntSessionReview23(options,startMs,null),projected:beginHuntSessionReview23(options,startMs,setId)}};
   const initial=f.initial;
   const id=randomUUID(),snapshotDigest=digest(f);
   await tx.query('INSERT INTO private.party_event_hunt_review_sessions_23(id,account_id,character_id,request_id,source_revision,source_digest,equipment_digest,started_ms,end_ms,snapshot,snapshot_digest) VALUES($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)',
    [id,scope.accountId,scope.characterId,scope.requestId,scope.expectedRevision,sourceDigest,equipmentDigest,startMs,endMs,bounded(f),snapshotDigest]);
   const checkpointDigest=digest({sessionId:id,source:snapshotDigest,sequence:0,prior:null,throughMs:startMs,checkpoint:initial});
   await tx.query('INSERT INTO private.party_event_hunt_review_steps_23(session_id,sequence,prior_digest,through_ms,checkpoint,checkpoint_digest) VALUES($1::uuid,0,NULL,$2,$3::jsonb,$4)',[id,startMs,bounded(initial),checkpointDigest]);
   rows=await readSession();
   if(rows.length!==1||rows[0].id!==id||rows[0].snapshot_digest!==snapshotDigest)fail('session_readback_failed');
  }
  const s=rows[0],f=decode<Frozen>(s.snapshot);
  if(!uuid(s.id)||!f||f.version!==version||digest(f.scope)!==digest(scope)||digest(f)!==s.snapshot_digest||
   s.character_id!==scope.characterId||Number(s.source_revision)!==scope.expectedRevision||
   s.source_digest!==sourceDigest||f.sourceDigest!==sourceDigest||!sha(s.equipment_digest)||f.equipmentDigest!==s.equipment_digest||
   Number(s.started_ms)!==f.startMs||Number(s.end_ms)!==f.endMs||!integer(f.endMs-f.startMs,1000,300000)||
   (request.kind==='begin'&&request.durationMs!==f.endMs-f.startMs))fail('session_scope_conflict');
  const stepSql='SELECT sequence,prior_digest,through_ms::text AS through_ms,checkpoint,checkpoint_digest FROM private.party_event_hunt_review_steps_23 WHERE session_id=$1::uuid';
  const latest=(await tx.query<Step>(stepSql+' ORDER BY sequence DESC LIMIT 1',[s.id])).rows;
  if(latest.length!==1)fail('missing_checkpoint');
  let step=latest[0],pair=checkedStep(s,step,f),replayed=!created;
  if(step.sequence>0){
   const prior=(await tx.query<Step>(stepSql+' AND sequence=$2',[s.id,step.sequence-1])).rows;
   if(prior.length!==1||step.prior_digest!==prior[0].checkpoint_digest||Number(prior[0].through_ms)>=Number(step.through_ms))fail('broken_checkpoint_chain');
   checkedStep(s,prior[0],f);
  }
  if(request.kind==='advance'){
   if(!integer(request.throughMs,f.startMs+1,f.endMs))fail('invalid_advance_target');
   if(step.sequence===request.expectedSequence&&step.checkpoint_digest===request.expectedDigest){
    const from=Number(step.through_ms);
    if(request.throughMs<=from||request.throughMs-from>60000||
     (request.throughMs-from<1000&&request.throughMs!==f.endMs))fail('invalid_step_window');
    let next:Checkpoint;
    if(f.setId==='PE_RUNEBOUND_VIGIL'){
     // Check the previous persisted prefix against this exact source and
     // frozen horizon before calculating a longer prefix. Do not advance
     // a barrier independently of food, HP and ordinary skill settlement.
     if(!isDefensive(pair)||digest(reviewOrdinaryHuntRunebound23(state,from-f.startMs,f.endMs-f.startMs))!==digest(pair))
      fail('defensive_prefix_diverged');
     next=reviewOrdinaryHuntRunebound23(state,request.throughMs-f.startMs,f.endMs-f.startMs);
    }else{
     if(isDefensive(pair))fail('checkpoint_mode_mismatch');
     next={baseline:advanceHuntSessionReview23(pair.baseline,request.throughMs).cursor,
      projected:advanceHuntSessionReview23(pair.projected,request.throughMs).cursor};
    }
    const sequence=step.sequence+1,prior=step.checkpoint_digest;
    const hash=digest({sessionId:s.id,source:s.snapshot_digest,sequence,prior,throughMs:request.throughMs,checkpoint:next});
    await tx.query('INSERT INTO private.party_event_hunt_review_steps_23(session_id,sequence,prior_digest,through_ms,checkpoint,checkpoint_digest) VALUES($1::uuid,$2,$3,$4,$5::jsonb,$6)',[s.id,sequence,prior,request.throughMs,bounded(next),hash]);
    const inserted=(await tx.query<Step>(stepSql+' AND sequence=$2',[s.id,sequence])).rows;
    if(inserted.length!==1||inserted[0].checkpoint_digest!==hash)fail('step_readback_failed');
    step=inserted[0];pair=checkedStep(s,step,f);replayed=false;
   }else{
    // Exact replay of the requested step, even after later steps exist.
    const prior=(await tx.query<Step>(stepSql+' AND sequence=$2',[s.id,request.expectedSequence])).rows;
    const retry=(await tx.query<Step>(stepSql+' AND sequence=$2',[s.id,request.expectedSequence+1])).rows;
    if(prior.length!==1||retry.length!==1||prior[0].checkpoint_digest!==request.expectedDigest||
     retry[0].prior_digest!==request.expectedDigest||Number(retry[0].through_ms)!==request.throughMs)fail('stale_or_conflicting_checkpoint');
    checkedStep(s,prior[0],f);
    step=retry[0];pair=checkedStep(s,step,f);replayed=true;
   }
  }
  if(digest(state)!==sourceDigest)fail('source_state_mutated');
  await tx.query('COMMIT');began=false;
  return {version,sessionId:s.id,sequence:step.sequence,checkpointDigest:step.checkpoint_digest,throughMs:Number(step.through_ms),endMs:f.endMs,
   completed:Number(step.through_ms)===f.endMs,...summarize(pair),
   replayed,reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}
