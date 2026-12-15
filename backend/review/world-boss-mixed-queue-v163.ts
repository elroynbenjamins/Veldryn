/** Unmounted mixed queue authority. Only the canonical reducer starts work. */
import type {ActiveActivity,GameState} from '../../apps/mobile/src/core/types';
import {GATHERING} from '../../apps/mobile/src/content/skills';
import {HERB_NODES} from '../../apps/mobile/src/content/herbalism';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {freezeSoloHuntTreeV2,type SoloHuntTreeContextV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {projectCompactRuntimeSupportV2} from '../../apps/mobile/src/core/compact-skill-runtime-v2';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import type {WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {WorldBossNormalGameplayPortV138} from './world-boss-normal-gameplay-v138';
import {WorldBossCommandRejectedV156} from '../online/world-boss-command-rejection-v156';
import {busyCompanionIds} from '../src/server/companions/assignments';
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const skills=['mining','woodcutting','fishing'];
export function isMixedQueueEntryV163(e:{kind?:unknown;targetId?:unknown}|null|undefined):boolean{
 if(!e||typeof e.targetId!=='string'||!e.targetId)return false;
 if(e.kind==='gathering')return GATHERING.some(n=>n.id===e.targetId&&skills.includes(n.skillId))||HERB_NODES.some(n=>n.id===e.targetId);
 if(e.kind==='combat')return MONSTERS.some(n=>n.id===e.targetId&&!n.boss);
 // Finite recipe/practice terms and unlocks are validated by the canonical
 // enqueue/readiness/launch reducers; this is only the mode allowlist.
 return e.kind==='faith'||e.kind==='alchemy'||e.kind==='processing';
}
export function isMixedQueueActivityV163(a:ActiveActivity|null|undefined):boolean{
 if(!a||a.guardCheckpointReviewV2||!Number.isSafeInteger(a.startedAtMs)||!Number.isSafeInteger(a.lastClaimAtMs)||a.startedAtMs<0||a.lastClaimAtMs<a.startedAtMs)return false;
 if(skills.includes(a.kind))return GATHERING.some(n=>n.id===a.targetId&&n.skillId===a.kind);
 if(a.kind==='herbalism')return HERB_NODES.some(n=>n.id===a.targetId);
 return isMixedQueueEntryV163({kind:a.kind,targetId:a.targetId});
}
export type MixedQueuePolicyV163={combatAuthorityFromMs:number;allowNewCombat:boolean;soloTree?:SoloHuntTreeContextV2;reservedCompanions:ReadonlySet<string>;preparedLevel:number};
export async function prepareMixedQueuePolicyV163(sql:WorldBossSqlV110,input:{accountId:string;characterId:string;state:GameState;revision:number;nowMs:number;combatAuthorityFromMs:number;prepareCombat:WorldBossNormalGameplayPortV138['prepareCombatStart']}):Promise<MixedQueuePolicyV163>{
 const {state,accountId,characterId,revision,nowMs,combatAuthorityFromMs,prepareCombat}=input;
 if(state.character?.id!==characterId||state.account.longTermAccountScopeId!==accountId)return fail('mixed_queue_scope_unverified');
 const legacy=state.account.companionAssignments??[];
 if(!Array.isArray(legacy)||legacy.some(a=>!a||!Array.isArray(a.companionIds)||typeof a.status!=='string'))return fail('mixed_queue_companion_unverified');
 const reservedCompanions=busyCompanionIds(legacy);
 for(const id of state.account.companionTrialProgress?.season.activeRun?.teamCompanionIds??[])reservedCompanions.add(id);
 if(state.account.companionTrialProjection?.activeRunId)for(const id of state.account.companionTrialProjection.teamCompanionIds??[])reservedCompanions.add(id);
 const r=await sql.query<{id:string}>("select distinct unnest(companion_ids) as id from public.scouting_assignments_v1 where account_id=$1::uuid and status not in ('claimed','cancelled')",[accountId]);
 if(r.rows.some(row=>typeof row.id!=='string'||!row.id))return fail('mixed_queue_companion_unverified');
 for(const row of r.rows)reservedCompanions.add(row.id);
 let soloTree:SoloHuntTreeContextV2|undefined,allowNewCombat=false;
 if(state.character.activityQueue?.some(e=>e.kind==='combat')&&prepareCombat&&nowMs>=combatAuthorityFromMs){
  try{soloTree=await prepareCombat(sql,{accountId,characterId},state,revision,nowMs);allowNewCombat=true;}
  catch(e){if(!(e instanceof WorldBossCommandRejectedV156))throw e;/* pause only new launches */}
 }
 return {combatAuthorityFromMs,allowNewCombat,soloTree,reservedCompanions,preparedLevel:state.character.level};
}
export function verifyMixedQueueCombatV163(started:GameState,atMs:number,policy:MixedQueuePolicyV163){
 const c=started.character,a=started.activity;
 if(!c||!a||a.kind!=='combat'||a.guardCheckpointReviewV2||!policy.allowNewCombat||atMs<policy.combatAuthorityFromMs)throw Error('Queued combat build is not ready.');
 if(c.equippedCombatCompanionId&&policy.reservedCompanions.has(c.equippedCombatCompanionId))throw Error('The selected combat companion is assigned to another activity.');
 // A compact build is compiled for the pre-settlement character level.
 // Do not launch it after an offline level-up without a fresh authority read.
 if(policy.soloTree&&'projection' in policy.soloTree&&policy.soloTree.projection.compactSkills&&c.level!==policy.preparedLevel)throw Error('Refresh your combat build after leveling before continuing.');
 const expected=freezeSoloHuntTreeV2(started,atMs,policy.soloTree);
 if(expected?.compactSkills){
  const projected=projectCompactRuntimeSupportV2(expected.compactSkills,'hunt');
  expected.compactSkills=projected.profile;
  if(projected.omitted.length)expected.omittedEffects=projected.omitted;
 }
 if(enemyV2SnapshotDigest(expected??null)!==enemyV2SnapshotDigest(a.soloHuntTreeV2??null))return fail('mixed_queue_tree_unverified');
}
