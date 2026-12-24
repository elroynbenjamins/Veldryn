"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.keystoneGrantsFromSnapshots = keystoneGrantsFromSnapshots;
exports.resolveAndFreezeLoadout = resolveAndFreezeLoadout;
exports.freezeCoopRosterAtCommit = freezeCoopRosterAtCommit;
const node_crypto_1 = require("node:crypto");
const role_readiness_1 = require("./role-readiness");
const normalization_1 = require("./normalization");
const invariants_1 = require("./invariants");
const dungeon_power_1 = require("./dungeon-power");
function keystoneGrantsFromSnapshots(snapshots) {
    return snapshots.flatMap(snapshot => {
        const families = snapshot.statTreeEffectFamilies;
        if (!families?.length)
            return [];
        const sorted = [...families].sort();
        return [{ actorId: snapshot.characterId, families: sorted,
                buildDigest: (0, node_crypto_1.createHash)('sha256').update(canonical([snapshot.accountId, snapshot.characterId,
                    snapshot.revision, snapshot.snapshotHash, sorted])).digest().toString('hex') }];
    });
}
function canonical(value) {
    if (Array.isArray(value))
        return `[${value.map(canonical).join(',')}]`;
    if (value && typeof value === 'object')
        return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
    return JSON.stringify(value);
}
function resolveAndFreezeLoadout(input) {
    const record = input.repository.getOwnedLoadout(input.accountId, input.characterId, input.loadoutId);
    if (!record || record.accountId !== input.accountId || record.characterId !== input.characterId)
        throw new Error('loadout_not_owned');
    if (record.revision !== input.expectedRevision)
        throw new Error('invalid_loadout_revision');
    if (record.characterLevel < input.minLevel)
        throw new Error('character_below_min_level');
    if (input.minCombatPower !== undefined && (!Number.isFinite(record.combatPower) || record.combatPower < input.minCombatPower))
        throw new Error('dungeon_power_requirement');
    if (!record.dungeonUnlocked)
        throw new Error('dungeon_locked');
    if (!record.legalEquipment)
        throw new Error('illegal_equipment');
    const role = (0, role_readiness_1.deriveRole)(record.classId);
    const source = { ...record.stats, role, classId: record.classId, characterId: record.characterId, level: record.combatScalingLevel ?? record.characterLevel };
    const normalized = (0, normalization_1.normalizeCombatInput)(source, record.abilities, input.syncLevel, normalization_1.ROOTBOUND_ROLE_REFERENCES[role], undefined, input.hostLevelSync ? record.characterLevel : undefined);
    const reference = normalization_1.ROOTBOUND_ROLE_REFERENCES[role];
    // Compare against the same effective-level reference used by normalization.
    // Otherwise an undergeared level-45 character passes against level-25 budgets.
    const referenceScale = normalized.effectiveLevel / reference.level;
    const primary = (role === 'tank' ? normalized.snapshot.defense / reference.defense
        : role === 'support' ? Math.max(normalized.snapshot.healingPower / reference.healingPower, normalized.snapshot.defense / reference.defense)
            : normalized.snapshot.attackPower / reference.attackPower) / referenceScale;
    const readiness = (0, role_readiness_1.evaluateRoleReadiness)(record.classId, primary, record.capabilities);
    if (!readiness.ready)
        throw new Error(`role_not_ready:${readiness.failures.join(',')}`);
    const frozen = { accountId: record.accountId, characterId: record.characterId, classId: record.classId, loadoutId: record.loadoutId, revision: record.revision, normalized, readiness,
        dungeonPower: (0, dungeon_power_1.dungeonPowerIndex)({ normalized, companion: record.stats.combatCompanion }),
        ...(Number.isFinite(record.combatPower) ? { combatPower: record.combatPower } : {}), ...(Number.isFinite(record.unadjustedCombatPower) ? { unadjustedCombatPower: record.unadjustedCombatPower } : {}), characterLevel: record.characterLevel,
        // Omitted when the build grants none, so no existing snapshot hash moves.
        ...(record.statTreeEffectFamilies?.length ? { statTreeEffectFamilies: [...record.statTreeEffectFamilies].sort() } : {}) };
    return { ...frozen, snapshotHash: (0, node_crypto_1.createHash)('sha256').update(canonical(frozen)).digest().toString('hex') };
}
/** Final commitment boundary. Every selection is reread from the authoritative
 * repository; client-provided roles and stats are deliberately not accepted. */
function freezeCoopRosterAtCommit(input) {
    if (input.selections.length !== 4)
        throw new Error('coop_requires_four_members');
    if (new Set(input.selections.map(row => row.accountId)).size !== 4)
        throw new Error('duplicate_coop_account');
    if (new Set(input.selections.map(row => row.characterId)).size !== 4)
        throw new Error('duplicate_coop_character');
    const frozen = input.selections.map(selection => {
        const snapshot = resolveAndFreezeLoadout({ ...selection, minLevel: input.minLevel, minCombatPower: input.minCombatPower, syncLevel: input.syncLevel, repository: input.repository });
        if (selection.queuedSnapshotHash && selection.queuedSnapshotHash !== snapshot.snapshotHash)
            throw new Error('loadout_changed_since_queue');
        return snapshot;
    });
    (0, invariants_1.validateCoopRoster)(frozen.map(snapshot => ({ accountId: snapshot.accountId, characterId: snapshot.characterId, role: snapshot.readiness.role })));
    (0, invariants_1.validateUniqueDamageClasses)(frozen.map(snapshot => ({ role: snapshot.readiness.role, classId: snapshot.classId })));
    return structuredClone(frozen);
}
