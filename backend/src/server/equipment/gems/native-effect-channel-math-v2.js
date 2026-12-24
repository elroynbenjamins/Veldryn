"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateNativeEffectChannelsV2 = calculateNativeEffectChannelsV2;
exports.calculateStatTreeEffectChannelsV2 = calculateStatTreeEffectChannelsV2;
exports.calculateMixedEffectChannelsV2 = calculateMixedEffectChannelsV2;
/** Shared arithmetic only. No encounter authority, private QA runtime or release policy. */
const gem_effect_runtime_v2_1 = require("./gem-effect-runtime-v2");
const gem_catalog_v2_1 = require("./gem-catalog-v2");
const gem_catalog_v1_1 = require("./gem-catalog-v1");
/** Mechanic channels are internal trigger names, NOT additional items or
 * independently equipped families. A merged socket grants one resonance rank.
 * Secondary channels retain their distinct units; scale the old coefficient
 * by the native/legacy primary ratio, capped at 100% of the old coefficient.
 * Candidate balance choice: no secondary mechanic receives an accidental
 * increase just because the primary uses a different magnitude/unit.
 */
const channels = Object.freeze({
    effect2_momentum: ['effect_momentum', 'effect_critical_surge'],
    effect2_execution: ['effect_execution'],
    effect2_predator: ['effect_predator', 'effect_opening_strike'],
    effect2_ruin: ['effect_ruin'],
    effect2_bulwark: ['effect_bulwark', 'effect_unyielding'],
    effect2_aegis: ['effect_aegis'],
    effect2_last_stand: ['effect_last_stand'],
    effect2_retaliation: ['effect_retaliation'],
    effect2_mercy: ['effect_mercy', 'effect_renewal'],
    effect2_benediction: ['effect_benediction', 'effect_shared_resolve'],
    effect2_guardians_gift: ['effect_guardians_gift'],
    effect2_sustenance: ['effect_sustenance'],
    effect2_cadence: ['effect_battle_rhythm', 'effect_flow'],
    effect2_opportunist: ['effect_opportunist'],
});
const round = (n) => Math.round(n * 1e9) / 1e9;
function calculateNativeEffectChannelsV2(copies, wornIds) {
    if (!Array.isArray(copies) || !Array.isArray(wornIds) || wornIds.length > 10 || new Set(wornIds).size !== wornIds.length ||
        wornIds.some(id => typeof id !== 'string' || !id) || copies.length > wornIds.length)
        throw Error('native_effect_scope');
    const worn = new Set(wornIds), seen = new Set(), groups = new Map();
    for (const copy of copies) {
        if (!copy || !worn.has(copy.instanceId) || seen.has(copy.instanceId) || !Number.isInteger(copy.rollPercent) || copy.rollPercent < 80 || copy.rollPercent > 120 || copy.rollPercent % 5 !== 0)
            throw Error('native_effect_invalid_copy');
        const m = /^gem:(effect2_[a-z_]+):g([1-5])$/.exec(copy.gemId);
        if (!m || !(0, gem_catalog_v2_1.findEffectGemV2)(m[1]) || !channels[m[1]])
            throw Error('native_effect_unknown_family');
        const rows = groups.get(m[1]) ?? [];
        rows.push({ ...copy, grade: Number(m[2]) });
        if (rows.length > 3)
            throw Error('native_effect_family_cap');
        groups.set(m[1], rows);
        seen.add(copy.instanceId);
    }
    const result = [];
    for (const [familyId, rows] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        const def = (0, gem_catalog_v2_1.findEffectGemV2)(familyId), keys = channels[familyId], primary = (0, gem_catalog_v1_1.findEffectGem)(keys[0]);
        const resonance = rows.length;
        const ordered = [...rows].sort((a, b) => a.instanceId.localeCompare(b.instanceId));
        for (const [index, key] of keys.entries()) {
            const legacy = (0, gem_catalog_v1_1.findEffectGem)(key);
            const totalValue = round(ordered.reduce((sum, row) => {
                const base = def.values[row.grade];
                const value = index === 0 ? base : legacy.values[row.grade] * Math.min(1, base / primary.values[row.grade]);
                return sum + round(value * row.rollPercent / 100);
            }, 0));
            result.push({ familyId: key, nativeFamilyId: familyId, copies: resonance, resonance, totalValue, runtimeEnabled: false });
        }
    }
    return { groups: result, copyCount: copies.length };
}
/** A Stat Tree keystone grants one copy of an effect family with no instance,
 * roll or socket behind it, so it carries no equipment identity to verify.
 * Magnitudes reuse the native channel arithmetic above at a neutral 100% roll:
 * a keystone and one equipped gem of the same family and grade resolve to the
 * same coefficient, including the secondary-channel ratio cap. */
function calculateStatTreeEffectChannelsV2(families, grade) {
    if (!Array.isArray(families) || !families.length || families.length > 9 || new Set(families).size !== families.length)
        throw Error('stat_tree_effect_scope');
    if (!Number.isInteger(grade) || grade < 1 || grade > 5)
        throw Error('stat_tree_effect_grade');
    const result = [];
    for (const familyId of [...families].sort((a, b) => a.localeCompare(b))) {
        const def = (0, gem_catalog_v2_1.findEffectGemV2)(familyId), keys = channels[familyId];
        if (typeof familyId !== 'string' || !def || !keys)
            throw Error('stat_tree_effect_unknown_family');
        const primary = (0, gem_catalog_v1_1.findEffectGem)(keys[0]);
        for (const [index, key] of keys.entries()) {
            const legacy = (0, gem_catalog_v1_1.findEffectGem)(key), base = def.values[grade];
            const value = index === 0 ? base : legacy.values[grade] * Math.min(1, base / primary.values[grade]);
            result.push({ familyId: key, nativeFamilyId: familyId, copies: 1, resonance: 1, totalValue: round(value), runtimeEnabled: false });
        }
    }
    return { groups: result, copyCount: families.length };
}
/**
 * One mechanic state per wearer/channel, not one proc per physical gem.
 * Candidate collision policy: sum each generation's authored coefficient
 * once; use the highest independently earned resonance rank (never pool
 * legacy and native copies to unlock a new rank). The stronger rank governs
 * the shared trigger, including its combined scalar. Pure legacy-only
 * channels keep their original scalar; native-only projections are unchanged.
 * This is a QA policy, not approval of live legacy mechanic compatibility.
 */
function calculateMixedEffectChannelsV2(copies, wornIds) {
    if (!Array.isArray(copies) || !Array.isArray(wornIds) || wornIds.length > 10 || new Set(wornIds).size !== wornIds.length ||
        wornIds.some(id => typeof id !== 'string' || !id) || copies.length > wornIds.length)
        throw Error('mixed_effect_scope');
    const worn = new Set(wornIds);
    if (copies.some(c => !c || !worn.has(c.instanceId) || !Number.isInteger(c.rollPercent) || c.rollPercent < 80 || c.rollPercent > 120 || c.rollPercent % 5 !== 0))
        throw Error('mixed_effect_invalid_copy');
    const ordered = [...copies].sort((a, b) => a.instanceId.localeCompare(b.instanceId));
    const summary = (0, gem_effect_runtime_v2_1.validateMixedEffectWornSetV2)(ordered);
    const native = ordered.filter(c => c.gemId.startsWith('gem:effect2_'));
    const projected = calculateNativeEffectChannelsV2(native, wornIds);
    const groups = new Map(projected.groups.map(g => [g.familyId, g]));
    const contributions = new Map();
    for (const g of projected.groups)
        contributions.set(g.familyId, { legacyCopies: 0, nativeCopies: g.copies, legacyValue: 0, nativeValue: g.totalValue });
    for (const legacy of summary.groups.filter(g => !g.native)) {
        const current = groups.get(legacy.familyId);
        const rank = Math.max(current?.resonance ?? 0, legacy.resonance);
        const totalValue = round((current?.totalValue ?? 0) + legacy.totalValue);
        groups.set(legacy.familyId, { familyId: legacy.familyId, copies: rank, resonance: rank, totalValue, runtimeEnabled: false,
            ...(current?.nativeFamilyId ? { nativeFamilyId: current.nativeFamilyId } : {}) });
        contributions.set(legacy.familyId, { legacyCopies: legacy.copies, nativeCopies: current?.copies ?? 0, legacyValue: legacy.totalValue, nativeValue: current?.totalValue ?? 0 });
    }
    const result = [...groups.values()].sort((a, b) => a.familyId.localeCompare(b.familyId));
    return { groups: result, contributions: result.map(g => ({ familyId: g.familyId, ...contributions.get(g.familyId) })),
        copyCount: copies.length, nativeCopyCount: native.length };
}
