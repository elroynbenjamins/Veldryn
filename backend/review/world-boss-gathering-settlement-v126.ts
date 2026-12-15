/** V126 hidden SQL review runtime. Explicit start/preview/claim/stop for the
 * active character, with immutable gear evidence and normal reward reducers.
 * The ordinary gameplay route MUST adopt these hooks for every transition
 * before activation; no parallel live gathering path is mounted. */
import type {GameState} from '../../apps/mobile/src/core/types';
import {startGathering,claimActivity,previewActivityReward,stopActivity} from '../../apps/mobile/src/core/game';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import {worldBossGatheringRateHookV126,WORLD_BOSS_GATHERING_CURVE_V126} from '../../apps/mobile/src/core/world-boss-gathering-curve-v126';
import type {FrozenGatheringRateReview} from '../../apps/mobile/src/core/gathering-activity-snapshot-review';
import type {WorldBossPgV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {freezeWorldBossGatheringRateV125} from './world-boss-gathering-rate-v125';
import type {WorldBossGatheringSkillV64} from '../src/server/combat/world-boss-gathering-loot-v64';
const S='world_boss_v110.';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REQUEST=/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/;
const skills:readonly string[]=['mining','woodcutting','fishing'];
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
interface Save{readonly state:GameState;readonly revision:number;readonly characterId:string;}
export interface GatheringSettlementPortV126{
 /** All methods run under one account advisory lock on the caller's connection.
  * Read locks the actual save; prepare injects authoritative timed event windows.
  * Persist must use normal CAS + all wallet/activity/progression projections. */
 read(sql:WorldBossSqlV110,accountId:string):Promise<Save>;
 prepare(sql:WorldBossSqlV110,accountId:string,state:GameState):Promise<GameState>;
 persist(sql:WorldBossSqlV110,accountId:string,source:Save,state:GameState):Promise<number>;
 verifyActivityFence(sql:WorldBossSqlV110,accountId:string,characterId:string,operation:'start'|'settle'):Promise<boolean>;
}
type Scope={accountId:string;characterId:string};
type Command=Scope&{requestId:string;operation:'start'|'claim'|'stop';targetId?:string};
type Receipt={requestId:string;operation:Command['operation'];targetId:string|null;revision:number;reward:ReturnType<typeof claimActivity>['reward']|null;activityId:string;active:boolean};
export interface Snapshot{policy:typeof WORLD_BOSS_GATHERING_CURVE_V126;frozen:FrozenGatheringRateReview;digest:string;}
export function seal(frozen:FrozenGatheringRateReview):Snapshot{
 const body={policy:WORLD_BOSS_GATHERING_CURVE_V126,frozen};
 return {...body,digest:enemyV2SnapshotDigest(body)};
}
const check=(scope:Scope)=>{if(!UUID.test(scope.accountId)||!UUID.test(scope.characterId))return fail('invalid_gathering_scope');};
async function clock(tx:WorldBossSqlV110){
 const value=Number((await tx.query<{n:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as n',[])).rows[0]?.n);
 if(!Number.isSafeInteger(value)||value<0)return fail('invalid_clock');return value;
}
export async function loadSnapshot(tx:WorldBossSqlV110,scope:Scope){
 const r=(await tx.query<{doc:unknown}>('select doc from '+S+'gathering_activity_snapshots where account_id=$1::uuid and character_id=$2::uuid for update',[scope.accountId,scope.characterId])).rows[0];
 if(!r)return null;
 const s=decode<Snapshot>(r.doc);
 if(!s||s.policy!==WORLD_BOSS_GATHERING_CURVE_V126||s.frozen?.accountId!==scope.accountId||s.frozen.characterId!==scope.characterId||
  seal(s.frozen).digest!==s.digest)return fail('invalid_gathering_snapshot');
 return s;
}
export function assertActivity(state:GameState,s:Snapshot){
 const a=state.activity,f=s.frozen;
 if(!a||state.character?.id!==f.characterId||a.kind!==f.skill||a.targetId!==f.targetId||a.startedAtMs!==f.startedAtMs||
  a.queueManaged||state.character.classTraining||state.character.activityQueue?.length||a.lastClaimAtMs<a.startedAtMs)return fail('gathering_activity_changed');
}
export function createWorldBossGatheringSettlementV126(pg:WorldBossPgV110,port:GatheringSettlementPortV126){
 const read=async(tx:WorldBossSqlV110,scope:Scope)=>{
  await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[scope.accountId]);
  const source=await port.read(tx,scope.accountId);
  if(!source||source.characterId!==scope.characterId||source.state.character?.id!==scope.characterId||
   !Number.isSafeInteger(source.revision)||source.revision<1)return fail('active_character_required');
  return source;
 };
 const prepared=async(tx:WorldBossSqlV110,scope:Scope,source:Save)=>{
  const state=await port.prepare(tx,scope.accountId,structuredClone(source.state));
  if(!state||state.character?.id!==scope.characterId||enemyV2SnapshotDigest(state.activity)!==enemyV2SnapshotDigest(source.state.activity))
   return fail('gathering_prepare_changed_activity');
  return state;
 };
 return {
  async preview(scope:Scope){
   check(scope);return pg.transaction(async tx=>{
    const source=await read(tx,scope),snapshot=await loadSnapshot(tx,scope);
    if(!snapshot)return fail('gathering_snapshot_required');
    if(await port.verifyActivityFence(tx,scope.accountId,scope.characterId,'settle')!==true)return fail('gathering_character_busy');
    const state=await prepared(tx,scope,source);assertActivity(state,snapshot);
    const now=await clock(tx);
    if(now<state.activity!.lastClaimAtMs)return fail('invalid_clock');
    return {activityId:snapshot.frozen.activityId,revision:source.revision,reward:previewActivityReward(state,now,worldBossGatheringRateHookV126(snapshot.frozen))};
   });
  },
  async execute(cmd:Command):Promise<{receipt:Receipt;repeated:boolean}>{
   check(cmd);
   if(!REQUEST.test(cmd.requestId)||!['start','claim','stop'].includes(cmd.operation)||
    (cmd.operation==='start'?typeof cmd.targetId!=='string':cmd.targetId!==undefined))return fail('invalid_gathering_command');
   return pg.transaction(async tx=>{
    const source=await read(tx,cmd);
    const previous=(await tx.query<{receipt:unknown}>('select receipt from '+S+'gathering_activity_receipts where account_id=$1::uuid and request_id=$2',[cmd.accountId,cmd.requestId])).rows[0];
    if(previous){
     const old=decode<{characterId:string;receipt:Receipt}>(previous.receipt),r=old.receipt;
     if(old.characterId!==cmd.characterId||r.operation!==cmd.operation||r.targetId!==(cmd.targetId??null))return fail('request_reused');
     return {receipt:r,repeated:true};
    }
    const now=await clock(tx),snapshot=await loadSnapshot(tx,cmd);
    if(await port.verifyActivityFence(tx,cmd.accountId,cmd.characterId,cmd.operation==='start'?'start':'settle')!==true)return fail('gathering_character_busy');
    let state=await prepared(tx,cmd,source),next:GameState,frozen:Snapshot,reward:Receipt['reward']=null;
    if(cmd.operation==='start'){
     if(snapshot||state.activity||state.character?.classTraining||state.character?.activityQueue?.length)return fail('gathering_requires_idle');
     const node=GATHERING.find(n=>n.id===cmd.targetId);
     if(!node||!skills.includes(node.skillId))return fail('invalid_gathering_target');
     next=startGathering(state,node.id,now);
     // The existing reducer owns location/unlock/affinity/weather validation.
     const projection=await freezeWorldBossGatheringRateV125(tx,{accountId:cmd.accountId,characterId:cmd.characterId,
      activityId:'wb126:'+cmd.characterId+':'+now,skill:node.skillId as WorldBossGatheringSkillV64,targetId:node.id,
      startedAtMs:now,baseActionSeconds:1,toolTimeMultiplier:1,existingRateMultiplier:1});
     frozen=seal(projection.frozen);assertActivity(next,frozen);
     await tx.query('insert into '+S+'gathering_activity_snapshots(account_id,character_id,activity_id,doc) values($1::uuid,$2::uuid,$3,$4::jsonb)',
      [cmd.accountId,cmd.characterId,frozen.frozen.activityId,JSON.stringify(frozen)]);
    }else{
     if(!snapshot)return fail('gathering_snapshot_required');
     frozen=snapshot;assertActivity(state,frozen);
     if(now<state.activity!.lastClaimAtMs)return fail('invalid_clock');
     const settled=claimActivity(state,now,undefined,worldBossGatheringRateHookV126(frozen.frozen));
     next=settled.state;reward=settled.reward;
     if(next.activity)assertActivity(next,frozen);
     if(cmd.operation==='stop'&&next.activity)next=stopActivity(next,now);
    }
    if(!next.activity)await tx.query('delete from '+S+'gathering_activity_snapshots where account_id=$1::uuid and character_id=$2::uuid',[cmd.accountId,cmd.characterId]);
    const revision=await port.persist(tx,cmd.accountId,source,next);
    if(revision!==source.revision+1)return fail('gathering_save_revision_changed');
    const receipt:Receipt={requestId:cmd.requestId,operation:cmd.operation,targetId:cmd.targetId??null,
     revision,reward,activityId:frozen.frozen.activityId,active:!!next.activity};
    await tx.query('insert into '+S+'gathering_activity_receipts(account_id,request_id,receipt) values($1::uuid,$2,$3::jsonb)',
     [cmd.accountId,cmd.requestId,JSON.stringify({characterId:cmd.characterId,receipt})]);
    return {receipt,repeated:false};
   });
  },
 };
}
