/** V138 unmounted normal-gameplay transaction candidate.
 * Reuse executeGameCommand, the established online_game_v1 idempotency
 * receipt, and commit_online_game_guild_pve_v1. No direct save replacement.
 * The actual host must supply its trusted preparation/projection steps and
 * certify the standard commit path (including commerce entitlements).
 */
import {executeGameCommand,validateGameCommand,type GameCommandResult,type GameCommand} from '../../apps/mobile/src/core/game-commands';
import {claimActivity,previewActivityReward} from '../../apps/mobile/src/core/game';
import {captureGatheringRewardProofV168,assertGatheringRewardProofV168} from './world-boss-roster-reward-proof-v168';
import {captureNativeRewardProofV169,assertNativeRewardProofV169} from './world-boss-roster-native-proof-v169';
import {captureQueueRewardProofV170,assertQueueSharedInputsV170,assertQueueClaimEquivalentV170,type RosterRewardProofV170} from './world-boss-roster-queue-proof-v170';
import {assertFaithCustodyV170} from './world-boss-faith-custody-v170';
import {rosterSettlementOrderV167,assertUnsettledLaneV167,assertRosterLaneAtBoundaryV167,assertOtherLanesPreservedV167} from './world-boss-roster-settlement-v167';
import {projectCharacter} from '../../apps/mobile/src/core/account-roster';
import {assertParkedGatheringIsolationV166,assertParkedSharedInputsV166} from './world-boss-parked-isolation-v166';
import {assertDormantParkedLanesV165,assertDormantParkedUnchangedV165} from './world-boss-cross-system-v165';
import {assertSwitchActivityV164,assertSwitchLanePreservedV164,readSwitchWalletV164} from './world-boss-roster-switch-v164';
import {isMixedQueueActivityV163,isMixedQueueEntryV163,prepareMixedQueuePolicyV163} from './world-boss-mixed-queue-v163';
import {prepareWorldBossGatheringQueueV140} from './world-boss-gathering-queue-v140';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import {HERB_NODES} from '../../apps/mobile/src/content/herbalism';
import {isWorldBossNativeForegroundV158,type NativeForegroundV157} from './world-boss-native-activity-v157';
import {isWorldBossCompanionCommandV159} from './world-boss-companion-commands-v159';
import {freezeSoloHuntTreeV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import type {GameState} from '../../apps/mobile/src/core/types';
import {worldBossGatheringRateHookV126} from '../../apps/mobile/src/core/world-boss-gathering-curve-v126';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import type {WorldBossPgV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {WorldBossGatheringSkillV64} from '../src/server/combat/world-boss-gathering-loot-v64';
import {freezeWorldBossGatheringRateV125} from './world-boss-gathering-rate-v125';
import {assertActivity,loadSnapshot,seal,type Snapshot,type GatheringSettlementPortV126} from './world-boss-gathering-settlement-v126';
import {lockedSave} from './world-boss-economy-v120';
import {WorldBossCommandRejectedV156} from '../online/world-boss-command-rejection-v156';

export const WORLD_BOSS_NORMAL_GAMEPLAY_V138_LIVE=false as const;
const S='world_boss_v110.';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Match the normal gameplay commit RPC, not World Boss's wider request syntax.
const REQUEST=/^[A-Za-z0-9_-]{8,128}$/;
const INTERNAL_PREFIX='wb139_switch_claim_';
const SCOUTING_PREFIX='wb160_scout_claim_';
const REGIONAL_PREFIX='wb162_regional_stop_';
const ROSTER_SETTLEMENT_PREFIX='wb167_roster_settle_';
const skills:readonly string[]=['mining','woodcutting','fishing'];
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const json=(x:unknown)=>typeof x==='string'?JSON.parse(x):x;
const digest=(x:unknown)=>enemyV2SnapshotDigest(x??null);
type Scope={accountId:string;characterId:string};
type Request=Scope&{requestId:string;requestHash:string;expectedVersion:number;command:unknown};
type Source=Awaited<ReturnType<typeof lockedSave>>;
type CommandOptions=NonNullable<Parameters<typeof executeGameCommand>[3]>;
type Prepared={state:GameState;walletGold:number;options:Omit<CommandOptions,'characterId'|'accountId'|'eventId'|'adminQa'|'gatheringRateReview'|'queueBoundaryReview'|'settledRosterSwitch'|'storyBossSettlementReview'>};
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
 /** New ordinary hunts only: authoritative build and post-loadout companion custody. */
 prepareCombatStart?:(sql:WorldBossSqlV110,scope:Scope,state:GameState,revision:number,nowMs:number)=>Promise<CommandOptions['soloTree']>;
 /** Independent story-boss tree authority, never inferred from ordinary hunts. */
 prepareStoryBoss?:(sql:WorldBossSqlV110,scope:Scope,state:GameState,revision:number,nowMs:number)=>Promise<CommandOptions['storyBossTree']>;
 verifyCombatCompanion?:(sql:WorldBossSqlV110,scope:Scope,state:GameState)=>Promise<void>;
 /** Scoped preflight for the explicit companion allowlist. Returns a post-reducer custody assertion. */
 prepareCompanionCommand?:(sql:WorldBossSqlV110,scope:Scope,state:GameState,command:GameCommand)=>Promise<(next:GameState)=>void>;
 verifyActivityFence:GatheringSettlementPortV126['verifyActivityFence'];
 /** Existing native foreground work with no gear snapshot; same external custody proof. */
 verifyNativeActivityFence?:(sql:WorldBossSqlV110,accountId:string,characterId:string)=>Promise<boolean>;
 /** Required in V142+ assembled host before any ordinary gameplay write. */
 verifyAccountWritable?:(sql:WorldBossSqlV110,accountId:string)=>Promise<void>;
 /** Same-connection all-mode verification; only gathering queues supported. */
 mixedQueueCombatAuthorityFromMs?:number;
 verifyMixedQueueFence?:(sql:WorldBossSqlV110,accountId:string,characterId:string)=>Promise<boolean>;
 verifyQueueFence?:(sql:WorldBossSqlV110,accountId:string,characterId:string)=>Promise<boolean>;
 /** Required only for V139 switch. Real external custody checks for both heroes. */
 extendedRosterSwitch?:boolean;
 crossSystemQueues?:boolean;
 parkedGatheringScouting?:boolean;
 rosterSettlementScouting?:boolean;
 rosterGatheringRewardProof?:boolean;
 rosterNativeRewardProof?:boolean;
 rosterQueueFaithRewardProof?:boolean;
 verifyExtendedSwitchFence?:(sql:WorldBossSqlV110,accountId:string,characterId:string,direction:'outgoing'|'incoming')=>Promise<boolean>;
 verifySwitchFence?:(sql:WorldBossSqlV110,accountId:string,characterId:string,kind:'outgoing_gather'|'incoming_gather'|'idle')=>Promise<boolean>;
 /** Host must certify support for two consecutive normal revisions in one response. */
 verifyAtomicSwitchCommit?:(sql:WorldBossSqlV110,accountId:string)=>Promise<boolean>;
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
const hasQueue=(state:GameState)=>!!(state.activity?.queueManaged||state.character?.activityQueue?.length);
function nativeStartKind(command:GameCommand):NativeForegroundV157|undefined{
 if(command.type==='start'&&command.args?.kind==='gathering'&&typeof command.args.id==='string'&&HERB_NODES.some(n=>n.id===command.args!.id))return 'herbalism';
 if(command.type==='processing_start')return 'processing';
 if(command.type==='alchemy_start')return 'alchemy';
 if(command.type==='faith_practice')return 'faith';
 return undefined;
}
function classify(command:GameCommand,mixed=false){
 if(mixed&&(command.type==='queue_set_goal'||command.type==='queue_add'&&typeof command.args?.id==='string'&&isMixedQueueEntryV163({kind:command.args.kind,targetId:command.args.id})))return 'queue';
 if(command.type==='boss'||command.type==='companion_boss_rematch')return 'story_boss';
 if(command.type==='start'&&command.args?.kind==='combat')return 'combat_start';
 if(isWorldBossCompanionCommandV159(command.type))return 'companion';
 if(nativeStartKind(command))return 'native_start';
 if(['craft','craft_claim','craft_claim_all','craft_cancel','craft_move','craft_prerequisites','travel',
 'inventory_preference','inventory_seen_all','chat_dock_lines','quick_nav_destinations'].includes(command.type))return 'ordinary';
 if(['queue_start','queue_remove','queue_move','queue_clear'].includes(command.type))return 'queue';
 if(command.type==='queue_add'&&command.args?.kind==='gathering'&&typeof command.args.id==='string'&&GATHERING.some(n=>n.id===command.args!.id&&skills.includes(n.skillId))&&command.args.handoffGoal===undefined)return 'queue';
 if(command.type==='claim'||command.type==='stop'||command.type==='idle_rules_set')return command.type;
 if(['equip_tool','unequip_tool','tool_vault_save','tool_vault_activate','tool_vault_withdraw','tool_move','tool_sell'].includes(command.type))return 'tool';
 if(command.type==='roster_switch'&&typeof command.args?.id==='string'&&UUID.test(command.args.id))return 'switch';
 if(command.type==='start'&&command.args?.kind==='gathering'&&typeof command.args.id==='string'&&GATHERING.some(n=>n.id===command.args!.id&&skills.includes(n.skillId)))return 'start';
 throw new WorldBossCommandRejectedV156('unsupported_command');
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
 const mixedEnabled=Number.isSafeInteger(port.mixedQueueCombatAuthorityFromMs)&&port.mixedQueueCombatAuthorityFromMs!>0;
 const extendedSwitch=port.extendedRosterSwitch===true&&mixedEnabled;
 const crossSystem=port.crossSystemQueues===true&&extendedSwitch;
 const sourceFor=async(sql:WorldBossSqlV110,scope:Scope)=>{
  const source=await lockedSave(sql,scope.accountId);
  if(source.characterId!==scope.characterId||source.state.character?.id!==scope.characterId)return fail('active_character_required');
  if(await port.verifyStandardCommit(sql,scope.accountId)!==true)return fail('gathering_gameplay_commit_unverified');
  return source;
 };
 const prepare=async(sql:WorldBossSqlV110,scope:Scope,source:Source,nowMs:number,queueAllowed=false)=>{
  const p=await port.prepare(sql,scope,source,nowMs);
  if(!p||p.state.character?.id!==scope.characterId||digest(p.state.activity)!==digest(source.state.activity)||!Number.isSafeInteger(p.walletGold)||p.walletGold!==source.characterGold||p.state.character.gold!==p.walletGold)return fail('gathering_gameplay_prepare_changed');
  if(queueAllowed){
   if(digest(p.state.character.activityQueue)!==digest(source.state.character?.activityQueue)||p.state.character.classTraining||!mixedEnabled&&p.state.character.activityQueueCombatRecovery||digest(p.state.character.activityQueueCombatRecovery)!==digest(source.state.character?.activityQueueCombatRecovery))return fail('gathering_gameplay_prepare_changed');
  }else assertNoQueue(p.state);
  return p;
 };

 /** Inspect the exact parked save rather than re-create a character or
  * restart its clock. A parked snapshot may only resume its own activity. */
 const parked=(state:GameState,id:string):GameState=>{
  const matches=(state.otherCharacters??[]).filter(c=>c.character.id===id);
  if(matches.length!==1||state.character?.id===id)return fail('character_not_owned');
  const p=matches[0];
  return {...state,character:p.character,activity:p.activity,inventory:p.inventory,overflow:p.overflow,skills:p.skills,quests:p.quests,currentRegionId:p.currentRegionId};
 };
 const requireTrackedOrIdle=(state:GameState,snapshot:Snapshot|null,nowMs:number)=>{
  assertNoQueue(state);
  if(snapshot){assertActivity(state,snapshot);if(state.activity!.lastClaimAtMs>nowMs)return fail('invalid_clock');}
  else if(state.activity!==null)return fail('gathering_snapshot_required');
 };
 const commitStep=async(sql:WorldBossSqlV110,scope:Scope,source:Source,prepared:Prepared,command:GameCommand,result:GameCommandResult,nowMs:number,requestId:string,requestHash:string)=>{
  const nextId=result.state.character?.id,projection=await port.project({...scope,source,prepared,command,result,nowMs}),response=projection?.response;
  if(!nextId||!object(response)||response.accountId!==scope.accountId||response.version!==source.revision+1||response.serverNow!==nowMs||
   !object(response.state)||digest(response.state.activity)!==digest(result.state.activity)||!object(response.state.character)||response.state.character.id!==nextId||!Array.isArray(projection.contributions))return fail('gathering_commit_projection_invalid');
  if(command.type==='roster_switch'&&projection.contributions.length!==0)return fail('gathering_switch_unsettled_contribution');
  const rows=(await sql.query<{response:unknown}>('select public.commit_online_game_guild_pve_v1($1::uuid,$2::bigint,$3::bigint,$4,$5,$6::jsonb,$7::jsonb,null::uuid) as response',
   [scope.accountId,source.revision,prepared.walletGold,requestId,requestHash,JSON.stringify(response),JSON.stringify(projection.contributions)])).rows;
  const committed=json(rows[0]?.response);
  if(rows.length!==1||!object(committed)||committed.version!==source.revision+1||committed.accountId!==scope.accountId)return fail('gathering_commit_unverified');
  const persisted=await sql.query<{receipt:unknown}>('select public.read_online_game_receipt_server_v1($1::uuid,$2) as receipt',[scope.accountId,requestId]);
  const proof=json(persisted.rows[0]?.receipt);
  if(persisted.rows.length!==1||!object(proof)||proof.requestHash!==requestHash||!object(proof.response)||
   proof.response.accountId!==scope.accountId||proof.response.version!==source.revision+1||
   !object(proof.response.state)||digest(proof.response.state.activity)!==digest(result.state.activity)||
   !object(proof.response.state.character)||proof.response.state.character.id!==nextId)return fail('gathering_commit_receipt_unverified');
  const saved=await lockedSave(sql,scope.accountId);
  if(saved.revision!==source.revision+1||saved.characterId!==nextId||digest(saved.state.activity)!==digest(result.state.activity))return fail('gathering_commit_readback_failed');
  return {saved,committed};
 };
 const switchRoster=async(sql:WorldBossSqlV110,scope:Scope,source:Source,previous:Snapshot|null,command:GameCommand,request:Request,fixedClockMs?:number,rewardProof?:RosterRewardProofV170)=>{
  const targetId=String(command.args?.id);
  if(!UUID.test(targetId)||targetId===scope.characterId)return fail('invalid_gathering_switch');
  if((extendedSwitch?!port.verifyExtendedSwitchFence:!port.verifySwitchFence)||!port.verifyAtomicSwitchCommit||await port.verifyAtomicSwitchCommit(sql,scope.accountId)!==true)return fail('gathering_switch_integration_pending');
  const targetScope={accountId:scope.accountId,characterId:targetId};
  const owned=await sql.query<{id:string}>('select id::text from public.characters where account_id=$1::uuid and id=$2::uuid for update',[scope.accountId,targetId]);
  if(owned.rows.length!==1)return fail('character_not_owned');
  const incoming=await loadSnapshot(sql,targetScope),targetBefore=parked(source.state,targetId),observed=await clock(sql),now=fixedClockMs??observed;
  if(fixedClockMs!==undefined&&(!extendedSwitch||!Number.isSafeInteger(now)||now<0||now>observed||observed-now>15000))return fail('roster_settlement_clock_changed');
  const requireActivity=extendedSwitch?assertSwitchActivityV164:requireTrackedOrIdle;
  requireActivity(source.state,previous,now);requireActivity(targetBefore,incoming,now);
  if(extendedSwitch){
   if(await port.verifyExtendedSwitchFence!(sql,scope.accountId,scope.characterId,'outgoing')!==true||await port.verifyExtendedSwitchFence!(sql,scope.accountId,targetId,'incoming')!==true)return fail('gathering_character_busy');
  }else if(await port.verifySwitchFence!(sql,scope.accountId,scope.characterId,previous?'outgoing_gather':'idle')!==true||
   await port.verifySwitchFence!(sql,scope.accountId,targetId,incoming?'incoming_gather':'idle')!==true)return fail('gathering_character_busy');
  const targetGold=extendedSwitch?await readSwitchWalletV164(sql,targetScope,targetBefore):undefined;
  const verifyCombat=async(s:GameState,sc:Scope)=>{if(extendedSwitch&&s.activity?.kind==='combat'){if(!port.verifyCombatCompanion)return fail('combat_companion_unverified');await port.verifyCombatCompanion(sql,sc,s);}};
  await verifyCombat(source.state,scope);await verifyCombat(targetBefore,targetScope);
  let current=source,outgoing=previous;
  // Attribute outgoing rewards to the outgoing character. Both normal
  // commits share one transaction: no partial claim if the switch fails.
  // Reserve a deterministic internal receipt namespace; never accept it
  // from the ordinary candidate request path.
  if(previous||extendedSwitch&&source.state.activity){
   const claim=validateGameCommand({type:'claim'}),hash=await port.hashCommand(claim);
   const childId=INTERNAL_PREFIX+digest([scope.accountId,request.requestId,request.requestHash,scope.characterId]);
   const child=(await sql.query<{receipt:unknown}>('select public.read_online_game_receipt_server_v1($1::uuid,$2) as receipt',[scope.accountId,childId])).rows[0];
   if(!child||json(child.receipt)!==null||!/^[a-f0-9]{64}$/.test(hash))return fail('gathering_switch_receipt_conflict');
   const p=await prepare(sql,scope,current,now,extendedSwitch);
   const plan=extendedSwitch?await queuePlan(sql,scope,p,previous,now,current.revision):undefined;
   const verifyReward=(result?:GameCommandResult)=>{
    if(!rewardProof)return;
    if(fixedClockMs===undefined||port.rosterGatheringRewardProof!==true)return fail('roster_reward_proof_policy_unverified');
    if('mode' in rewardProof){if(port.rosterNativeRewardProof!==true||((rewardProof.mode==='faith'||rewardProof.mode==='queue')&&port.rosterQueueFaithRewardProof!==true))return fail('roster_reward_proof_policy_unverified');if(rewardProof.mode!=='queue')assertNativeRewardProofV169(rewardProof,p.state,previous,now,result);}
    else assertGatheringRewardProofV168(rewardProof,p.state,previous,now,result);
   };
   verifyReward();
   const queueProof=rewardProof&&'mode' in rewardProof&&rewardProof.mode==='queue'?rewardProof:undefined;
   let shadow:GameCommandResult|undefined,shadowPlan:Awaited<ReturnType<typeof queuePlan>>|undefined;
   if(queueProof){
    if(!plan||queueProof.now!==now||(previous?.digest??null)!==queueProof.snapshotDigest)return fail('roster_queue_proof_scope_changed');
    assertQueueSharedInputsV170(queueProof,queueProof.baseline,p.state);
    // Each run owns its own mutable boundary-binding map. Reuse the exact
    // claim command/options but never reuse the shadow's planner or save.
    shadowPlan=await queuePlan(sql,scope,{...p,state:structuredClone(queueProof.baseline)},previous,now,current.revision);
    shadow=executeGameCommand(queueProof.baseline,claim,now,{...p.options,characterId:scope.characterId,accountId:scope.accountId,eventId:childId,adminQa:false,gatheringRateReview:shadowPlan.rateReview,queueBoundaryReview:shadowPlan.boundaryReview,soloTree:shadowPlan.soloTree});
   }
   const result=executeGameCommand(p.state,claim,now,{...p.options,characterId:scope.characterId,accountId:scope.accountId,eventId:childId,adminQa:false,gatheringRateReview:plan?plan.rateReview:worldBossGatheringRateHookV126(previous!.frozen),...(plan?{queueBoundaryReview:plan.boundaryReview,soloTree:plan.soloTree}:{})});
   if(result.state.character?.id!==scope.characterId)return fail('gathering_character_changed');
   verifyReward(result);
   if(queueProof){
    if(!shadow||!shadowPlan||!plan)return fail('roster_queue_proof_scope_changed');
    assertQueueClaimEquivalentV170(queueProof,shadow,result,shadowPlan.finalSnapshot(shadow.state),plan.finalSnapshot(result.state),shadowPlan.readLaunches(),plan.readLaunches());
   }
   if(fixedClockMs!==undefined&&port.rosterQueueFaithRewardProof===true)assertFaithCustodyV170(result.state);
   if(plan)outgoing=plan.finalSnapshot(result.state);
   else if(!result.state.activity)outgoing=null;
   requireActivity(result.state,outgoing,now);
   if(extendedSwitch){
    assertSwitchLanePreservedV164(targetBefore,parked(result.state,targetId));
    await verifyCombat(result.state,scope);
   }
   const step=await commitStep(sql,scope,current,p,claim,result,now,childId,hash);
   current=step.saved;
   requireActivity(current.state,outgoing,now);
   if(plan&&plan.finalSnapshot(current.state)?.digest!==outgoing?.digest)return fail('gathering_queue_commit_unverified');
   if(extendedSwitch)assertSwitchLanePreservedV164(result.state,current.state);
   if(previous?.digest!==outgoing?.digest)await saveSnapshot(sql,scope,previous,outgoing);
  }
  // The target activity has not been settled or restarted by the outgoing
  // claim. Preserve its original cursor so its next claim includes offline time.
  const targetCurrent=parked(current.state,targetId);
  requireActivity(targetCurrent,incoming,now);
  if(digest(targetCurrent.activity)!==digest(targetBefore.activity))return fail('gathering_parked_activity_changed');
  if(extendedSwitch){assertSwitchLanePreservedV164(targetBefore,targetCurrent);await verifyCombat(targetCurrent,targetScope);if(await readSwitchWalletV164(sql,targetScope,targetCurrent)!==targetGold)return fail('gathering_switch_wallet_changed');}
  const p=await prepare(sql,scope,current,now,extendedSwitch);
  const result=executeGameCommand(p.state,command,now,{...p.options,characterId:scope.characterId,accountId:scope.accountId,eventId:request.requestId,adminQa:false,settledRosterSwitch:{characterId:scope.characterId,atMs:now}});
  if(result.state.character?.id!==targetId||result.contributions.length||result.reward!==undefined||digest(result.state.activity)!==digest(targetCurrent.activity))return fail('gathering_switch_not_verified');
  requireActivity(result.state,incoming,now);
  const outgoingParked=parked(result.state,scope.characterId);
  requireActivity(outgoingParked,outgoing,now);
  if(extendedSwitch){assertSwitchLanePreservedV164(targetCurrent,result.state);assertSwitchLanePreservedV164(current.state,outgoingParked);await verifyCombat(result.state,targetScope);}
  if(digest(outgoingParked.activity)!==digest(current.state.activity))return fail('gathering_parked_activity_changed');
  const step=await commitStep(sql,scope,current,p,command,result,now,request.requestId,request.requestHash);
  requireActivity(step.saved.state,incoming,now);
  const readback=parked(step.saved.state,scope.characterId);
  requireActivity(readback,outgoing,now);
  if(extendedSwitch){
   assertSwitchLanePreservedV164(result.state,step.saved.state);assertSwitchLanePreservedV164(outgoingParked,readback);
   if(step.saved.characterGold!==targetGold||await readSwitchWalletV164(sql,scope,readback)!==current.characterGold)return fail('gathering_switch_wallet_changed');
   const [incomingProof,outgoingProof]=await Promise.all([loadSnapshot(sql,targetScope),loadSnapshot(sql,scope)]);
   if(incomingProof?.digest!==incoming?.digest||outgoingProof?.digest!==outgoing?.digest)return fail('gathering_switch_snapshot_changed');
  }
  if(digest(readback.activity)!==digest(outgoingParked.activity))return fail('gathering_parked_activity_changed');
  // Both remaining snapshots stay bound to the same character/activity.
  // No grant or claim of the incoming character occurs on selection.
  return {response:step.committed,repeated:false};
 };
 const queuePlan=async(sql:WorldBossSqlV110,scope:Scope,prepared:Prepared,previous:Snapshot|null,nowMs:number,revision:number)=>{
  const verify=mixedEnabled?port.verifyMixedQueueFence:port.verifyQueueFence;
  if(!verify)return fail('gathering_queue_integration_pending');
  const mixed=mixedEnabled?await prepareMixedQueuePolicyV163(sql,{...scope,state:prepared.state,revision,nowMs,combatAuthorityFromMs:port.mixedQueueCombatAuthorityFromMs!,prepareCombat:port.prepareCombatStart}):undefined;
  const plan=await prepareWorldBossGatheringQueueV140(sql,{...scope,state:prepared.state,previous,nowMs,mixed,verifyQueueAuthority:()=>verify(sql,scope.accountId,scope.characterId)});
  return {...plan,soloTree:mixed?mixed.soloTree:prepared.options.soloTree};
 };
 const executeQueue=async(sql:WorldBossSqlV110,scope:Scope,source:Source,previous:Snapshot|null,command:GameCommand,request:Request)=>{
  // No mixed modes, tool swaps, manual goal-clock resets or roster switches
  // inside this slice. Queue edits that do not reset the running activity
  // use the ordinary validated command semantics.
  if(!['claim','stop','idle_rules_set','queue_start','queue_add','queue_remove','queue_move','queue_clear',...(mixedEnabled?['queue_set_goal']:[])].includes(command.type))throw new WorldBossCommandRejectedV156('unsupported_queue');
  const now=await clock(sql),p=await prepare(sql,scope,source,now,true),plan=await queuePlan(sql,scope,p,previous,now,source.revision);
  const result=executeGameCommand(p.state,command,now,{
   ...p.options,characterId:scope.characterId,accountId:scope.accountId,eventId:request.requestId,adminQa:false,
   gatheringRateReview:plan.rateReview,queueBoundaryReview:plan.boundaryReview,soloTree:plan.soloTree
  });
  const next=plan.finalSnapshot(result.state);
  if(command.type==='stop'&&result.state.activity)return fail('gathering_queue_stop_unverified');
  const step=await commitStep(sql,scope,source,p,command,result,now,request.requestId,request.requestHash);
  if(step.saved.characterId!==scope.characterId||
   digest(step.saved.state.character?.activityQueue)!==digest(result.state.character?.activityQueue)||digest(step.saved.state.character?.activityQueueCombatRecovery)!==digest(result.state.character?.activityQueueCombatRecovery))return fail('gathering_queue_commit_unverified');
  const readback=plan.finalSnapshot(step.saved.state);
  if(next?.digest!==readback?.digest)return fail('gathering_queue_commit_unverified');
  if(previous?.digest!==next?.digest)await saveSnapshot(sql,scope,previous,next);
  return {response:step.committed,repeated:false};
 };
 return {
  /** Server-only continuation inside Scouting's existing locked transaction.
   * Never opens/commits a transaction of its own. */
  async settleRosterForScouting(sql:WorldBossSqlV110,scope:Scope,input:{revision:number;state:GameState;now:number;walletGold:number}){
   if(!crossSystem||port.rosterSettlementScouting!==true||!port.verifyExtendedSwitchFence||!port.verifyAtomicSwitchCommit)return fail('roster_settlement_policy_unverified');
   check(scope);await accountLock(sql,scope.accountId);await port.verifyAccountWritable?.(sql,scope.accountId);
   const original=await sourceFor(sql,scope),now=input.now;
   if(original.revision!==input.revision||original.characterGold!==input.walletGold||digest(original.state)!==digest(input.state))return fail('scouting_source_changed');
   const observed=await clock(sql);
   if(!Number.isSafeInteger(now)||now<0||now>observed||observed-now>15000)return fail('roster_settlement_clock_changed');
   const order=rosterSettlementOrderV167(original.state,scope.accountId),ids=[scope.characterId,...order.slice(0,-1)];
   if(!order.length)return fail('roster_settlement_not_required');
   if(await port.verifyAtomicSwitchCommit(sql,scope.accountId)!==true)return fail('gathering_switch_integration_pending');
   const snapshots=await sql.query<{character_id:string}>('select character_id::text from world_boss_v110.gathering_activity_snapshots where account_id=$1::uuid for update',[scope.accountId]);
   const seen=new Set(snapshots.rows.map(r=>r.character_id));
   if(seen.size!==snapshots.rows.length||[...seen].some(id=>!ids.includes(id)))return fail('roster_settlement_snapshot_unverified');
   for(const id of ids){
    const lane=projectCharacter(original.state,id),sc={accountId:scope.accountId,characterId:id};
    assertSwitchActivityV164(lane,await loadSnapshot(sql,sc),now);
    await readSwitchWalletV164(sql,sc,lane);
    if(await port.verifyExtendedSwitchFence(sql,scope.accountId,id,id===scope.characterId?'outgoing':'incoming')!==true)return fail('gathering_character_busy');
    if(lane.activity?.kind==='combat'){if(!port.verifyCombatCompanion)return fail('combat_companion_unverified');await port.verifyCombatCompanion(sql,sc,lane);}
   }
   let current=original,steps=0;
   const remaining=new Set(ids.filter(id=>!!projectCharacter(original.state,id).activity));
   const proofs=new Map<string,RosterRewardProofV170>();
   if(port.rosterQueueFaithRewardProof===true)assertFaithCustodyV170(original.state);
   if(port.rosterGatheringRewardProof===true){
    // Capture from the same authoritative timed-window projection at the
    // original revision. No shadow write or independent reward grant.
    const baseline=await prepare(sql,scope,original,now,true);
    for(const id of remaining){
     const lane=projectCharacter(baseline.state,id),snapshot=await loadSnapshot(sql,{accountId:scope.accountId,characterId:id});
     const proof=(port.rosterQueueFaithRewardProof===true?captureQueueRewardProofV170(lane,snapshot,now):undefined)??captureGatheringRewardProofV168(lane,snapshot,now)??(port.rosterNativeRewardProof===true?captureNativeRewardProofV169(lane,snapshot,now,port.rosterQueueFaithRewardProof===true):undefined);
     if(proof)proofs.set(id,proof);
    }
   }
   // Visit in original roster order (including idle lanes), then restore the
   // originally selected hero. Exactly one claim per originally active lane.
   for(const targetId of order){
    const outgoingId=current.characterId,sc={accountId:scope.accountId,characterId:outgoingId};
    if(current.state.activity&&!remaining.has(outgoingId))return fail('roster_settlement_duplicate_claim');
    for(const id of remaining)assertUnsettledLaneV167(original.state,current.state,id,now,proofs.get(id));
    const before=current,previous=await loadSnapshot(sql,sc),command=validateGameCommand({type:'roster_switch',args:{id:targetId}}),hash=await port.hashCommand(command);
    const requestId=ROSTER_SETTLEMENT_PREFIX+digest([scope.accountId,original.revision,now,outgoingId,targetId]);
    const prior=await sql.query<{receipt:unknown}>('select public.read_online_game_receipt_server_v1($1::uuid,$2) as receipt',[scope.accountId,requestId]);
    if(prior.rows.length!==1||json(prior.rows[0].receipt)!==null||!/^[a-f0-9]{64}$/.test(hash))return fail('roster_settlement_receipt_conflict');
    await switchRoster(sql,sc,current,previous,command,{...sc,requestId,requestHash:hash,expectedVersion:current.revision,command},now,proofs.get(outgoingId));
    current=await sourceFor(sql,{accountId:scope.accountId,characterId:targetId});
    const expectedSteps=before.state.activity?2:1;
    if(current.revision!==before.revision+expectedSteps)return fail('roster_settlement_revision_unverified');
    steps+=expectedSteps;
    remaining.delete(outgoingId);
    assertOtherLanesPreservedV167(before.state,current.state,outgoingId,now);
    const settled=projectCharacter(current.state,outgoingId);
    assertRosterLaneAtBoundaryV167(settled,now);
    assertSwitchActivityV164(settled,await loadSnapshot(sql,sc),now);
    // Do not settle a second lane using a prior lane's newly changed shared
    // inputs. The outer transaction rolls back every intermediate receipt.
    for(const id of remaining)assertUnsettledLaneV167(original.state,current.state,id,now,proofs.get(id));
   }
   if(remaining.size||current.characterId!==scope.characterId||steps<2||steps>6||current.revision!==original.revision+steps||digest((current.state.otherCharacters??[]).map(p=>p.character.id))!==digest((original.state.otherCharacters??[]).map(p=>p.character.id)))return fail('roster_settlement_readback_unverified');
   for(const id of ids){const lane=projectCharacter(current.state,id),sc={accountId:scope.accountId,characterId:id};assertRosterLaneAtBoundaryV167(lane,now);assertSwitchActivityV164(lane,await loadSnapshot(sql,sc),now);await readSwitchWalletV164(sql,sc,lane);}
   if(port.rosterQueueFaithRewardProof===true)assertFaithCustodyV170(current.state);
   return {state:current.state,revision:current.revision,walletGold:current.characterGold,now,settlementSteps:steps};
  },
  async settleForScouting(sql:WorldBossSqlV110,scope:Scope,input:{revision:number;state:GameState;now:number;walletGold:number;settle:boolean;stopForRegional?:true;isolatedParkedGathering?:true}){
   check(scope);await accountLock(sql,scope.accountId);await port.verifyAccountWritable?.(sql,scope.accountId);
   const source=await sourceFor(sql,scope),previous=await loadSnapshot(sql,scope);
   if(source.revision!==input.revision||source.characterGold!==input.walletGold||digest(source.state)!==digest(input.state))return fail('scouting_source_changed');
   const queued=crossSystem&&(hasQueue(source.state)||!!source.state.character?.activityQueueCombatRecovery);
   const isolate=input.isolatedParkedGathering===true;
   if(isolate&&(!crossSystem||port.parkedGatheringScouting!==true||input.stopForRegional))return fail('parked_isolation_policy_unverified');
   if(crossSystem){
    if(isolate)await assertParkedGatheringIsolationV166(sql,scope.accountId,source.state,input.now);
    else await assertDormantParkedLanesV165(sql,scope.accountId,source.state);
    assertSwitchActivityV164(source.state,previous,input.now);
   }
   if(!queued)assertNoQueue(source.state);
   const native=isWorldBossNativeForegroundV158(source.state.activity)&&!previous;
   if(!queued){if(previous)assertActivity(source.state,previous);
    else if(source.state.activity&&!native)return fail('scouting_legacy_activity_requires_drain');}
   const allowed=queued?await port.verifyMixedQueueFence?.(sql,scope.accountId,scope.characterId):native?await port.verifyNativeActivityFence?.(sql,scope.accountId,scope.characterId):await port.verifyActivityFence(sql,scope.accountId,scope.characterId,previous?'settle':'start');
   if(allowed!==true)return fail('scouting_character_busy');
   if(!source.state.activity||!input.settle)return undefined;
   const now=await clock(sql);
   if(now<input.now||now<source.state.activity.lastClaimAtMs)return fail('invalid_clock');
   const p=await prepare(sql,scope,source,now,queued),plan=queued?await queuePlan(sql,scope,p,previous,now,source.revision):undefined;
   const command=validateGameCommand({type:input.stopForRegional?'stop':'claim'}),hash=await port.hashCommand(command);
   const requestId=(input.stopForRegional?REGIONAL_PREFIX:SCOUTING_PREFIX)+digest([scope.accountId,scope.characterId,source.revision]);
   const prior=await sql.query<{receipt:unknown}>('select public.read_online_game_receipt_server_v1($1::uuid,$2) as receipt',[scope.accountId,requestId]);
   if(prior.rows.length!==1||json(prior.rows[0].receipt)!==null||!/^[a-f0-9]{64}$/.test(hash))return fail('scouting_settlement_receipt_conflict');
   const result=executeGameCommand(p.state,command,now,{...p.options,characterId:scope.characterId,accountId:scope.accountId,eventId:requestId,adminQa:false,gatheringRateReview:plan?plan.rateReview:previous?worldBossGatheringRateHookV126(previous.frozen):undefined,...(plan?{queueBoundaryReview:plan.boundaryReview,soloTree:plan.soloTree}:{})});
   if(result.state.character?.id!==scope.characterId)return fail('scouting_character_changed');
   if(!plan)assertNoQueue(result.state);
   const next=result.state.activity;
   if(input.stopForRegional&&next)return fail('regional_foreground_stop_unverified');
   if(!plan&&next&&(next.kind!==source.state.activity.kind||next.targetId!==source.state.activity.targetId||next.startedAtMs!==source.state.activity.startedAtMs||next.lastClaimAtMs!==now||digest(next.soloHuntTreeV2)!==digest(source.state.activity.soloHuntTreeV2)))return fail('scouting_settlement_boundary_unverified');
   const nextSnapshot=plan?plan.finalSnapshot(result.state):next?previous:null;
   if(!plan&&previous&&next)assertActivity(result.state,previous);
   if(crossSystem)assertDormantParkedUnchangedV165(source.state,result.state);
   if(isolate)assertParkedSharedInputsV166(source.state,result.state);
   if(next?.kind==='combat'&&crossSystem){if(!port.verifyCombatCompanion)return fail('combat_companion_unverified');await port.verifyCombatCompanion(sql,scope,result.state);}
   const {saved}=await commitStep(sql,scope,source,p,command,result,now,requestId,hash);
   if(plan){if(plan.finalSnapshot(saved.state)?.digest!==nextSnapshot?.digest||digest(saved.state.character?.activityQueue)!==digest(result.state.character?.activityQueue)||digest(saved.state.character?.activityQueueCombatRecovery)!==digest(result.state.character?.activityQueueCombatRecovery))return fail('scouting_settlement_queue_unverified');}
   else if(nextSnapshot)assertActivity(saved.state,nextSnapshot);
   if(crossSystem)assertDormantParkedUnchangedV165(source.state,saved.state);
   if(isolate)assertParkedSharedInputsV166(source.state,saved.state);
   if(previous?.digest!==nextSnapshot?.digest)await saveSnapshot(sql,scope,previous,nextSnapshot);
   return {state:saved.state,revision:saved.revision,walletGold:saved.characterGold,now};
  },
  async preview(scope:Scope){
   check(scope);return pg.transaction(async sql=>{
    await accountLock(sql,scope.accountId);
    await port.verifyAccountWritable?.(sql,scope.accountId);
    const source=await sourceFor(sql,scope),snapshot=await loadSnapshot(sql,scope);
    if(hasQueue(source.state)||mixedEnabled&&source.state.character?.activityQueueCombatRecovery){
     if(!snapshot&&!mixedEnabled)return fail('gathering_snapshot_required');
     const now=await clock(sql),p=await prepare(sql,scope,source,now,true),plan=await queuePlan(sql,scope,p,snapshot,now,source.revision);
     const preview=claimActivity(structuredClone(p.state),now,plan.boundaryReview,plan.rateReview,plan.soloTree);
     plan.finalSnapshot(preview.state);
     return {revision:source.revision,serverNow:now,reward:preview.reward};
    }
    if(!snapshot)return fail('gathering_snapshot_required');
    assertNoQueue(source.state);
    if(await port.verifyActivityFence(sql,scope.accountId,scope.characterId,'settle')!==true)return fail('gathering_character_busy');
    const now=await clock(sql),p=await prepare(sql,scope,source,now);
    assertActivity(p.state,snapshot);
    if(now<p.state.activity!.lastClaimAtMs)return fail('invalid_clock');
    return {revision:source.revision,serverNow:now,reward:previewActivityReward(p.state,now,worldBossGatheringRateHookV126(snapshot.frozen))};
   });
  },
  async execute(request:Request){
   check(request);
   const command=validateGameCommand(request.command);
   if(!REQUEST.test(request.requestId)||(request.requestId.startsWith(INTERNAL_PREFIX)||request.requestId.startsWith(SCOUTING_PREFIX)||request.requestId.startsWith(REGIONAL_PREFIX)||request.requestId.startsWith(ROSTER_SETTLEMENT_PREFIX))||!Number.isSafeInteger(request.expectedVersion)||request.expectedVersion<0||!/^[a-f0-9]{64}$/.test(request.requestHash)||await port.hashCommand(command)!==request.requestHash)return fail('invalid_gathering_command');
   const scope:Scope={accountId:request.accountId,characterId:request.characterId};
   return pg.transaction(async sql=>{
    await accountLock(sql,scope.accountId);
    await port.verifyAccountWritable?.(sql,scope.accountId);
    // Resolve the original normal gameplay receipt BEFORE active-character,
    // activity, clock or commit-path checks. A retry never settles twice.
    const prior=(await sql.query<{receipt:unknown}>('select public.read_online_game_receipt_server_v1($1::uuid,$2) as receipt',[scope.accountId,request.requestId])).rows[0];
    if(!prior)return fail('gathering_receipt_unavailable');
    const receipt=json(prior.receipt);
    if(receipt!==null){
     if(!object(receipt)||receipt.requestHash!==request.requestHash||!object(receipt.response))throw Error('idempotency_key_conflict');
     if(receipt.response.accountId!==scope.accountId||!Number.isSafeInteger(receipt.response.version))return fail('gathering_receipt_unavailable');
     return {response:receipt.response,repeated:true};
    }
    const operation=classify(command,mixedEnabled);
    const source=await sourceFor(sql,scope);
    // The HTTP handler's preflight version is not a transaction fence.
    // Recheck under the account lock after idempotent receipt lookup.
    if(source.revision!==request.expectedVersion)throw Error('stale_state');
    const previous=await loadSnapshot(sql,scope);
    // Existing legacy or non-gathering work cannot be adopted silently.
    // Reject before simulation, after resolving any durable request receipt.
    const native=isWorldBossNativeForegroundV158(source.state.activity)&&!previous;
    const queueOperation=operation==='queue'||hasQueue(source.state)||mixedEnabled&&!!source.state.character?.activityQueueCombatRecovery;
    if(source.state.activity!==null&&!previous&&!native&&!(mixedEnabled&&queueOperation&&isMixedQueueActivityV163(source.state.activity)))throw new WorldBossCommandRejectedV156('legacy_activity_requires_drain');
    if(operation==='switch'&&extendedSwitch)return switchRoster(sql,scope,source,previous,command,request);
    if(queueOperation){
     if(native&&!mixedEnabled)throw new WorldBossCommandRejectedV156('unsupported_queue');
     if(source.state.character?.classTraining||!mixedEnabled&&source.state.character?.activityQueueCombatRecovery||
      (source.state.character?.activityQueue??[]).some(e=>mixedEnabled?!isMixedQueueEntryV163(e):e.kind!=='gathering'||!GATHERING.some(n=>n.id===e.targetId&&skills.includes(n.skillId))))throw new WorldBossCommandRejectedV156('unsupported_queue');
     return executeQueue(sql,scope,source,previous,command,request);
    }
    assertNoQueue(source.state);
    if(previous)assertActivity(source.state,previous);
    if(operation==='switch'){
     if(native)throw new WorldBossCommandRejectedV156('unsupported_command');
     return switchRoster(sql,scope,source,previous,command,request);
    }
    // Idle claims/stops, tool and idle-rule changes use the same verified
    // normal reducer. Tracked gathers settle at the frozen rate before any
    // rule change. Never retroactively attach gear to legacy elapsed time.
    if(!previous&&source.state.activity!==null&&!native)return fail('gathering_snapshot_required');
    const allowed=native?await port.verifyNativeActivityFence?.(sql,scope.accountId,scope.characterId):
     await port.verifyActivityFence(sql,scope.accountId,scope.characterId,previous?'settle':'start');
    if(allowed!==true)return fail('gathering_character_busy');
    const now=await clock(sql);
    if(source.state.activity&&now<source.state.activity.lastClaimAtMs)return fail('invalid_clock');
    const prepared=await prepare(sql,scope,source,now);
    const companionCheck=operation==='companion'?await (port.prepareCompanionCommand??(()=>{throw new WorldBossCommandRejectedV156('unsupported_command');}))(sql,scope,prepared.state,command):undefined;
    let soloTree:CommandOptions['soloTree'];
    if(operation==='combat_start'){
     if(!port.prepareCombatStart||!port.verifyCombatCompanion)throw new WorldBossCommandRejectedV156('unsupported_command');
     soloTree=await port.prepareCombatStart(sql,scope,prepared.state,source.revision,now);
    }
    let storyBossTree:CommandOptions['storyBossTree'];
    if(operation==='story_boss'){
     if(!port.prepareStoryBoss||!port.verifyCombatCompanion)throw new WorldBossCommandRejectedV156('unsupported_command');
     storyBossTree=await port.prepareStoryBoss(sql,scope,prepared.state,source.revision,now);
    }
    const expectedTree=operation==='combat_start'?freezeSoloHuntTreeV2(prepared.state,now,soloTree):undefined;
    const result=executeGameCommand(prepared.state,command,now,{
     ...prepared.options,soloTree,storyBossTree,storyBossSettlementReview:operation==='story_boss'?true:undefined,characterId:scope.characterId,accountId:scope.accountId,eventId:request.requestId,adminQa:false,
     gatheringRateReview:previous?worldBossGatheringRateHookV126(previous.frozen):undefined,
    });
    if(result.state.character?.id!==scope.characterId)return fail('gathering_character_changed');
    companionCheck?.(result.state);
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
    }else if(operation==='combat_start'){
     if(!activity||activity.kind!=='combat'||activity.targetId!==command.args?.id||activity.startedAtMs!==now||activity.lastClaimAtMs!==now||!isWorldBossNativeForegroundV158(activity))return fail('combat_start_unverified');
     const frozen=activity.soloHuntTreeV2;
     if(!!expectedTree!==!!frozen||expectedTree&&frozen&&(frozen.accountId!==expectedTree.accountId||frozen.characterId!==expectedTree.characterId||frozen.buildRevision!==expectedTree.buildRevision||digest(frozen.effects)!==digest(expectedTree.effects)))return fail('combat_tree_snapshot_unverified');
     await port.verifyCombatCompanion!(sql,scope,result.state);
    }else if(operation==='story_boss'){
     // A rejected story gate has no battle. Do not commit the preceding
     // foreground stop/refund for a challenge that never actually started.
     if(!result.storyBossBattle)throw new WorldBossCommandRejectedV156('story_boss_not_ready');
     if(activity||typeof result.won!=='boolean'||result.storyBossBattle.won!==result.won)return fail('story_boss_result_unverified');
     await port.verifyCombatCompanion!(sql,scope,result.state);
    }else if(operation==='native_start'){
     // The canonical reducer settles the old foreground interval, returns
     // any unused escrow and launches the new native activity. No gathering
     // snapshot survives this transition. Never attach gear to Herbalism.
     const expected=nativeStartKind(command);
     if(!activity||activity.kind!==expected||activity.startedAtMs!==now||activity.lastClaimAtMs!==now||
      (expected!=='faith'&&activity.targetId!==command.args?.id))return fail('native_activity_start_unverified');
    }else if(activity){
     if(operation==='stop')return fail('gathering_activity_changed');
     if(previous){assertActivity(result.state,previous);next=previous;}
     else if(!native||!isWorldBossNativeForegroundV158(activity)||
      activity.kind!==source.state.activity!.kind||activity.targetId!==source.state.activity!.targetId||
      activity.startedAtMs!==source.state.activity!.startedAtMs||
      (activity.kind==='combat'&&digest(activity.soloHuntTreeV2)!==digest(source.state.activity!.soloHuntTreeV2)))return fail('native_activity_changed');
    }
    // Tool changes must settle the old tool rate before changing custody.
    // Never carry an unclaimed interval into the new tool configuration.
    if(operation==='tool'&&next&&activity&&activity.lastClaimAtMs!==now)return fail('gathering_tool_boundary_unsettled');
    const {saved,committed}=await commitStep(sql,scope,source,prepared,command,result,now,request.requestId,request.requestHash);
    if(saved.characterId!==scope.characterId)return fail('gathering_commit_readback_failed');
    companionCheck?.(saved.state);
    if(next)assertActivity(saved.state,next);
    if(previous?.digest!==next?.digest)await saveSnapshot(sql,scope,previous,next);
    return {response:committed,repeated:false};
   });
  }
 };
}
