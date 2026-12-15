/** V142: a single unmounted 2.2 staging assembly.
 * No global registration, deployment, timers or environment-variable
 * guessing. Real host-owned ports are required. The save-only review
 * adapters are intentionally NOT defaulted into the assembled service.
 */
import {createWorldBossRuntimeV110,type WorldBossRuntimeConfigV110} from '../src/server/combat/v2/world-boss-runtime-v110';
import {createWorldBossRewardWorkerV133} from '../src/server/combat/v2/world-boss-reward-worker-v133';
import {createWorldBossPointCampPgV122} from '../src/server/combat/v2/world-boss-point-camp-v122';
import {provisionPointWorldBossCycleV123} from '../src/server/combat/v2/world-boss-release-cycle-v112';
import type {WorldBossIdV108} from '../src/server/combat/v2/world-boss-season-v108';
import type {WorldBossPgV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import {createExistingWorldBossActivityPortsV137} from './world-boss-existing-activity-v137';
import {createWorldBossNormalGameplayV138,type WorldBossNormalGameplayPortV138} from './world-boss-normal-gameplay-v138';
import {createWorldBossReviewGatewayV131} from './world-boss-gateway-v131';
import {createWorldBossOperatorJobsV144} from './world-boss-operator-jobs-v144';
import type {WorldBossGameplayDispatchV145} from '../online/gameplay';
import {validateGameCommand} from '../../apps/mobile/src/core/game-commands';
import {hashGameplayCommandV145,projectGameplayCommandV145} from '../online/gameplay-command-projection-v145';
import {createWorldBossGameplayPreparationV147,type WorldBossPreparationPolicyV147} from './world-boss-gameplay-preparation-v147';
import {createWorldBossRegionalDispatchV162} from './world-boss-regional-dispatch-v162';
import {withWorldBossRegionalReceiptAuthorityV161} from './world-boss-regional-receipt-authority-v161';
import {createWorldBossScoutingBoundaryV160} from './world-boss-scouting-boundary-v160';
import {createWorldBossCompanionCommandV159} from './world-boss-companion-commands-v159';
import {createWorldBossCombatStartV158,verifyWorldBossCombatCompanionV158} from './world-boss-combat-start-v158';
import {WINTER_HEARTH_GUILD_RELEASED} from '../../apps/mobile/src/core/release-flags';

export const WORLD_BOSS_STAGING_ASSEMBLY_V142_LIVE=false as const;
const TABLES=['events','accounts','point_contributors','point_donations','gathering_entitlements','gathering_loadouts','gathering_activity_snapshots','gathering_activity_receipts','gathering_moves','premium_cosmetic_purchases','wallets','rankings','replays','rosters','grants'] as const;
const FUNCTIONS=[
 'world_boss_v110.external_guards_present_v137()',
 'world_boss_v110.erasure_guards_present_v143()',
 'world_boss_v110.assert_account_writable_v143(uuid)',
 'world_boss_v110.reward_account_eligible_v144(uuid)',
 'world_boss_v110.release_guards_present_v155()',
 'public.load_online_game_server_v1(uuid)',
 'public.guild_skill_effects_server_v1(uuid)',
 'public.read_online_game_receipt_server_v1(uuid,text)',
 'public.commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)'
] as const;
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
export const WORLD_BOSS_HOST_GATES_V142=[
 'staging_project_identity','private_schema_not_exposed','authenticated_route',
 'reciprocal_activity_writers','regional_and_other_combat_authority',
 'normal_gameplay_preparation_and_projection','normal_gameplay_dispatch_and_writer_fence',
 'authoritative_economy_and_commerce','account_erasure_fence_and_cleanup',
 'operator_job_access','client_revision_and_recovery_contract','ordinary_combat_tree_and_companion_custody','companion_commands_and_scouting_writer_fence','concurrent_scouting_atomic_settlement_and_client_refresh','story_boss_transaction_authority','regional_receipt_and_reward_writer_fence','regional_api_same_connection_and_client_recovery','mixed_queue_boundary_tree_and_reward_authority','extended_roster_switch_and_parked_activity_authority','cross_system_queue_settlement_and_dormant_roster_authority','parked_gathering_scouting_shared_input_isolation','roster_settlement_common_clock_and_shared_input_authority','roster_gathering_reward_proof_authority','roster_native_reward_and_escrow_proof_authority','roster_queue_and_faith_reward_replay_authority','frost_wyrm_launch60_story_and_receipt_authority'
] as const;
type Gate=typeof WORLD_BOSS_HOST_GATES_V142[number];
type HostEvidence=Readonly<Partial<Record<Gate,boolean>>>;
/** Read-only structural check. This proves only what it actually queries.
 * It does not certify server ports, RLS policy semantics, trigger ordering,
 * Data API exposure, migrations, tests or a production database. */
export async function inspectWorldBossStagingSchemaV142(pg:WorldBossPgV110,policy?:Pick<WorldBossPreparationPolicyV147,'scoutingIronwoodStoryAuthority'|'ordinaryCombat'|'storyBoss'|'regionalReceiptAuthority'|'regionalCombat'|'mixedActivityQueues'|'extendedRosterSwitch'|'crossSystemQueues'|'parkedGatheringScouting'|'concurrentScouting'|'rosterSettlementScouting'|'rosterGatheringRewardProof'|'rosterNativeRewardProof'|'rosterQueueFaithRewardProof'>){
 const requiredFunctions:string[]=[...FUNCTIONS];
 if(WINTER_HEARTH_GUILD_RELEASED)requiredFunctions.push('public.winter_hearth_2026_bonus_windows_server_v1(uuid)');
 if(policy?.ordinaryCombat||policy?.storyBoss||policy?.regionalCombat)requiredFunctions.push('public.read_gameplay_tree_server_v2(uuid,uuid,bigint)');
 if(policy?.regionalReceiptAuthority===true)requiredFunctions.push('world_boss_v110.regional_receipt_guards_present_v161()');
 if(policy?.scoutingIronwoodStoryAuthority===true)requiredFunctions.push('public.scouting_ironwood_story_evidence_review_v1(uuid,uuid)');
 if(policy?.regionalCombat)requiredFunctions.push('public.regional_combat_access_server_v1(uuid,uuid,text,text,integer)','public.reserve_regional_combat_tree_server_v2(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb,bigint,text)','public.regional_combat_cadence_server_v1(uuid,text,text)','public.load_regional_combat_server_v1(uuid,uuid)','public.commit_regional_combat_result_server_v1(uuid,uuid,jsonb)','public.settle_regional_gem_source_server_v1(uuid,text,text)');
 const schema=await pg.query<{present:boolean;private_acl:boolean;service_access:boolean}>(`select n.oid is not null as present,
 case when n.oid is null then false else not has_schema_privilege('anon',n.oid,'USAGE,CREATE') and not has_schema_privilege('authenticated',n.oid,'USAGE,CREATE') end as private_acl,
 case when n.oid is null then false else has_schema_privilege(current_user,n.oid,'USAGE') end as service_access
 from (select to_regnamespace('world_boss_v110') as oid) n`,[]);
 const tables=await pg.query<{name:string;present:boolean;rls:boolean;private_acl:boolean}>(
 `select n.name,c.oid is not null as present,coalesce(c.relrowsecurity,false) as rls,
 case when c.oid is null then false else
  not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  and not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 end as private_acl
 from unnest($1::text[]) as n(name)
 left join pg_class c on c.oid=to_regclass('world_boss_v110.'||n.name)`,[[...TABLES]]);
 const functions=await pg.query<{name:string;present:boolean;private_acl:boolean;service_access:boolean}>(
 `select n.name,p.oid is not null as present,case when p.oid is null then false else
  not has_function_privilege('anon',p.oid,'EXECUTE') and not has_function_privilege('authenticated',p.oid,'EXECUTE')
 end as private_acl,case when p.oid is null then false else has_function_privilege(current_user,p.oid,'EXECUTE') end as service_access
 from unnest($1::text[]) n(name) left join pg_proc p on p.oid=to_regprocedure(n.name)`,[requiredFunctions]);
 const blockers:string[]=[];
 if(policy?.rosterQueueFaithRewardProof===true&&policy.rosterNativeRewardProof!==true)blockers.push('roster_queue_faith_requires_native_proof');
 if(policy?.rosterNativeRewardProof===true&&policy.rosterGatheringRewardProof!==true)blockers.push('roster_native_proof_requires_gathering_proof');
 if(policy?.rosterGatheringRewardProof===true&&policy.rosterSettlementScouting!==true)blockers.push('roster_reward_proof_requires_roster_settlement');
 if(policy?.rosterSettlementScouting===true&&(policy.crossSystemQueues!==true||policy.concurrentScouting!==true||policy.extendedRosterSwitch!==true))blockers.push('roster_settlement_requires_cross_system_scouting');
 if(policy?.parkedGatheringScouting===true&&(policy.crossSystemQueues!==true||policy.concurrentScouting!==true))blockers.push('parked_gathering_requires_cross_system_scouting');
 if(policy?.crossSystemQueues===true&&(policy.extendedRosterSwitch!==true||policy.mixedActivityQueues!==true||!policy.ordinaryCombat))blockers.push('cross_system_requires_extended_roster_authority');
 if(policy?.extendedRosterSwitch===true&&(policy.mixedActivityQueues!==true||!policy.ordinaryCombat))blockers.push('extended_roster_requires_mixed_queue_authority');
 if(policy?.mixedActivityQueues===true&&!policy.ordinaryCombat)blockers.push('mixed_queue_requires_combat_authority');
 if(policy?.regionalCombat&&policy.regionalReceiptAuthority!==true)blockers.push('regional_api_requires_receipt_authority');
 if(schema.rows.length!==1||!schema.rows[0].present||!schema.rows[0].private_acl||!schema.rows[0].service_access)blockers.push('private_schema_access');
 for(const n of TABLES){const r=tables.rows.find(x=>x.name===n);if(!r?.present)blockers.push('missing_table:'+n);else if(!r.rls||!r.private_acl)blockers.push('table_access:'+n);}
 for(const n of requiredFunctions){const r=functions.rows.find(x=>x.name===n);if(!r?.present)blockers.push('missing_function:'+n);else if(!r.private_acl||!r.service_access)blockers.push('function_access:'+n);}
 if(!blockers.length){
  const guard=await pg.query<{ready:boolean}>('select world_boss_v110.external_guards_present_v137() as ready',[]);
  if(guard.rows.length!==1||guard.rows[0].ready!==true)blockers.push('reciprocal_trigger_presence');
  const erasure=await pg.query<{ready:boolean}>('select world_boss_v110.erasure_guards_present_v143() as ready',[]);
  if(erasure.rows.length!==1||erasure.rows[0].ready!==true)blockers.push('erasure_and_retention_guards');
  const release=await pg.query<{ready:boolean}>('select world_boss_v110.release_guards_present_v155() as ready',[]);
  if(release.rows.length!==1||release.rows[0].ready!==true)blockers.push('event_policy_and_reservation_guards');
  if(policy?.regionalReceiptAuthority===true){
   const regional=await pg.query<{ready:boolean}>('select world_boss_v110.regional_receipt_guards_present_v161() as ready',[]);
   if(regional.rows.length!==1||regional.rows[0].ready!==true)blockers.push('regional_receipt_and_reward_guards');
  }
  const retry=await pg.query<{present:boolean}>(`select count(*)=3 as present from pg_attribute
   where attrelid='world_boss_v110.grants'::regclass and not attisdropped and attname in ('failure_count','last_failure','next_attempt_at')`,[]);
  if(retry.rows.length!==1||retry.rows[0].present!==true)blockers.push('reward_retry_columns');
 }
 return {schemaReady:blockers.length===0,blockers};
}
type Economy=Required<Pick<WorldBossRuntimeConfigV110,'pointDebit'|'pointAccountRead'|'premiumCosmetics'|'grantDelivery'>>;
type Gameplay=Omit<WorldBossNormalGameplayPortV138,'verifyActivityFence'|'verifyNativeActivityFence'|'verifySwitchFence'|'verifyExtendedSwitchFence'|'extendedRosterSwitch'|'crossSystemQueues'|'parkedGatheringScouting'|'rosterSettlementScouting'|'rosterGatheringRewardProof'|'rosterNativeRewardProof'|'rosterQueueFaithRewardProof'|'verifyQueueFence'|'verifyMixedQueueFence'|'mixedQueueCombatAuthorityFromMs'|'verifyAccountWritable'|'project'|'hashCommand'|'prepare'|'prepareCombatStart'|'prepareStoryBoss'|'verifyCombatCompanion'|'prepareCompanionCommand'>;
export interface WorldBossStagingConfigV142{
 enabled:boolean;
 environment:'staging';
 pg:WorldBossPgV110;
 chestSecret:Uint8Array;
 activity:Parameters<typeof createExistingWorldBossActivityPortsV137>[0];
 economy:Economy;
 gameplay:Gameplay;
 preparationPolicy:WorldBossPreparationPolicyV147;
 /** Deployment-owned staging account selection, coordinated with all writers. */
 selectGameplayAccount:WorldBossGameplayDispatchV145['selectAccount'];
 verifyAccessToken:Parameters<typeof createWorldBossReviewGatewayV131>[0]['verifyAccessToken'];
 /** Trusted host evidence, not request-body flags. Actual deployment
  * must establish these checks independently, not return constant true. */
 readHostEvidence:()=>Promise<HostEvidence>;
 calendar:{launchMondayUtcMs:number;worldMaxHp:Readonly<Record<WorldBossIdV108,number>>;expectedContributors:number;firstCycleForecastDamage:number};
 displayName?:WorldBossRuntimeConfigV110['displayName'];
 onWorkerFault:(error:unknown)=>void;
 /** Separate opt-in for operator-owned recurring jobs. Off by default. */
 operatorJobsEnabled?:boolean;
 /** The trusted scheduler/operator host verifies this independently of player auth. */
 verifyOperatorJobAuthority:()=>Promise<boolean>;
}
export async function createWorldBossStagingAssemblyV142(c:WorldBossStagingConfigV142){
 if(!c||c.enabled!==true||c.environment!=='staging'||typeof c.readHostEvidence!=='function'||typeof c.verifyAccessToken!=='function'||typeof c.onWorkerFault!=='function'||typeof c.verifyOperatorJobAuthority!=='function'||typeof c.selectGameplayAccount!=='function')return fail('staging_assembly_disabled');
 if(!c.economy||typeof c.economy.pointDebit!=='function'||typeof c.economy.pointAccountRead!=='function'||typeof c.economy.grantDelivery!=='function'||
  !c.economy.premiumCosmetics||typeof c.economy.premiumCosmetics.ready!=='function'||typeof c.economy.premiumCosmetics.read!=='function'||typeof c.economy.premiumCosmetics.purchase!=='function')return fail('economy_authority_unverified');
 const calendar=c.calendar?{...c.calendar,worldMaxHp:{...c.calendar.worldMaxHp}}:null;
 if(!calendar||!Number.isSafeInteger(calendar.launchMondayUtcMs)||calendar.launchMondayUtcMs<0||
  !Number.isSafeInteger(calendar.expectedContributors)||calendar.expectedContributors<1||
  !Number.isSafeInteger(calendar.firstCycleForecastDamage)||calendar.firstCycleForecastDamage<1||
  (['hollowroot','sunscar','frostmarch'] as const).some(b=>!Number.isSafeInteger(calendar.worldMaxHp?.[b])||calendar.worldMaxHp[b]<1||calendar.worldMaxHp[b]>10000000000000))return fail('calendar_policy_unverified');
 const hostCheck=async()=>{
  const evidence=await c.readHostEvidence();
  return WORLD_BOSS_HOST_GATES_V142.filter(g=>(g!=='ordinary_combat_tree_and_companion_custody'||!!c.preparationPolicy.ordinaryCombat)&&(g!=='companion_commands_and_scouting_writer_fence'||c.preparationPolicy.companionCommands===true||c.preparationPolicy.concurrentScouting===true)&&(g!=='concurrent_scouting_atomic_settlement_and_client_refresh'||c.preparationPolicy.concurrentScouting===true)&&(g!=='story_boss_transaction_authority'||!!c.preparationPolicy.storyBoss)&&(g!=='regional_receipt_and_reward_writer_fence'||c.preparationPolicy.regionalReceiptAuthority===true)&&(g!=='regional_api_same_connection_and_client_recovery'||!!c.preparationPolicy.regionalCombat)&&(g!=='mixed_queue_boundary_tree_and_reward_authority'||c.preparationPolicy.mixedActivityQueues===true)&&(g!=='extended_roster_switch_and_parked_activity_authority'||c.preparationPolicy.extendedRosterSwitch===true)&&(g!=='cross_system_queue_settlement_and_dormant_roster_authority'||c.preparationPolicy.crossSystemQueues===true)&&(g!=='parked_gathering_scouting_shared_input_isolation'||c.preparationPolicy.parkedGatheringScouting===true)&&(g!=='roster_settlement_common_clock_and_shared_input_authority'||c.preparationPolicy.rosterSettlementScouting===true)&&(g!=='roster_gathering_reward_proof_authority'||c.preparationPolicy.rosterGatheringRewardProof===true)&&(g!=='roster_native_reward_and_escrow_proof_authority'||c.preparationPolicy.rosterNativeRewardProof===true)&&(g!=='roster_queue_and_faith_reward_replay_authority'||c.preparationPolicy.rosterQueueFaithRewardProof===true)&&(g!=='frost_wyrm_launch60_story_and_receipt_authority'||c.preparationPolicy.regionalCombat?.frostWyrmV171===true)&&evidence?.[g]!==true);
 };
 const requireHost=async()=>{if((await hostCheck()).length)return fail('host_authority_unverified');};
 const readiness=async()=>{
  const schema=await inspectWorldBossStagingSchemaV142(c.pg,c.preparationPolicy),hostBlockers=await hostCheck();
  return {...schema,hostBlockers,ready:schema.schemaReady&&hostBlockers.length===0};
 };
 if(!(await readiness()).ready)return fail('staging_readiness_blocked');
 const activity=createExistingWorldBossActivityPortsV137(c.preparationPolicy.regionalReceiptAuthority===true?{...c.activity,regionalFinalBoss:withWorldBossRegionalReceiptAuthorityV161(c.activity.regionalFinalBoss)}:c.activity);
 const delivery:Economy['grantDelivery']=async input=>{
  await input.sql.query('select world_boss_v110.assert_account_writable_v143($1::uuid)',[input.accountId]);
  return c.economy.grantDelivery(input);
 };
 const runtime=createWorldBossRuntimeV110({enabled:true,pg:c.pg,chestSecret:c.chestSecret.slice(),pointEventsOnly:true,
  ...c.economy,grantDelivery:delivery,scheduledCharacterReader:activity.scheduledCharacterReader,gatheringActivityFence:activity.gatheringActivityFence,displayName:c.displayName});
 const normal=createWorldBossNormalGameplayV138(c.pg,{...c.gameplay,
  prepare:createWorldBossGameplayPreparationV147(c.preparationPolicy),
  prepareCombatStart:createWorldBossCombatStartV158(c.preparationPolicy.ordinaryCombat),verifyCombatCompanion:verifyWorldBossCombatCompanionV158,
  prepareStoryBoss:createWorldBossCombatStartV158(c.preparationPolicy.storyBoss?{soloStatTreeAuthorityFromMs:c.preparationPolicy.storyBoss.statTreeAuthorityFromMs,compactSkillTreeAuthorityFromMs:c.preparationPolicy.storyBoss.compactSkillTreeAuthorityFromMs}:undefined),
  prepareCompanionCommand:createWorldBossCompanionCommandV159(c.preparationPolicy.companionCommands===true),
  hashCommand:hashGameplayCommandV145,
  async project({accountId,source,prepared,result,nowMs}){
   return projectGameplayCommandV145({accountId,state:prepared.state,result,version:source.revision,serverNow:nowMs,adminQa:false});
  },
  mixedQueueCombatAuthorityFromMs:c.preparationPolicy.mixedActivityQueues===true?c.preparationPolicy.ordinaryCombat?.soloStatTreeAuthorityFromMs:undefined,
  verifyMixedQueueFence:activity.verifyMixedQueueFence,
  crossSystemQueues:c.preparationPolicy.crossSystemQueues===true,parkedGatheringScouting:c.preparationPolicy.parkedGatheringScouting===true,rosterSettlementScouting:c.preparationPolicy.rosterSettlementScouting===true,rosterGatheringRewardProof:c.preparationPolicy.rosterGatheringRewardProof===true,rosterNativeRewardProof:c.preparationPolicy.rosterNativeRewardProof===true,rosterQueueFaithRewardProof:c.preparationPolicy.rosterQueueFaithRewardProof===true,
  extendedRosterSwitch:c.preparationPolicy.extendedRosterSwitch===true,verifyExtendedSwitchFence:activity.verifyExtendedSwitchFence,
  verifyActivityFence:activity.verifyActivityFence,verifyNativeActivityFence:activity.verifyNativeActivityFence,verifySwitchFence:activity.verifySwitchFence,verifyQueueFence:activity.verifyQueueFence,
  verifyAccountWritable:async(sql,accountId)=>{await sql.query('select world_boss_v110.assert_account_writable_v143($1::uuid)',[accountId]);}});
 // Every authenticated World Boss entry must use the SAME staging account
 // cohort as the normal writer lane. A valid session alone is insufficient.
 const requireSelected=async(accountId:string)=>{if(await c.selectGameplayAccount(accountId)!=='candidate')return fail('gameplay_account_not_selected');};
 const gateway=createWorldBossReviewGatewayV131({enabled:true,runtime,verifyAccessToken:async token=>{
  const session=await c.verifyAccessToken(token);
  if(!session||await c.selectGameplayAccount(session.accountId)!=='candidate')return null;
  return session;
 }});
 const worker=createWorldBossRewardWorkerV133({enabled:true,pg:c.pg,store:runtime.store,delivery,pointEventsOnly:true,requireErasureEligibility:true,onFault:c.onWorkerFault});
 const camp=createWorldBossPointCampPgV122(c.pg,c.economy.pointDebit);
 const requireOperator=async()=>{await requireHost();if(await c.verifyOperatorJobAuthority()!==true)return fail('operator_authority_unverified');};
 const provision=async(index:number)=>{
  if(!Number.isSafeInteger(index)||index<0)return fail('invalid_cycle');
  return provisionPointWorldBossCycleV123(camp,calendar.launchMondayUtcMs,index,calendar.worldMaxHp,calendar.expectedContributors,calendar.firstCycleForecastDamage);
 };
 const jobs=createWorldBossOperatorJobsV144({enabled:c.operatorJobsEnabled===true,pg:c.pg,calendar,provision,drain:()=>worker.drain(20),requireOperatorAuthority:requireOperator});
 const gameplayDispatch:WorldBossGameplayDispatchV145={
  async selectAccount(accountId){await requireHost();return c.selectGameplayAccount(accountId);},
  async execute(input){
   await requireHost();
   await requireSelected(input.accountId);
   return normal.execute(input);
  }
 };
 return {
  gameplayDispatch,
  regionalCombatDispatch:createWorldBossRegionalDispatchV162({pg:c.pg,crossSystemQueues:c.preparationPolicy.crossSystemQueues===true,policy:c.preparationPolicy.regionalCombat,select:gameplayDispatch.selectAccount,settle:normal.settleForScouting}),
  // Pass this exact server-only hook to the hosted QA Scouting runtime.
  scoutingPrepareWrite:createWorldBossScoutingBoundaryV160({rosterSettlementScouting:c.preparationPolicy.rosterSettlementScouting===true,settleRoster:normal.settleRosterForScouting,parkedGatheringScouting:c.preparationPolicy.parkedGatheringScouting===true,crossSystemQueues:c.preparationPolicy.crossSystemQueues===true,enabled:c.preparationPolicy.concurrentScouting===true,select:gameplayDispatch.selectAccount,settle:normal.settleForScouting}),
  readiness,
  async handle(input:Parameters<typeof gateway>[0]){await requireHost();return gateway(input);},
  // Server-only gameplay hooks; the ordinary gateway must supply verified
  // account/character identity, canonical request hash and command.
  async gameplayExecute(input:Parameters<typeof normal.execute>[0]){return gameplayDispatch.execute({...input,command:validateGameCommand(input.command)});},
  async gameplayPreview(input:Parameters<typeof normal.preview>[0]){await requireHost();await requireSelected(input.accountId);return normal.preview(input);},
  // Operator-only methods, never routed via the authenticated player gateway.
  async drainRewards(limit=20){await requireOperator();return worker.drain(limit);},
  async provisionCycle(index:number){await requireOperator();return provision(index);},
  operatorJobs:jobs
 };
}
