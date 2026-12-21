/**
 * Combined Combat 2.0 private entrypoint: equipment is validated in each
 * server-compiled character build; enemies use authored opt-in behaviors.
 *
 * This file has NO live game route importer. Missing equipment affix math and
 * boss final balance deliberately remain outside the production game.
 */
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from '../engine';
import {createHash} from 'node:crypto';
import type {CombatInput,CombatResult} from '../types';
import {simulateCombatWithSkillsV2,compileServerSkillBuildV2,type VerifiedSkillBuildV2} from './skill-effects';
import {compileEnemiesForCombatV2} from './enemy-bridge';
import {prepareChoiceEncounterV2,type ChoicePlayerSource,type ChoiceEnemySource} from './choice-progression-engine-authority';
import {compileConstellationEffectFamiliesV2} from './stat-tree-constellation-authority';
import {KEYSTONE_EFFECT_GRADE_V2} from './stat-tree-constellation.generated';
import {issueStatTreeEffectGemAuthorityV2,STAT_TREE_EFFECT_GEM_POLICY_V2,
  type PrivateDamageGemAuthorityV2} from './effect-gem-private-damage-authority';

/** One saved build, whole: the Stat Tree's stat channels, the Gems 2.0 effect
 * families its keystones grant, and the verification the caller owns. A mode
 * supplies this instead of assembling the authorities itself, so every mode
 * executes a build the same way and balance moves in one place. */
export interface UnifiedV2TreeSources{
  readonly players:readonly ChoicePlayerSource[];
  readonly enemies:readonly ChoiceEnemySource[];
  readonly verify:Parameters<typeof prepareChoiceEncounterV2>[3];
}
export interface UnifiedV2CombatResult{
  readonly combat:CombatResult;
  readonly enemyMechanicLabels:readonly string[];
  /** Keystone families actually granted, per actor; empty when none applied. */
  readonly keystoneFamilies?:Readonly<Record<string,readonly string[]>>;
}

/** Keystone families compile from the same selection the stat channels did, so
 * a build can never bind stats from one tree and effects from another. The
 * grant is skipped, not faked, when its own gate is unset. */
function keystoneGrant(input:CombatInput,sources:readonly ChoicePlayerSource[],
  verify:UnifiedV2TreeSources['verify']):{authority?:PrivateDamageGemAuthorityV2;families:Record<string,readonly string[]>}{
  const families:Record<string,readonly string[]>={};
  for(const source of sources){
    const granted=compileConstellationEffectFamiliesV2(source.classId,source.treeLevel??source.level,source.selectedNodeIds);
    if(granted.length)families[source.actorId]=granted;
  }
  const actorIds=Object.keys(families);
  if(!actorIds.length||process.env.STAT_TREE_EFFECT_GEM_AUTHORITY!=='true')return {families};
  // One wearer per encounter for now: the grant runtime owns shared barrier and
  // renewal ledgers, and combining tree-granted wearers is deliberately refused.
  if(actorIds.length>1)throw Error('combat_v2_multi_actor_keystone_grant_unsupported');
  const actorId=actorIds[0],source=sources.find(s=>s.actorId===actorId)!;
  const authority=issueStatTreeEffectGemAuthorityV2(input,{
    policy:STAT_TREE_EFFECT_GEM_POLICY_V2,actorId,
    buildDigest:keystoneBuildDigest(source),families:families[actorId],
    grade:KEYSTONE_EFFECT_GRADE_V2,releaseEnabled:false,
  },(projection,inputDigest)=>verify(input,sources,[],inputDigest,[],projection.buildDigest));
  return {authority,families};
}
function keystoneBuildDigest(source:ChoicePlayerSource):string{
  return createHash('sha256').update(JSON.stringify([source.accountId,source.characterId,source.classId,
    source.revision,source.policyVersion,[...source.selectedNodeIds].sort()])).digest('hex');
}

export function simulateUnifiedCombatV2(
  input:CombatInput,
  verifiedBuilds:readonly VerifiedSkillBuildV2[],
  serverEnabled=false,
  tree?:UnifiedV2TreeSources,
):UnifiedV2CombatResult{
  if(!serverEnabled)return {combat:simulateCombat(input),enemyMechanicLabels:[]};
  const enhanced=compileEnemiesForCombatV2(input.enemies,true);
  const withEnemies={...input,enemies:[...enhanced.enemies]};
  if(!tree)return {combat:simulateCombatWithSkillsV2(withEnemies,verifiedBuilds,true),
    enemyMechanicLabels:enhanced.mechanicLabels};
  // Skills compile into the actor definitions, so the tree must be prepared
  // against the compiled encounter: its token binds the exact input it ran on.
  const byId=new Map(verifiedBuilds.map(b=>[b.actor.id,b]));
  const players=withEnemies.players.map(actor=>{
    const build=byId.get(actor.id);
    if(!build)return actor;
    if(build.actor!==actor)throw Error('combat_v2_actor_snapshot_mismatch');
    return compileServerSkillBuildV2(true,build);
  });
  const prepared=prepareChoiceEncounterV2({...withEnemies,players},tree.players,tree.enemies,tree.verify);
  const grant=keystoneGrant(prepared.input,tree.players,tree.verify);
  return {
    combat:simulateCombatWithServerAuthoritiesV2(prepared.input,{
      choice:prepared.authority,aiPolicy:'tactical',
      ...(grant.authority?{privateDamageGem:grant.authority}:{}),
    }),
    enemyMechanicLabels:enhanced.mechanicLabels,
    keystoneFamilies:Object.freeze(grant.families),
  };
}
