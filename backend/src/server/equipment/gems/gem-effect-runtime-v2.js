"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.summarizeMixedEffectSocketsV2 = summarizeMixedEffectSocketsV2;
exports.validateMixedEffectWornSetV2 = validateMixedEffectWornSetV2;
exports.projectMixedEffectInstallV2 = projectMixedEffectInstallV2;
exports.projectNativeEffectInstallV2 = projectNativeEffectInstallV2;
const gem_catalog_v2_1 = require("./gem-catalog-v2");
const gem_catalog_v1_1 = require("./gem-catalog-v1");
function parse(source) {
    const m = /^gem:(effect2?_[a-z_]+):g([1-5])$/.exec(source.gemId);
    if (!m)
        throw Error('invalid_effect_socket_identity');
    const grade = Number(m[2]), roll = source.rollPercent ?? 100;
    if (!Number.isInteger(roll) || roll < 80 || roll > 120 || (roll - 80) % 5 !== 0)
        throw Error('invalid_effect_socket_roll');
    const native = (0, gem_catalog_v2_1.findEffectGemV2)(m[1]), legacy = (0, gem_catalog_v1_1.findEffectGem)(m[1]);
    if (!native && !legacy)
        throw Error('unknown_effect_socket_family');
    const successor = native?.familyId ?? gem_catalog_v2_1.V1_TO_V2_GEM_CONVERSION[m[1]];
    if (!successor || !(0, gem_catalog_v2_1.findEffectGemV2)(successor))
        throw Error('unknown_effect_successor');
    return { familyId: m[1], successor, native: !!native, grade, roll, value: (native ?? legacy).values[grade] * roll / 100 };
}
const round = (n) => Math.round(n * 1e9) / 1e9;
function summarizeMixedEffectSocketsV2(sockets) {
    const seen = new Set(), groups = new Map();
    const successorCopies = {};
    for (const socket of sockets) {
        if (typeof socket.instanceId !== 'string' || !socket.instanceId || seen.has(socket.instanceId))
            throw Error('duplicate_or_invalid_effect_socket');
        seen.add(socket.instanceId);
        const effect = parse(socket);
        successorCopies[effect.successor] = (successorCopies[effect.successor] ?? 0) + 1;
        const group = groups.get(effect.familyId) ?? { familyId: effect.familyId, native: effect.native, successor: effect.successor, copies: 0, totalValue: 0, grades: [] };
        group.copies++;
        group.totalValue += effect.value;
        group.grades.push(effect.grade);
        if (group.copies > 3)
            throw Error('effect_gem_resonance_cap');
        groups.set(effect.familyId, group);
    }
    return { groups: [...groups.values()].map(g => ({ ...g, totalValue: round(g.totalValue), resonance: g.copies })), successorCopies };
}
/** Candidate gate for the FINAL worn set, after an equip, replacement,
 * gear swap or loadout change. Each old family keeps its own historical
 * resonance cap. A successor containing any native socket must fit within
 * three physical copies, even if the last addition is a legacy gem.
 * Legacy-only successor groups can retain more than three across different
 * predecessor families. Do not silently normalize or burn grandfathered
 * sockets. The caller must independently verify custody of every copy.
 */
function validateMixedEffectWornSetV2(sockets) {
    const result = summarizeMixedEffectSocketsV2(sockets);
    for (const group of result.groups) {
        if (group.native && (result.successorCopies[group.successor] ?? 0) > 3)
            throw Error('mixed_effect_successor_cap');
    }
    return result;
}
/** Validate either generation of replacement using the final worn set.
 * Native same-ID rerolls retain the existing higher roll. The legacy
 * command paths still own their historical reroll/custody rules.
 * This is a pure candidate, not an equip or loadout authorization token.
 */
function projectMixedEffectInstallV2(sockets, incoming) {
    const current = summarizeMixedEffectSocketsV2(sockets);
    parse(incoming);
    const old = sockets.find(s => s.instanceId === incoming.instanceId);
    if (old?.gemId === incoming.gemId && (old.rollPercent ?? 100) >= 120)
        throw Error('native_effect_already_perfected');
    const remaining = sockets.filter(s => s.instanceId !== incoming.instanceId);
    const adjusted = old?.gemId === incoming.gemId ? { ...incoming, rollPercent: Math.max(old.rollPercent ?? 100, incoming.rollPercent ?? 100) } : incoming;
    const projected = validateMixedEffectWornSetV2([...remaining, adjusted]);
    return { before: current, after: projected, installed: adjusted, releaseEnabled: false };
}
/** Validates only the proposed native install against a server-owned worn
 * snapshot. Replacing the same physical socket excludes its old contribution.
 * Do not pass client-owned inventory or assume this is a complete equip gate.
 */
function projectNativeEffectInstallV2(sockets, incoming) {
    if (!parse(incoming).native)
        throw Error('native_effect_required');
    return projectMixedEffectInstallV2(sockets, incoming);
}
