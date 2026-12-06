import {createHash} from 'node:crypto';
import type {GameState} from '../../apps/mobile/src/core/types';
import type {CoopRunRequest} from '../src/shared/coop-types';
import {EXPEDITIONS} from '../src/server/expeditions/content/launch-content';
import {isPublishedCoopTier} from '../src/server/coop/config';
import {publishedRegularDungeon,regularDungeonEntryError,regularDungeonReadyTier,regularDungeonTierRequiredLevel,regularDungeonTierRequiredPower,highestEligibleRegularDungeonTier} from '../src/server/coop/dungeon-entry-policy';
import {resolveAndFreezeLoadout} from '../src/server/coop/loadout-snapshots';
import {assessOnlineCoopLoadout,deriveOnlineCoopLoadout,ONLINE_COOP_BALANCE_VERSION} from './coop-loadout';
import {GameplayError,type GameplayServices} from './gameplay';
import {OnlineLiveReady} from './live-ready';
import {chooseQuickMatchExpedition,type CoopQuickMatchDemand} from '../src/server/coop/queue-service';

type Services=Pick<GameplayServices,'rpc'|'randomId'>;
export interface CoopQuickQueueRequest{requestId:string;characterId:string;loadoutId:string;loadoutRevision:number;}
/** Live admission reuses matchmaking_tickets. The selected loadout is a reference,
 * never a source of client-supplied stats, role, readiness, owner or time. */
export class OnlineLiveQueue {
 constructor(private readonly services:Services){}
 async join(accountId:string,request:CoopRunRequest){
  if(request.mode!=='live')throw new GameplayError('invalid_mode');
  const hash=createHash('sha256').update(JSON.stringify(request)).digest('hex');
  const replay=async()=>{
   const prior=await this.services.rpc<{requestHash:string;response:unknown}|null>('read_online_coop_receipt_server_v1',{p_account_id:accountId,p_operation:'live_queue_v1',p_resource_id:accountId,p_request_id:request.requestId});
   if(prior&&prior.requestHash!==hash)throw new GameplayError('idempotency_key_conflict',409);
   return prior;
  };
  const prior=await replay();if(prior)return prior.response;
  const definition=EXPEDITIONS[request.dungeonId];
  if(!definition)throw new GameplayError('dungeon_unavailable');
  const game=await this.services.rpc<{state:GameState|null;version:number}>('load_online_game_server_v1',{p_account_id:accountId});
  if(!game.state?.character)throw new GameplayError('character_required');
  if(game.state.character.id!==request.characterId||request.loadoutId!=='current')throw new GameplayError('loadout_not_owned',403);
  // The gameplay revision may advance after a successful queue commit. Recheck
  // the receipt before attempting another write so lost-ACK retries remain idempotent.
  if(request.loadoutRevision<game.version){const settled=await replay();if(settled)return settled.response;}
  // Unrelated gathering/combat can advance the account revision after the UI preview.
  // Rebuild stats and eligibility from the newest server state and let the atomic
  // join transaction guard the actual revision. Reject only impossible future versions.
  if(request.loadoutRevision>game.version){const receipt=await replay();if(receipt)return receipt.response;throw new GameplayError('stale_game_version',409);}
  const record=deriveOnlineCoopLoadout(accountId,game.state,game.version);
  const entryError=regularDungeonEntryError(definition,game.state,record.characterLevel,record.combatPower,request.tier);
  if(entryError)throw new GameplayError(entryError);
  if(!isPublishedCoopTier(request.tier))throw new GameplayError('dungeon_difficulty_unavailable');
  const maximumTier=highestEligibleRegularDungeonTier(definition,record.characterLevel,record.combatPower);if(!maximumTier||request.tier>maximumTier)throw new GameplayError('dungeon_level_requirement');
  const selectedTier=request.tier;
  const snapshot=resolveAndFreezeLoadout({accountId,characterId:request.characterId,loadoutId:'current',expectedRevision:game.version,minLevel:regularDungeonTierRequiredLevel(definition,selectedTier),minCombatPower:regularDungeonTierRequiredPower(definition,selectedTier),syncLevel:definition.recommendedLevel,repository:{getOwnedLoadout:()=>record}});
  return this.services.rpc('join_online_live_queue_server_v1',{
   p_account_id:accountId,p_game_version:game.version,p_request_id:request.requestId,p_request_hash:hash,
   p_ticket_id:this.services.randomId(),p_expedition_id:definition.id,p_tier:selectedTier,
   p_content_version:ONLINE_COOP_BALANCE_VERSION,p_snapshot:snapshot,
  });
 }
 async quickJoin(accountId:string,request:CoopQuickQueueRequest){
  const hash=createHash('sha256').update(JSON.stringify(request)).digest('hex');
  const replay=async()=>{
   const prior=await this.services.rpc<{requestHash:string;response:unknown}|null>('read_online_coop_receipt_server_v1',{p_account_id:accountId,p_operation:'live_queue_v1',p_resource_id:accountId,p_request_id:request.requestId});
   if(prior&&prior.requestHash!==hash)throw new GameplayError('idempotency_key_conflict',409);
   return prior;
  };
  const prior=await replay();if(prior)return prior.response;
  const game=await this.services.rpc<{state:GameState|null;version:number}>('load_online_game_server_v1',{p_account_id:accountId});
  if(!game.state?.character)throw new GameplayError('character_required');
  if(game.state.character.id!==request.characterId||request.loadoutId!=='current')throw new GameplayError('loadout_not_owned',403);
  // The gameplay revision may advance after a successful queue commit. Recheck
  // the receipt before attempting another write so lost-ACK retries remain idempotent.
  if(request.loadoutRevision<game.version){const settled=await replay();if(settled)return settled.response;}
  // Unrelated gathering/combat can advance the account revision after the UI preview.
  // Rebuild stats and eligibility from the newest server state and let the atomic
  // join transaction guard the actual revision. Reject only impossible future versions.
  if(request.loadoutRevision>game.version){const receipt=await replay();if(receipt)return receipt.response;throw new GameplayError('stale_game_version',409);}
  const record=deriveOnlineCoopLoadout(accountId,game.state,game.version),{readiness}=assessOnlineCoopLoadout(record);
  if(!readiness.ready)throw new GameplayError('role_not_ready');
<<<<<<< HEAD
  const eligible=Object.values(EXPEDITIONS).filter(definition=>publishedRegularDungeon(definition)&&!regularDungeonEntryError(definition,game.state,record.characterLevel,record.combatPower)&&highestEligibleRegularDungeonTier(definition,record.characterLevel,record.combatPower)!==undefined).sort((a,b)=>b.minLevel-a.minLevel||a.id.localeCompare(b.id));
  if(!eligible.length){
    const hasDungeonLevel=Object.values(EXPEDITIONS).some(definition=>publishedRegularDungeon(definition)&&record.characterLevel>=regularDungeonTierRequiredLevel(definition,1));
    throw new GameplayError(hasDungeonLevel?'dungeon_power_requirement':'dungeon_level_requirement');
   }
  // Asterfall is available before Chapter I; Sunscar's chapter gate is checked per dungeon.
  const demand=await this.services.rpc<{serverNow:number;demands:CoopQuickMatchDemand[]}>('online_live_quick_match_demand_server_v1',{p_account_id:accountId});
  const dungeonId=chooseQuickMatchExpedition(demand.demands,eligible.map(definition=>definition.id),readiness.role,demand.serverNow);
  const definition=dungeonId?EXPEDITIONS[dungeonId]:undefined;if(!definition)throw new GameplayError('dungeon_unavailable');
  const autoTier=regularDungeonReadyTier(definition,record.characterLevel,readiness.normalizedScore,record.combatPower);
=======
  const eligible=Object.values(EXPEDITIONS).filter(definition=>definition.coopImplemented&&highestEligibleCoopTier(definition.minLevel,record.characterLevel)!==undefined).sort((a,b)=>b.minLevel-a.minLevel||a.id.localeCompare(b.id));
  if(!eligible.length)throw new GameplayError('dungeon_level_requirement');
  const demand=await this.services.rpc<{serverNow:number;demands:CoopQuickMatchDemand[]}>('online_live_quick_match_demand_server_v1',{p_account_id:accountId});
  const dungeonId=chooseQuickMatchExpedition(demand.demands,eligible.map(definition=>definition.id),readiness.role,demand.serverNow);
  const definition=dungeonId?EXPEDITIONS[dungeonId]:undefined;if(!definition)throw new GameplayError('dungeon_unavailable');
  const autoTier=readinessEligibleCoopTier(definition.minLevel,record.characterLevel,readiness.normalizedScore);
>>>>>>> codex/review-refinements-nov09
  if(!autoTier)throw new GameplayError('role_not_ready');
  const snapshot=resolveAndFreezeLoadout({accountId,characterId:request.characterId,loadoutId:'current',expectedRevision:game.version,minLevel:regularDungeonTierRequiredLevel(definition,autoTier),minCombatPower:regularDungeonTierRequiredPower(definition,autoTier),syncLevel:definition.recommendedLevel,repository:{getOwnedLoadout:()=>record}});
  return this.services.rpc('join_online_live_queue_server_v1',{
   p_account_id:accountId,p_game_version:game.version,p_request_id:request.requestId,p_request_hash:hash,
   p_ticket_id:this.services.randomId(),p_expedition_id:definition.id,p_tier:autoTier,
   p_content_version:ONLINE_COOP_BALANCE_VERSION,p_snapshot:snapshot,
  });
 }
 async state(accountId:string){
  await new OnlineLiveReady(this.services).match(accountId);
  return this.services.rpc('online_live_queue_state_server_v1',{p_account_id:accountId});
 }
 command(accountId:string,ticketId:string,action:'heartbeat'|'cancel',requestId:string){
  return this.services.rpc('command_online_live_queue_server_v1',{p_account_id:accountId,p_ticket_id:ticketId,p_action:action,p_request_id:requestId});
 }
}
