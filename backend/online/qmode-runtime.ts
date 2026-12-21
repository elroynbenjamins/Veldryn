import {createHash} from 'node:crypto';
import type {GameState} from '../../apps/mobile/src/core/types';
import {EXPEDITIONS} from '../src/server/expeditions/content/launch-content';
import {regularDungeonTierRequiredLevel} from '../src/server/coop/dungeon-entry-policy';
import {regularDungeonEntryError} from '../src/server/coop/dungeon-entry-policy';
import {isPublishedCoopTier} from '../src/server/coop/config';
import {MemoryQModeRunRepository,QModeService,type QModeRun} from '../src/server/coop/qmode';
import {projectQModeRun} from '../src/server/coop/qmode-public-projection';
import {resolveAndFreezeLoadout,type AuthoritativeLoadoutRecord} from '../src/server/coop/loadout-snapshots';
import type {PublishedEcho} from '../src/server/coop/echo-recruitment';
import {createQModeNpcAllies} from '../src/server/coop/qmode-npc-allies';
import type {CoopRunRequest,CoopDecisionCommand} from '../src/shared/coop-types';
import {marksForRun} from '../src/server/expeditions/rewards';
import {frozenRunBaseMarks} from '../src/server/expeditions/reward-base';
import {dungeonRewardState} from '../src/server/coop/dungeon-reward-balance';
import {deriveOnlineCoopSavedLoadout,onlineCoopLoadoutHash,ONLINE_COOP_BALANCE_VERSION} from './coop-loadout';
import {REGIONAL_DUNGEON_BALANCE_VERSION} from '../src/server/coop/regional-power-balance';
import {GameplayError,type GameplayServices} from './gameplay';
import {encounterTreeAuthorityActiveV2} from './gameplay-tree-authority-v2';
import {validateSelectedSocialEchoCharacterIds} from '../../apps/mobile/src/core/coop-social-echoes';
import {prepareSocialEchoCandidates} from './coop-social-echoes';

interface Game {state:GameState|null;version:number;serverNow:number;}
interface Echo {profileId:string;sourceAccountId:string;publishedAtMs:number;record:AuthoritativeLoadoutRecord;}
export interface OnlineQModeState {run:QModeRun;seed:string;pending?:{run:QModeRun;resolvesAtMs:number;startStateHash:string;settlement?:ReturnType<typeof settlement>};}
interface Loaded {stateVersion:number;eventCursor:number;privateState:OnlineQModeState;clientProjection:unknown;serverNow:number;}
type Services=Pick<GameplayServices,'rpc'|'randomId'|'statTreeAuthorityFromMs'|'coopSkillTreeAuthorityFromMs'|'coopKeystoneAuthorityFromMs'>;
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const content=ONLINE_COOP_BALANCE_VERSION;
const projection=(run:QModeRun,version:number,seed:string)=>({...projectQModeRun(run,'qmode',seed),stateVersion:version,decisionId:run.currentNodeId,decisionRevision:version});
function settlement(run:QModeRun,version:number,seed:string){
 const mapBaseMarks=frozenRunBaseMarks(run),last=run.lastResolution!;
 const node=run.graph.nodes.find(row=>row.nodeId===last.nodeId)!;
 const cleared=run.persistentState.visitedNodeIds.filter(id=>id!==run.graph.bossNodeId).length;
 const terminal=run.phase==='completed'||run.phase==='failed';
 return {projection:projection(run,version,seed),enhancedMarks:terminal?marksForRun(mapBaseMarks,run.tier,run.tierScalingVersion===2?dungeonRewardState(run):{cleared:run.phase==='completed',routeProgress:cleared/run.graph.preBossNodeCount,reachedFinalBoss:node.kind==='boss'}):null,assistanceMarks:terminal?Math.max(1,Math.round(mapBaseMarks*.1)):null};
}

/** Composes the existing Q-Mode domain with transactional persistence. Pending
 * combat remains private until database time reaches its simulated duration. */
export class OnlineQModeRuntime{
 constructor(private services:Services){}
 private async receipt(accountId:string,operation:string,resource:string,requestId:string,hash:string){
  const prior=await this.services.rpc<{requestHash:string;response:unknown}|null>('read_online_coop_receipt_server_v1',{p_account_id:accountId,p_operation:operation,p_resource_id:resource,p_request_id:requestId});
  if(prior&&prior.requestHash!==hash)throw new GameplayError('idempotency_key_conflict',409);
  return prior;
 }
 async start(accountId:string,request:CoopRunRequest){
  if(request.mode!=='qmode')throw new GameplayError('invalid_mode');
  const hash=digest(request),prior=await this.receipt(accountId,'qmode_start_v1',accountId,request.requestId,hash);if(prior)return prior.response;
  if(!isPublishedCoopTier(request.tier))throw new GameplayError('dungeon_difficulty_unavailable');
  const definition=EXPEDITIONS[request.dungeonId];if(!definition)throw new GameplayError('dungeon_unavailable');
  const game=await this.services.rpc<Game>('load_online_game_server_v1',{p_account_id:accountId});
  if(!game.state?.character)throw new GameplayError('character_required');
  const record=await deriveOnlineCoopSavedLoadout(this.services,accountId,game.state,game.version,game.serverNow);
  const entryError=regularDungeonEntryError(definition,game.state,record.characterLevel,record.combatPower,request.tier,'qmode');
  if(entryError)throw new GameplayError(entryError);
  const minimum=regularDungeonTierRequiredLevel(definition,request.tier),sync=record.characterLevel;
  const freeze=(source:AuthoritativeLoadoutRecord)=>resolveAndFreezeLoadout({accountId:source.accountId,characterId:source.characterId,loadoutId:source.loadoutId,expectedRevision:source.revision,minLevel:minimum,syncLevel:sync,hostLevelSync:true,repository:{getOwnedLoadout:()=>source}});
  if(record.characterId!==request.characterId||request.loadoutId!=='current')throw new GameplayError('loadout_not_owned');
  // The loadout revision is a UI observation, not a lock on unrelated gathering/combat progress.
  // The actual dungeon snapshot is rebuilt from current authoritative state and checked again
  // by start_online_qmode_server_v1. Do not reject a valid player just for background activity.
  if(request.loadoutRevision>record.revision){const replay=await this.receipt(accountId,'qmode_start_v1',accountId,request.requestId,hash);if(replay)return replay.response;throw new GameplayError('stale_game_version',409);}
  const controller=freeze(record);
  // The client chooses friend/guild CHARACTERS, not published Echo profiles.
  // Each selected donor is freshly derived from its server-owned saved game.
  // This removes the sharing switch and its seven-day opt-in prerequisite.
  const requestedCharacters=request.preferredEchoCharacterIds??[];
  const publishedSelections:string[]=[];
  if(requestedCharacters.length){
   const sources=await prepareSocialEchoCandidates(this.services,accountId,minimum);
   validateSelectedSocialEchoCharacterIds(requestedCharacters,sources.map(source=>source.candidate),record.classId,controller.readiness.role);
   for(const characterId of requestedCharacters){
    const source=sources.find(item=>item.candidate.characterId===characterId);
    if(!source)throw new GameplayError('social_echo_unavailable',409);
    // Recheck role-readiness at the host's authoritative character level.
    try{freeze(source.record);}
    catch{throw new GameplayError('social_echo_unavailable',409);}
    let published:{echoProfileId?:string|null};
    try{
     published=await this.services.rpc<{echoProfileId?:string|null}>('publish_online_coop_loadout_server_v1',{
      p_account_id:source.record.accountId,p_game_version:source.record.revision,
      p_record:source.record,p_snapshot_hash:onlineCoopLoadoutHash(source.record),
      p_readiness:source.readiness,p_share_echo:true,
      p_request_id:'auto-'+digest([accountId,request.requestId,characterId,source.record.revision]).slice(0,58),
     });
    }catch{throw new GameplayError('social_echo_unavailable',409);}
    if(!published?.echoProfileId)throw new GameplayError('social_echo_unavailable',409);
    publishedSelections.push(published.echoProfileId);
   }
  }
  // Previously published random Echoes may predate a saved tree edit. Once
  // tree authority is active, only donors refreshed and published above are
  // eligible; the rest of the party is filled with NPCs.
  const raw=await this.services.rpc<Echo[]>('eligible_online_coop_echoes_server_v1',{p_actor_account_id:accountId,p_min_level:minimum});
  const treeActive=encounterTreeAuthorityActiveV2(this.services,game.serverNow);
  const profiles:PublishedEcho[]=[];
  for(const echo of raw){
   if(treeActive&&!publishedSelections.includes(echo.profileId))continue;
   if(echo.record.accountId!==echo.sourceAccountId)continue;
   try{profiles.push({profileId:echo.profileId,sourceAccountId:echo.sourceAccountId,publishedAtMs:echo.publishedAtMs,optedIn:true,contentVersion:content,blockedAccountIds:[],snapshot:freeze(echo.record)});}catch{continue;}
  }
  const preferredProfileIds=publishedSelections;
  if(preferredProfileIds.some(id=>!profiles.some(profile=>profile.profileId===id)))throw new GameplayError('social_echo_unavailable',409);
  // NPC filler power is unchanged: host-level syncing applies to real borrowed builds only.
   const npcSnapshots=createQModeNpcAllies({minimumLevel:minimum,syncLevel:Math.min(sync,definition.recommendedLevel),controllerLevel:record.characterLevel});
  const seed=this.services.randomId()+this.services.randomId(),id=this.services.randomId();
  const domain=new QModeService(new MemoryQModeRunRepository(),seed);
  const run=domain.create({requestId:request.requestId,runId:id,controllerAccountId:accountId,controllerSnapshot:controller,expeditionId:definition.id,tier:request.tier,contentVersion:content,balanceVersion:REGIONAL_DUNGEON_BALANCE_VERSION,nowMs:game.serverNow,profiles,npcSnapshots,preferredProfileIds});
  const members=[{memberKind:'human',snapshot:controller,sourceHash:onlineCoopLoadoutHash(record),profileId:null},...run.players.slice(1).map(player=>{
   const selected=profiles.find(row=>row.snapshot.characterId===player.id&&run.echoSourceAccountIds.includes(row.sourceAccountId));
   if(selected){const source=raw.find(row=>row.profileId===selected.profileId)!;return {memberKind:'echo',snapshot:selected.snapshot,sourceHash:onlineCoopLoadoutHash(source.record),profileId:selected.profileId};}
   const npc=npcSnapshots.find(row=>row.characterId===player.id&&run.npcCharacterIds?.includes(row.characterId));
   if(!npc)throw new Error('qmode_npc_missing');
   return {memberKind:'npc',snapshot:npc,sourceHash:npc.snapshotHash,profileId:null};
  })];
  return this.services.rpc('start_online_qmode_server_v1',{p_account_id:accountId,p_game_version:game.version,p_request_id:request.requestId,p_request_hash:hash,p_run_id:id,p_private_state:{run,seed},p_client_projection:projection(run,1,seed),p_members:members,p_seed_hash:digest(seed)});
 }
 async load(accountId:string,runId:string){
  const loaded=await this.services.rpc<Loaded>('load_online_qmode_server_v1',{p_account_id:accountId,p_run_id:runId});
  const pending=loaded.privateState.pending;
  if(!pending||loaded.serverNow<pending.resolvesAtMs)return loaded.clientProjection;
  const run=pending.run,last=run.lastResolution!,final=settlement(run,loaded.stateVersion+1,loaded.privateState.seed);
  try{
   return await this.services.rpc('finalize_online_qmode_node_server_v1',{p_account_id:accountId,p_run_id:runId,p_expected_version:loaded.stateVersion,p_private_state:{run,seed:loaded.privateState.seed},p_client_projection:final.projection,p_node_id:last.nodeId,p_result:last.result,p_start_state_hash:pending.startStateHash,p_enhanced_marks:final.enhancedMarks,p_assistance_marks:final.assistanceMarks});
  }catch(error){
   // The due worker may commit this exact node between load and finalize.
   // A revision conflict is not a failed run: reread the authoritative
   // snapshot, but never resubmit the same reward or suppress other errors.
   const reason=error instanceof Error?error.message:String(error);
   if(!reason.toUpperCase().includes('STALE_STATE'))throw error;
   const refreshed=await this.services.rpc<Loaded>('load_online_qmode_server_v1',{p_account_id:accountId,p_run_id:runId});
   if(refreshed.stateVersion>loaded.stateVersion&&!refreshed.privateState.pending)return refreshed.clientProjection;
   throw error;
  }
 }
 async purchaseMerchant(accountId:string,runId:string,request:{requestId:string;expectedVersion:number;offerId:string}){
  const hash=digest(request),operation='qmode_merchant_purchase_v1';
  const prior=await this.receipt(accountId,operation,runId,request.requestId,hash);if(prior)return prior.response;
  const loaded=await this.services.rpc<Loaded>('load_online_qmode_server_v1',{p_account_id:accountId,p_run_id:runId});
  if(loaded.privateState.pending)throw new GameplayError('node_resolving',409);
  if(loaded.stateVersion!==request.expectedVersion){const replay=await this.receipt(accountId,operation,runId,request.requestId,hash);if(replay)return replay.response;throw new GameplayError('stale_state',409);}
  const {run:before,seed}=loaded.privateState;
  if(before.phase!=='awaiting_choice')throw new GameplayError('run_not_awaiting_choice',409);
  const repository=new MemoryQModeRunRepository();repository.save(before);
  const actorId=before.players[0]?.id;if(!actorId)throw new GameplayError('invalid_merchant_actor');
  const next=new QModeService(repository,seed).purchaseMerchant({runId,controllerAccountId:accountId,actorId,offerId:request.offerId});
  const client=projection(next,loaded.stateVersion+1,seed);
  return this.services.rpc('purchase_online_qmode_merchant_server_v1',{p_account_id:accountId,p_run_id:runId,p_expected_version:loaded.stateVersion,p_request_id:request.requestId,p_request_hash:hash,p_offer_id:request.offerId,p_actor_id:actorId,p_private_state:{run:next,seed},p_client_projection:client});
 }
 async choose(accountId:string,runId:string,request:CoopDecisionCommand){
  const hash=digest(request);
  // Both reads are account-scoped and non-mutating; keep the receipt authoritative
  // even if a replay arrives after the run has closed or the snapshot read fails.
  const [receiptRead,snapshotRead]=await Promise.allSettled([
   this.receipt(accountId,'qmode_choose_v1',runId,request.requestId,hash),
   this.services.rpc<Loaded>('load_online_qmode_server_v1',{p_account_id:accountId,p_run_id:runId}),
  ]);
  if(receiptRead.status==='rejected')throw receiptRead.reason;
  const prior=receiptRead.value;if(prior)return prior.response;
  if(snapshotRead.status==='rejected')throw snapshotRead.reason;
  const loaded=snapshotRead.value;
  if(loaded.privateState.pending){const replay=await this.receipt(accountId,'qmode_choose_v1',runId,request.requestId,hash);if(replay)return replay.response;throw new GameplayError('node_resolving',409);}
  if(request.decisionRevision!==loaded.stateVersion||request.decisionId!==loaded.privateState.run.currentNodeId){const replay=await this.receipt(accountId,'qmode_choose_v1',runId,request.requestId,hash);if(replay)return replay.response;throw new GameplayError('stale_state',409);}
  const {run:before,seed}=loaded.privateState,repository=new MemoryQModeRunRepository();repository.save(before);
  const domain=new QModeService(repository,seed),run=domain.choose({runId,controllerAccountId:accountId,optionNodeId:request.optionId,boonId:request.boonId});
  // Simulation is already finished when this response is queued. Echo does
  // not need to wait through the entire simulated 30–180s battle before
  // the server commits its result. Live keeps separate synchronized pacing.
  // The offline worker needs the final projection even if the app disconnects.
  // This is server-authored and stored privately; only the preparing view is
  // exposed until the persisted node result is finalized.
  const final=settlement(run,loaded.stateVersion+2,seed);
  const chosen=run.graph.nodes.find(node=>node.nodeId===request.optionId);
  const duration=chosen?.kind==='boss'?1_800:chosen?.kind==='elite'?1_400:chosen?.kind==='battle'?900:0;
  const resolvesAtMs=loaded.serverNow+duration;
  const client={...projection(before,loaded.stateVersion+1,seed),phase:'resolving_node',options:[],selectedNodeId:request.optionId,resolvesAtMs,boonOffers:undefined,artifactOffers:undefined};
  return this.services.rpc('queue_online_qmode_node_server_v1',{p_account_id:accountId,p_run_id:runId,p_expected_version:loaded.stateVersion,p_request_id:request.requestId,p_request_hash:hash,p_private_state:{run:before,seed,pending:{run,resolvesAtMs,startStateHash:digest(before.persistentState),settlement:final}},p_client_projection:client});
 }
}
