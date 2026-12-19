import type { CombatantDefinition, CombatGemEffect, CombatRole, CombatV2LoadoutMeta } from './types';
import { COMBAT_LIMITS } from '../expeditions/constants';
import type {OwnedCompanionSnapshot} from '../companions/domain';
import {applyCharacterCompanionAssist} from '../companions/character-assist';
import {withLaunchSkillShare} from './content/launch-combat';

export interface VerifiedCombatSnapshot {
  /** Compiled only from a revision-scoped server read; frozen with the receipt. */
  combatV2?:CombatV2LoadoutMeta;
  combatCompanion?:OwnedCompanionSnapshot;
  characterId: string;
  classId: string;
  displayName?: string;
  bodyPresentation?: 'male'|'female';
  role: Exclude<CombatRole,'enemy'>;
  level: number;
  maxHp: number;
  attackPower: number;
  healingPower: number;
  defense: number;
  accuracy: number;
  evasion: number;
  critChance: number;
  /** Optional for older published Echoes; canonical Savage and set Crit Damage use this. */
  critMultiplier?:number;
  haste: number;
  /** Optional server-frozen persistent mitigation; older snapshots omit it. */
  permanentDamageReduction?:number;
  /** Equipment Ability Damage (fraction). Omitted when 0 so older loadout hashes stay stable. */
  abilityDamagePct?: number;
  /** Produced by the authoritative equipment service after socket validation. */
  effectGems?:readonly CombatGemEffect[];
}

/** Converts a server-built/snapshotted character into engine state.
 * Never call with arbitrary client JSON. The snapshot must have been verified
 * against inventory/equipment/content tables during run creation.
 */
export function combatantFromVerifiedSnapshot(s: VerifiedCombatSnapshot, abilities: CombatantDefinition['abilities']): CombatantDefinition {
  if(!Number.isInteger(s.level)||s.level<1||s.level>100) throw new Error('invalid_snapshot_level');
  if([s.maxHp,s.attackPower,s.healingPower,s.defense,s.accuracy,s.evasion,s.critChance,s.haste,s.critMultiplier??COMBAT_LIMITS.defaultCritMultiplier].some(value=>!Number.isFinite(value))||s.maxHp<=0||[s.attackPower,s.healingPower,s.defense,s.accuracy,s.evasion].some(value=>value<0)) throw new Error('invalid_snapshot_stats');
  if(s.permanentDamageReduction!==undefined&&(!Number.isFinite(s.permanentDamageReduction)||s.permanentDamageReduction<0||s.permanentDamageReduction>.25))throw new Error('invalid_snapshot_permanent_mitigation');
  const gearAbilityDamage=Math.max(0,Math.min(.5,Number.isFinite(s.abilityDamagePct)?s.abilityDamagePct!:0));
  return applyCharacterCompanionAssist(withLaunchSkillShare({
    id:s.characterId,classId:s.classId,name:s.displayName||s.classId,team:'players',role:s.role,level:s.level,
    stats:{maxHp:s.maxHp,attackPower:s.attackPower,healingPower:s.healingPower,defense:s.defense,accuracy:s.accuracy,evasion:s.evasion,critChance:Math.max(0,Math.min(COMBAT_LIMITS.critChanceCap,s.critChance)),critMultiplier:Math.max(1,Math.min(3,s.critMultiplier??COMBAT_LIMITS.defaultCritMultiplier)),haste:Math.max(-.25,Math.min(.75,s.haste))},
    basicAttackMs:2400,basicAttackCoeff:.70,abilities,tags:[...(s.bodyPresentation?[`body:${s.bodyPresentation}`]:[]),...(s.combatV2?['combat-v2']:[])],effectGems:s.effectGems,
    ...(s.combatV2?{combatV2:structuredClone(s.combatV2)}:{}),
    ...(gearAbilityDamage>0?{gearAbilityDamage}:{}),
    ...(s.permanentDamageReduction?{permanentDamageReduction:s.permanentDamageReduction}:{}),
  }),s.combatCompanion);
}
