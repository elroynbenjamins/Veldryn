/** Private simulation convenience wrapper. The authored compiler lives in
 * skill-build-compiler so gameplay can compile a saved selection without
 * pulling the experimental encounter engine into its bundle. */
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from '../engine-v2-review';
import type {CombatInput,CombatResult} from '../types';
import {compileServerSkillBuildV2,type VerifiedSkillBuildV2} from './skill-build-compiler';
export {compileServerSkillBuildV2,type VerifiedSkillBuildV2} from './skill-build-compiler';

/**
 * Opt-in authoritative encounter path: resolve valid builds using server-owned
 * character and inventory state, then run the EXISTING deterministic engine.
 * No live route references this wrapper until a coordinated 2.0 release.
 */
export function simulateCombatWithSkillsV2(
 input:CombatInput,builds:readonly VerifiedSkillBuildV2[],serverEnabled=false,
):CombatResult {
  if(!serverEnabled)return simulateCombat(input);
  // Once a build carries gear, the full Equipment+Skills pipeline is
  // mandatory. This skills-only test helper must never silently ignore
  // class-owned equipment or grant combat with missing item coefficients.
  if(builds.some(b=>Object.keys(b.selected.equipment).length>0))
    throw Error('combat_v2_equipment_pipeline_required');
  const byId=new Map(builds.map(b=>[b.actor.id,b]));
  if(byId.size!==builds.length)throw Error('combat_v2_duplicate_build_actor');
  const found=new Set<string>();
  const players=input.players.map(actor=>{
    const build=byId.get(actor.id);
    if(!build)return actor;
    found.add(actor.id);
    if(build.actor!==actor)throw Error('combat_v2_actor_snapshot_mismatch');
    return compileServerSkillBuildV2(true,build);
  });
  if(found.size!==builds.length)throw Error('combat_v2_build_actor_not_in_encounter');
  return simulateCombatWithServerAuthoritiesV2({...input,players},{aiPolicy:'tactical'});
}
