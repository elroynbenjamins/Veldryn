import { createHash } from 'node:crypto';
import type {PartyEventMitigationStatsV1} from '../party/party-event-mitigation-v1';
import type { AbilityDefinition } from '../combat/types';
import type { VerifiedCombatSnapshot } from '../combat/snapshot-adapter';
import type { CapabilityTag, RoleReadinessResult } from './role-readiness';
import { deriveRole, evaluateRoleReadiness } from './role-readiness';
import { normalizeCombatInput, ROOTBOUND_ROLE_REFERENCES, type NormalizedCombatInput } from './normalization';
import { validateCoopRoster, validateUniqueDamageClasses } from './invariants';
import { dungeonPowerIndex } from './dungeon-power';

export interface AuthoritativeLoadoutRecord {
  accountId: string;
  characterId: string;
  classId: string;
  loadoutId: string;
  revision: number;
  characterLevel: number;
  /** Internal pre-rebase power calibration; unlocks always use the visible characterLevel. */
  combatScalingLevel?: number;
  /** Trusted server-derived character-sheet Combat Power. */
  combatPower?:number;
  /** Present only under a temporary rating adjustment: the rating used for combat
   * strength, while combatPower stays the one used for display and entry gates. */
  unadjustedCombatPower?:number;
  dungeonUnlocked: boolean;
  legalEquipment: boolean;
  stats: Omit<VerifiedCombatSnapshot, 'role'>;
  abilities: AbilityDefinition[];
  capabilities: CapabilityTag[];
  /** Gems 2.0 effect families this saved Stat Tree's keystones grant, compiled
   * by the server from the same selection its stat channels came from. Absent
   * unless the keystone lane is live and the build actually reaches one, so
   * every snapshot hash published before it stays exactly as it was. */
  statTreeEffectFamilies?: readonly string[];
  /** Optional internal Party B-only sidecar; never used by normal co-op. */
  partyEventMitigation?:PartyEventMitigationStatsV1;
}

export interface LoadoutRepository {
  getOwnedLoadout(accountId: string, characterId: string, loadoutId: string): AuthoritativeLoadoutRecord | undefined;
}

export interface FrozenLoadoutSnapshot {
  accountId: string;
  characterId: string;
  classId: string;
  loadoutId: string;
  revision: number;
  normalized: NormalizedCombatInput;
  readiness: RoleReadinessResult;
  /** Canonical score used for co-op matching; calculated from server data only. */
  dungeonPower?: number;
  combatPower?:number;
  /** Present only under a temporary rating adjustment: the rating used for combat
   * strength, while combatPower stays the one used for display and entry gates. */
  unadjustedCombatPower?:number;
  characterLevel?:number;
  /** Carried from the record and covered by snapshotHash, so a member's
   * keystones are attested by the same hash that attests its stats. */
  statTreeEffectFamilies?: readonly string[];
  snapshotHash: string;
}

/** One member's frozen keystone grant, derived from the attested snapshot a
 * run freezes — never from a live re-read, so a build edited mid-run cannot
 * change what that run executes. Members whose build grants no keystones are
 * simply absent, so a party of legacy builds produces an empty list and every
 * lane resolves on exactly the path it resolves on today.
 *
 * The digest covers snapshotHash, which already attests the families next to
 * the member's stats, so one value proves the whole frozen build. The actor id
 * is the character id, which is the combatant id every adapter here produces. */
export type KeystoneGrantSourceSnapshot=Pick<FrozenLoadoutSnapshot,
  'accountId'|'characterId'|'revision'|'snapshotHash'|'statTreeEffectFamilies'>;
export function keystoneGrantsFromSnapshots(snapshots:readonly KeystoneGrantSourceSnapshot[]){
  return snapshots.flatMap(snapshot=>{
    const families=snapshot.statTreeEffectFamilies;
    if(!families?.length)return [];
    const sorted=[...families].sort();
    return [{actorId:snapshot.characterId,families:sorted,
      buildDigest:createHash('sha256').update(canonical([snapshot.accountId,snapshot.characterId,
        snapshot.revision,snapshot.snapshotHash,sorted])).digest().toString('hex')}];
  });
}

export interface CoopLoadoutSelection {
  accountId:string;
  characterId:string;
  loadoutId:string;
  expectedRevision:number;
  queuedSnapshotHash?:string;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value as Record<string, unknown>).sort(([a],[b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  return JSON.stringify(value);
}

export function resolveAndFreezeLoadout(input: {
  accountId: string; characterId: string; loadoutId: string; expectedRevision: number;
  minLevel: number; minCombatPower?:number; syncLevel: number; repository: LoadoutRepository;
  /** Only new regular Q-Mode runs opt into the visible host-level policy. */
  hostLevelSync?: boolean;
}): FrozenLoadoutSnapshot {
  const record = input.repository.getOwnedLoadout(input.accountId, input.characterId, input.loadoutId);
  if (!record || record.accountId !== input.accountId || record.characterId !== input.characterId) throw new Error('loadout_not_owned');
  if (record.revision !== input.expectedRevision) throw new Error('invalid_loadout_revision');
  if (record.characterLevel < input.minLevel) throw new Error('character_below_min_level');
  if(input.minCombatPower!==undefined&&(!Number.isFinite(record.combatPower)||record.combatPower!<input.minCombatPower))throw new Error('dungeon_power_requirement');
  if (!record.dungeonUnlocked) throw new Error('dungeon_locked');
  if (!record.legalEquipment) throw new Error('illegal_equipment');
  const role = deriveRole(record.classId);
  const source: VerifiedCombatSnapshot = { ...record.stats, role, classId: record.classId, characterId: record.characterId, level: record.combatScalingLevel ?? record.characterLevel };
  const normalized = normalizeCombatInput(source, record.abilities, input.syncLevel, ROOTBOUND_ROLE_REFERENCES[role], undefined, input.hostLevelSync ? record.characterLevel : undefined);
  const reference = ROOTBOUND_ROLE_REFERENCES[role];
  // Compare against the same effective-level reference used by normalization.
  // Otherwise an undergeared level-45 character passes against level-25 budgets.
  const referenceScale = normalized.effectiveLevel / reference.level;
  const primary = (role === 'tank' ? normalized.snapshot.defense / reference.defense
    : role === 'support' ? Math.max(normalized.snapshot.healingPower / reference.healingPower, normalized.snapshot.defense / reference.defense)
    : normalized.snapshot.attackPower / reference.attackPower) / referenceScale;
  const readiness = evaluateRoleReadiness(record.classId, primary, record.capabilities);
  if (!readiness.ready) throw new Error(`role_not_ready:${readiness.failures.join(',')}`);
  const frozen = { accountId: record.accountId, characterId: record.characterId, classId: record.classId, loadoutId: record.loadoutId, revision: record.revision, normalized, readiness,
    dungeonPower: dungeonPowerIndex({ normalized, companion: record.stats.combatCompanion }),
    ...(Number.isFinite(record.combatPower)?{combatPower:record.combatPower}:{}),...(Number.isFinite(record.unadjustedCombatPower)?{unadjustedCombatPower:record.unadjustedCombatPower}:{}),characterLevel:record.characterLevel,
    // Omitted when the build grants none, so no existing snapshot hash moves.
    ...(record.statTreeEffectFamilies?.length?{statTreeEffectFamilies:[...record.statTreeEffectFamilies].sort()}:{}) };
  return { ...frozen, snapshotHash: createHash('sha256').update(canonical(frozen)).digest().toString('hex') };
}

/** Final commitment boundary. Every selection is reread from the authoritative
 * repository; client-provided roles and stats are deliberately not accepted. */
export function freezeCoopRosterAtCommit(input:{
  selections:readonly CoopLoadoutSelection[];
  minLevel:number;
  minCombatPower?:number;
  syncLevel:number;
  repository:LoadoutRepository;
}):FrozenLoadoutSnapshot[]{
  if(input.selections.length!==4)throw new Error('coop_requires_four_members');
  if(new Set(input.selections.map(row=>row.accountId)).size!==4)throw new Error('duplicate_coop_account');
  if(new Set(input.selections.map(row=>row.characterId)).size!==4)throw new Error('duplicate_coop_character');
  const frozen=input.selections.map(selection=>{
    const snapshot=resolveAndFreezeLoadout({...selection,minLevel:input.minLevel,minCombatPower:input.minCombatPower,syncLevel:input.syncLevel,repository:input.repository});
    if(selection.queuedSnapshotHash&&selection.queuedSnapshotHash!==snapshot.snapshotHash)throw new Error('loadout_changed_since_queue');
    return snapshot;
  });
  validateCoopRoster(frozen.map(snapshot=>({accountId:snapshot.accountId,characterId:snapshot.characterId,role:snapshot.readiness.role})));
  validateUniqueDamageClasses(frozen.map(snapshot=>({role:snapshot.readiness.role,classId:snapshot.classId})));
  return structuredClone(frozen);
}
