import {createHash} from 'node:crypto';
import type {GameState} from '../../apps/mobile/src/core/types';
import {frostWyrmPlayerSnapshot,sandTyrantPlayerSnapshot} from '../../apps/mobile/src/core/game';
import {potionDef} from '../../apps/mobile/src/content/alchemy';
import {FROST_WYRM_ENCOUNTER,FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE,SAND_TYRANT_ENCOUNTER,SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER,REGIONAL_STORY_BOSS_BALANCE_VERSION,simulateStoryBossBattle,type FallenKnightPlayerSnapshot,type StoryBossEncounter,type StoryBossBattleResult} from '../../apps/mobile/src/core/story-boss';
import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../../apps/mobile/src/core/progression';
import type {CombatantDefinition} from '../src/server/combat/types';
import {regionalCombatCatalogEntryV1,resolveRegionalCombatV1,startRegionalCombatV1,SUNSCAR_REGIONAL_COMBAT_CATALOG_V1,FROST_WYRM_REGIONAL_COMBAT_V171,FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171,FROST_WYRM_STORY_BALANCE_VERSION_V171,type RegionalBossOutcomeV1,type RegionalCombatReplayCueV1,type RegionalCombatReservationV1,type RegionalCombatStoreV1,type RegionalCombatStoredResultV1} from '../src/server/combat/regional-combat-runtime-v1';
import {deriveOnlineCoopLoadout} from './coop-loadout';
import {compileGameplayCompactSkillsV2,readEncounterTreeV2,encounterTreeAuthorityActiveV2} from './gameplay-tree-authority-v2';
import {compileServerSkillBuildV2} from '../src/server/combat/v2/skill-effects';
import {assertCompactRuntimeSupportV2,projectCompactRuntimeSupportV2} from '../../apps/mobile/src/core/compact-skill-runtime-v2';
import {combatantFromVerifiedSnapshot} from '../src/server/combat/snapshot-adapter';
import {deriveRole} from '../src/server/coop/role-readiness';
import {GameplayError,type GameplayServices} from './gameplay';

interface LoadedGame{state:GameState|null;version:number;serverNow:number;}
interface AccessResult{allowed:boolean;reason?:string;contentVersion?:string;storyCompleted?:number;}
interface LoadedReceipt{reservation:RegionalCombatReservationV1;result?:RegionalCombatStoredResultV1|null;}
interface CadenceRowV1{cooldownSeconds:number;readyAtMs?:number|null;dailyWins?:number;dailyCap?:number|null;dailyResetAtMs?:number|null;}

class RpcRegionalCombatStore implements RegionalCombatStoreV1{
 constructor(private services:Pick<GameplayServices,'rpc'>,private accountId:string,private expectedGameRevision?:number){}
 reserve(input:RegionalCombatReservationV1){
  const args={
   p_account_id:this.accountId,p_character_id:input.characterId,p_request_id:input.requestId,p_request_hash:input.requestHash,
   p_receipt_id:input.receiptId,p_encounter_id:input.encounterId,p_zone_id:input.zoneId,p_encounter_kind:input.kind,p_content_id:input.contentId,
   p_server_seed:input.serverSeed,p_player_definition:input.player,
  };
  // A brought tonic is spent in the same transaction that reserves the attempt.
  const tonicId=(input.player as StoryBossReservedPlayer).storyBossTonicId;
  if(this.expectedGameRevision!==undefined)return this.services.rpc<RegionalCombatReservationV1>('reserve_regional_combat_tree_server_v2',{...args,p_expected_version:this.expectedGameRevision,p_tonic_id:tonicId??null});
  return tonicId
   ?this.services.rpc<RegionalCombatReservationV1>('reserve_regional_combat_with_tonic_server_v1',{...args,p_tonic_id:tonicId})
   :this.services.rpc<RegionalCombatReservationV1>('reserve_regional_combat_server_v1',args);
 }
 async load(receiptId:string){const row=await this.services.rpc<LoadedReceipt>('load_regional_combat_server_v1',{p_account_id:this.accountId,p_receipt_id:receiptId});return row.reservation;}
 async readResult(receiptId:string){const row=await this.services.rpc<LoadedReceipt>('load_regional_combat_server_v1',{p_account_id:this.accountId,p_receipt_id:receiptId});return row.result??undefined;}
 async commitResult(input:RegionalCombatStoredResultV1){return this.services.rpc<{duplicate:boolean;result:RegionalCombatStoredResultV1}>('commit_regional_combat_result_server_v1',{p_account_id:this.accountId,p_receipt_id:input.receiptId,p_result:input});}
}

/** Regional bosses that fight on the 2.0 story-boss engine (class skill kits, compact
 * stats, a per-region gear-tier check). Each one's character snapshot is frozen with
 * the reservation, and the snapshot carries that boss's own gear check. Any other
 * encounter keeps the shared co-op engine. */
const STORY_BOSSES_V1:Readonly<Record<string,{encounter:StoryBossEncounter;snapshot:typeof sandTyrantPlayerSnapshot}>>={
 BOSS_002:{encounter:SAND_TYRANT_ENCOUNTER,snapshot:sandTyrantPlayerSnapshot},
 BOSS_003:{encounter:FROST_WYRM_ENCOUNTER,snapshot:frostWyrmPlayerSnapshot},
};
type StoryBossReservedPlayer=RegionalCombatReservationV1['player']&{storyBossSnapshot?:FallenKnightPlayerSnapshot;storyBossTonicId?:string;storyBossBalanceVersion?:string};
/** The one buff tonic brought to a story-boss attempt. Only the catalog effect is
 * read here; carried stock is checked and spent by the reservation transaction, so a
 * retry of an already reserved request still resolves after its last tonic is gone. */
export function storyBossTonicV1(contentId:string,tonicId:string|undefined){
 if(tonicId===undefined)return undefined;
 const tonic=STORY_BOSSES_V1[contentId]&&/^[A-Z_]{2,64}$/.test(tonicId)?potionDef(tonicId):undefined;
 if(!tonic||tonic.effect.kind!=='preparation')throw new GameplayError('invalid_tonic_selection');
 return tonic;
}
function storyBossReplayCues(battle:StoryBossBattleResult,playerName:string):RegionalCombatReplayCueV1[]{
 const important:RegionalCombatReplayCueV1[]=[],actions:RegionalCombatReplayCueV1[]=[];
 for(const event of battle.events){
  const amount=event.amount===undefined?undefined:Number(event.amount.toFixed(2));
  if(event.type==='phase')important.push({atMs:event.atMs,type:'phase',actorName:battle.bossName,abilityName:event.label});
  else if(event.type==='telegraph')important.push({atMs:event.atMs,type:'cast',actorName:battle.bossName,targetName:playerName,abilityName:event.label.replace(/ incoming$/,'')});
  else if(event.type==='interrupt')important.push({atMs:event.atMs,type:'interrupt',actorName:playerName,targetName:battle.bossName,abilityName:event.label});
  else if(event.type==='victory')important.push({atMs:event.atMs,type:'victory'});
  else if(event.type==='defeat')important.push({atMs:event.atMs,type:'wipe'});
  else if(event.type==='boss_hit'&&amount!==undefined)actions.push({atMs:event.atMs,type:'damage',actorName:battle.bossName,targetName:playerName,abilityName:event.label,amount,...(event.critical?{critical:true}:{})});
  else if(event.type==='player_hit'&&amount!==undefined&&(event.critical||event.skillKind==='damage'||event.abilityId==='TREE_RETALIATION'))actions.push({atMs:event.atMs,type:'damage',actorName:playerName,targetName:battle.bossName,abilityName:event.skillKind==='damage'||event.abilityId==='TREE_RETALIATION'?event.label:'Basic Attack',amount,...(event.critical?{critical:true}:{})});
  else if(event.type==='class_skill'&&amount!==undefined)actions.push({atMs:event.atMs,type:event.skillKind==='heal'?'heal':'shield',actorName:playerName,targetName:playerName,abilityName:event.label,amount});
 }
 const sampled=actions.length<=14?actions:Array.from({length:14},(_,i)=>actions[Math.min(actions.length-1,Math.floor(i*actions.length/14))]);
 return [...important,...sampled].sort((a,b)=>a.atMs-b.atMs).slice(0,24);
}
export function resolveStoryBossReservationV1(reservation:RegionalCombatReservationV1,seed:string):RegionalBossOutcomeV1|undefined{
 const reservedPlayer=reservation.player as StoryBossReservedPlayer;
 const snapshot=reservedPlayer.storyBossSnapshot;
 const boss=Object.hasOwn(STORY_BOSSES_V1,reservation.contentId)?STORY_BOSSES_V1[reservation.contentId]:undefined;
 const version=reservedPlayer.storyBossBalanceVersion;
 const frostCandidate=reservation.encounterId===FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171;
 if(frostCandidate?(version!==FROST_WYRM_STORY_BALANCE_VERSION_V171||reservation.contentId!=='BOSS_003'||reservation.zoneId!=='ZONE_015'||reservation.kind!=='regional_boss'):version!==undefined&&version!==REGIONAL_STORY_BOSS_BALANCE_VERSION)throw new Error('unknown_story_boss_balance_version');
 // Only truly pre-story reservations may use the legacy engine. A versioned
 // attempt with a lost snapshot must not silently resolve a different fight.
 if(!boss||!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot)){
  if(version!==undefined||snapshot!==undefined)throw new Error('invalid_story_boss_reservation');
  return undefined;
 }
 const encounter=frostCandidate?FROST_WYRM_LAUNCH60_CALIBRATION_CANDIDATE:version===undefined&&reservation.contentId==='BOSS_002'?SAND_TYRANT_PRE_CALIBRATION_ENCOUNTER:boss.encounter;
 const battle=simulateStoryBossBattle(encounter,snapshot,seed,'story');
 const healingDone=battle.events.reduce((total,event)=>total+(event.type==='class_skill'&&event.skillKind==='heal'?event.amount??0:0),0);
 return {
  victory:battle.won,reason:battle.won?'victory':'wipe',durationMs:battle.durationMs,
  eventDigest:createHash('sha256').update(JSON.stringify(battle.events)).digest().toString('hex'),
  damageDone:battle.bossMaxHp-battle.finalBossHp,healingDone,
  playerHp:battle.finalPlayerHp,playerMaxHp:battle.playerMaxHp,playerName:snapshot.name,
  enemyHp:battle.finalBossHp,enemyMaxHp:battle.bossMaxHp,enemyName:battle.bossName,
  replayCues:storyBossReplayCues(battle,snapshot.name),
 };
}

export interface RegionalPendingReceiptV173{receiptId:string;characterId:string;encounterId:string;requestId:string;tonicId?:string|null;}
export interface RegionalCombatStartRequestV1{requestId:string;characterId:string;encounterId:string;tonicId?:string;}

function projection(reservation:RegionalCombatReservationV1){
 return {receiptId:reservation.receiptId,encounterId:reservation.encounterId,zoneId:reservation.zoneId,kind:reservation.kind,contentId:reservation.contentId,status:'ready_to_resolve' as const};
}

export class OnlineRegionalCombatRuntimeV1{
 constructor(private services:GameplayServices,private readonly frostWyrmCandidate=false){}
 async start(accountId:string,request:RegionalCombatStartRequestV1){
  const encounter=regionalCombatCatalogEntryV1(request.encounterId);if(!encounter)throw new GameplayError('unknown_regional_encounter');
  const frost=encounter.encounterId===FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171;
  if(frost&&!this.frostWyrmCandidate)throw new GameplayError('regional_encounter_not_active',403);
  const game=await this.services.rpc<LoadedGame>('load_online_game_server_v1',{p_account_id:accountId});
  if(!game.state?.character)throw new GameplayError('character_required');
  if(game.state.character.id!==request.characterId)throw new GameplayError('character_not_owned',403);
  const tonic=storyBossTonicV1(encounter.contentId,request.tonicId);
  // Story bosses still run their compact calibrated simulator. Only standard
  // and elite receipts use the full engine's authored Skills 2.0 runtime.
  const skillsEnabled=encounter.kind!=='regional_boss'&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:this.services.regionalSkillTreeAuthorityFromMs},game.serverNow);
  if(skillsEnabled&&!encounterTreeAuthorityActiveV2(this.services,game.serverNow))throw new GameplayError('regional_choice_skills_requires_tree_authority');
  const compactEnabled=encounter.kind==='regional_boss'&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:this.services.compactSkillTreeAuthorityFromMs},game.serverNow);
  if(compactEnabled&&!encounterTreeAuthorityActiveV2(this.services,game.serverNow))throw new GameplayError('regional_choice_skills_requires_tree_authority');
  const tree=await readEncounterTreeV2(this.services,accountId,game.state,game.version,game.serverNow,skillsEnabled||compactEnabled);
  const loadout=deriveOnlineCoopLoadout(accountId,game.state,game.version,tree?.effects);
  if(!loadout.legalEquipment)throw new GameplayError('illegal_equipment');
  const access=await this.services.rpc<AccessResult>(frost?'frost_wyrm_candidate_access_v171':'regional_combat_access_server_v1',{p_account_id:accountId,p_character_id:request.characterId,p_zone_id:encounter.zoneId,p_content_id:encounter.contentId,p_required_level:frost?encounter.level:rebaseLevel(encounter.level)});
  if(!access.allowed)throw new GameplayError(access.reason??'regional_encounter_locked',403);
  if(frost&&(typeof access.contentVersion!=='string'||!access.contentVersion||!Number.isSafeInteger(access.storyCompleted)||access.storyCompleted!<8))throw new GameplayError('regional_encounter_not_active',403);
  const role=deriveRole(loadout.classId),snapshot={...loadout.stats,role};
  const storyBoss=STORY_BOSSES_V1[encounter.contentId];
  const compiled=skillsEnabled&&tree?.skills?compileServerSkillBuildV2(true,{
   actor:combatantFromVerifiedSnapshot(snapshot,[...loadout.abilities]),
   verified:{classId:game.state.character.classId,level:game.state.character.level,ownedInstanceIds:new Set()},
   selected:{...tree.skills,equipment:{}},ownedItemsById:{},setsById:{},
  },true):undefined;
  const wholeCompactSkills=compactEnabled&&tree?.skills?compileGameplayCompactSkillsV2(game.state.character.classId,game.state.character.level,tree.skills):undefined;
  // Freeze the subset this lane executes, before creating a pending receipt: a
  // failed resolution would otherwise strand the action behind its request ID,
  // and a legally saved build must never cost the player a boss attempt just
  // because part of it is not implemented yet. The receipt therefore carries
  // exactly what the engine will run, and the engine still asserts full
  // support on it. Malformed or unauthored payloads remain a hard rejection.
  const projectedCompact=wholeCompactSkills?projectCompactRuntimeSupportV2(wholeCompactSkills,'story'):undefined;
  const compactSkills=projectedCompact?.profile;
  if(compactSkills)assertCompactRuntimeSupportV2(compactSkills,'story');
  const extra=storyBoss?{storyBossSnapshot:storyBoss.snapshot(game.state,tonic,tree?.effects,compactSkills),storyBossBalanceVersion:frost?FROST_WYRM_STORY_BALANCE_VERSION_V171:REGIONAL_STORY_BOSS_BALANCE_VERSION,...(frost?{frostmarchContentVersion:access.contentVersion}:{}),...(tonic?{storyBossTonicId:tonic.id}:{})}:compiled?{
   // Freeze authored coefficients and reactive metadata in the immutable
   // receipt. Subsequent build edits cannot alter a reserved encounter.
   stats:compiled.stats,abilities:compiled.abilities,combatV2:compiled.combatV2,tags:compiled.tags,
   regionalSkillTreeVersion:'regional-skills-v2-20261210',regionalSkillBuildRevision:tree!.buildRevision,
  }:undefined;
  const store=new RpcRegionalCombatStore(this.services,accountId,encounterTreeAuthorityActiveV2(this.services,game.serverNow)?game.version:undefined);
  const reservation=await startRegionalCombatV1({
   allowFrostWyrmV171:frost&&this.frostWyrmCandidate,
   store,
   authorizer:{
    async assertEncounterUnlocked(){},
    async loadVerifiedPlayer(){return {snapshot,abilities:structuredClone(loadout.abilities),...(extra?{extra}:{})};},
   },
   rewards:this.services,
   randomId:()=>this.services.randomId(),
   randomSeed:()=>this.services.randomId()+this.services.randomId(),
   nowMs:()=>game.serverNow,
  },{accountId,characterId:request.characterId,encounterId:request.encounterId,requestId:request.requestId,...(tonic?{tonicId:tonic.id}:{})});
  return {...projection(reservation),tonicId:(reservation.player as StoryBossReservedPlayer).storyBossTonicId??null};
 }
 async cadence(accountId:string){
  const game=await this.services.rpc<LoadedGame>('load_online_game_server_v1',{p_account_id:accountId});
  const catalog=this.frostWyrmCandidate?[...SUNSCAR_REGIONAL_COMBAT_CATALOG_V1,FROST_WYRM_REGIONAL_COMBAT_V171]:SUNSCAR_REGIONAL_COMBAT_CATALOG_V1;
  const encounters=await Promise.all(catalog.map(async encounter=>{
   const row=await this.services.rpc<CadenceRowV1>('regional_combat_cadence_server_v1',{p_account_id:accountId,p_encounter_id:encounter.encounterId,p_encounter_kind:encounter.kind});
   return {encounterId:encounter.encounterId,cooldownSeconds:row.cooldownSeconds,readyAtMs:row.readyAtMs??null,dailyWins:Math.max(0,Math.floor(row.dailyWins??0)),dailyCap:row.dailyCap??null,dailyResetAtMs:row.dailyResetAtMs??null};
  }));
  return {serverNow:game.serverNow,encounters};
 }
 async resolve(accountId:string,receiptId:string){
  const store=new RpcRegionalCombatStore(this.services,accountId);
  const resolution=await resolveRegionalCombatV1({
   store,resolveBoss:resolveStoryBossReservationV1,
   authorizer:{async assertEncounterUnlocked(){throw new Error('not_used');},async loadVerifiedPlayer(){throw new Error('not_used');}},
   rewards:this.services,
   randomId:()=>this.services.randomId(),randomSeed:()=>this.services.randomId(),nowMs:()=>Date.now(),
  },{accountId,receiptId});
  return {receiptId,result:resolution.result,reward:resolution.reward??null,duplicate:resolution.duplicate} as {receiptId:string;result:RegionalCombatStoredResultV1;reward:import('../src/server/equipment/gems/regional-gem-settlement-v1').RegionalGemSettlementResultV1|null;duplicate:boolean;frostmarchProgress?:{storyCompleted:number;bossMasteryTier:number}};
 }
}

export interface WorldBossRegionalDispatchV162{
 /** Optional candidate-specific read projection. */
 cadence?(accountId:string):Promise<Awaited<ReturnType<OnlineRegionalCombatRuntimeV1['cadence']>>&{recoverySupported?:true;pendingReceipts?:RegionalPendingReceiptV173[]}>;
 start(accountId:string,request:RegionalCombatStartRequestV1):ReturnType<OnlineRegionalCombatRuntimeV1['start']>;
 resolve(accountId:string,receiptId:string):ReturnType<OnlineRegionalCombatRuntimeV1['resolve']>;
}
const headers={'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
const uuid=/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function regionalCombatHandlerV1(services:GameplayServices){
 const runtime=new OnlineRegionalCombatRuntimeV1(services);
 const writer=async(accountId:string)=>{
  if(!services.worldBossGameplayDispatch){if(services.worldBossRegionalDispatch)throw new GameplayError('regional_candidate_scope_unverified',503);return runtime;}
  const mode=await services.worldBossGameplayDispatch.selectAccount(accountId);
  if(mode==='normal')return runtime;
  if(mode!=='candidate'||!services.worldBossRegionalDispatch)throw new GameplayError('regional_candidate_unavailable',503);
  return services.worldBossRegionalDispatch;
 };
 return async(request:Request):Promise<Response>=>{
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  try{
   const bearer=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];if(!bearer)return json({error:'auth_required'},401);
   const accountId=await services.authenticate(bearer);if(!accountId)return json({error:'invalid_session'},401);
   const path=new URL(request.url).pathname;
   if(path.endsWith('/regional-combat/status')){
    if(request.method!=='GET')return json({error:'method_not_allowed'},405);
    const selected=services.worldBossGameplayDispatch&&services.worldBossRegionalDispatch?.cadence?await services.worldBossGameplayDispatch.selectAccount(accountId):'normal';
    return json(await (selected==='candidate'?services.worldBossRegionalDispatch!.cadence!(accountId):runtime.cadence(accountId)));
   }
   const match=path.match(/\/regional-combat\/([0-9a-fA-F-]+)$/);
   if(match){
    if(!uuid.test(match[1]))return json({error:'invalid_request'},400);
    if(request.method!=='POST')return json({error:'method_not_allowed'},405);
    return json(await (await writer(accountId)).resolve(accountId,match[1]));
   }
   if(!path.endsWith('/regional-combat'))return json({error:'not_found'},404);
   if(request.method!=='POST')return json({error:'method_not_allowed'},405);
   const raw=await request.text();if(raw.length>2048)return json({error:'request_too_large'},413);
   let body:unknown;try{body=JSON.parse(raw);}catch{throw new GameplayError('invalid_json');}
   if(!body||typeof body!=='object'||Array.isArray(body))throw new GameplayError('invalid_request');
   const row=body as Record<string,unknown>;
   if(Object.keys(row).some(key=>!['requestId','characterId','encounterId','tonicId'].includes(key))||typeof row.requestId!=='string'||typeof row.characterId!=='string'||typeof row.encounterId!=='string'||(row.tonicId!==undefined&&typeof row.tonicId!=='string'))throw new GameplayError('invalid_request');
   return json(await (await writer(accountId)).start(accountId,row as unknown as RegionalCombatStartRequestV1));
  }catch(error){
   const message=error instanceof Error?error.message:'server_error';
   const status=error instanceof GameplayError?error.status:/^combat_v2_compact_unsupported_/.test(message)?409:/owner_mismatch|not_owned/.test(message)?403:/cooldown|daily_cap/.test(message)?429:/invalid_|unknown_|locked|below_level|not_active|tonic_not_carried|character_mismatch/.test(message)?400:503;
   return json({error:status===503?'Server temporarily unavailable. Retry the pending action.':message},status);
  }
 };
}
