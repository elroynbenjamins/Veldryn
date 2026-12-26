import {parseCombatPowerAdjustment} from '../../apps/mobile/src/core/combat-power-adjustment';
import {executeWithPartialHuntRecovery,soloHuntCheckpointReason} from './solo-hunt-checkpoint-recovery';
import {applySettledIronwoodStoryReview} from './scouting-ironwood-story-review';
import {COMPACT_WIRE_MODE_V1,COMPACT_WIRE_HEADER_V1,COMPACT_WIRE_TOKEN_HEADER_V1} from '../../apps/mobile/src/core/compact-gameplay-wire-v1';
import {encodeGameplayWireV1,matchingWireBaselineV1} from './compact-gameplay-wire-v1';
import {executeUltraLuxeFullSetCommand,executeUltraLuxeUndoCommand,FullSetCommandError} from './ultra-luxe-full-set-command';
import {ULTRA_LUXE_FULL_SET_COMMAND,ULTRA_LUXE_UNDO_COMMAND,ULTRA_LUXE_UNDO_PREFIX,ULTRA_LUXE_REQUEST_PREFIX,canonicalUltraLuxeCollection} from '../../apps/mobile/src/core/ultra-luxe-full-set-command';
import {reconcileAccountProfileIcon} from '../../apps/mobile/src/core/profile-icons';
import {executeGameCommand,validateGameCommand,type GameCommandResult} from '../../apps/mobile/src/core/game-commands';
import {migrateRetiredCompanionSupplies} from '../../apps/mobile/src/core/retired-companion-supplies';
import {redeemRemembranceReward,type TrustedRemembranceContext} from './remembrance-redemption';
import {buildRemembranceFestivalView} from './remembrance-view';
import {readRemembranceChronicle,type ChronicleRepository} from './remembrance-chronicle';
import {withVerifiedUltraLuxeGrants} from '../../apps/mobile/src/core/ultra-luxe-grants';
import {withoutDeletedProfileCosmetics} from '../../apps/mobile/src/core/deleted-profile-cosmetics';
import {newGame,refreshQuests} from '../../apps/mobile/src/core/game';
import {pruneCompletedWeeklyOrderStopRules} from '../../apps/mobile/src/core/weekly-order-stop-rules';
import {accountExplorationProgress} from '../../apps/mobile/src/core/account-exploration-progress';
import {compareVersions} from '../../apps/mobile/src/core/app-release-policy';
import {compileGameplayCompactSkillsV2,encounterTreeAuthorityActiveV2,readGameplayTreeV2} from './gameplay-tree-authority-v2';
import type {SoloHuntTreeContextV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {WINTER_HEARTH_GUILD_RELEASED} from '../../apps/mobile/src/core/release-flags';
import {validateWinterHearthBonusWindows,validateFrostfallRedeemWindow} from '../../apps/mobile/src/core/winter-hearth-bonus-windows';
import type {GameState,RewardBundle} from '../../apps/mobile/src/core/types';
import type {SoloTalentRuntimeFactoryV2} from '../../apps/mobile/src/core/game';
import {reportHuntRepairsV2,type HuntRepairReasonV2} from '../../apps/mobile/src/core/hunt-checkpoint-repair-v2';
import {rebaseCombatGameState} from '../../apps/mobile/src/core/progression';
import {ensurePersonalSeasonalState} from '../../apps/mobile/src/core/personal-seasonal-state';
import {snapshotEarnedLegacySeasonalClaims} from '../../apps/mobile/src/core/legacy-seasonal-claim';
import {GATHERING,RECIPES} from '../../apps/mobile/src/content/skills';
import {herbalismNodeForActivity} from '../../apps/mobile/src/content/herbalism';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {restoreCumulativeMonsterUnlocks} from '../../apps/mobile/src/core/world-navigation';
import {gemCombineRecipeV1,gemRefineRecipeV1} from '../../apps/mobile/src/core/gem-progression-v1';

export interface GameplayServices{
 /** Explicit isolated Party Event B candidate only. Default live co-op never sets this. */
 partyEventFormationAuthority?:boolean;
 /** Default-off achievement receipt routes; enable only after schema/auth validation. */
 achievementReceiptsEnabled?:boolean;
 /** Hidden modes this account may see in its menu. Presentation only: each mode's own function checks its gate again. */
 liveModes?:(accountId:string)=>Promise<readonly string[]|null>;
 authenticate(token:string):Promise<string|null>;
 /** Only enable after the verified grant-aware RPC migration is installed. Server configuration, not client input. */
 ultraLuxeGrantAuthority?:boolean;
 ultraLuxeFullSetAuthority?:boolean;
 /** Coordinated 2.0 server release policy. Never derive from client payload, save, or QA status. */
 earlyStarterChoiceAuthority?:boolean;
 /** Regional candidate only; default off until migration and balance validation. */
 statTreeAuthorityFromMs?:number;
 /** Independent regional standard/elite skills cutover; never enables co-op. */
 regionalSkillTreeAuthorityFromMs?:number;
 /** Development candidate: direct compact skills only; keep disabled for release. */
 compactSkillTreeAuthorityFromMs?:number;
 /** Internal transaction fixture only. Intentionally not wired in edge.ts. */
 guardCheckpointReviewAccountId?:string;
  /** Saved co-op build projection; independently staged after tree authority. */
  coopSkillTreeAuthorityFromMs?:number;
  /** Co-op keystone lane: publishes and executes the effect families a saved
   * Stat Tree's keystones grant. Requires the co-op skill lane above, because
   * keystones are Gems 2.0 effects that only the compiled 2.0 runtime executes. */
  coopKeystoneAuthorityFromMs?:number;
 /** Separate default-off solo hunt activation. Frozen allocations survive settlement. */
 soloStatTreeAuthorityFromMs?:number;
 /** Independent 2.0.6 ordinary-hunt talent execution gate. Requires the
  * solo Stat Tree authority and the compact skill compiler to be live too;
  * see soloTalentAuthorityActiveV2. Never derived from a client payload. */
 soloTalentAuthority?:boolean;
 /** Supplied only by the gameplay Edge entrypoint, so the talent closure never
  * enters another function's bundle. Returns undefined when the gate is off or
  * the hunt is out of scope. */
 soloTalentRuntimeFactory?:(services:GameplayServices,accountId:string,serverNow:number)=>SoloTalentRuntimeFactoryV2|undefined;
 /** Independent rollout gate for ordinary hunt revision handoff. */
 soloStatTreeLiveRefresh?:boolean;
 /** Default-off until the receipt query, shared custody and coordinated release are verified. */
 scoutingIronwoodStoryAuthority?:boolean;
 /** Default-off until the shared save-row custody candidate passes integrated validation. */
 scoutingCustodyAuthority?:boolean;
 /** Trusted coordinated cutover; default preserves legacy dispatch. */
 scoutingLegacyDispatchClosed?:boolean;
 /** Hosted cutover phase is read from the database, never from a client flag. */
 scoutingCutoverPhase?:(accountId:string)=>Promise<'legacy'|'drain'|'scouting'>;
 scoutingHostedCustodyAuthority?:boolean;
 /** Optional trusted, authenticated account and source-release loader. Absent = hard off.
  * Never wire this to client data or a schedule-only calendar. */
 remembranceAuthority?:(accountId:string)=>Promise<Pick<TrustedRemembranceContext,'accountCreatedAtMs'|'releasedSourceEventIds'>&{festivalReleased?:boolean}>;
 remembranceChronicleRepository?:ChronicleRepository;
 rpc<T>(name:string,args:Record<string,unknown>):Promise<T>;
 randomId():string;randomRoll():number;
 compactSnapshotWireV1?:boolean;
 /** Optional host hook (EdgeRuntime.waitUntil) that keeps best-effort telemetry alive after the response.
  * Absent = telemetry is awaited before responding, as before. Never pass authoritative writes to it. */
 background?(work:Promise<unknown>):void;
}
export class GameplayError extends Error{constructor(message:string,readonly status=400){super(message);}}
/** Deleted Luxe collections whose grant rows may still exist. Never equippable. */
const DELETED_ULTRA_LUXE_COLLECTION_IDS=new Set(['ascendant-draconic-dominion','ascendant-paradox-eternal','ascendant-celestial-sovereign','ascendant-abyssal-majesty']);
/** Refusals of the save trigger that protects companions and characters on a scouting trip.
 * Players get a stable code the app translates, never the raw database text. */
const SCOUTING_CUSTODY_CODES:Readonly<Record<string,string>>={SCOUTING_COMPANION_RESERVED:'scouting_companion_reserved',SCOUTING_COMPANION_OWNERSHIP_RESERVED:'scouting_companion_ownership_reserved',SCOUTING_CHARACTER_RESERVED:'scouting_character_reserved'};
interface LoadedGame {combatPowerAdjustment?:unknown;frostfallRedeemWindow?:unknown;ultraLuxeCollectionIds?:unknown;state:GameState|null;version:number;serverNow:number;characterId:string|null;walletGold:number|null;guildMember:boolean;liveEvent?:GameState['account']['liveEvent'];communityProgress:Record<string,number>}
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info,x-app-version,x-app-platform,x-veldryn-snapshot-mode,x-veldryn-snapshot-token','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,'0')).join('');
/** A fixed snake_case code is safe to log; every other message is not. */
const rejectionCodeV2=(message:string)=>message.length<=96&&/^[a-z][a-z0-9]*(?:_[a-z0-9,]+)+$/.test(message)?message:undefined;
function canonical(value:unknown):string{if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical((value as Record<string,unknown>)[key])).join(',')+'}';}

/** The same eligibility predicate protects both the GET hint and claim read. */
/** Seconds of one settled hunt spent on a boss, or on its champions. Read by Party Events only. */
function partyEventEliteSeconds(activity:{targetId?:string},earned:RewardBundle):number{
 const effort=earned.combatEffort;
 if(!effort)return 0;
 const seconds=Math.max(0,(effort.endsAtMs-effort.startsAtMs)/1000);
 if(MONSTERS.find(row=>row.id===activity.targetId)?.boss)return Math.floor(seconds);
 return Math.floor(seconds*Math.min(1,(earned.championEncounters?.count??0)/Math.max(1,earned.kills)));
}
function canRefreshSoloStatTreeV2(services:GameplayServices,state:GameState,nowMs:number,adminQa:boolean){
 const a=state.activity;
 return !adminQa&&services.soloStatTreeLiveRefresh===true&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.soloStatTreeAuthorityFromMs},nowMs)&&a?.kind==='combat'&&!a.guardCheckpointReviewV2&&a.startedAtMs>=services.soloStatTreeAuthorityFromMs!&&MONSTERS.some(m=>m.id===a.targetId&&!m.boss);
}

type AuthenticatePlayer=(token:string)=>Promise<{accountId:string;adminQa:boolean}|null>;
/** A damaged hunt value was repaired while loading. One line per reason and minute: a saved row is read many times per command. */
const huntRepairLoggedAt=new Map<HuntRepairReasonV2,number>();
reportHuntRepairsV2(reason=>{
 const now=Date.now();if(now-(huntRepairLoggedAt.get(reason)??-Infinity)<60_000)return;
 huntRepairLoggedAt.set(reason,now);console.warn('gameplay_hunt_value_repaired',{reason});
});
/** Older apps, and requests without a version, cannot open a hunt that saved a Dawn Mend cooldown.
 * The header is compatibility metadata only; it grants nothing. */
const readsDawnMendHuntV1=(request:Request)=>{
 const version=request.headers.get('x-app-version')??'';
 return /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)&&compareVersions(version,'2.0.7')>=0;
};
export function gameplayHandler(services:GameplayServices,authenticatePlayer:AuthenticatePlayer=async token=>{
 const accountId=await services.authenticate(token);
 return accountId?{accountId,adminQa:false}:null;
},internalSupportStopAll=false){
 const privateGrants=services.ultraLuxeGrantAuthority===true;
 const fullSetAuthority=privateGrants&&services.ultraLuxeFullSetAuthority===true;
 const receiptRpc=privateGrants?'read_online_game_receipt_ultra_luxe_v1':'read_online_game_receipt_server_v1';
 const loadRpc=privateGrants?'load_online_game_ultra_luxe_v1':'load_online_game_server_v1';
 return async(request:Request):Promise<Response>=>{
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!['GET','POST'].includes(request.method))return json({error:'method_not_allowed'},405);
 const startedAt=Date.now();let telemetryCommandType:string|undefined;
 let failureStage='request_validation',rejectionCode:string|undefined,rejectionLogged=false;
 // Telemetry never decides the response. With a host hook it finishes after the reply is sent.
 const afterResponse=(work:Promise<unknown>):Promise<unknown>|undefined=>{if(!services.background)return work;services.background(work);return undefined;};
 const recordOutcome=(outcome:'committed'|'replayed'|'conflict'|'rejected'|'retryable_failure')=>{
  if(!telemetryCommandType)return;
  return afterResponse(services.rpc('record_online_command_outcome_server_v1',{p_outcome:outcome,p_command_type:telemetryCommandType,p_latency_ms:Math.max(0,Date.now()-startedAt)}).catch(()=>{}));
 };
 try{
  const bearer=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!bearer)return json({error:'auth_required'},401);
  const player=await authenticatePlayer(bearer);if(!player)return json({error:'invalid_session'},401);
  const {accountId,adminQa}=player;
  const compactWire=services.compactSnapshotWireV1===true&&!adminQa&&request.headers.get(COMPACT_WIRE_HEADER_V1)===COMPACT_WIRE_MODE_V1;
  const knownWireToken=compactWire?request.headers.get(COMPACT_WIRE_TOKEN_HEADER_V1):null;
  // Private, explicitly requested read. Never include a Chronicle in normal
  // gameplay snapshots, command receipts, or public calendar responses.
  const requestUrl=new URL(request.url);
  const remembranceRead=requestUrl.searchParams.get('view');
  if(remembranceRead==='remembrance'||remembranceRead==='remembrance-archive'){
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
  // Activity recording is best effort and independent of the authoritative read. It starts
  // together with that read, and the reply does not wait for it when the host has a background hook.
  const recordActivity=(kind:string)=>afterResponse(services.rpc('record_player_activity_server_v1',{p_account_id:accountId,p_kind:kind}).catch(()=>undefined));
  let body:Record<string,unknown>|undefined,command:ReturnType<typeof validateGameCommand>|undefined,requestHash:string|undefined;
  if(request.method==='POST'){
   const raw=await request.text();if(raw.length>16384)return json({error:'request_too_large'},413);
   try{body=JSON.parse(raw);}catch{throw new GameplayError('invalid_json');}if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['requestId','expectedVersion','command'].includes(key)))throw new GameplayError('invalid_request');
   if(typeof body.requestId!=='string'||!/^[a-zA-Z0-9_-]{8,128}$/.test(body.requestId)||!Number.isSafeInteger(body.expectedVersion)||(body.expectedVersion as number)<0)throw new GameplayError('invalid_request');
   const supportStopAllId=body.requestId.startsWith('support_stopall_');
   if(supportStopAllId!==internalSupportStopAll)throw new GameplayError('invalid_request');
   if(internalSupportStopAll&&!['stop','roster_switch'].includes(String((body.command as {type?:unknown}|undefined)?.type)))throw new GameplayError('invalid_request');
   // Dedicated command has its own strict schema and transactional receipt.
   // Do not feed it into ordinary gameplay validation or its historical replay path.
   if((body.command as {type?:unknown}|undefined)?.type===ULTRA_LUXE_FULL_SET_COMMAND){
    telemetryCommandType=ULTRA_LUXE_FULL_SET_COMMAND;
    const result=await executeUltraLuxeFullSetCommand({enabled:fullSetAuthority,rpc:services.rpc,hash},accountId,body);
    await recordOutcome(result.replayed?'replayed':'committed');
    return json(result);
   }
   if((body.command as {type?:unknown}|undefined)?.type===ULTRA_LUXE_UNDO_COMMAND){
    telemetryCommandType=ULTRA_LUXE_UNDO_COMMAND;
    const result=await executeUltraLuxeUndoCommand({enabled:fullSetAuthority,rpc:services.rpc,hash},accountId,body);
    await recordOutcome(result.replayed?'replayed':'committed');
    return json(result);
   }
   if(body.requestId.startsWith(ULTRA_LUXE_REQUEST_PREFIX)||body.requestId.startsWith(ULTRA_LUXE_UNDO_PREFIX))throw new GameplayError('invalid_request');
   try{
    if((body.command as {type?:unknown}|undefined)?.type==='event_remembrance_redeem'){
     if(!services.remembranceAuthority||adminQa)throw new GameplayError('remembrance_unavailable',403);
     const row=body.command as Record<string,unknown>,args=row.args as Record<string,unknown>|undefined;
     if(Object.keys(row).some(k=>k!=='type'&&k!=='args')||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==1||typeof args.id!=='string'||!args.id||args.id.length>100)throw new GameplayError('invalid_command_arguments');
     command={type:'event_remembrance_redeem',args:{id:args.id}};
    }else command=validateGameCommand(body.command);
    telemetryCommandType=command.type;
   }catch(e){if(e instanceof GameplayError)throw e;throw new GameplayError(e instanceof Error?e.message:'invalid_command');}
   if(command.type.startsWith('qa_')&&!adminQa)throw new GameplayError('admin_qa_required',403);
   requestHash=await hash(canonical(command));
   const [prior]=await Promise.all([
    services.rpc<{response:unknown;requestHash:string}|null>(receiptRpc,{p_account_id:accountId,p_request_id:body.requestId}),
    recordActivity(command.type.startsWith('event_')?'event_action':'gameplay_action'),
   ]);
   if(prior){if(prior.requestHash!==requestHash){await recordOutcome('conflict');return json({error:'idempotency_key_conflict'},409);}await recordOutcome('replayed');return json(prior.response);}
  }
  failureStage='save_load';
  const [loaded,,liveModes]=await Promise.all([
   services.rpc<LoadedGame>(loadRpc,{p_account_id:accountId}),
   request.method==='GET'?recordActivity('foreground'):undefined,
   request.method==='GET'&&services.liveModes?services.liveModes(accountId).catch(()=>null):Promise.resolve<readonly string[]|null>([]),
  ]);
  // Modern clients explicitly opt into a small stale rejection followed by
  // their ordinary authoritative GET. Legacy clients keep the full snapshot.
  // Recheck the receipt after loading the revision: another writer could have
  // committed this same request key between the two RPCs.
  if(body&&command&&!adminQa&&!internalSupportStopAll&&requestUrl.searchParams.get('conflict')==='lean-v1'&&body.expectedVersion!==loaded.version){
   const committed=await services.rpc<{response:unknown;requestHash:string}|null>(receiptRpc,{p_account_id:accountId,p_request_id:body.requestId});
   if(committed){if(committed.requestHash===requestHash){await recordOutcome('replayed');return json(committed.response);}await recordOutcome('conflict');return json({error:'idempotency_key_conflict'},409);}
   await recordOutcome('conflict');return json({error:'stale_state',version:loaded.version,serverNow:loaded.serverNow,accountId},409);
  }
  // A stored legacy claim must be frozen using trusted server data BEFORE the
  // old account projection is migrated to the currently active character.
  if(privateGrants&&!Array.isArray(loaded.ultraLuxeCollectionIds))throw new Error('ultra_luxe_grant_projection_missing');
  // Grant authority is independent of the combined-equip command kill switch.
  // Never strip already-owned cosmetics or truncate the SQL CAS grant set
  // when pausing only the full-set command. Unknown/duplicate rows fail closed.
  // Grant rows of deleted collections stay in the SQL CAS set, so echo them back
  // unchanged; the projection below has no row for them and confers nothing.
  const trustedCollectionIds=privateGrants?(loaded.ultraLuxeCollectionIds as unknown[]).map(id=>{
   if(typeof id==='string'&&DELETED_ULTRA_LUXE_COLLECTION_IDS.has(id))return id;
   const canonicalId=canonicalUltraLuxeCollection(id);
   if(!canonicalId||canonicalId!==id)throw Error('ultra_luxe_grant_projection_invalid');
   return canonicalId;
  }).sort():[];
  if(new Set(trustedCollectionIds).size!==trustedCollectionIds.length)throw Error('ultra_luxe_grant_projection_invalid');
  failureStage='snapshot_projection';
  // Deleted cosmetics (the Gloamward store set, the premium: aliases of the deleted Luxe
  // sets) are reset to defaults on every load, independent of the private grant gate.
  const storedState=rebaseCombatGameState(withoutDeletedProfileCosmetics(privateGrants?withVerifiedUltraLuxeGrants(loaded.state??newGame(loaded.serverNow),trustedCollectionIds,true,true):loaded.state??newGame(loaded.serverNow)));
  const trustedState=request.method==='POST'
    ?snapshotEarnedLegacySeasonalClaims(storedState,loaded.serverNow)
    :storedState;
  let state=reconcileAccountProfileIcon(restoreCumulativeMonsterUnlocks(ensurePersonalSeasonalState(trustedState)));
  if(services.scoutingIronwoodStoryAuthority===true&&!adminQa&&loaded.state&&state.character&&loaded.characterId===state.character.id){
   const evidence=await services.rpc<unknown>('scouting_ironwood_story_evidence_review_v1',{p_account_id:accountId,p_character_id:state.character.id});
   state=applySettledIronwoodStoryReview(state,accountId,evidence);
  }
  state.account.longTermAccountScopeId=accountId;
  // Read projections and command bases must agree, even before a reward event.
  state=pruneCompletedWeeklyOrderStopRules(state,accountId).state;
  // Re-evaluate the starter quest on trusted reads and commands, including returning players.
  if(!adminQa&&loaded.state&&state.character&&loaded.characterId===state.character.id&&accountExplorationProgress(state)&&state.quests.some(q=>q.questId==='QST_003'&&(q.status==='active'||q.status==='locked')))state=refreshQuests(state);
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
  // Load the account-wide promotion with the authoritative save, including expired
  // history for offline settlement. Never trust a stale saved projection. Invalid
  // server data aborts the settlement instead of silently consuming boosted time.
  state.frostfallRedeemWindow=validateFrostfallRedeemWindow(loaded.frostfallRedeemWindow===undefined?null:loaded.frostfallRedeemWindow);
  // Rating-only and server-owned: drop whatever the save carried, then apply the live row.
  delete state.combatPowerAdjustment;
  const combatPowerAdjustment=parseCombatPowerAdjustment(loaded.combatPowerAdjustment);
  if(combatPowerAdjustment)state.combatPowerAdjustment=combatPowerAdjustment;
  if(state.account.guildMember){
   await Promise.all([
    (async()=>{try{state.guildSkillEffects=await services.rpc('guild_skill_effects_server_v1',{p_account_id:accountId});}catch{/* no bonus this resolution */}})(),
    (async()=>{if(WINTER_HEARTH_GUILD_RELEASED){try{
     const windows=await services.rpc<unknown>('winter_hearth_2026_bonus_windows_server_v1',{p_account_id:accountId});
     state.winterHearthBonusWindows=validateWinterHearthBonusWindows(windows);
    }catch{/* Fail closed: no unverified XP or gathering-speed bonus. */}}})(),
   ]);
  }
  const readSnapshot={state,version:loaded.version,serverNow:loaded.serverNow,accountId,...(liveModes===null?{liveModesUnknown:true}:liveModes.length?{liveModes}:{})};
  if(!body||!command){
   // Metadata only: do not persist effects in GameState or a command receipt.
   // The existing revision fence binds this read to the same authoritative save.
   const treeEnabled=!adminQa&&(encounterTreeAuthorityActiveV2(services,loaded.serverNow)||encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.soloStatTreeAuthorityFromMs},loaded.serverNow));
   if(treeEnabled&&state.character&&loaded.characterId!==state.character.id)throw new GameplayError('stale_state',409);
   const confirmedTreeV2=treeEnabled&&state.character
     ?await readGameplayTreeV2(services.rpc,accountId,state,loaded.version):undefined;
   const liveStatTreeRefreshV2=canRefreshSoloStatTreeV2(services,state,loaded.serverNow,adminQa);
   const snapshot=treeEnabled?{...readSnapshot,confirmedTreeV2:confirmedTreeV2??null,...(liveStatTreeRefreshV2?{liveStatTreeRefreshV2:true as const}:{})}:readSnapshot;
   return json(compactWire?await encodeGameplayWireV1(snapshot,accountId,knownWireToken,null,false,hash):snapshot);
  }
  if(body.expectedVersion!==loaded.version){
   // Another request may commit this key between the first receipt read and state read.
   const committed=await services.rpc<{response:unknown;requestHash:string}|null>(receiptRpc,{p_account_id:accountId,p_request_id:body.requestId});
   if(committed){if(committed.requestHash===requestHash){await recordOutcome('replayed');return json(committed.response);}await recordOutcome('conflict');return json({error:'idempotency_key_conflict'},409);}
   await recordOutcome('conflict');return json({error:'stale_state',state,version:loaded.version,serverNow:loaded.serverNow,accountId},409);
  }
  // A review cursor has no released renderer or mutation/queue contract.
  // Allow claim and stop even if new candidate starts have been disabled.
  if(state.activity?.guardCheckpointReviewV2&&!['claim','stop','idle_rules_set','queue_start','queue_remove','queue_move','queue_clear'].includes(command.type)&&!(command.type==='queue_add'&&command.args?.handoffGoal===undefined))throw new GameplayError('Stop the mixed Guard review hunt before other actions.');
  const legacyDispatch=command.type==='companion_assignment_start'||command.type==='explore'||(command.type==='queue_add'&&command.args?.kind==='exploration');
  if(legacyDispatch){
   const phase=services.scoutingCutoverPhase?await services.scoutingCutoverPhase(accountId):undefined;
   if(services.scoutingCutoverPhase&&phase!=='legacy'&&phase!=='drain'&&phase!=='scouting')throw new GameplayError('scouting_cutover_unavailable',503);
   if(services.scoutingLegacyDispatchClosed===true||phase==='drain'||phase==='scouting'){
   // Old reports retain their original claim handler. Existing foreground and
   // queued Exploration must be drained before this policy is enabled.
   throw new GameplayError('legacy_exploration_dispatch_closed');
   }
  }
  let scoutingReserved:readonly string[]|undefined;
  if((services.scoutingCustodyAuthority===true||services.scoutingHostedCustodyAuthority===true)&&command.type.startsWith('companion_')){
   const reserved=await services.rpc<unknown>(services.scoutingHostedCustodyAuthority===true?'scouting_reserved_ids_server_v1':'scouting_reserved_ids_review_v1',{p_account_id:accountId});
   if(!Array.isArray(reserved)||reserved.some(id=>typeof id!=='string'))throw new GameplayError('scouting_custody_unavailable',503);
   scoutingReserved=reserved;
   if(reserved.length){
    // Transient Trial fights may start and finish without leaving an active run
    // in the saved state. Fence them before simulation as well as at commit.
    // The dispatch transaction advances the save revision to defeat stale CAS.
    // Equipping is allowed while a companion is out Scouting: it assists right away.
    const safe=['companion_equip','companion_unequip','companion_assignment_claim','companion_trial_abandon','companion_essence'];
    const args=command.args??{};
    if(!safe.includes(command.type)){
     // Check the companions a command really uses, so one that is away does not
     // also close the Trials, daily Companion XP and rematches for all others.
     // An active Trial run keeps its own team; without one a fight names it or uses the saved formation.
     const trial=command.type==='companion_trial_fight'||command.type==='companion_trial_floor';
     const team=trial?state.account.companionTrialProgress?.season.activeRun?.teamCompanionIds??(Array.isArray(args.ids)?args.ids:state.account.companionTrialFormationIds??[]):[];
     const selected=[...(typeof args.id==='string'?[args.id]:[]),...(Array.isArray(args.ids)?args.ids:[]),...team];
     if(selected.some(id=>reserved.includes(id)))throw new GameplayError('scouting_companion_reserved');
    }
   }
  }
  // Compare the exact projected baseline before any command can mutate state.
  const wireBase=compactWire?await matchingWireBaselineV1(readSnapshot,accountId,knownWireToken,hash):null;
  if(command.type==='roster_delete'){
   const characterId=(command.args as {id:string}).id;
   const guard=await services.rpc<{blocked:boolean;reason?:string}>('character_delete_coop_guard_server_v1',{p_account_id:accountId,p_character_id:characterId});
   if(guard?.blocked)throw new GameplayError(guard.reason??'Leave co-op before deleting this character.');
  }
  if(command.type==='event_light_gold'){
   const mode=await services.rpc<string>('frostfall_light_exchange_mode_2026',{p_account_id:accountId});
   if(mode!=='gold')throw new GameplayError('The gold exchange opens after Frostfall claims close.');
  }
  // Read current choices for new fights and (when enabled) ordinary hunt claims.
  // A live refresh is observed only after the existing interval is settled.
  const soloActive=!adminQa&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.soloStatTreeAuthorityFromMs},loaded.serverNow);
  const explicitCombat=(command.type==='start'&&command.args?.kind==='combat')||command.type==='boss';
  const queuedCombat=state.character?.activityQueue?.some(entry=>entry.kind==='combat')===true;
  const needsLiveStatRefresh=command.type==='claim'&&canRefreshSoloStatTreeV2(services,state,loaded.serverNow,adminQa);
  const needsSolo=soloActive&&(explicitCombat||queuedCombat||needsLiveStatRefresh);
  const storyBossActive=!adminQa&&command.type==='boss'&&encounterTreeAuthorityActiveV2(services,loaded.serverNow);
  const compactEnabled=!adminQa&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.compactSkillTreeAuthorityFromMs},loaded.serverNow);
  let soloTree:SoloHuntTreeContextV2|undefined,storyBossTree:SoloHuntTreeContextV2|undefined;
  if((needsSolo||storyBossActive)&&state.character){
   if(loaded.characterId!==state.character.id)throw new GameplayError('stale_state',409);
   try{
    failureStage='combat_tree_read';
    const saved=await readGameplayTreeV2(services.rpc,accountId,state,loaded.version,compactEnabled&&(explicitCombat||queuedCombat||storyBossActive));
    failureStage='combat_tree_compile';
    const compactSkills=compactEnabled&&saved?.skills?compileGameplayCompactSkillsV2(state.character.classId,state.character.level,saved.skills,{dawnMendHunt:readsDawnMendHuntV1(request)}):undefined;
    const projection=saved?{...saved,...(compactSkills?{compactSkills}:{})}:undefined;
    if(needsSolo&&projection)soloTree={activeFromMs:services.soloStatTreeAuthorityFromMs!,projection,...(needsLiveStatRefresh?{liveStatRefresh:true as const}:{}),...((command.type==='start'&&command.args?.kind==='combat'||queuedCombat)&&compactEnabled&&services.guardCheckpointReviewAccountId===accountId?{guardCheckpointReview:true as const}:{})};
    if(storyBossActive&&projection)storyBossTree={activeFromMs:services.statTreeAuthorityFromMs!,projection};
   }catch(error){
    const reason=error instanceof Error?error.message:'';
    // A semantic build error cannot authorize a new encounter. For an
    // automatic queue boundary defer it to the launch, which retains the
    // queued entry and previously earned rewards. Never swallow ownership,
    // revision, database or unexpected runtime errors. The compile stage reads
    // nothing: whatever it refuses, the same retry would refuse again.
    const buildInvalid=/^choice_stats_(skill_selection(?:_|$)|budget_or_class$|node_identity$|disconnected_nodes$|invalid_stat$|skill_character_level_mismatch$)|^invalid_compact_(?:skill|support)_profile$/.test(reason);
    if(!buildInvalid&&failureStage!=='combat_tree_compile')throw error;
    rejectionCode=rejectionCodeV2(reason);
    // These are deterministic, pre-commit semantic rejections, not a lost write.
    // A definitive 400 lets the existing mobile journal release this request;
    // the player can repair the saved build and issue a new command.
    if(explicitCombat)throw new GameplayError('Review Stats & Skills before starting combat.');
    if(!needsSolo)throw error;
    console.warn('gameplay_combat_build_deferred',{command:command.type,reason:rejectionCode??'other:'+(await hash(reason)).slice(0,8)});rejectionCode=undefined;
    soloTree={activeFromMs:services.soloStatTreeAuthorityFromMs!,blockedReason:'Review Stats & Skills before starting queued combat.'};
   }
  }
  // Transient, removed again below: who is away scouting, for daily Companion XP. A saved build
  // may put such a companion on, so builds need no extra read. They report a companion they skipped here.
  const simulated:GameState={...state,scoutingCustody:{reservedCompanionIds:scoutingReserved??[]}};
  failureStage='command_simulation';
  // A worker stopped by the CPU limit cannot log afterwards. No account, character or request id.
  const running=state.activity;
  console.info('gameplay_simulation_start',{command:command.type,activity:running?.kind??'none',seconds:running?Math.max(0,Math.floor((loaded.serverNow-running.lastClaimAtMs)/1000)):0,goal:Boolean(running?.queueGoal),queued:state.character?.activityQueue?.length??0});
  let result:GameCommandResult;
  if(command.type==='event_remembrance_redeem'){
   // Resolve only the authenticated account, using the fresh runtime (never the retained display event).
   const authority=await services.remembranceAuthority!(accountId);
   if(authority.festivalReleased!==true)throw new GameplayError('remembrance_unavailable',403);
   try{
    const next=redeemRemembranceReward(simulated,command.args!.id as string,{...authority,serverNowMs:loaded.serverNow,liveEvent:loaded.liveEvent});
    result={state:migrateRetiredCompanionSupplies(next),activity:next.activity,contributions:[]};
   }catch(e){throw new GameplayError(e instanceof Error?e.message:'remembrance_rejected');}
  }else try{
   const executionOptions={characterId:command.type==='create'||command.type==='roster_create'||(command.type==='qa_prepare'&&!loaded.characterId)?services.randomId():loaded.characterId??services.randomId(),randomRoll:services.randomRoll(),accountId,eventId:String(body.requestId),adminQa,earlyStarterChoice:services.earlyStarterChoiceAuthority===true,soloTree,storyBossTree,
    // Server-only, and only for the authenticated account. A hunt out of
    // talent scope gets undefined back from the factory and settles as today.
    soloTalents:adminQa?undefined:services.soloTalentRuntimeFactory?.(services,accountId,loaded.serverNow)};
   result=executeWithPartialHuntRecovery(simulated,command.type,input=>executeGameCommand(input,command,loaded.serverNow,executionOptions),event=>{
    console.warn('gameplay_partial_hunt_recovery',{command:command.type,event});
   });
  }catch(e){
   const reason=soloHuntCheckpointReason(e);
   if(reason){console.warn('gameplay_combat_checkpoint_rejected',{command:command.type,reason});rejectionLogged=true;}
   throw new GameplayError(e instanceof Error?e.message:'invalid_command');
  }
  const skippedCompanionId=result.state.scoutingCustody?.skippedCompanionId;
  if(result.state.scoutingCustody){const {scoutingCustody:_transient,...saved}=result.state;result={...result,state:saved};}
  // Translate verified actions using the same current content as the simulation, never client weights.
  failureStage='contribution_projection';
  const contributions=(adminQa?[]:result.contributions).map(event=>{
   let metric='',units=event.units;
   if(event.kind==='gathering'){const target=herbalismNodeForActivity(event.contentId,event.herbalismPaceVersion)??GATHERING.find(row=>row.id===event.contentId);if(!target)throw new Error('unknown_gathering');metric='verified_weighted_gather_actions';return {...event,metric,units:units*target.seconds/22,skillId:target.skillId,questUnits:event.units};}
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
   // eliteSeconds: the part of a hunt spent on a boss or on champions, for the Party Event's elite goals.
   ...projectSegments.flatMap(({activity,reward:earned})=>earned.combatEffort?[{kind:'combat',...earned.combatEffort,eliteSeconds:partyEventEliteSeconds(activity,earned)}]:['mining','woodcutting','fishing','herbalism'].includes(activity.kind)&&earned.elapsedSeconds>0?[{kind:'skilling',activity:'gathering',startsAtMs:activity.lastClaimAtMs,endsAtMs:activity.lastClaimAtMs+earned.elapsedSeconds*1000}]:['alchemy','processing'].includes(activity.kind)&&earned.elapsedSeconds>0?[{kind:'crafting',startsAtMs:activity.lastClaimAtMs,endsAtMs:activity.lastClaimAtMs+earned.elapsedSeconds*1000}]:[]),
   // Count verified instant crafts only when no timed crafting lane was settled.
   ...(projectSegments.some(({activity})=>activity.kind==='alchemy'||activity.kind==='processing')?[]:contributions.filter(event=>event.kind==='crafting'&&event.units>0).map(event=>({kind:'crafting',units:Math.min(100,event.units)}))),
  ];
  const response={guildProjectEffort,guildPveEffort,state:restoreCumulativeMonsterUnlocks(result.state),version:loaded.version+1,serverNow:loaded.serverNow,accountId,reward:result.reward,activity:result.activity,message:result.message,won:result.won,storyBossBattle:result.storyBossBattle,upgrade:result.upgrade,forgeResults:result.forgeResults,...(skippedCompanionId?{skippedCompanionId}:{})};
  const commitRpc=privateGrants?'commit_online_game_ultra_luxe_v1':'commit_online_game_guild_pve_v1';
  failureStage='transaction_commit';
  const committed=await services.rpc(commitRpc,{p_account_id:accountId,p_expected_version:loaded.version,p_expected_gold:loaded.walletGold,p_request_id:body.requestId,p_request_hash:requestHash,p_response:response,p_contributions:contributions,...(privateGrants?{p_expected_grants:trustedCollectionIds}:{}),...(command.type==='roster_delete'?{p_deleted_character_id:(command.args as {id:string}).id}: {})});
  // The service-only bridge iterates contribution entries; an empty array is a
  // verified no-op. Do not send a database request for an unrelated command.
  // The action is already committed. Quest telemetry must not invalidate it, and neither it nor
  // the outcome metric depends on the other, so they are sent together instead of in sequence.
  const questTelemetry=contributions.length>0?services.rpc('guild_quest_record_contributions_v1',{p_account_id:accountId,p_contributions:contributions.map(e=>({...e,units:(e as typeof e&{questUnits?:number}).questUnits??e.units}))}).catch(()=>undefined):Promise.resolve();
  await Promise.all([afterResponse(questTelemetry),recordOutcome('committed')]);
  failureStage='response_encoding';
  // Compact only the HTTP response after the full authoritative receipt commits.
  // Earlier replay/conflict/private-view branches retain their existing wire shapes.
  return json(compactWire?await encodeGameplayWireV1(committed,accountId,knownWireToken,wireBase,true,hash):committed);
 }catch(error){const raw=error instanceof Error?error.message:'server_error',custody=SCOUTING_CUSTODY_CODES[raw],message=custody??raw;const conflict=/stale_state|idempotency_key_conflict|^STALE_ULTRA_LUXE_|^ULTRA_LUXE_REQUEST_HASH_MISMATCH$/.test(message);const status=conflict?409:custody?400:error instanceof GameplayError||error instanceof FullSetCommandError?error.status:503;if(status===503){
  // Never emit raw RPC messages, command arguments, auth tokens or player data.
  const reason=/^(choice_stats_[a-z_]+|invalid_compact_(?:skill|support)_profile|unknown_recipe|unknown_gathering|unknown_monster|ultra_luxe_grant_projection_(?:missing|invalid))$/.test(message)?message:'unexpected';
  console.error('gameplay_retryable_failure',{command:telemetryCommandType??'read',stage:failureStage,reason});
 }else if(status===400&&!rejectionLogged){
  // One line per refused command. Only fixed codes are readable: any other
  // message may name an item, a player or a balance, so it is logged as a hash.
  console.warn('gameplay_command_rejected',{command:telemetryCommandType??'invalid',stage:failureStage,reason:rejectionCode??rejectionCodeV2(message)??'other:'+(await hash(message)).slice(0,8)});
 }await recordOutcome(conflict?'conflict':status===503?'retryable_failure':'rejected');return json({error:status===503?'Server temporarily unavailable. Retry the pending action.':message},status);}
};}
