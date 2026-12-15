/** Unmounted regional API bridge: canonical runtime, one SQL transaction.
 * No general-purpose RPC proxy. All argument names/casts are fixed here. */
import {createHash,randomUUID} from 'node:crypto';
import {OnlineRegionalCombatRuntimeV1,storyBossTonicV1,type WorldBossRegionalDispatchV162} from '../online/regional-combat';
import {GameplayError,type GameplayServices,type WorldBossGameplayDispatchV145} from '../online/gameplay';
import {encounterTreeAuthorityActiveV2} from '../online/gameplay-tree-authority-v2';
import {regionalCombatCatalogEntryV1,FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171,FROST_WYRM_STORY_BALANCE_VERSION_V171}  from '../src/server/combat/regional-combat-runtime-v1';
import {regionalGemSourceForEncounterV1} from '../src/server/equipment/gems/regional-gem-settlement-v1';
import type {WorldBossPgV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {WorldBossPreparationPolicyV147} from './world-boss-gameplay-preparation-v147';
import type {createWorldBossNormalGameplayV138} from './world-boss-normal-gameplay-v138';
import {assertDormantParkedLanesV165,assertDormantParkedUnchangedV165,assertRegionalIdleQueueV165} from './world-boss-cross-system-v165';
import {readPendingRegionalReceiptsV173,syncFrostWyrmCharacterV173} from './world-boss-regional-recovery-v173';
import {settleFrostWyrmVictoryV172} from './world-boss-frost-wyrm-victory-v172';
import {frostWyrmCandidateAccessV171} from './world-boss-frost-wyrm-access-v171';
import {lockedSave} from './world-boss-economy-v120';
import {verifyWorldBossCombatCompanionV158} from './world-boss-combat-start-v158';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const account=['p_account_id','uuid'] as const,character=['p_character_id','uuid'] as const,receipt=['p_receipt_id','uuid'] as const;
const routes={
 load_online_game_server_v1:[account],
 read_gameplay_tree_server_v2:[account,character,['p_expected_version','bigint']],
 regional_combat_access_server_v1:[account,character,['p_zone_id','text'],['p_content_id','text'],['p_required_level','integer']],
 frost_wyrm_candidate_access_v171:[account,character,['p_zone_id','text'],['p_content_id','text'],['p_required_level','integer']],
 regional_combat_cadence_server_v1:[account,['p_encounter_id','text'],['p_encounter_kind','text']],
 reserve_regional_combat_tree_server_v2:[account,character,['p_request_id','text'],['p_request_hash','text'],receipt,['p_encounter_id','text'],['p_zone_id','text'],['p_encounter_kind','text'],['p_content_id','text'],['p_server_seed','text'],['p_player_definition','jsonb'],['p_expected_version','bigint'],['p_tonic_id','text']],
 load_regional_combat_server_v1:[account,receipt],
 commit_regional_combat_result_server_v1:[account,receipt,['p_result','jsonb']],
 settle_regional_gem_source_server_v1:[account,['p_source_id','text'],['p_receipt_key','text']],
} as const;
type Route=keyof typeof routes;
type Config={pg:WorldBossPgV110;crossSystemQueues?:boolean;policy:WorldBossPreparationPolicyV147['regionalCombat'];select:WorldBossGameplayDispatchV145['selectAccount'];settle:ReturnType<typeof createWorldBossNormalGameplayV138>['settleForScouting']};
type Receipt={receipt_id:string;character_id:string;request_hash:string;encounter_id:string;zone_id:string;encounter_kind:'standard'|'elite'|'regional_boss';content_id:string;player_definition:{storyBossTonicId?:string;storyBossBalanceVersion?:string;frostmarchContentVersion?:string};result:{victory:boolean}|null};
const scopeColumns='receipt_id::text,character_id::text,request_hash,encounter_id,zone_id,encounter_kind,content_id,player_definition,result';
function runtime(sql:WorldBossSqlV110,accountId:string,policy:NonNullable<Config['policy']>,phase:'start'|'resolve'|'cadence',scope:{characterId?:string;revision?:number;receiptId?:string;sourceId?:string}){
 const rpc:GameplayServices['rpc']=async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  if(!Object.hasOwn(routes,name)||args.p_account_id!==accountId)return fail('regional_rpc_scope');
  const permitted=phase==='start'?['load_online_game_server_v1','read_gameplay_tree_server_v2','regional_combat_access_server_v1','frost_wyrm_candidate_access_v171','reserve_regional_combat_tree_server_v2']:phase==='cadence'?['load_online_game_server_v1','regional_combat_cadence_server_v1']:['load_regional_combat_server_v1','commit_regional_combat_result_server_v1','settle_regional_gem_source_server_v1'];
  if(!permitted.includes(name))return fail('regional_rpc_scope');
  const fields=routes[name as Route];
  if(Object.keys(args).length!==fields.length||fields.some(([key])=>!Object.hasOwn(args,key)))return fail('regional_rpc_arguments');
  if(Object.hasOwn(args,'p_character_id')&&args.p_character_id!==scope.characterId||Object.hasOwn(args,'p_expected_version')&&args.p_expected_version!==scope.revision)return fail('regional_rpc_scope');
  if(phase==='resolve'&&(Object.hasOwn(args,'p_receipt_id')&&args.p_receipt_id!==scope.receiptId||name==='settle_regional_gem_source_server_v1'&&(args.p_receipt_key!=='regional:'+scope.receiptId||args.p_source_id!==scope.sourceId)))return fail('regional_rpc_scope');
  if(name==='frost_wyrm_candidate_access_v171'){
   if(policy.frostWyrmV171!==true||args.p_zone_id!=='ZONE_015'||args.p_content_id!=='BOSS_003'||args.p_required_level!==60||!scope.characterId)return fail('regional_rpc_scope');
   return await frostWyrmCandidateAccessV171(sql,accountId,scope.characterId) as T;
  }
  if(name==='regional_combat_cadence_server_v1'){const encounter=typeof args.p_encounter_id==='string'?regionalCombatCatalogEntryV1(args.p_encounter_id):undefined;if(!encounter||encounter.kind!==args.p_encounter_kind||encounter.encounterId===FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171&&policy.frostWyrmV171!==true)return fail('regional_rpc_scope');}
  const params=fields.map(([key,cast])=>cast==='jsonb'?JSON.stringify(args[key]):args[key]);
  const call=fields.map(([,cast],i)=>'$'+(i+1)+'::'+cast).join(',');
  const r=await sql.query<{value:unknown}>('select public.'+name+'('+call+') as value',params);
  if(r.rows.length!==1||r.rows[0].value===undefined)return fail('regional_rpc_unverified');
  const v=typeof r.rows[0].value==='string'?JSON.parse(r.rows[0].value):r.rows[0].value;
  if(name==='load_online_game_server_v1'&&(!v||v.version!==scope.revision||v.state?.character?.id!==scope.characterId))return fail('regional_save_readback');
  return v as T;
 };
 return new OnlineRegionalCombatRuntimeV1({...policy,rpc,authenticate:async()=>null,randomId:randomUUID,randomRoll:Math.random},policy.frostWyrmV171===true);
}
export function createWorldBossRegionalDispatchV162(c:Config):WorldBossRegionalDispatchV162{
 const policy=c.policy?{...c.policy}:undefined;
 const transact=async<T>(accountId:string,work:(sql:WorldBossSqlV110,policy:NonNullable<Config['policy']>,now:number)=>Promise<T>)=>{
  if(!uuid.test(accountId)||!policy||await c.select(accountId)!=='candidate')throw new GameplayError('regional_candidate_unavailable',503);
  return c.pg.transaction(async sql=>{
   await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
   await sql.query('select world_boss_v110.assert_account_writable_v143($1::uuid)',[accountId]);
   const g=await sql.query<{ready:boolean;locked:boolean;now:string}>("select world_boss_v110.regional_receipt_guards_present_v161() as ready,pg_try_advisory_xact_lock(hashtextextended('regional-combat:'||$1::text,0)) as locked,floor(extract(epoch from clock_timestamp())*1000)::bigint::text as now",[accountId]);
   const now=Number(g.rows[0]?.now);
   if(g.rows.length!==1||g.rows[0].ready!==true||g.rows[0].locked!==true||!Number.isSafeInteger(now)||now<0)return fail('regional_authority_unverified');
   return work(sql,policy,now);
  });
 };
 const rewardSource=(r:Receipt)=>regionalGemSourceForEncounterV1(r.zone_id,r.encounter_kind==='standard'?'enemy':r.encounter_kind);
 const assertNoConflict=async(sql:WorldBossSqlV110,accountId:string)=>{
  const r=await sql.query<{busy:boolean}>(`select exists(select 1 from world_boss_v110.accounts where account_id=$1::uuid and doc->'reservation' is not null and doc->'reservation'<>'null'::jsonb) or exists(select 1 from world_boss_v110.gathering_activity_snapshots where account_id=$1::uuid) as busy`,[accountId]);
  if(r.rows.length!==1||r.rows[0].busy!==false)return fail('regional_activity_busy');
 };
 return {
  async cadence(accountId){return transact(accountId,async(sql,policy)=>{const save=await lockedSave(sql,accountId);const cadence=await runtime(sql,accountId,policy,'cadence',{characterId:save.characterId,revision:save.revision}).cadence(accountId);return {...cadence,recoverySupported:true as const,pendingReceipts:await readPendingRegionalReceiptsV173(sql,accountId)};});},
  async start(accountId,request){
   const encounter=regionalCombatCatalogEntryV1(request.encounterId);
   if(!encounter||!uuid.test(request.characterId)||!(/^[a-zA-Z0-9_-]{8,128}$/).test(request.requestId))throw new GameplayError('invalid_regional_request');
   const tonic=storyBossTonicV1(encounter.contentId,request.tonicId);
   const hash=createHash('sha256').update(JSON.stringify({characterId:request.characterId,encounterId:encounter.encounterId,...(tonic?{tonicId:tonic.id}:{})})).digest().toString('hex');
   return transact(accountId,async(sql,policy,now)=>{
    const prior=await sql.query<Receipt>('select '+scopeColumns+' from public.regional_combat_receipts_v1 where account_id=$1::uuid and request_id=$2',[accountId,request.requestId]);
    if(prior.rows.length>1)return fail('regional_receipt_conflict');
    if(prior.rows.length){
     const r=prior.rows[0];
     if(r.request_hash!==hash||r.character_id!==request.characterId||r.encounter_id!==encounter.encounterId)throw new GameplayError('idempotency_key_conflict',409);
     return {receiptId:r.receipt_id,encounterId:r.encounter_id,zoneId:encounter.zoneId,kind:encounter.kind,contentId:encounter.contentId,status:'ready_to_resolve' as const,tonicId:r.player_definition.storyBossTonicId??null};
    }
    if((await readPendingRegionalReceiptsV173(sql,accountId)).length)throw new GameplayError('regional_recovery_required',409);
    if(encounter.encounterId===FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171&&policy.frostWyrmV171!==true)throw new GameplayError('regional_encounter_not_active',403);
    if(!encounterTreeAuthorityActiveV2(policy,now))throw new GameplayError('regional_candidate_unavailable',503);
    const source=await lockedSave(sql,accountId),state=source.state;
    if(source.characterId!==request.characterId)throw new GameplayError('character_not_owned',403);
    if(c.crossSystemQueues===true)await assertDormantParkedLanesV165(sql,accountId,state);
    else if((state.otherCharacters??[]).some(p=>p.activity||p.character.classTraining||p.character.activityQueue?.length||p.character.activityQueueCombatRecovery))return fail('regional_parked_requires_settlement');
    const scope={accountId,characterId:request.characterId};
    const settled=await c.settle(sql,scope,{state,revision:source.revision,now,walletGold:source.characterGold,settle:true,stopForRegional:true});
    const current=await lockedSave(sql,accountId);
    if(current.characterId!==scope.characterId||current.state.activity||current.revision!==(settled?.revision??source.revision))return fail('regional_foreground_stop_unverified');
    if(c.crossSystemQueues===true){assertRegionalIdleQueueV165(current.state);assertDormantParkedUnchangedV165(state,current.state);}
    await assertNoConflict(sql,accountId);
    await verifyWorldBossCombatCompanionV158(sql,scope,current.state);
    const started=await runtime(sql,accountId,policy,'start',{characterId:scope.characterId,revision:current.revision}).start(accountId,request);
    const proof=await sql.query<Receipt>('select '+scopeColumns+' from public.regional_combat_receipts_v1 where account_id=$1::uuid and receipt_id=$2::uuid',[accountId,started.receiptId]);
    if(proof.rows.length!==1||proof.rows[0].request_hash!==hash||proof.rows[0].character_id!==scope.characterId||proof.rows[0].result!==null)return fail('regional_reservation_unverified');
    if(encounter.encounterId===FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171&&(typeof proof.rows[0].player_definition.frostmarchContentVersion!=='string'||!proof.rows[0].player_definition.frostmarchContentVersion||proof.rows[0].zone_id!=='ZONE_015'||proof.rows[0].content_id!=='BOSS_003'||proof.rows[0].encounter_kind!=='regional_boss'||(proof.rows[0].player_definition as {storyBossBalanceVersion?:string}).storyBossBalanceVersion!==FROST_WYRM_STORY_BALANCE_VERSION_V171))return fail('regional_reservation_unverified');
    if(c.crossSystemQueues===true){const readback=await lockedSave(sql,accountId);assertRegionalIdleQueueV165(readback.state,current.state);assertDormantParkedUnchangedV165(current.state,readback.state);}
    return started;
   });
  },
  async resolve(accountId,receiptId){
   if(!uuid.test(receiptId))throw new GameplayError('invalid_request');
   return transact(accountId,async(sql,policy)=>{
    const lock=await sql.query<{locked:boolean}>("select pg_try_advisory_xact_lock(hashtextextended('regional-combat-receipt:'||$1::text,0)) as locked",[receiptId]);
    if(lock.rows.length!==1||lock.rows[0].locked!==true)return fail('regional_receipt_busy');
    const r=await sql.query<Receipt>('select '+scopeColumns+' from public.regional_combat_receipts_v1 where account_id=$1::uuid and receipt_id=$2::uuid for update',[accountId,receiptId]);
    if(r.rows.length!==1)throw new GameplayError('regional_receipt_not_found',404);
    const row=r.rows[0],sourceId=rewardSource(row);
    const paid=sourceId?await sql.query<{paid:boolean}>('select exists(select 1 from public.gem_regional_settlements_v1 where account_id=$1::uuid and receipt_key=$2 and source_id=$3) as paid',[accountId,'regional:'+receiptId,sourceId]):undefined;
    if(paid&&(paid.rows.length!==1||typeof paid.rows[0].paid!=='boolean'))return fail('regional_reward_unverified');
    let boundary:Awaited<ReturnType<typeof lockedSave>>|undefined;
    if(!row.result||row.result.victory&&sourceId&&!paid?.rows[0].paid){
     const save=await lockedSave(sql,accountId);
     if(save.characterId!==row.character_id||save.state.activity||save.state.character?.classTraining)return fail('regional_recovery_requires_settlement');
     if(c.crossSystemQueues===true){assertRegionalIdleQueueV165(save.state);await assertDormantParkedLanesV165(sql,accountId,save.state);boundary=save;}
     else if(save.state.character?.activityQueue?.length||save.state.character?.activityQueueCombatRecovery||(save.state.otherCharacters??[]).some(p=>p.activity||p.character.classTraining||p.character.activityQueue?.length||p.character.activityQueueCombatRecovery))return fail('regional_recovery_requires_settlement');
     await assertNoConflict(sql,accountId);
    }
    const result=await runtime(sql,accountId,policy,'resolve',{receiptId,sourceId}).resolve(accountId,receiptId);
    if(result.receiptId!==receiptId||result.result.receiptId!==receiptId)return fail('regional_result_unverified');
    if(result.result.victory&&sourceId){
     const proof=await sql.query<{paid:boolean}>('select exists(select 1 from public.gem_regional_settlements_v1 where account_id=$1::uuid and receipt_key=$2 and source_id=$3) as paid',[accountId,'regional:'+receiptId,sourceId]);
     if(proof.rows.length!==1||proof.rows[0].paid!==true)return fail('regional_reward_unverified');
    }
    if(row.encounter_id===FROST_WYRM_REGIONAL_ENCOUNTER_ID_V171&&result.result.victory){
     result.frostmarchProgress=await settleFrostWyrmVictoryV172(sql,accountId,receiptId);
     await syncFrostWyrmCharacterV173(sql,accountId,row.character_id,receiptId);
    }
    if(boundary){const readback=await lockedSave(sql,accountId);assertRegionalIdleQueueV165(readback.state,boundary.state);assertDormantParkedUnchangedV165(boundary.state,readback.state);}
    return result;
   });
  }
 };
}
