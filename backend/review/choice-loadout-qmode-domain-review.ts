/** Private mixed-roster Q-Mode/Endurance candidate. Recruitment, consent,
 * host scaling, route generation, boons, checkpoint bosses, room pressure,
 * reward cadence and claim ownership remain in the existing domain. No RPC
 * invocation, DB migration or live activation. */
import {createHash} from 'node:crypto';
import {QModeService,MemoryQModeRunRepository,type QModeRun} from '../src/server/coop/qmode';
import {initialPersistentRunState} from '../src/server/expeditions/node-resolution';
import {buildExpeditionEncounter} from '../src/server/combat/expedition-combat-service';
import {prepareChoiceQModeControllerReviewV2,bindChoiceQModeRoomReviewV2,type ChoicePlayerSource} from '../src/server/combat/v2/choice-progression-engine-authority';
import {simulateCombatWithServerAuthoritiesV2} from '../src/server/combat/engine-v2-review';
import {regionalCombatPowerBoost,REGIONAL_DUNGEON_BALANCE_VERSION} from '../src/server/coop/regional-power-balance';
import {COOP_HOST_LEVEL_NORMALIZATION_VERSION} from '../src/server/coop/normalization';
import {projectQModeRun} from '../src/server/coop/qmode-public-projection';
import {qmodeSettlementForRun} from '../online/qmode-runtime';
import {projectFrozenChoiceLiveEquipmentV2} from './choice-loadout-live-equipment';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import type {CombatantDefinition} from '../src/server/combat/types';
import type {LockedChoiceGameV2,LockedChoiceEncounterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
type Start=Parameters<QModeService['create']>[0];
type Controller={actor:CombatantDefinition;source:ChoicePlayerSource;choiceDigest:string;equipmentDigest:string};
type Domain={schema:'choice-qmode-domain-review-v1';run:QModeRun;seed:string;controller:Controller;calibrationLevel:number;syncLevel:number;visibleLevel?:number;balanceVersion:string;combatPower?:number;digest:string};
type Pin={runId:string;accountId:string;characterId:string;domainDigest:string;stateVersion:number;nodeId:string};
const fail=(s:string):never=>{throw Error('choice_qmode_domain_'+s);};
const enabled=(review:boolean)=>{if(review!==true||process.env.NODE_ENV==='production')fail('disabled');};
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function pack(body:Omit<Domain,'digest'>):Domain{const detached=clone(body);return {...detached,digest:digest(detached)};}
function validate(d:Domain){
 const {digest:h,...body}=d;
 if(d.schema!=='choice-qmode-domain-review-v1'||!hash(h)||digest(body)!==h||d.run.qmodePressureVersion!==1||d.run.players.length!==4||
  d.run.controllerAccountId!==d.controller.source.accountId||d.run.players[0].id!==d.controller.source.characterId||d.controller.actor.id!==d.controller.source.actorId||
  d.controller.source.actorId!==d.controller.source.characterId||!hash(d.controller.choiceDigest)||!hash(d.controller.equipmentDigest)||
  d.run.players.slice(1).some(a=>a.combatV2!==undefined))return fail('scope');
}
function compile(d:Omit<Domain,'digest'>,enemies:CombatantDefinition[],seed:string){
 const prepared=prepareChoiceQModeControllerReviewV2(clone(d.controller.actor),d.controller.source,enemies,enemies.map(e=>({actorId:e.id,kitId:e.id,revision:1,resistanceBps:{}})),seed,d.calibrationLevel,d.syncLevel,d.visibleLevel,true);
 const a=prepared.controller,boost=regionalCombatPowerBoost(d.run.expeditionId,d.combatPower,d.balanceVersion===REGIONAL_DUNGEON_BALANCE_VERSION),survival=1+(boost-1)*.7;
 return {...prepared,controller:{...a,stats:{...a.stats,attackPower:a.stats.attackPower*boost,healingPower:a.stats.healingPower*boost,defense:a.stats.defense*survival,maxHp:a.stats.maxHp*survival}}};
}
/** For a production-shaped source use the locked owned controller projection.
 * The independent verify callback must attest the existing controller
 * loadout hash and the selected published Echo/NPC inputs under server policy. */
export function createChoiceQModeDomainReviewV2(input:Start,seed:string,game:LockedChoiceGameV2,choice:LockedChoiceEncounterV2,syncLevel:number,verify:(input:Start,choiceDigest:string)=>boolean,reviewOnly=false){
 enabled(reviewOnly);
 if(choice.reservationId!==input.runId||choice.accountId!==input.controllerAccountId||choice.characterId!==input.controllerSnapshot.characterId||
  choice.selected.source.actorId!==choice.characterId||choice.gameRevision!==String(input.controllerSnapshot.revision))return fail('controller');
 const projected=projectFrozenChoiceLiveEquipmentV2(game,choice,input.controllerAccountId);
 return initializeChoiceQModeDomainReviewV2(input,seed,{actor:projected.actor,source:projected.source,choiceDigest:choice.digest,equipmentDigest:projected.evidenceDigest},syncLevel,verify,true);
}
/** Internal deterministic fixture/review boundary; never accepts HTTP JSON. */
export function initializeChoiceQModeDomainReviewV2(input:Start,seed:string,controller:Controller,syncLevel:number,verify:(input:Start,choiceDigest:string)=>boolean,reviewOnly=false){
 enabled(reviewOnly);input=clone(input);controller=clone(controller);
 if(typeof verify!=='function'||verify(clone(input),controller.choiceDigest)!==true||!hash(controller.choiceDigest)||!hash(controller.equipmentDigest)||
  controller.source.accountId!==input.controllerAccountId||controller.source.characterId!==input.controllerSnapshot.characterId||
  controller.actor.id!==controller.source.actorId||controller.actor.id!==controller.source.characterId)return fail('source');
 const snapshot=input.controllerSnapshot,n=snapshot.normalized;
 const run=new QModeService(new MemoryQModeRunRepository(),seed).create(input);
 const body:Omit<Domain,'digest'>={schema:'choice-qmode-domain-review-v1',run,seed,controller,calibrationLevel:n.before.level,syncLevel,
  ...(n.normalizationVersion===COOP_HOST_LEVEL_NORMALIZATION_VERSION?{visibleLevel:snapshot.characterLevel??n.effectiveLevel}:{}),balanceVersion:input.balanceVersion,
  ...(snapshot.combatPower===undefined?{}:{combatPower:snapshot.combatPower})};
 const node=run.graph.nodes.find(n=>['battle','elite','boss'].includes(n.kind));if(!node)return fail('graph');
 const compiled=compile(body,buildExpeditionEncounter({encounterId:node.contentId}),seed);
 if(compiled.controller.level!==n.effectiveLevel)return fail('host_level');
 run.players=[compiled.controller,...run.players.slice(1)];run.persistentState=initialPersistentRunState(run.players);
 const d=pack(body);validate(d);return d;
}
export function prepareChoiceQModeQueueReviewV2(domain:Domain,pin:Pin,args:{requestId:string;requestHash:string;serverNow:number;boonId?:string},verify:(pin:Pin)=>boolean,reviewOnly=false){
 enabled(reviewOnly);domain=clone(domain);validate(domain);const {run,seed}=domain;
 if(pin.runId!==run.id||pin.domainDigest!==domain.digest||pin.accountId!==run.controllerAccountId||pin.characterId!==domain.controller.source.characterId||
  !Number.isSafeInteger(pin.stateVersion)||pin.stateVersion<1||!Number.isSafeInteger(args.serverNow)||args.serverNow<0||!hash(args.requestHash)||
  !/^[A-Za-z0-9_-]{8,128}$/.test(args.requestId)||typeof verify!=='function'||verify(Object.freeze({...pin}))!==true)return fail('pin');
 const repo=new MemoryQModeRunRepository();repo.save(run);
 const service=new QModeService(repo,seed,room=>{
  const compiled=compile(domain,room.enemies,room.seed);
  if(digest(compiled.controller)!==digest(run.players[0]))return fail('controller_changed');
  const authority=bindChoiceQModeRoomReviewV2(compiled.raw,room,run.players,domain.controller.actor.id,p=>p.roomDigest===digest(room)&&p.partyDigest===digest(run.players),true);
  return simulateCombatWithServerAuthoritiesV2(room,{choice:authority,aiPolicy:'tactical'});
 });
 const next=service.choose({runId:run.id,controllerAccountId:pin.accountId,optionNodeId:pin.nodeId,boonId:args.boonId});
 const last=next.lastResolution;if(!last)return fail('result');
 const duration=Number(last.result.summary.durationMs??0);
 if(!Number.isFinite(duration)||duration<0||duration>180000)return fail('duration');
 const resolvesAtMs=args.serverNow+duration,settlement=qmodeSettlementForRun(next,pin.stateVersion+1,seed);
 const pending={run:next,resolvesAtMs,startStateHash:sha(run.persistentState),settlement};
 const privateState={run,seed,pending,choiceDomainDigest:domain.digest};
 const projection={...projectQModeRun(run,'qmode',seed),stateVersion:pin.stateVersion+1,decisionId:run.currentNodeId,decisionRevision:pin.stateVersion+1,phase:'resolving_node',options:[],selectedNodeId:pin.nodeId,resolvesAtMs,boonOffers:undefined,artifactOffers:undefined};
 const packet={rpc:'queue_online_qmode_node_server_v1' as const,args:{p_account_id:pin.accountId,p_run_id:run.id,p_expected_version:pin.stateVersion,p_request_id:args.requestId,p_request_hash:args.requestHash,p_private_state:privateState,p_client_projection:projection}};
 const {digest:_,...body}=domain;
 return {packet,packetDigest:digest(packet),pendingDigest:digest(pending),nextDomain:pack({...body,run:next}),releaseReady:false as const,canGrantRewards:false as const};
}
export function prepareChoiceQModeFinalizeReviewV2(queued:ReturnType<typeof prepareChoiceQModeQueueReviewV2>,stored:{runId:string;stateVersion:number;serverNow:number;privateState:ReturnType<typeof prepareChoiceQModeQueueReviewV2>['packet']['args']['p_private_state']},actor:{accountId:string;characterId:string},expectedPendingDigest:string,reviewOnly=false){
 enabled(reviewOnly);validate(queued.nextDomain);const q=queued.packet.args,p=stored.privateState.pending;
 if(!hash(expectedPendingDigest)||queued.pendingDigest!==expectedPendingDigest||digest(p)!==expectedPendingDigest||queued.packetDigest!==digest(queued.packet)||
  stored.runId!==q.p_run_id||stored.stateVersion!==q.p_expected_version+1||digest(stored.privateState)!==digest(q.p_private_state)||
  !Number.isSafeInteger(stored.serverNow)||stored.serverNow<p.resolvesAtMs||p.startStateHash!==sha(stored.privateState.run.persistentState)||
  actor.accountId!==queued.nextDomain.run.controllerAccountId||actor.characterId!==queued.nextDomain.controller.source.characterId||
  digest(p.run)!==digest(queued.nextDomain.run))return fail('finalize_pin');
 const run=p.run,last=run.lastResolution;if(!last||last.nodeId!==run.currentNodeId||!run.persistentState.visitedNodeIds.includes(last.nodeId))return fail('result');
 const final=qmodeSettlementForRun(run,stored.stateVersion+1,stored.privateState.seed);
 const original=qmodeSettlementForRun(run,stored.stateVersion,stored.privateState.seed);
 if(digest(original)!==digest(p.settlement))return fail('reward_mismatch');
 const packet={rpc:'finalize_online_qmode_node_server_v1' as const,args:{p_account_id:actor.accountId,p_run_id:run.id,p_expected_version:stored.stateVersion,p_private_state:{run,seed:stored.privateState.seed,choiceDomainDigest:queued.nextDomain.digest},p_client_projection:final.projection,p_node_id:last.nodeId,p_result:last.result,p_start_state_hash:p.startStateHash,p_enhanced_marks:final.enhancedMarks,p_assistance_marks:final.assistanceMarks}};
 return {packet,packetDigest:digest(packet),releaseReady:false as const,canGrantRewards:false as const};
}
