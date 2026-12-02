import {executeUltraLuxeFullSetCommand,FullSetCommandError} from './ultra-luxe-full-set-command';
import {ULTRA_LUXE_FULL_SET_COMMAND,ULTRA_LUXE_REQUEST_PREFIX,canonicalUltraLuxeCollection} from '../../apps/mobile/src/core/ultra-luxe-full-set-command';
import {reconcileAccountProfileIcon} from '../../apps/mobile/src/core/profile-icons';
import {executeGameCommand,validateGameCommand,type GameCommandResult} from '../../apps/mobile/src/core/game-commands';
import {migrateRetiredCompanionSupplies} from '../../apps/mobile/src/core/retired-companion-supplies';
import {redeemRemembranceReward,type TrustedRemembranceContext} from './remembrance-redemption';
import {buildRemembranceFestivalView} from './remembrance-view';
import {readRemembranceChronicle,type ChronicleRepository} from './remembrance-chronicle';
import {withVerifiedUltraLuxeGrants} from '../../apps/mobile/src/core/ultra-luxe-grants';
import {newGame} from '../../apps/mobile/src/core/game';
import {WINTER_HEARTH_GUILD_RELEASED} from '../../apps/mobile/src/core/release-flags';
import {validateWinterHearthBonusWindows} from '../../apps/mobile/src/core/winter-hearth-bonus-windows';
import type {GameState} from '../../apps/mobile/src/core/types';
import {rebaseCombatGameState} from '../../apps/mobile/src/core/progression';
import {ensurePersonalSeasonalState} from '../../apps/mobile/src/core/personal-seasonal-state';
import {snapshotEarnedLegacySeasonalClaims} from '../../apps/mobile/src/core/legacy-seasonal-claim';
import {GATHERING,RECIPES} from '../../apps/mobile/src/content/skills';
import {HERB_NODES} from '../../apps/mobile/src/content/herbalism';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {restoreCumulativeMonsterUnlocks} from '../../apps/mobile/src/core/world-navigation';
import {gemCombineRecipeV1,gemRefineRecipeV1} from '../../apps/mobile/src/core/gem-progression-v1';

type GameplayPhase='auth'|'receipt'|'activity'|'state_load'|'state_projection'|'guild_bonus'|'guard'|'simulation'|'commit'|'quest'|'outcome'|'serialization'|'other_rpc';
export interface GameplayPhaseSample{
 method:'GET'|'POST';commandType:string;status:number;totalMs:number;
 // Concurrent phases may overlap: durations are not additive.
 phaseMs:Partial<Record<GameplayPhase,number>>;
}
export interface GameplayServices{
 sampleGameplayProfile?:()=>boolean;
 reportGameplayProfile?:(sample:GameplayPhaseSample)=>void;
 authenticate(token:string):Promise<string|null>;
 /** Only enable after the verified grant-aware RPC migration is installed. Server configuration, not client input. */
 ultraLuxeGrantAuthority?:boolean;
 ultraLuxeFullSetAuthority?:boolean;
 /** Optional trusted, authenticated account and source-release loader. Absent = hard off.
  * Never wire this to client data or a schedule-only calendar. */
 remembranceAuthority?:(accountId:string)=>Promise<Pick<TrustedRemembranceContext,'accountCreatedAtMs'|'releasedSourceEventIds'>&{festivalReleased?:boolean}>;
 remembranceChronicleRepository?:ChronicleRepository;
 rpc<T>(name:string,args:Record<string,unknown>):Promise<T>;
 randomId():string;randomRoll():number;
}
export class GameplayError extends Error{constructor(message:string,readonly status=400){super(message);}}
interface LoadedGame {ultraLuxeCollectionIds?:unknown;state:GameState|null;version:number;serverNow:number;characterId:string|null;walletGold:number|null;guildMember:boolean;liveEvent?:GameState['account']['liveEvent'];communityProgress:Record<string,number>}
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,'0')).join('');
function canonical(value:unknown):string{if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical((value as Record<string,unknown>)[key])).join(',')+'}';}

type AuthenticatePlayer=(token:string)=>Promise<{accountId:string;adminQa:boolean}|null>;
export function gameplayHandler(services:GameplayServices,authenticatePlayer:AuthenticatePlayer=async token=>{
 const accountId=await services.authenticate(token);
 return accountId?{accountId,adminQa:false}:null;
}){
 const privateGrants=services.ultraLuxeGrantAuthority===true;
 const fullSetAuthority=privateGrants&&services.ultraLuxeFullSetAuthority===true;
 const receiptRpc=privateGrants?'read_online_game_receipt_ultra_luxe_v1':'read_online_game_receipt_server_v1';
 const loadRpc=privateGrants?'load_online_game_ultra_luxe_v1':'load_online_game_server_v1';
 return async(request:Request):Promise<Response>=>{
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!['GET','POST'].includes(request.method))return json({error:'method_not_allowed'},405);
 const startedAt=Date.now();let telemetryCommandType:string|undefined;
 // Disabled unless an explicitly configured sampler and sink are present.
 let sampled=false;
 try{sampled=!!services.reportGameplayProfile&&services.sampleGameplayProfile?.()===true;}catch{/* profiling is optional */}
 const profileStart=sampled?performance.now():0;
 const phaseMs:GameplayPhaseSample['phaseMs']={};
 let authenticated=false,profileStatus=503;
 const mark=()=>sampled?performance.now():0;
 const finish=(phase:GameplayPhase,start:number)=>{
  if(sampled)phaseMs[phase]=Math.round(((phaseMs[phase]??0)+Math.max(0,performance.now()-start))*10)/10;
 };
 const rpcPhase=(name:string):GameplayPhase=>{
  if(name===receiptRpc)return 'receipt';
  if(name===loadRpc)return 'state_load';
  if(name==='record_player_activity_server_v1')return 'activity';
  if(name==='guild_skill_effects_server_v1'||name==='winter_hearth_2026_bonus_windows_server_v1')return 'guild_bonus';
  if(name==='character_delete_coop_guard_server_v1'||name==='frostfall_light_exchange_mode_2026')return 'guard';
  if(name.startsWith('commit_'))return 'commit';
  if(name==='guild_quest_record_contributions_v1')return 'quest';
  if(name==='record_online_command_outcome_server_v1')return 'outcome';
  return 'other_rpc';
 };
 const rpc=<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  if(!sampled)return services.rpc<T>(name,args);
  const phase=rpcPhase(name),start=mark();
  return services.rpc<T>(name,args).finally(()=>finish(phase,start));
 };
 const reply=(body:unknown,status=200)=>{
  profileStatus=status;
  const start=mark();
  try{return json(body,status);}finally{finish('serialization',start);}
 };
 const recordOutcome=(outcome:'committed'|'replayed'|'conflict'|'rejected'|'retryable_failure')=>{
  if(!telemetryCommandType)return;
  return rpc('record_online_command_outcome_server_v1',{p_outcome:outcome,p_command_type:telemetryCommandType,p_latency_ms:Math.max(0,Date.now()-startedAt)}).catch(()=>{});
 };
 try{
  const bearer=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!bearer)return reply({error:'auth_required'},401);
  const authStart=mark();
  const player=await authenticatePlayer(bearer);finish('auth',authStart);if(!player)return reply({error:'invalid_session'},401);
  authenticated=true;
  const {accountId,adminQa}=player;
  // Private, explicitly requested read. Never include a Chronicle in normal
  // gameplay snapshots, command receipts, or public calendar responses.
  const remembranceRead=new URL(request.url).searchParams.get('view');
  if(remembranceRead==='remembrance'||remembranceRead==='remembrance-archive'){
   sampled=false; // Private Chronicle views are not ordinary gameplay samples.
   if(request.method!=='GET')return json({error:'method_not_allowed'},405);
   if(!services.remembranceAuthority||!services.remembranceChronicleRepository||adminQa)return json({accountId,view:null});
   const authority=await services.remembranceAuthority(accountId);
   if(authority.festivalReleased!==true)return json({accountId,view:null});
   const loaded=await services.rpc<LoadedGame>(loadRpc,{p_account_id:accountId});
   if(remembranceRead==='remembrance-archive'){
    const view=await readRemembranceChronicle({accountId,accountCreatedAtMs:authority.accountCreatedAtMs,serverNowMs:loaded.serverNow,eventReleased:true,repository:services.remembranceChronicleRepository});
    return json({accountId,view:view.status==='ready'?view:null});
   }
   if(!loaded.state)return json({accountId,view:null});
   const state={...loaded.state,account:{...loaded.state.account,longTermAccountScopeId:accountId}};
   const view=await buildRemembranceFestivalView({accountId,state,context:{...authority,serverNowMs:loaded.serverNow,liveEvent:loaded.liveEvent},chronicleRepository:services.remembranceChronicleRepository});
   return json({accountId,view});
  }
  // Activity recording is best effort and independent of the authoritative read.
  const recordActivity=(kind:string)=>rpc('record_player_activity_server_v1',{p_account_id:accountId,p_kind:kind}).catch(()=>undefined);
  let body:Record<string,unknown>|undefined,command:ReturnType<typeof validateGameCommand>|undefined,requestHash:string|undefined;
  let activityRead:Promise<unknown>=Promise.resolve();
  if(request.method==='POST'){
   const raw=await request.text();if(raw.length>16384)return reply({error:'request_too_large'},413);
   try{body=JSON.parse(raw);}catch{throw new GameplayError('invalid_json');}if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['requestId','expectedVersion','command'].includes(key)))throw new GameplayError('invalid_request');
   if(typeof body.requestId!=='string'||!/^[a-zA-Z0-9_-]{8,128}$/.test(body.requestId)||!Number.isSafeInteger(body.expectedVersion)||(body.expectedVersion as number)<0)throw new GameplayError('invalid_request');
   // Dedicated command has its own strict schema and transactional receipt.
   // Do not feed it into ordinary gameplay validation or its historical replay path.
   if((body.command as {type?:unknown}|undefined)?.type===ULTRA_LUXE_FULL_SET_COMMAND){
    telemetryCommandType=ULTRA_LUXE_FULL_SET_COMMAND;
    const result=await executeUltraLuxeFullSetCommand({enabled:fullSetAuthority,rpc,hash},accountId,body);
    await recordOutcome(result.replayed?'replayed':'committed');
    return reply(result);
   }
   if(body.requestId.startsWith(ULTRA_LUXE_REQUEST_PREFIX))throw new GameplayError('invalid_request');
   try{
    if((body.command as {type?:unknown}|undefined)?.type==='event_remembrance_redeem'){
     sampled=false; // Dedicated festival redemption is not an ordinary gameplay sample.
     if(!services.remembranceAuthority||adminQa)throw new GameplayError('remembrance_unavailable',403);
     const row=body.command as Record<string,unknown>,args=row.args as Record<string,unknown>|undefined;
     if(Object.keys(row).some(k=>k!=='type'&&k!=='args')||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==1||typeof args.id!=='string'||!args.id||args.id.length>100)throw new GameplayError('invalid_command_arguments');
     command={type:'event_remembrance_redeem',args:{id:args.id}};
    }else command=validateGameCommand(body.command);
    telemetryCommandType=command.type;
   }catch(e){if(e instanceof GameplayError)throw e;throw new GameplayError(e instanceof Error?e.message:'invalid_command');}
   if(command.type.startsWith('qa_')&&!adminQa)throw new GameplayError('admin_qa_required',403);
   requestHash=await hash(canonical(command));
   const receiptRead=rpc<{response:unknown;requestHash:string}|null>(receiptRpc,{p_account_id:accountId,p_request_id:body.requestId});
   activityRead=recordActivity(command.type.startsWith('event_')?'event_action':'gameplay_action');
   const prior=await receiptRead;
   // A replay never needs a new full-state read. For a fresh request, allow the
   // independent activity write to overlap both receipt and state reads.
   if(prior){await activityRead;if(prior.requestHash!==requestHash){await recordOutcome('conflict');return reply({error:'idempotency_key_conflict'},409);}await recordOutcome('replayed');return reply(prior.response);}
  }
  const [loaded]=await Promise.all([
   rpc<LoadedGame>(loadRpc,{p_account_id:accountId}),
   request.method==='GET'?recordActivity('foreground'):activityRead,
  ]);
  const projectionStart=mark();
  // A stored legacy claim must be frozen using trusted server data BEFORE the
  // old account projection is migrated to the currently active character.
  if(privateGrants&&!Array.isArray(loaded.ultraLuxeCollectionIds))throw new Error('ultra_luxe_grant_projection_missing');
  // Grant authority is independent of the combined-equip command kill switch.
  // Never strip already-owned cosmetics or truncate the SQL CAS grant set
  // when pausing only the full-set command. Unknown/duplicate rows fail closed.
  const trustedCollectionIds=privateGrants?(loaded.ultraLuxeCollectionIds as unknown[]).map(id=>{
   const canonicalId=canonicalUltraLuxeCollection(id);
   if(!canonicalId||canonicalId!==id)throw Error('ultra_luxe_grant_projection_invalid');
   return canonicalId;
  }).sort():[];
  if(new Set(trustedCollectionIds).size!==trustedCollectionIds.length)throw Error('ultra_luxe_grant_projection_invalid');
  const storedState=rebaseCombatGameState(privateGrants?withVerifiedUltraLuxeGrants(loaded.state??newGame(loaded.serverNow),trustedCollectionIds,true,true):loaded.state??newGame(loaded.serverNow));
  const trustedState=request.method==='POST'
    ?snapshotEarnedLegacySeasonalClaims(storedState,loaded.serverNow)
    :storedState;
  const state=reconcileAccountProfileIcon(restoreCumulativeMonsterUnlocks(ensurePersonalSeasonalState(trustedState)));
  state.account.longTermAccountScopeId=accountId;
  state.account.guildMember=loaded.guildMember;
  // Retain an already-ended event's server-issued timestamps for one-time
  // post-grace settlements. Never retain an event still in progress if the
  // authoritative schedule removed/disabled it early.
  const previousEvent=state.account.liveEvent;
  state.account.liveEvent=loaded.liveEvent??(previousEvent?.enabled&&loaded.serverNow>=previousEvent.endsAtMs?previousEvent:undefined);
  state.account.eventCommunityProgressById=loaded.communityProgress;
  if(state.character&&loaded.walletGold!==null)state.character.gold=loaded.walletGold;
  // Authoritative Guild Skill bonuses for this one resolution. Always reset so a
  // player who left a guild keeps no stale effects; best-effort so an
  // unavailable projection never blocks a gameplay command. Zero while skills
  // are unreleased, so this is a no-op until the database owner releases them.
  state.guildSkillEffects=undefined;
  // The two account-scoped projections are independent; fail closed individually.
  state.winterHearthBonusWindows=undefined;
  finish('state_projection',projectionStart);
  if(state.account.guildMember){
   await Promise.all([
    (async()=>{try{state.guildSkillEffects=await rpc('guild_skill_effects_server_v1',{p_account_id:accountId});}catch{/* no bonus this resolution */}})(),
    (async()=>{if(WINTER_HEARTH_GUILD_RELEASED){try{
     const windows=await rpc<unknown>('winter_hearth_2026_bonus_windows_server_v1',{p_account_id:accountId});
     state.winterHearthBonusWindows=validateWinterHearthBonusWindows(windows);
    }catch{/* Fail closed: no unverified XP or gathering-speed bonus. */}}})(),
   ]);
  }
  if(!body||!command)return reply({state,version:loaded.version,serverNow:loaded.serverNow,accountId});
  if(body.expectedVersion!==loaded.version){
   // Another request may commit this key between the first receipt read and state read.
   const committed=await rpc<{response:unknown;requestHash:string}|null>(receiptRpc,{p_account_id:accountId,p_request_id:body.requestId});
   if(committed){if(committed.requestHash===requestHash){await recordOutcome('replayed');return reply(committed.response);}await recordOutcome('conflict');return reply({error:'idempotency_key_conflict'},409);}
   await recordOutcome('conflict');return reply({error:'stale_state',state,version:loaded.version,serverNow:loaded.serverNow,accountId},409);
  }
  if(command.type==='roster_delete'){
   const characterId=(command.args as {id:string}).id;
   const guard=await rpc<{blocked:boolean;reason?:string}>('character_delete_coop_guard_server_v1',{p_account_id:accountId,p_character_id:characterId});
   if(guard?.blocked)throw new GameplayError(guard.reason??'Leave co-op before deleting this character.');
  }
  if(command.type==='event_light_gold'){
   const mode=await rpc<string>('frostfall_light_exchange_mode_2026',{p_account_id:accountId});
   if(mode!=='gold')throw new GameplayError('The gold exchange opens after Frostfall claims close.');
  }
  const simulationStart=mark();
  let result:GameCommandResult;
  if(command.type==='event_remembrance_redeem'){
   // Resolve only the authenticated account, using the fresh runtime (never the retained display event).
   const authority=await services.remembranceAuthority!(accountId);
   if(authority.festivalReleased!==true)throw new GameplayError('remembrance_unavailable',403);
   try{
    const next=redeemRemembranceReward(state,command.args!.id as string,{...authority,serverNowMs:loaded.serverNow,liveEvent:loaded.liveEvent});
    result={state:migrateRetiredCompanionSupplies(next),activity:next.activity,contributions:[]};
   }catch(e){throw new GameplayError(e instanceof Error?e.message:'remembrance_rejected');}
  }else try{result=executeGameCommand(state,command,loaded.serverNow,{characterId:command.type==='create'||command.type==='roster_create'||(command.type==='qa_prepare'&&!loaded.characterId)?services.randomId():loaded.characterId??services.randomId(),randomRoll:services.randomRoll(),accountId,eventId:String(body.requestId),adminQa});}catch(e){throw new GameplayError(e instanceof Error?e.message:'invalid_command');}
  // Translate verified actions using the same current content as the simulation, never client weights.
  const contributions=(adminQa?[]:result.contributions).map(event=>{
   let metric='',units=event.units;
   if(event.kind==='gathering'){const target=[...GATHERING,...HERB_NODES].find(row=>row.id===event.contentId);if(!target)throw new Error('unknown_gathering');metric='verified_weighted_gather_actions';return {...event,metric,units:units*target.seconds/22,skillId:target.skillId,questUnits:event.units};}
   else if(event.kind==='crafting'){
    metric='verified_weighted_crafts';
    // Timed gem jobs share the Forge lane, but their dynamic recipe ids are not
    // listed in RECIPES. They still need to reach the authoritative contribution
    // projection after a successful claim.
    const recipe=RECIPES.find(row=>row.id===event.contentId)??gemRefineRecipeV1(event.contentId)??gemCombineRecipeV1(event.contentId);
    if(!recipe)throw new Error('unknown_recipe');
    return {...event,metric,units,skillId:recipe.skillId,questUnits:event.units};
   }
   else if(event.kind==='boss')metric='verified_regional_boss_kills';
   else {const monster=MONSTERS.find(row=>row.id===event.contentId);if(!monster)throw new Error('unknown_monster');metric=monster.boss?'verified_regional_boss_kills':'verified_standard_enemy_kills';}
   return {...event,metric,units};
  });
  // Private simulation intervals travel through the service-only commit; QA never contributes.
  const guildPveEffort=adminQa?[]:(result.reward?.activityResults?.map(segment=>segment.reward)??[result.reward]).flatMap(earned=>earned?.combatEffort?[{kind:'combat',combatEffort:earned.combatEffort}]:[]);
  const projectSegments=result.reward?.activityResults?.length?result.reward.activityResults:(result.reward&&state.activity?[{activity:state.activity,reward:result.reward}]:[]);
  // Every verified weekly path contributes to the SAME 20-effort/minute pool and daily cap.
  // Crafting is counted only from server-verified contribution events, never client-provided units.
  const guildProjectEffort=adminQa?[]:[
   ...projectSegments.flatMap(({activity,reward:earned})=>earned.combatEffort?[{kind:'combat',...earned.combatEffort}]:['mining','woodcutting','fishing','herbalism'].includes(activity.kind)&&earned.elapsedSeconds>0?[{kind:'skilling',activity:'gathering',startsAtMs:activity.lastClaimAtMs,endsAtMs:activity.lastClaimAtMs+earned.elapsedSeconds*1000}]:['alchemy','processing'].includes(activity.kind)&&earned.elapsedSeconds>0?[{kind:'crafting',startsAtMs:activity.lastClaimAtMs,endsAtMs:activity.lastClaimAtMs+earned.elapsedSeconds*1000}]:[]),
   // Count verified instant crafts only when no timed crafting lane was settled.
   ...(projectSegments.some(({activity})=>activity.kind==='alchemy'||activity.kind==='processing')?[]:contributions.filter(event=>event.kind==='crafting'&&event.units>0).map(event=>({kind:'crafting',units:Math.min(100,event.units)}))),
  ];
  const response={guildProjectEffort,guildPveEffort,state:restoreCumulativeMonsterUnlocks(result.state),version:loaded.version+1,serverNow:loaded.serverNow,accountId,reward:result.reward,activity:result.activity,message:result.message,won:result.won,storyBossBattle:result.storyBossBattle,upgrade:result.upgrade,forgeResults:result.forgeResults};
  finish('simulation',simulationStart);
  const commitRpc=privateGrants?'commit_online_game_ultra_luxe_v1':'commit_online_game_guild_pve_v1';
  const committed=await rpc(commitRpc,{p_account_id:accountId,p_expected_version:loaded.version,p_expected_gold:loaded.walletGold,p_request_id:body.requestId,p_request_hash:requestHash,p_response:response,p_contributions:contributions,...(privateGrants?{p_expected_grants:trustedCollectionIds}:{}),...(command.type==='roster_delete'?{p_deleted_character_id:(command.args as {id:string}).id}: {})});
  // The service-only bridge iterates contribution entries; an empty array is a
  // verified no-op. Do not send a database request for an unrelated command.
  if(contributions.length>0)try{await rpc('guild_quest_record_contributions_v1',{p_account_id:accountId,p_contributions:contributions.map(e=>({...e,units:(e as typeof e&{questUnits?:number}).questUnits??e.units}))});}catch{/* Quest telemetry must not invalidate an already committed gameplay action. */}
  await recordOutcome('committed');
  return reply(committed);
 }catch(error){const message=error instanceof Error?error.message:'server_error';const conflict=/stale_state|idempotency_key_conflict|^STALE_ULTRA_LUXE_|^ULTRA_LUXE_REQUEST_HASH_MISMATCH$/.test(message);const status=conflict?409:error instanceof GameplayError||error instanceof FullSetCommandError?error.status:503;await recordOutcome(conflict?'conflict':status===503?'retryable_failure':'rejected');return reply({error:status===503?'Server temporarily unavailable. Retry the pending action.':message},status);}
 finally{
  if(sampled&&authenticated)try{
   services.reportGameplayProfile?.({method:request.method as 'GET'|'POST',commandType:telemetryCommandType??(request.method==='GET'?'snapshot':'unclassified'),status:profileStatus,totalMs:Math.round((performance.now()-profileStart)*10)/10,phaseMs:{...phaseMs}});
  }catch{/* profiling cannot affect gameplay */}
 }
};}
