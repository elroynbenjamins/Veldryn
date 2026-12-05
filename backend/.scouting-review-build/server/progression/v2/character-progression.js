"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.professionLevelFromXpV2 = exports.overallLevelFromXpV2 = exports.professionTotalXpForLevelV2 = exports.overallTotalXpForLevelV2 = exports.PROFESSION_IDS_V2 = exports.PROFESSION_TIER_FLOORS_V2 = exports.PROFESSION_LEVEL_CAP_V2 = exports.OVERALL_CHARACTER_LEVEL_CAP_V2 = exports.OVERALL_PROGRESSION_VERSION_V2 = void 0;
exports.overallXpForNextLevelV2 = overallXpForNextLevelV2;
exports.professionXpForNextLevelV2 = professionXpForNextLevelV2;
exports.projectCharacterProgressionV2 = projectCharacterProgressionV2;
exports.projectXpDerivedCharacterProgressionV2 = projectXpDerivedCharacterProgressionV2;
exports.mayWorkProfessionTierV2 = mayWorkProfessionTierV2;
exports.mayEquipCombatGearV2 = mayEquipCombatGearV2;
exports.proposeTrustedActivityXpV2 = proposeTrustedActivityXpV2;
/**
 * Veldryn 2.0 overall character progression: isolated policy preview.
 *
 * NOT connected to gameplay, persistence, paid entitlement checks, UI or combat.
 * Existing character.level and character.xp remain combat-only in 1.x.
 * All events supplied to this module must originate from trusted server settlements;
 * callers must persist event IDs atomically before applying XP.
 */
const combat_xp_curve_1 = require("./combat-xp-curve");
exports.OVERALL_PROGRESSION_VERSION_V2 = 1;
exports.OVERALL_CHARACTER_LEVEL_CAP_V2 = 100;
exports.PROFESSION_LEVEL_CAP_V2 = 100;
exports.PROFESSION_TIER_FLOORS_V2 = [1, 12, 24, 36, 48, 60, 72, 84, 96];
exports.PROFESSION_IDS_V2 = [
    'mining', 'woodcutting', 'fishing', 'herbalism',
    'smithing', 'tailoring', 'cooking', 'alchemy', 'enchanting',
    'exploration', 'faith', 'forge',
];
const TIERED_PROFESSIONS_V2 = new Set([
    'mining', 'woodcutting', 'fishing', 'herbalism',
    'smithing', 'tailoring', 'cooking', 'alchemy', 'enchanting',
]);
const PROFESSION_ID_SET_V2 = new Set(exports.PROFESSION_IDS_V2);
const isValidXp = (xp) => Number.isSafeInteger(xp) && xp >= 0;
const isValidLevel = (level) => Number.isSafeInteger(level) && level >= 1 && level <= 100;
function overallXpForNextLevelV2(level) {
    if (!isValidLevel(level))
        throw new Error('overall_v2_invalid_level');
    return level === exports.OVERALL_CHARACTER_LEVEL_CAP_V2 ? 0 : 200 + 50 * level + 5 * level * level;
}
function professionXpForNextLevelV2(level) {
    if (!isValidLevel(level))
        throw new Error('overall_v2_invalid_level');
    return level === exports.PROFESSION_LEVEL_CAP_V2 ? 0 : 150 + 45 * level + 8 * level * level;
}
function cumulativeXp(level, need) {
    if (!isValidLevel(level))
        throw new Error('overall_v2_invalid_level');
    let total = 0;
    for (let current = 1; current < level; current++)
        total += need(current);
    return total;
}
function levelFromXp(xp, need) {
    if (!isValidXp(xp))
        throw new Error('overall_v2_invalid_xp');
    let total = 0;
    for (let level = 1; level < 100; level++) {
        total += need(level);
        if (xp < total)
            return level;
    }
    return 100;
}
const overallTotalXpForLevelV2 = (level) => cumulativeXp(level, overallXpForNextLevelV2);
exports.overallTotalXpForLevelV2 = overallTotalXpForLevelV2;
const professionTotalXpForLevelV2 = (level) => cumulativeXp(level, professionXpForNextLevelV2);
exports.professionTotalXpForLevelV2 = professionTotalXpForLevelV2;
const overallLevelFromXpV2 = (xp) => levelFromXp(xp, overallXpForNextLevelV2);
exports.overallLevelFromXpV2 = overallLevelFromXpV2;
const professionLevelFromXpV2 = (xp) => levelFromXp(xp, professionXpForNextLevelV2);
exports.professionLevelFromXpV2 = professionLevelFromXpV2;
function projectCharacterProgressionV2(source) {
    if (!source || !isValidLevel(source.combatLevel) || !isValidXp(source.overallCharacterXp) ||
        !source.professionXp || typeof source.professionXp !== 'object' || Array.isArray(source.professionXp))
        throw new Error('overall_v2_invalid_source');
    const professionLevels = {};
    for (const [id, xp] of Object.entries(source.professionXp)) {
        if (!PROFESSION_ID_SET_V2.has(id) || typeof xp !== 'number' || !isValidXp(xp))
            throw new Error('overall_v2_invalid_profession_xp');
        professionLevels[id] = (0, exports.professionLevelFromXpV2)(xp);
    }
    return {
        overallCharacterLevel: (0, exports.overallLevelFromXpV2)(source.overallCharacterXp),
        combatLevel: source.combatLevel,
        professionLevels,
    };
}
/** Explicit opt-in for the hidden 2.0 combat curve. Existing legacy-level callers remain unchanged. */
function projectXpDerivedCharacterProgressionV2(source) {
    return projectCharacterProgressionV2({ ...source, combatLevel: (0, combat_xp_curve_1.combatLevelFromXpV2)(source.combatLifetimeXp) });
}
function mayWorkProfessionTierV2(source, professionId, tier) {
    const projection = projectCharacterProgressionV2(source);
    if (!PROFESSION_ID_SET_V2.has(professionId) || !TIERED_PROFESSIONS_V2.has(professionId) ||
        !Number.isSafeInteger(tier) || tier < 1 || tier > 9)
        return false;
    return (projection.professionLevels[professionId] ?? 0) >= exports.PROFESSION_TIER_FLOORS_V2[tier - 1];
}
function mayEquipCombatGearV2(source, requiredCombatLevel) {
    const projection = projectCharacterProgressionV2(source);
    return Number.isSafeInteger(requiredCombatLevel) && requiredCombatLevel >= 1 &&
        projection.combatLevel >= requiredCombatLevel;
}
function proposeTrustedActivityXpV2(event) {
    if (!event || typeof event.settlementId !== 'string' || !/^[a-zA-Z0-9:_-]{8,128}$/.test(event.settlementId) ||
        !Number.isSafeInteger(event.baseEffortSeconds) || event.baseEffortSeconds < 1 || event.baseEffortSeconds > 108000 ||
        ![2500, 5000, 10000, 12500].includes(event.difficultyBasisPoints) ||
        !['combat', 'profession'].includes(event.kind))
        throw new Error('overall_v2_invalid_settlement');
    if ((event.kind === 'profession' && (!event.professionId || !PROFESSION_ID_SET_V2.has(event.professionId))) ||
        (event.kind === 'combat' && event.professionId !== undefined))
        throw new Error('overall_v2_invalid_activity');
    const effortXp = Math.floor(event.baseEffortSeconds * event.difficultyBasisPoints / 10000);
    return {
        settlementId: event.settlementId,
        overallCharacterXp: Math.floor(effortXp / 2),
        professionId: event.kind === 'profession' ? event.professionId : null,
        professionXp: event.kind === 'profession' ? effortXp : 0,
        combatXp: 0,
    };
}
