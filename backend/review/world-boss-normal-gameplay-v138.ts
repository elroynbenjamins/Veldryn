/** V138 unmounted normal-gameplay transaction candidate.
 * Reuse executeGameCommand, the established online_game_v1 idempotency
 * receipt, and commit_online_game_guild_pve_v1. No direct save replacement.
 * The actual host must supply its trusted preparation/projection steps and
 * certify the standard commit path (including commerce entitlements).
 */
import {executeGameCommand,validateGameCommand,type GameCommandResult,type GameCommand} from '../../apps/mobile/src/core/game-commands';
import {previewActivityReward} from '../../apps/mobile/src/core/game';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import type {GameState} from '../../apps/mobile/src/core/types';
import {worldBossGatheringRateHookV126} from '../../apps/mobile/src/core/world-boss-gathering-curve-v126';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import type {WorldBossPgV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {WorldBossGatheringSkillV64} from '../src/server/combat/world-boss-gathering-loot-v64';
import {freezeWorldBossGatheringRateV125} from './world-boss-gathering-rate-v125';
import {assertActivity,loadSnapshot,seal,type Snapshot,type GatheringSettlementPortV126} from './world-boss-gathering-settlement-v126';
import {lockedSave} from './world-boss-economy-v120';

export const WORLD_BOSS_NORMAL_GAMEPLAY_V138_LIVE=false as const;
const S='world_boss_v110.';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REQUEST=/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/;
const skills:readonly string[]=['mining','woodcutting','fishing'];
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const json=(x:unknown)=>typeof x==='string'?JSON.parse(x):x;
const digest=(x:unknown)=>enemyV2SnapshotDigest(x??null);
type Scope={accountId:string;characterId:string};
type Request=Scope&{requestId:string;requestHash:string;command:unknown};
type Source=Awaited<ReturnType<typeof lockedSave>>;
type CommandOptions=NonNullable<Parameters<typeof executeGameCommand>[3]>;
type Prepared={state:GameState;walletGold:number;options:Omit<CommandOptions,'characterId'|'accountId'|'eventId'|'adminQa'|'gatheringRateReview'>};
type Projection={response:Record<string,unknown>;contributions:readonly unknown[]};
export interface WorldBossNormalGameplayPortV138{
 /** The actual trusted gameplay host must certify standard commit eligibility.
  * This excludes special commerce/private grant routes until separately wired. */
 verifyStandardCommit(sql:WorldBossSqlV110,accountId:string):Promise<boolean>;
 /** Same authoritative timed windows, account projections and randomness as
  * gameplay.ts; no client-supplied state or rate. */
 prepare(sql:WorldBossSqlV110,scope:Scope,source:Source,nowMs:number):Promise<Prepared>;
 /** Existing gameplay.ts contribution/effort and response projection.
  * Includes canonical transient-field stripping and cumulative unlocks. */
 project(input:Scope&{source:Source;prepared:Prepared;command:GameCommand;result:GameCommandResult;nowMs:number}):Promise<Projection>;
 verifyActivityFence:GatheringSettlementPortV126['verifyActivityFence'];
 /** Exact normal gateway request hash, computed from the validated command. */
 hashCommand(command:GameCommand):Promise<string>;
}
const check=(scope:Scope)=>{if(!UUID.test(scope.accountId)||!UUID.test(scope.characterId))return fail('invalid_gathering_scope');};
async function clock(sql:WorldBossSqlV110){
 const r=await sql.query<{n:string}>('select floor(extract(epoch from clock_timestamp())*1000)::bigint::text as n',[]);
 const n=Number(r.rows[0]?.n);if(r.rows.length!==1||!Number.isSafeInteger(n)||n<0)return fail('invalid_clock');return n;
}
async function accountLock(sql:WorldBossSqlV110,accountId:string){
 await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
}
function assertNoQueue(state:GameState){
 if(state.activity?.queueManaged||state.character?.classTraining||state.character?.activityQueue?.length||state.character?.activityQueueCombatRecovery)return fail('gathering_queue_integration_pending');
}
function classify(command:GameCommand){
 if(command.type==='claim'||command.type==='stop')return command.type;
 if(command.type==='start'&&command.args?.kind==='gathering'&&typeof command.args.id==='string'&&GATHERING.some(n=>n.id===command.args!.id&&skills.includes(n.skillId)))return 'start';
 return fail('gathering_command_integration_pending');
}
async function saveSnapshot(sql:WorldBossSqlV110,scope:Scope,previous:Snapshot|null,next:Snapshot|null){
 // Same transaction as the real save commit and normal receipt. Do not
 // overwrite a different activity's snapshot or create a second receipt.
 if(previous){
  const r=await sql.query<{activity_id:string}>('delete from '+S+'gathering_activity_snapshots where account_id=$1::uuid and character_id=$2::uuid and activity_id=$3 and doc->>\'digest\'=$4 returning activity_id',[scope.accountId,scope.characterId,previous.frozen.activityId,previous.digest]);
  if(r.rows.length!==1)return fail('gathering_snapshot_changed');
 }
 if(next){
  const r=await sql.query<{activity_id:string}>('insert into '+S+'gathering_activity_snapshots(account_id,character_id,activity_id,doc) values($1::uuid,$2::uuid,$3,$4::jsonb) returning activity_id',[scope.accountId,scope.characterId,next.frozen.activityId,JSON.stringify(next)]);
  if(r.rows.length!==1||r.rows[0].activity_id!==next.frozen.activityId)return fail('gathering_snapshot_write_failed');
 }
}
export function createWorldBossNormalGameplayV138(pg:WorldBossPgV110,port:WorldBossNormalGameplayPortV138){
 if(!port||[port.verifyStandardCommit,port.prepare,port.project,port.verifyActivityFence,port.hashCommand].some(x=>typeof x!=='function'))return fail('gathering_gameplay_port_unavailable');
 const sourceFor=async(sql:WorldBossSqlV110,scope:Scope)=>{
  const source=await lockedSave(sql,scope.accountId);
  if(source.characterId!==scope.characterId||source.state.character?.id!==scope.characterId)return fail('active_character_required');
  if(await port.verifyStandardCommit(sql,scope.accountId)!==true)return fail('gathering_gameplay_commit_unverified');
  assertNoQueue(source.state);
  return source;
 };
 const prepare=async(sql:WorldBossSqlV110,scope:Scope,source:Source,nowMs:number)=>{
  const p=await port.prepare(sql,scope,source,nowMs);
  if(!p||p.state.character?.id!==scope.characterId||digest(p.state.activity)!==digest(source.state.activity)||!Number.isSafeInteger(p.walletGold)||p.walletGold!==source.characterGold||p.state.character.gold!==p.walletGold)return fail('gathering_gameplay_prepare_changed');
  assertNoQueue(p.state);return p;
 };
 return {
  async preview(scope:Scope){
   check(scope);return pg.transaction(async sql=>{
    await accountLock(sql,scope.accountId);
    const source=await sourceFor(sql,scope),snapshot=await loadSnapshot(sql,scope);
    if(!snapshot)return fail('gathering_snapshot_required');
    if(await port.verifyActivityFence(sql,scope.accountId,scope.characterId,'settle')!==true)return fail('gathering_character_busy');
    const now=await clock(sql),p=await prepare(sql,scope,source,now);
    assertActivity(p.state,snapshot);
    if(now<p.state.activity!.lastClaimAtMs)return fail('invalid_clock');
    return {revision:source.revision,serverNow:now,reward:previewActivityReward(p.state,now,worldBossGatheringRateHookV126(snapshot.frozen))};
   });
  },
  async execute(request:Request){
   check(request);
   const command=validateGameCommand(request.command),operation=classify(command);
   if(!REQUEST.test(request.requestId)||!/^[a-f0-9]{64}$/.test(request.requestHash)||await port.hashCommand(command)!==request.requestHash)return fail('invalid_gathering_command');
   const scope:Scope={accountId:request.accountId,characterId:request.characterId};
   return pg.transaction(async sql=>{
    await accountLock(sql,scope.accountId);
    // Resolve the original normal gameplay receipt BEFORE active-character,
    // activity, clock or commit-path checks. A retry never settles twice.
    const prior=(await sql.query<{receipt:unknown}>('select public.read_online_game_receipt_server_v1($1::uuid,$2) as receipt',[scope.accountId,request.requestId])).rows[0];
    if(!prior)return fail('gathering_receipt_unavailable');
    const receipt=json(prior.receipt);
    if(receipt!==null){
     if(!object(receipt)||receipt.requestHash!==request.requestHash||!object(receipt.response))return fail('request_reused');
     return {response:receipt.response,repeated:true};
    }
    const source=await sourceFor(sql,scope),previous=await loadSnapshot(sql,scope);
    if(previous)assertActivity(source.state,previous);
    // First release slice: only idle -> gathering and a tracked gather's
    // claim/stop/direct target switch. Legacy work must be drained before
    // entering the new lane; never retroactively attach gear to old time.
    if(!previous&&(operation!=='start'||source.state.activity!==null))return fail('gathering_snapshot_required');
    if(await port.verifyActivityFence(sql,scope.accountId,scope.characterId,previous?'settle':'start')!==true)return fail('gathering_character_busy');
    const now=await clock(sql);
    if(previous&&now<source.state.activity!.lastClaimAtMs)return fail('invalid_clock');
    const prepared=await prepare(sql,scope,source,now);
    const result=executeGameCommand(prepared.state,command,now,{
     ...prepared.options,characterId:scope.characterId,accountId:scope.accountId,eventId:request.requestId,adminQa:false,
     gatheringRateReview:previous?worldBossGatheringRateHookV126(previous.frozen):undefined,
    });
    if(result.state.character?.id!==scope.characterId)return fail('gathering_character_changed');
    assertNoQueue(result.state);
    let next:Snapshot|null=null;
    const activity=result.state.activity;
    if(operation==='start'){
     if(!activity||!skills.includes(activity.kind)||activity.targetId!==command.args?.id||activity.startedAtMs!==now||activity.lastClaimAtMs!==now||previous&&now<=previous.frozen.startedAtMs)return fail('gathering_start_not_verified');
     const node=GATHERING.find(n=>n.id===activity.targetId&&n.skillId===activity.kind);
     if(!node)return fail('invalid_gathering_target');
     const projected=await freezeWorldBossGatheringRateV125(sql,{...scope,skill:activity.kind as WorldBossGatheringSkillV64,
      activityId:'wb126:'+scope.characterId+':'+now,targetId:activity.targetId,startedAtMs:now,baseActionSeconds:node.seconds,toolTimeMultiplier:1,existingRateMultiplier:1});
     next=seal(projected.frozen);assertActivity(result.state,next);
    }else if(activity){
     if(operation==='stop'||!previous)return fail('gathering_activity_changed');
     assertActivity(result.state,previous);next=previous;
    }
    const projection=await port.project({...scope,source,prepared,command,result,nowMs:now});
    const response=projection?.response;
    if(!object(response)||response.accountId!==scope.accountId||response.version!==source.revision+1||response.serverNow!==now||!object(response.state)||digest(response.state.activity)!==digest(activity)||!object(response.state.character)||response.state.character.id!==scope.characterId||!Array.isArray(projection.contributions))return fail('gathering_commit_projection_invalid');
    // Call the existing service-only commit on THIS connection. Its normal
    // CAS, wallet/skill/quest projections, guild/party effort and receipt
    // all roll back if snapshot persistence or readback fails.
    const rows=(await sql.query<{response:unknown}>('select public.commit_online_game_guild_pve_v1($1::uuid,$2::bigint,$3::bigint,$4,$5,$6::jsonb,$7::jsonb,null::uuid) as response',
     [scope.accountId,source.revision,prepared.walletGold,request.requestId,request.requestHash,JSON.stringify(response),JSON.stringify(projection.contributions)])).rows;
    const committed=json(rows[0]?.response);
    if(rows.length!==1||!object(committed)||committed.version!==source.revision+1||committed.accountId!==scope.accountId)return fail('gathering_commit_unverified');
    const saved=await lockedSave(sql,scope.accountId);
    if(saved.revision!==source.revision+1||saved.characterId!==scope.characterId||digest(saved.state.activity)!==digest(activity))return fail('gathering_commit_readback_failed');
    if(next)assertActivity(saved.state,next);
    if(previous?.digest!==next?.digest)await saveSnapshot(sql,scope,previous,next);
    return {response:committed,repeated:false};
   });
  }
 };
}
