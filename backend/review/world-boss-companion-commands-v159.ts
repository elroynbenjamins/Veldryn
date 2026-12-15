/** Explicit companion-only commands; never reopen retired dispatch or Trials. */
import type {WorldBossNormalGameplayPortV138} from './world-boss-normal-gameplay-v138';
import {WorldBossCommandRejectedV156} from '../online/world-boss-command-rejection-v156';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
const commands=['companion_starter','companion_recruit','companion_equip','companion_unequip','companion_level','companion_ascend','companion_master','companion_housing_upgrade','companion_upgrade','companion_training','companion_essence','companion_technique','companion_bond_reward','companion_codex','companion_showcase','companion_assignment_claim'] as const;
export function isWorldBossCompanionCommandV159(type:string){return (commands as readonly string[]).includes(type);}
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const reserved=():never=>{throw new WorldBossCommandRejectedV156('combat_companion_reserved');};
const needsSettlement=():never=>{throw new WorldBossCommandRejectedV156('companion_activity_requires_settlement');};
const digest=(v:unknown)=>enemyV2SnapshotDigest(v??null);
export function createWorldBossCompanionCommandV159(enabled:boolean):NonNullable<WorldBossNormalGameplayPortV138['prepareCompanionCommand']>{
 return async(sql,scope,state,command)=>{
  if(!enabled||!isWorldBossCompanionCommandV159(command.type))throw new WorldBossCommandRejectedV156('unsupported_command');
  if(state.character?.id!==scope.characterId||state.account.longTermAccountScopeId!==scope.accountId)return fail('companion_scope');
  const r=await sql.query<{id:string}>("select distinct unnest(companion_ids) as id from public.scouting_assignments_v1 where account_id=$1::uuid and status not in ('claimed','cancelled')",[scope.accountId]);
  if(r.rows.some(row=>typeof row.id!=='string'||!row.id))return fail('companion_custody_unverified');
  const busy=new Set(r.rows.map(row=>row.id));
  const parked=state.otherCharacters??[];
  if(!Array.isArray(parked)||parked.some(p=>!p?.character))return fail('companion_custody_unverified');
  const parkedFighters=new Set(parked.filter(p=>p.activity?.kind==='combat').map(p=>p.character.equippedCombatCompanionId).filter((id):id is string=>typeof id==='string'));
  const id=typeof command.args?.id==='string'?command.args.id:undefined;
  const affectsProgress=['companion_level','companion_ascend','companion_master','companion_technique'];
  const training=command.type==='companion_training'||command.type==='companion_upgrade'&&id==='trainingGround';
  const assignment=command.type==='companion_assignment_claim'?(state.account.companionAssignments??[]).find(a=>a.assignmentId===id):undefined;
  const targetIds=assignment?.companionIds??(id&&[...affectsProgress,'companion_equip','companion_starter','companion_recruit','companion_housing_upgrade'].includes(command.type)?[id]:[]);
  if(targetIds.some(id=>busy.has(id))||training&&busy.size)reserved();
  // Training does not settle foreground combat in the ordinary reducer; do not
  // retroactively change its rate. Parked combat cannot settle in this slice.
  if(training&&(state.activity?.kind==='combat'||parkedFighters.size))needsSettlement();
  if((assignment||affectsProgress.includes(command.type))&&targetIds.some(id=>parkedFighters.has(id)))needsSettlement();
  const frozenProgress=new Map([...busy,...parkedFighters].map(id=>[id,digest(state.account.combatCompanionProgress?.[id])]));
  const beforeEquip=state.character.equippedCombatCompanionId;
  return next=>{
   if(next.character?.id!==scope.characterId||next.account.longTermAccountScopeId!==scope.accountId)return fail('companion_scope');
   const afterEquip=next.character.equippedCombatCompanionId;
   if(afterEquip&&afterEquip!==beforeEquip&&busy.has(afterEquip))reserved();
   for(const [id,before] of frozenProgress)if(digest(next.account.combatCompanionProgress?.[id])!==before)return fail('companion_custody_changed');
  };
 };
}
