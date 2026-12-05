"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COMBAT_LEVEL_CAP_V2 = exports.COMBAT_XP_CURVE_VERSION_V2 = void 0;
exports.combatTotalXpForLevelV2 = combatTotalXpForLevelV2;
exports.combatXpForNextLevelV2 = combatXpForNextLevelV2;
exports.combatLevelFromXpV2 = combatLevelFromXpV2;
exports.combatXpProgressV2 = combatXpProgressV2;
exports.previewCombatXpMigrationV2 = previewCombatXpMigrationV2;
/** Hidden Combat 2.0 XP policy. No runtime activation or database writes.
 * Preserve the lifetime combat XP bank. Levels 1–10 retain the 1.x curve.
 * Calibrate the added effort so the exact 1.x level-40 floor is the 2.0
 * level-30 floor. Region, profession, overall and class-mastery gates are
 * intentionally independent of this curve.
 */
exports.COMBAT_XP_CURVE_VERSION_V2 = 'combat-xp-v2-anchor-40-to-30-launch60';
/** Launch cap, not the historical cap or a change to the overall/profession curves. */
exports.COMBAT_LEVEL_CAP_V2 = 60;
const LEGACY_COMBAT_LEVEL_CAP = 100;
const validLevel = (level) => Number.isSafeInteger(level) && level >= 1 && level <= exports.COMBAT_LEVEL_CAP_V2;
const validLegacyLevel = (level) => Number.isSafeInteger(level) && level >= 1 && level <= LEGACY_COMBAT_LEVEL_CAP;
const validXp = (xp) => Number.isSafeInteger(xp) && xp >= 0;
const legacyNeed = (level) => Math.floor(90 * Math.pow(level, 1.65) + level * 35) * 8;
const legacyFloors = [0, 0], weightedFloors = [0n, 0n];
for (let level = 1; level < LEGACY_COMBAT_LEVEL_CAP; level++) {
    const need = legacyNeed(level);
    legacyFloors[level + 1] = legacyFloors[level] + need;
    weightedFloors[level + 1] = weightedFloors[level] + BigInt(need) * BigInt(Math.max(0, level - 10));
}
const anchorDelta = BigInt(legacyFloors[40] - legacyFloors[30]);
const anchorWeight = weightedFloors[30];
// Floor cumulative added XP rather than each increment, avoiding anchor drift.
const floors = Object.freeze(legacyFloors.map((xp, level) => xp + Number(weightedFloors[level] * anchorDelta / anchorWeight)));
function combatTotalXpForLevelV2(level) {
    if (!validLevel(level))
        throw Error('combat_xp_v2_invalid_level');
    return floors[level];
}
function combatXpForNextLevelV2(level) {
    if (!validLevel(level))
        throw Error('combat_xp_v2_invalid_level');
    return level === exports.COMBAT_LEVEL_CAP_V2 ? 0 : floors[level + 1] - floors[level];
}
function combatLevelFromXpV2(xp) {
    if (!validXp(xp))
        throw Error('combat_xp_v2_invalid_xp');
    let level = 1;
    while (level < exports.COMBAT_LEVEL_CAP_V2 && floors[level + 1] <= xp)
        level++;
    return level;
}
function combatXpProgressV2(xp) {
    const level = combatLevelFromXpV2(xp), maxed = level === exports.COMBAT_LEVEL_CAP_V2;
    const current = maxed ? 0 : xp - floors[level], need = combatXpForNextLevelV2(level);
    return { version: exports.COMBAT_XP_CURVE_VERSION_V2, xp, level, current, need, maxed };
}
function previewCombatXpMigrationV2(savedLevel, lifetimeXp) {
    if (!validLegacyLevel(savedLevel))
        throw Error('combat_xp_v2_invalid_level');
    const progress = combatXpProgressV2(lifetimeXp);
    let legacyXpLevel = 1;
    while (legacyXpLevel < LEGACY_COMBAT_LEVEL_CAP && legacyFloors[legacyXpLevel + 1] <= lifetimeXp)
        legacyXpLevel++;
    return { savedLevel, legacyXpLevel, requiresSavedLevelReconciliation: savedLevel !== legacyXpLevel,
        requiresAccessReview: progress.level < Math.max(savedLevel, legacyXpLevel), ...progress };
}
