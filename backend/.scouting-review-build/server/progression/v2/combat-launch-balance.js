"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LAUNCH_MOBILE_HUNT_LEVELS = exports.LAUNCH_REGIONAL_ENEMY_LEVELS = exports.LAUNCH_ZONE_BANDS = exports.LAUNCH_TIER_WEAR_FLOORS = exports.LAUNCH_BALANCE_VERSION = void 0;
exports.launchCombatXpBudget = launchCombatXpBudget;
/** Hidden launch balance catalogue. Explicit IDs, no runtime grant/travel authority.
 * Do not change 1.x levels, reward identities, or independent profession gates. */
const sunscar_region_v20_1 = require("../../content/sunscar-region-v20");
const frostmarch_region_v21_1 = require("../../content/frostmarch-region-v21");
const combat_xp_curve_1 = require("./combat-xp-curve");
exports.LAUNCH_BALANCE_VERSION = 'combat-launch-balance-45-60-v1';
exports.LAUNCH_TIER_WEAR_FLOORS = Object.freeze({ 1: 1, 2: 13, 3: 26, 4: 36, 5: 45 });
exports.LAUNCH_ZONE_BANDS = Object.freeze([
    { id: 'ZONE_006', region: 'SUNSCAR', min: 26, max: 30 },
    { id: 'ZONE_007', region: 'SUNSCAR', min: 30, max: 35 },
    { id: 'ZONE_008', region: 'SUNSCAR', min: 33, max: 39 },
    { id: 'ZONE_009', region: 'SUNSCAR', min: 37, max: 42 },
    { id: 'ZONE_010', region: 'SUNSCAR', min: 41, max: 45 },
    { id: 'ZONE_011', region: 'FROSTMARCH', min: 45, max: 49 },
    { id: 'ZONE_012', region: 'FROSTMARCH', min: 47, max: 53 },
    { id: 'ZONE_013', region: 'FROSTMARCH', min: 51, max: 56 },
    { id: 'ZONE_014', region: 'FROSTMARCH', min: 55, max: 58 },
    { id: 'ZONE_015', region: 'FROSTMARCH', min: 57, max: 60 },
]);
// Preserve exact source identities and authored encounter order within areas.
const sourceLevels = Object.freeze({
    SUNMON_001: 26, SUNMON_002: 27, SUNMON_003: 29, SUNMON_004: 30, SUNMON_005: 32, SUNMON_006: 34, SUNMON_007: 35, SUNMON_008: 33, SUNMON_009: 35, SUNMON_010: 38, SUNMON_011: 37, SUNMON_012: 39, SUNMON_013: 41, SUNMON_014: 42, SUNMON_015: 43, SUNMON_016: 44,
    FRMON_001: 45, FRMON_002: 46, FRMON_003: 49, FRMON_004: 48, FRMON_005: 50, FRMON_006: 51, FRMON_007: 53, FRMON_008: 52, FRMON_009: 54, FRMON_010: 56, FRMON_011: 55, FRMON_012: 56, FRMON_013: 57, FRMON_014: 58, FRMON_015: 58, FRMON_016: 59,
});
// Separate legacy hunt IDs: no invented equivalence to regional source IDs.
const mobileHunts = Object.freeze([
    ['SUNSCAR_SCORPION', 'ZONE_006', 26], ['SAFFRON_MARAUDER', 'ZONE_006', 29], ['DUSTVEIL_RUNNER', 'ZONE_006', 30],
    ['DUNE_ORACLE', 'ZONE_007', 32], ['GLASS_DUNE_STRIDER', 'ZONE_007', 34], ['SANDPLATE_JUGGERNAUT', 'ZONE_007', 35],
    ['MIRAGE_SHADE', 'ZONE_008', 36], ['GLASSBOUND_SENTINEL', 'ZONE_008', 38], ['PRISM_HEXER', 'ZONE_008', 39],
    ['OBSERVATORY_KEEPER', 'ZONE_010', 42], ['ROYAL_SANDGUARD', 'ZONE_010', 44], ['CROWN_EXECUTIONER', 'ZONE_010', 45],
    ['FROSTWOLF', 'ZONE_011', 45], ['ICEBOUND_RAIDER', 'ZONE_011', 47], ['RIME_BERSERKER', 'ZONE_011', 49],
    ['SNOW_TREANT', 'ZONE_012', 48], ['BELLWRAITH', 'ZONE_012', 51], ['FROSTNEEDLE_BROOD', 'ZONE_012', 53],
    ['RIME_STALKER', 'ZONE_013', 53], ['LAKEBOUND_SPECTER', 'ZONE_013', 55], ['CHOIR_DEFILER', 'ZONE_013', 56],
    ['CHOIR_HUNTER', 'ZONE_015', 57], ['WYRMSPINE_GUARDIAN', 'ZONE_015', 58], ['STORMGLASS_COLOSSUS', 'ZONE_015', 59],
]);
const source = [...sunscar_region_v20_1.SUNSCAR_ENEMIES_V20, ...frostmarch_region_v21_1.FROSTMARCH_ENEMIES_V21];
const zone = (id) => exports.LAUNCH_ZONE_BANDS.find(z => z.id === id);
const valid = (id, level) => { const z = zone(id); return !!z && Number.isSafeInteger(level) && level >= z.min && level <= z.max; };
if (source.length !== Object.keys(sourceLevels).length || new Set(source.map(e => e.id)).size !== source.length ||
    source.some(e => !valid(e.zoneId, sourceLevels[e.id])) ||
    [...sunscar_region_v20_1.SUNSCAR_ZONES_V20, ...frostmarch_region_v21_1.FROSTMARCH_ZONES_V21].some(z => !zone(z.id)))
    throw Error('launch_balance_source_drift');
exports.LAUNCH_REGIONAL_ENEMY_LEVELS = Object.freeze(source.map(e => Object.freeze({ id: e.id, zoneId: e.zoneId, sourceLevel: e.level, level: sourceLevels[e.id], requiredCombatLevel: sourceLevels[e.id] })));
exports.LAUNCH_MOBILE_HUNT_LEVELS = Object.freeze(mobileHunts.map(([id, zoneId, level]) => {
    if (!valid(zoneId, level))
        throw Error('launch_balance_hunt_outside_zone');
    return Object.freeze({ id, zoneId, level, requiredCombatLevel: level });
}));
/** Candidate sustained pacing only. A fixed per-victory XP value derived from
 * authored reference effort; NEVER award elapsed-time or client-provided XP.
 * Target hours are calibration assumptions, not measured player times. */
function launchCombatXpBudget(level, referenceSeconds) {
    if (!Number.isSafeInteger(level) || level < 26 || level >= combat_xp_curve_1.COMBAT_LEVEL_CAP_V2 || !Number.isSafeInteger(referenceSeconds) || referenceSeconds < 10 || referenceSeconds > 300)
        throw Error('invalid_launch_xp_budget');
    // Smooth target effort across region transitions; avoid a lower reward at 45.
    const hours = 12 + (level - 26) * 8 / 33;
    const nextLevelXp = (0, combat_xp_curve_1.combatXpForNextLevelV2)(level);
    return { level, referenceSeconds, targetHours: hours, nextLevelXp, xpPerVictory: Math.max(1, Math.round(nextLevelXp * referenceSeconds / (hours * 3600))), releaseEnabled: false };
}
