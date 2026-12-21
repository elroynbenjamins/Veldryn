import {createHash} from 'node:crypto';
import type {GameState} from '../../apps/mobile/src/core/types';
import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../../apps/mobile/src/core/progression';
import {EVENT_EXPEDITIONS,eventTierMinLevel,eventTierRewardMarks,isFrostfallEventExpedition} from '../src/server/expeditions/content/event-expeditions';
import {EventExpeditionService,MemoryEventRunRepository,eventBossMechanicProjection,eventMechanicProjection,eventObjectiveProjection,effectiveEventNode,type EventRun} from '../src/server/expeditions/event-service';
import {keystoneGrantsFromSnapshots,resolveAndFreezeLoadout,type AuthoritativeLoadoutRecord,type FrozenLoadoutSnapshot} from '../src/server/coop/loadout-snapshots';
import {recruitQModeAllies,type QModeAlly,type PublishedEcho} from '../src/server/coop/echo-recruitment';
import {createQModeNpcAllies} from '../src/server/coop/qmode-npc-allies';
import {projectCombatReplay} from '../src/server/coop/combat-replay-projection';
import {publicCoopRoomOutcome} from '../src/server/coop/qmode-public-projection';
import {combatantFromVerifiedSnapshot} from '../src/server/combat/snapshot-adapter';
import {expeditionEncounterPreview} from '../src/server/combat/expedition-combat-service';
import type {CoopDecisionCommand,CoopRole} from '../src/shared/coop-types';
import {deriveOnlineCoopSavedLoadout,onlineCoopLoadoutHash,ONLINE_COOP_BALANCE_VERSION} from './coop-loadout';
import {GameplayError,type GameplayServices} from './gameplay';
import {encounterTreeAuthorityActiveV2} from './gameplay-tree-authority-v2';
import {frostfallRewardScale} from '../src/server/expeditions/frostfall-endurance';
import {readFrostfallPracticeEventId} from './frostfall-preview-practice';
import {promotedEventCurrency} from '../../apps/mobile/src/content/event-currency-promotion';
import {prepareSocialEchoCandidates} from './coop-social-echoes';
import {validateSelectedSocialEchoCharacterIds} from '../../apps/mobile/src/core/coop-social-echoes';

interface Game {state:GameState|null;version:number;serverNow:number;liveEvent?:GameState['account']['liveEvent'];}
interface Echo {profileId:string;sourceAccountId:string;publishedAtMs:number;record:AuthoritativeLoadoutRecord;}
export interface OnlineEventExpeditionState {run:EventRun;seed:string;liveEventId:string;}
interface Loaded {stateVersion:number;eventCursor:number;privateState:OnlineEventExpeditionState;clientProjection:unknown;serverNow:number;}
type Services=Pick<GameplayServices,'rpc'|'randomId'|'statTreeAuthorityFromMs'|'coopSkillTreeAuthorityFromMs'|'coopKeystoneAuthorityFromMs'>;
export interface OnlineEventExpeditionStartRequest {requestId:string;eventExpeditionId:string;tier?:number;characterId:string;loadoutId:string;loadoutRevision:number;prelaunchPractice?:true;preferredEchoCharacterIds?:string[];}

const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const player=(snapshot:FrozenLoadoutSnapshot)=>combatantFromVerifiedSnapshot(snapshot.normalized.snapshot,snapshot.normalized.abilities);

function role(value:string):CoopRole{if(value==='tank'||value==='damage'||value==='support')return value;throw new GameplayError('invalid_coop_role');}
export function projectOnlineEventRun(run:EventRun,version:number,liveEventId:string,serverNow=Date.now()){
 const definition=EVENT_EXPEDITIONS.find(item=>item.id===run.eventId);if(!definition)throw new GameplayError('unknown_event_expedition');
 const current=run.graph.nodes.find(node=>node.nodeId===run.currentNodeId);
 const options=run.phase==='awaiting_choice'&&current?current.nextNodeIds.map(id=>run.graph.nodes.find(node=>node.nodeId===id)).filter((node):node is NonNullable<typeof node>=>Boolean(node)).map(node=>effectiveEventNode(run,node)).map(node=>({nodeId:node.nodeId,kind:node.kind,risk:node.risk,rewardTag:node.rewardTag,title:node.title,mechanicDelta:node.mechanicDelta??0,objectiveDelta:node.objectiveDelta??0,reactionLabel:node.reactionLabel,...(['battle','elite','boss'].includes(node.kind)?{encounterPreview:expeditionEncounterPreview(node.contentId,run.syncLevel)}:{})})):[];
 const mechanic=eventMechanicProjection(run),objective=eventObjectiveProjection(run),bossProfile=eventBossMechanicProjection(run);
 const bossMechanic=bossProfile?{profileId:bossProfile.profileId,label:bossProfile.label,summary:bossProfile.summary,tone:bossProfile.tone,telegraph:bossProfile.telegraph}:undefined;
 const wasBossExit=run.graph.nodes.some(node=>node.nodeId===run.lastResolution?.nodeId&&node.kind==='boss');
 const summary=wasBossExit?run.lastResolution?.result.summary:undefined;
 const list=(value:unknown)=>Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'):[];
 const phaseLabels=new Map(bossProfile?.telegraph.phases.map(item=>[item.id,item.label])??[]);
 const abilityLabels=new Map(bossProfile?.telegraph.castAbilities.map(item=>[item.id,item.label])??[]);
 const fallback=(id:string)=>id.replace(/^EVENT_[A-Z]+_BOSS_/,'').replace(/_/g,' ').toLowerCase().replace(/\b\w/g,char=>char.toUpperCase());
 const bossRecap=summary?{
  durationMs:typeof summary.durationMs==='number'?summary.durationMs:0,
  downs:Array.isArray(summary.downs)?summary.downs.filter(item=>typeof item==='string').length:0,
  phasesTriggered:list(summary.bossPhaseIds).map(id=>phaseLabels.get(id)??fallback(id)),
  abilitiesCast:list(summary.bossCastAbilityIds).map(id=>abilityLabels.get(id)??fallback(id)),
 }:undefined;
 return {
  runId:run.id,eventExpeditionId:run.eventId,tier:run.tier??1,liveEventId,eventName:definition.eventName,dungeonName:definition.name,phase:run.phase,
  stateVersion:version,decisionId:run.currentNodeId,decisionRevision:version,
  ...(run.graph.generatorVersion==='event-route-v5-endurance-v2'&&current?{endurance:{normalRoomsCleared:Math.min(run.graph.preBossNodeCount,Math.max(0,current.kind==='boss'||run.phase==='failed'?current.depth-1:current.depth)),maxNormalRooms:run.graph.preBossNodeCount},practiceOnly:run.practiceOnly===true,...(run.prelaunchPractice?{prelaunchPractice:true as const}:{})}:{}),
  team:run.players.map((member,index)=>{const state=run.persistentState.actors[member.id],companionId=(member.tags??[]).find(tag=>tag.startsWith('companion:'))?.slice('companion:'.length),bodyTag=(member.tags??[]).find(tag=>tag.startsWith('body:'))?.slice('body:'.length),bodyPresentation=bodyTag==='female'?'female' as const:bodyTag==='male'?'male' as const:undefined;return{memberId:member.id,displayName:member.name,role:role(member.role),classId:member.classId??'',bodyPresentation,companionId,kind:index===0?'controller' as const:member.id.startsWith('npc:qmode:')?'npc' as const:'echo' as const,effectiveLevel:member.level,currentHp:state?.hp??member.stats.maxHp,maximumHp:member.stats.maxHp,downed:state?.downed??false};}),
  options,mechanic,objective,bossMechanic,bossRecap,lastCombat:projectCombatReplay(run.lastResolution),lastRoomOutcome:publicCoopRoomOutcome(run.lastResolution?.nodeId,run.lastResolution?.result.summary),settlement:{status:run.settlement,rewardMarks:run.rewardMarks??(run.practiceOnly?0:promotedEventCurrency(liveEventId,Math.round((eventTierRewardMarks(definition,run.tier??1)+mechanic.rewardBonus+objective.rewardBonus)*frostfallRewardScale(run.graph)),serverNow))},
 };
}

/** Persistent online adapter for seasonal expedition simulation. The browser sends
 * selection ids/revisions only; combat stats, LiveOps state and Echoes are rebuilt
 * from authoritative server state before the run is committed. */
export class OnlineEventExpeditionRuntime{
 constructor(private services:Services){}
 private async receipt(accountId:string,operation:string,resource:string,requestId:string,hash:string){
  const prior=await this.services.rpc<{requestHash:string;response:unknown}|null>('read_online_coop_receipt_server_v1',{p_account_id:accountId,p_operation:operation,p_resource_id:resource,p_request_id:requestId});
  if(prior&&prior.requestHash!==hash)throw new GameplayError('idempotency_key_conflict',409);
  return prior;
 }
 async start(accountId:string,request:OnlineEventExpeditionStartRequest){
  // Turning was replaced by the annual Remembrance festival, not a dungeon.
  if(request.eventExpeditionId==='EVENT_TURNING_CHRONICLE_VAULT')throw new GameplayError('unknown_event_expedition');
  const hash=digest(request),prior=await this.receipt(accountId,'event_start_v1',accountId,request.requestId,hash);if(prior)return prior.response;
  const definition=EVENT_EXPEDITIONS.find(item=>item.id===request.eventExpeditionId);if(!definition)throw new GameplayError('unknown_event_expedition');
  const selectedTier=request.tier??1,requiredLevel=eventTierMinLevel(definition,selectedTier);
  const game=await this.services.rpc<Game>('load_online_game_server_v1',{p_account_id:accountId});
  const runtime=game.liveEvent;
  const frostfall=isFrostfallEventExpedition(definition.id),prelaunchPractice=request.prelaunchPractice===true;
  let liveEventId:string;
  if(prelaunchPractice){
   if(!frostfall)throw new GameplayError('event_not_live');
   const granted=await readFrostfallPracticeEventId(this.services,accountId);
   if(!granted)throw new GameplayError('event_not_live');
   liveEventId=granted;
  }else{
   if(!runtime?.enabled||game.serverNow<runtime.startsAtMs||game.serverNow>=runtime.endsAtMs||!runtime.eventId.startsWith(`${definition.liveEventSeriesId}_`))throw new GameplayError('event_not_live');
   if(frostfall&&runtime.modules?.includes('expedition')!==true)throw new GameplayError('event_not_live');
   liveEventId=runtime.eventId;
  }
  const dailyBudget=frostfall&&!prelaunchPractice?await this.services.rpc<number>('online_event_expedition_daily_budget_server_v1',{p_account_id:accountId,p_event_id:liveEventId}):2;
  if(!Number.isInteger(dailyBudget)||dailyBudget<0||dailyBudget>2)throw new GameplayError('event_reward_budget_unavailable',503);
  const practiceOnly=prelaunchPractice||(frostfall&&dailyBudget===0);
  if(!game.state?.character)throw new GameplayError('character_required');
  const record=await deriveOnlineCoopSavedLoadout(this.services,accountId,game.state,game.version,game.serverNow);
  if(record.characterId!==request.characterId||request.loadoutId!=='current')throw new GameplayError('loadout_not_owned',403);
  // A stale preview after unrelated activity must not block an otherwise eligible run.
  // Freeze and validate the current server-derived character, never the preview revision.
  if(request.loadoutRevision>record.revision){const replay=await this.receipt(accountId,'event_start_v1',accountId,request.requestId,hash);if(replay)return replay.response;throw new GameplayError('stale_game_version',409);}
  const gateLevel=isFrostfallEventExpedition(definition.id)?requiredLevel:rebaseLevel(definition.minLevel);
  // Event difficulty controls enemy scaling through EventRun.syncLevel. It must not
  // cap a player's visible or effective level. Preserve each character's own
  // level in the frozen loadout while keeping the event tier gate above.
  const freeze=(source:AuthoritativeLoadoutRecord,syncLevel=source.characterLevel)=>resolveAndFreezeLoadout({accountId:source.accountId,characterId:source.characterId,loadoutId:source.loadoutId,expectedRevision:source.revision,minLevel:gateLevel,syncLevel,hostLevelSync:true,repository:{getOwnedLoadout:()=>source}});
  const controllerForRole=freeze(record);
  // Friend and guild characters are selected by character ID, re-derived from
  // current server state, and published for this run exactly like regular dungeons.
  // NPCs remain available for any roles the social roster does not fill.
  const requestedCharacters=request.preferredEchoCharacterIds??[];
  if(requestedCharacters.length>3||requestedCharacters.some(id=>typeof id!=='string'))throw new GameplayError('invalid_echo_selection',400);
  const publishedSelections:string[]=[];
  if(requestedCharacters.length){
   const sources=await prepareSocialEchoCandidates(this.services,accountId,gateLevel);
   validateSelectedSocialEchoCharacterIds(requestedCharacters,sources.map(source=>source.candidate),record.classId,controllerForRole.readiness.role);
   for(const characterId of requestedCharacters){
    const source=sources.find(item=>item.candidate.characterId===characterId);
    if(!source)throw new GameplayError('social_echo_unavailable',409);
    let published:{echoProfileId?:string|null};
    try{
     published=await this.services.rpc<{echoProfileId?:string|null}>('publish_online_coop_loadout_server_v1',{
      p_account_id:source.record.accountId,p_game_version:source.record.revision,
      p_record:source.record,p_snapshot_hash:onlineCoopLoadoutHash(source.record),
      p_readiness:source.readiness,p_share_echo:true,
      p_request_id:'event-auto-'+digest([accountId,request.requestId,characterId,source.record.revision]).slice(0,54),
     });
    }catch{throw new GameplayError('social_echo_unavailable',409);}
    if(!published?.echoProfileId)throw new GameplayError('social_echo_unavailable',409);
    publishedSelections.push(published.echoProfileId);
   }
  }
  const treeActive=encounterTreeAuthorityActiveV2(this.services,game.serverNow);
  const raw=await this.services.rpc<Echo[]>('eligible_online_coop_echoes_server_v1',{p_actor_account_id:accountId,p_min_level:gateLevel});
  const profiles:PublishedEcho[]=[];
  for(const echo of raw){
   if(treeActive&&!publishedSelections.includes(echo.profileId))continue;
   if(echo.record.accountId!==echo.sourceAccountId)continue;
   try{profiles.push({profileId:echo.profileId,sourceAccountId:echo.sourceAccountId,publishedAtMs:echo.publishedAtMs,optedIn:true,contentVersion:ONLINE_COOP_BALANCE_VERSION,blockedAccountIds:[],snapshot:freeze(echo.record)});}catch{continue;}
  }
  const seed=this.services.randomId()+this.services.randomId();
  const recruitment={serverSecret:seed,requestId:request.requestId,controllerAccountId:accountId,controllerRole:controllerForRole.readiness.role,controllerClassId:controllerForRole.classId,contentVersion:ONLINE_COOP_BALANCE_VERSION,nowMs:game.serverNow,profiles};
  const allies:ReadonlyArray<QModeAlly>=recruitQModeAllies({...recruitment,npcSnapshots:createQModeNpcAllies({minimumLevel:gateLevel,syncLevel:gateLevel,controllerLevel:record.characterLevel}),preferredProfileIds:publishedSelections});
  const sourceFor=(ally:QModeAlly)=>raw.find(item=>item.profileId===ally.echo?.profileId);
  const selectedSources=allies.flatMap(ally=>{if(ally.kind==='npc')return [];const source=sourceFor(ally);if(!source)throw new GameplayError('echo_no_longer_eligible',409);return [source];});
  const scaling=definition.levelScaling,averageLobbyLevel=frostfall?requiredLevel:scaling?Math.max(scaling.minLevel,Math.min(scaling.maxLevel,Math.round([record.combatScalingLevel??record.characterLevel,...selectedSources.map(echo=>echo.record.combatScalingLevel??echo.record.characterLevel)].reduce((sum,level)=>sum+level,0)/(1+selectedSources.length)))):definition.minLevel;
  const controller=freeze(record);
  const members=[{memberKind:'human',snapshot:controller,sourceHash:onlineCoopLoadoutHash(record),profileId:null},...allies.map(ally=>{
   if(ally.kind==='npc')return {memberKind:'npc',snapshot:ally.snapshot,sourceHash:ally.snapshot.snapshotHash,profileId:null};
   const source=sourceFor(ally);if(!source||!ally.echo)throw new GameplayError('echo_no_longer_eligible',409);
   return {memberKind:'echo',snapshot:freeze(source.record),sourceHash:onlineCoopLoadoutHash(source.record),profileId:ally.echo.profileId};
  })];
  const snapshots=members.map(member=>member.snapshot),runId=this.services.randomId(),repository=new MemoryEventRunRepository(),domain=new EventExpeditionService(repository,seed);
  const run=domain.start({requestId:request.requestId,runId,accountId,eventId:definition.id,tier:selectedTier,practiceOnly,prelaunchPractice,activeLiveEventId:liveEventId,members:snapshots.map(snapshot=>({accountId:snapshot.accountId,characterId:snapshot.characterId,role:snapshot.readiness.role})),players:snapshots.map(player),statTreeGrants:keystoneGrantsFromSnapshots(members.map(member=>member.snapshot)),nowMs:game.serverNow});
  return this.services.rpc('start_online_event_expedition_server_v1',{p_account_id:accountId,p_game_version:game.version,p_request_id:request.requestId,p_request_hash:hash,p_run_id:runId,p_live_event_id:liveEventId,p_private_state:{run,seed,liveEventId},p_client_projection:projectOnlineEventRun(run,1,liveEventId,game.serverNow),p_members:members,p_seed_hash:digest(seed)});
 }
 async load(accountId:string,runId:string){
  const loaded=await this.services.rpc<Loaded>('load_online_event_expedition_server_v1',{p_account_id:accountId,p_run_id:runId});
  return loaded.clientProjection;
 }
 async choose(accountId:string,runId:string,request:CoopDecisionCommand){
  const hash=digest(request),prior=await this.receipt(accountId,'event_choose_v1',runId,request.requestId,hash);if(prior)return prior.response;
  const loaded=await this.services.rpc<Loaded>('load_online_event_expedition_server_v1',{p_account_id:accountId,p_run_id:runId});
  const before=loaded.privateState.run;
  if(request.decisionRevision!==loaded.stateVersion||request.decisionId!==before.currentNodeId){const replay=await this.receipt(accountId,'event_choose_v1',runId,request.requestId,hash);if(replay)return replay.response;throw new GameplayError('stale_state',409);}
  const repository=new MemoryEventRunRepository();repository.save(before);
  const domain=new EventExpeditionService(repository,loaded.privateState.seed);
  const run=domain.choose({runId,accountId,optionNodeId:request.optionId,requestId:request.requestId});
  // Freeze the promotion into the first completed result. Claim/retry reads this stored amount.
  if(run.phase==='completed'&&before.phase!=='completed'&&!run.practiceOnly&&run.rewardMarks!==undefined)run.rewardMarks=promotedEventCurrency(loaded.privateState.liveEventId,run.rewardMarks,loaded.serverNow);
  const result=run.lastResolution;if(!result)throw new GameplayError('event_resolution_missing');
  const projection=projectOnlineEventRun(run,loaded.stateVersion+1,loaded.privateState.liveEventId,loaded.serverNow);
  return this.services.rpc('advance_online_event_expedition_server_v1',{p_account_id:accountId,p_run_id:runId,p_expected_version:loaded.stateVersion,p_request_id:request.requestId,p_request_hash:hash,p_private_state:{run,seed:loaded.privateState.seed,liveEventId:loaded.privateState.liveEventId},p_client_projection:projection,p_node_id:result.nodeId,p_result:result.result,p_start_state_hash:digest(before.persistentState)});
 }
 async claim(accountId:string,runId:string,requestId:string){
  const request={requestId},hash=digest(request),prior=await this.receipt(accountId,'event_claim_v1',runId,requestId,hash);if(prior)return prior.response;
  const loaded=await this.services.rpc<Loaded>('load_online_event_expedition_server_v1',{p_account_id:accountId,p_run_id:runId});
  if(loaded.privateState.run.practiceOnly||loaded.privateState.run.prelaunchPractice)throw new GameplayError('event_practice_not_claimable');
  const repository=new MemoryEventRunRepository();repository.save(loaded.privateState.run);
  const domain=new EventExpeditionService(repository,loaded.privateState.seed),reward=domain.claimReward({runId,accountId,requestId,nowMs:loaded.serverNow});
  const run=repository.get(runId);if(!run)throw new GameplayError('event_run_not_found');
  const projection=projectOnlineEventRun(run,loaded.stateVersion+1,loaded.privateState.liveEventId,loaded.serverNow);
  return this.services.rpc('claim_online_event_expedition_server_v1',{p_account_id:accountId,p_run_id:runId,p_expected_version:loaded.stateVersion,p_request_id:requestId,p_request_hash:hash,p_marks:reward.marks,p_private_state:{run,seed:loaded.privateState.seed,liveEventId:loaded.privateState.liveEventId},p_client_projection:projection});
 }
}
