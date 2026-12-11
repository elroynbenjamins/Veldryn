/** Unmounted Live dungeon candidate using the actual route, node, pacing and
 * reward formula. This prepares RPC arguments only: no service-role writes.
 * A later staging adapter must verify the exact persisted roster/run and
 * committed vote and supply the matching pins from independent storage. */
import {createHash} from 'node:crypto';
import {QModeService,MemoryQModeRunRepository,type QModeRun} from '../src/server/coop/qmode';
import {initialPersistentRunState} from '../src/server/expeditions/node-resolution';
import {buildExpeditionEncounter} from '../src/server/combat/expedition-combat-service';
import {prepareChoicePartyRoomReviewV2,bindChoicePartyDomainRoomReviewV2} from '../src/server/combat/v2/choice-progression-engine-authority';
import {issueChoicePartySyncReviewV2} from '../src/server/combat/v2/party-sync-authority';
import {simulateCombatWithServerAuthoritiesV2} from '../src/server/combat/engine-v2-review';
import {regionalCombatPowerBoost,REGIONAL_DUNGEON_BALANCE_VERSION} from '../src/server/coop/regional-power-balance';
import {enhancedDungeonMarks} from '../src/server/coop/dungeon-reward-balance';
import {projectQModeRun} from '../src/server/coop/qmode-public-projection';
import {liveNodeWaitMs} from '../online/live-pacing';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {validateChoiceDungeonRosterReviewV2,type ChoiceDungeonRosterReviewV2} from './choice-loadout-dungeon-review';
import type {CombatInput,CombatantDefinition} from '../src/server/combat/types';
const fail=(s:string):never=>{throw Error('choice_live_domain_'+s);};
const enabled=(review:boolean)=>{if(review!==true||process.env.NODE_ENV==='production')fail('disabled');};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const isHash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
type FrozenDomain={schema:'choice-live-domain-review-v1';roster:ChoiceDungeonRosterReviewV2;run:QModeRun;seed:string;digest:string};
type Pin={runId:string;rosterDigest:string;domainDigest:string;stateVersion:number;nodeId:string;accountId:string;characterId:string};
type Pending={run:QModeRun;resolvesAtMs:number;startStateHash:string;pacingMs:number;settlement:{projection:unknown;enhancedMarks:number;assistanceMarks:0}};
const projection=(run:QModeRun,v:number)=>({...projectQModeRun(run,'live'),stateVersion:v,decisionId:run.currentNodeId,decisionRevision:v});
function baseParty(roster:ChoiceDungeonRosterReviewV2,input:Omit<CombatInput,'players'|'initialPlayerState'>,expeditionId:string,balanceVersion:string){
 const prepared=prepareChoicePartyRoomReviewV2({...input,players:clone(roster.members.map(m=>m.actor))},roster.members.map(m=>m.source),
  input.enemies.map(e=>({actorId:e.id,kitId:e.id,revision:1,resistanceBps:{}})),roster.members.map(m=>m.normalization),undefined,()=>true,true);
 const players=prepared.input.players.map(a=>{
  const member=roster.members.find(m=>m.actor.id===a.id)!;
  const boost=regionalCombatPowerBoost(expeditionId,member.loadout.combatPower,balanceVersion===REGIONAL_DUNGEON_BALANCE_VERSION),survival=1+(boost-1)*.7;
  return {...a,stats:{...a.stats,attackPower:a.stats.attackPower*boost,healingPower:a.stats.healingPower*boost,defense:a.stats.defense*survival,maxHp:a.stats.maxHp*survival}};
 });
 return {prepared,players};
}
function pack(roster:ChoiceDungeonRosterReviewV2,run:QModeRun,seed:string):FrozenDomain{
 const body={schema:'choice-live-domain-review-v1' as const,roster,run,seed};
 return clone({...body,digest:digest(body)});
}
function validate(domain:FrozenDomain){
 const {digest:h,...body}=domain;
 validateChoiceDungeonRosterReviewV2(domain.roster);
 if(domain.schema!=='choice-live-domain-review-v1'||!isHash(h)||digest(body)!==h||domain.run.id!==domain.roster.runId||!domain.seed||
  domain.run.players.length!==4||domain.run.players.some(a=>!domain.roster.members.some(m=>m.characterId===a.id))||
  domain.run.echoSourceAccountIds.length||domain.run.npcCharacterIds?.length||domain.run.qmodePressureVersion!==undefined)return fail('domain_scope');
}
export function createChoiceLiveDomainReviewV2(rosterInput:ChoiceDungeonRosterReviewV2,args:{expeditionId:string;tier:1|2|3|4|5;seed:string;contentVersion:string;balanceVersion:string},reviewOnly=false){
 enabled(reviewOnly);const roster=clone(rosterInput);validateChoiceDungeonRosterReviewV2(roster);
 const repository=new MemoryQModeRunRepository(),service=new QModeService(repository,args.seed);
 const run=service.createLive({requestId:'live-'+roster.readyCheck.id,runId:roster.runId,controllerAccountId:roster.members[0].accountId,expeditionId:args.expeditionId,tier:args.tier,contentVersion:args.contentVersion,balanceVersion:args.balanceVersion,snapshots:roster.members.map(m=>m.loadout)});
 const first=run.graph.nodes.find(n=>['battle','elite','boss'].includes(n.kind));if(!first)return fail('no_combat');
 const {players}=baseParty(roster,{seed:args.seed,enemies:buildExpeditionEncounter({encounterId:first.contentId})},run.expeditionId,args.balanceVersion);
 run.players=players;run.persistentState=initialPersistentRunState(players);
 return pack(roster,run,args.seed);
}
/** Derive from the verified server vote and state, never from a caller's
 * success, reward count, enemy definition or room result. */
export function prepareChoiceLiveQueueReviewV2(domainInput:FrozenDomain,pin:Pin,args:{requestId:string;requestHash:string;serverNow:number;safetyAiCharacterIds?:readonly string[];balanceVersion:string},verify:(pin:Pin)=>boolean,reviewOnly=false){
 enabled(reviewOnly);const domain=clone(domainInput);validate(domain);const {run,roster,seed}=domain;
 if(pin.runId!==run.id||pin.domainDigest!==domain.digest||pin.rosterDigest!==roster.digest||!Number.isSafeInteger(pin.stateVersion)||pin.stateVersion<1||
  !roster.members.some(m=>m.accountId===pin.accountId&&m.characterId===pin.characterId)||typeof verify!=='function'||verify(Object.freeze({...pin}))!==true||
  !Number.isSafeInteger(args.serverNow)||args.serverNow<0||!isHash(args.requestHash)||!/^[A-Za-z0-9_-]{8,128}$/.test(args.requestId))return fail('reservation_pin');
 const repository=new MemoryQModeRunRepository();repository.save(run);
 const service=new QModeService(repository,seed,room=>{
  const {initialPlayerState,...raw}=room;
  const {prepared,players}=baseParty(roster,raw,run.expeditionId,args.balanceVersion);
  // Current domain actors are the frozen once-normalized actors. Room
  // modifiers operate on these, not a second application of the tree.
  if(digest(players)!==digest(run.players))return fail('frozen_party_changed');
  const authority=bindChoicePartyDomainRoomReviewV2(prepared,room,p=>p.roomDigest===digest(room),true);
  const sync=issueChoicePartySyncReviewV2(room,authority,roster.members.map(m=>m.source),{mode:'dungeon',bindingDigest:digest({pin,domainDigest:domain.digest,roomDigest:digest(room)})},(_binding,compiled)=>compiled===digest(room),true);
  return simulateCombatWithServerAuthoritiesV2(room,{choice:authority,partySync:sync.authority,aiPolicy:'tactical'});
 });
 const next=service.choose({runId:run.id,controllerAccountId:run.controllerAccountId,optionNodeId:pin.nodeId,safetyAiPlayerIds:args.safetyAiCharacterIds});
 const node=run.graph.nodes.find(n=>n.nodeId===pin.nodeId);if(!node||!next.lastResolution)return fail('node');
 const pacingMs=liveNodeWaitMs(node.kind,Number(next.lastResolution.result.summary.durationMs??0));
 const pending:Pending={run:next,resolvesAtMs:args.serverNow+pacingMs,pacingMs,startStateHash:sha(run.persistentState),
  settlement:{projection:projection(next,pin.stateVersion+1),enhancedMarks:enhancedDungeonMarks(next),assistanceMarks:0}};
 const clientProjection={...projection(run,pin.stateVersion+1),phase:'resolving_node',options:[],selectedNodeId:pin.nodeId,resolvesAtMs:pending.resolvesAtMs,lastCombat:undefined};
 const privateState={run,seed,pending,choiceDomainDigest:domain.digest,choiceRosterDigest:roster.digest};
 const packet={rpc:'queue_online_live_node_server_v1' as const,args:{p_account_id:pin.accountId,p_run_id:run.id,p_expected_version:pin.stateVersion,p_request_id:args.requestId,p_request_hash:args.requestHash,p_private_state:privateState,p_client_projection:clientProjection}};
 return {packet,packetDigest:digest(packet),nextDomain:pack(roster,next,seed),pendingDigest:digest(pending),releaseReady:false as const,canGrantRewards:false as const};
}
/** A retry must reuse the persisted pending node, not generate a fresh battle.
 * Readiness, due time, revision and complete pending digest must agree. */
export function prepareChoiceLiveFinalizeReviewV2(queued:ReturnType<typeof prepareChoiceLiveQueueReviewV2>,stored:{runId:string;stateVersion:number;serverNow:number;privateState:{run:QModeRun;seed:string;pending:Pending;choiceDomainDigest:string;choiceRosterDigest:string}},actor:{accountId:string;characterId:string},expectedPendingDigest:string,reviewOnly=false){
 enabled(reviewOnly);
 const q=queued.packet.args,p=stored.privateState.pending;
 validate(queued.nextDomain);
 if(!isHash(expectedPendingDigest)||queued.packetDigest!==digest(queued.packet)||queued.pendingDigest!==expectedPendingDigest||digest(p)!==expectedPendingDigest||
  stored.runId!==q.p_run_id||stored.stateVersion!==q.p_expected_version+1||digest(stored.privateState)!==digest(q.p_private_state)||
  !Number.isSafeInteger(stored.serverNow)||stored.serverNow<p.resolvesAtMs||p.startStateHash!==sha(stored.privateState.run.persistentState)||
  digest(p.run)!==digest(queued.nextDomain.run)||!queued.nextDomain.roster.members.some(m=>m.accountId===actor.accountId&&m.characterId===actor.characterId))return fail('finalize_pin');
 const run=p.run,last=run.lastResolution;if(!last||last.nodeId!==run.currentNodeId||!run.persistentState.visitedNodeIds.includes(last.nodeId))return fail('finalize_result');
 const marks=enhancedDungeonMarks(run);
 if(p.settlement.enhancedMarks!==marks||p.settlement.assistanceMarks!==0)return fail('reward_mismatch');
 const packet={rpc:'finalize_online_live_node_server_v1' as const,args:{p_account_id:actor.accountId,p_run_id:run.id,p_expected_version:stored.stateVersion,
  p_private_state:{run,seed:stored.privateState.seed,choiceDomainDigest:queued.nextDomain.digest,choiceRosterDigest:queued.nextDomain.roster.digest},
  p_client_projection:projection(run,stored.stateVersion+1),p_node_id:last.nodeId,p_result:last.result,p_start_state_hash:p.startStateHash,p_enhanced_marks:marks,p_assistance_marks:0}};
 return {packet,packetDigest:digest(packet),releaseReady:false as const,canGrantRewards:false as const};
}
