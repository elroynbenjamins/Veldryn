/** Unmounted ordinary hunt launch authority; claims use their persisted tree. */
import type {WorldBossNormalGameplayPortV138} from './world-boss-normal-gameplay-v138';
import type {WorldBossPreparationPolicyV147} from './world-boss-gameplay-preparation-v147';
import {compileGameplayCompactSkillsV2,encounterTreeAuthorityActiveV2,readGameplayTreeV2} from '../online/gameplay-tree-authority-v2';
import {WorldBossCommandRejectedV156} from '../online/world-boss-command-rejection-v156';
import {busyCompanionIds} from '../src/server/companions/assignments';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
export function createWorldBossCombatStartV158(policy:WorldBossPreparationPolicyV147['ordinaryCombat']):NonNullable<WorldBossNormalGameplayPortV138['prepareCombatStart']>{
 const config=policy?{...policy}:undefined;
 return async(sql,scope,state,revision,nowMs)=>{
  if(!config||!encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:config.soloStatTreeAuthorityFromMs},nowMs))throw new WorldBossCommandRejectedV156('unsupported_command');
  if(state.character?.id!==scope.characterId||state.account.longTermAccountScopeId!==scope.accountId)return fail('combat_tree_scope');
  const rpc=async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name!=='read_gameplay_tree_server_v2'||Object.keys(args).length!==3||args.p_account_id!==scope.accountId||args.p_character_id!==scope.characterId||args.p_expected_version!==revision)return fail('combat_tree_scope');
   const r=await sql.query<{value:unknown}>('select public.read_gameplay_tree_server_v2($1::uuid,$2::uuid,$3::bigint) as value',[scope.accountId,scope.characterId,revision]);
   if(r.rows.length!==1||r.rows[0].value===undefined)return fail('combat_tree_read_unverified');
   const v=r.rows[0].value;return (typeof v==='string'?JSON.parse(v):v) as T;
  };
  const compact=encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:config.compactSkillTreeAuthorityFromMs},nowMs);
  try{
   const saved=await readGameplayTreeV2(rpc,scope.accountId,state,revision,compact);
   if(!saved)return undefined;
   const compactSkills=compact&&saved.skills?compileGameplayCompactSkillsV2(state.character.classId,state.character.level,saved.skills):undefined;
   return {activeFromMs:config.soloStatTreeAuthorityFromMs,projection:{...saved,...(compactSkills?{compactSkills}:{})}};
  }catch(error){
   const reason=error instanceof Error?error.message:'';
   if(/^choice_stats_(skill_selection(?:_|$)|budget_or_class$|node_identity$|disconnected_nodes$|invalid_stat$|skill_character_level_mismatch$)|^invalid_compact_(?:skill|support)_profile$/.test(reason))throw new WorldBossCommandRejectedV156('combat_build_invalid');
   throw error;
  }
 };
}
export const verifyWorldBossCombatCompanionV158:NonNullable<WorldBossNormalGameplayPortV138['verifyCombatCompanion']>=async(sql,scope,state)=>{
 if(state.character?.id!==scope.characterId)return fail('combat_companion_scope');
 const id=state.character.equippedCombatCompanionId;
 if(!id)return;
 const legacy=state.account.companionAssignments??[];
 if(!Array.isArray(legacy)||legacy.some(x=>!x||!Array.isArray(x.companionIds)||typeof x.status!=='string'))return fail('combat_companion_unverified');
 const scout=await sql.query<{busy:boolean}>("select exists(select 1 from public.scouting_assignments_v1 where account_id=$1::uuid and $2=any(companion_ids) and status not in ('claimed','cancelled')) as busy",[scope.accountId,id]);
 if(scout.rows.length!==1||typeof scout.rows[0].busy!=='boolean')return fail('combat_companion_unverified');
 if(scout.rows[0].busy||busyCompanionIds(legacy).has(id)||state.account.companionTrialProgress?.season.activeRun?.teamCompanionIds.includes(id)||state.account.companionTrialProjection?.activeRunId&&state.account.companionTrialProjection.teamCompanionIds?.includes(id))throw new WorldBossCommandRejectedV156('combat_companion_reserved');
};
