"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROOTBOUND_COOP_BALANCE_V2 = exports.COOP_CLASS_ABILITY_MULTIPLIERS = exports.PUBLISHED_COOP_TIERS = exports.COOP_ROGUELITE_CONFIG = void 0;
exports.rebaseLegacyCombatLevel = rebaseLegacyCombatLevel;
exports.isPublishedCoopTier = isPublishedCoopTier;
exports.coopRequiredLevel = coopRequiredLevel;
exports.highestEligibleCoopTier = highestEligibleCoopTier;
exports.readinessEligibleCoopTier = readinessEligibleCoopTier;
exports.ASTERFALL_COOP_CORRECTED = ASTERFALL_COOP_CORRECTED;
const constants_1 = require("../expeditions/constants");
/** Server-only mirror of the published Combat XP rebasing curve.
 * Kept inside backend/src to avoid importing mobile files into the backend
 * rootDir-only build. Online parity tests compare both implementations.
 *
 * These three numbers are the whole mirror, and they must stay equal to
 * apps/mobile/src/core/progression.ts:
 *   LEGACY_EXPONENT   <- baseXpForNextLevel, scaled by CHARACTER_XP_SCALE
 *   CHARACTER_EXPONENT <- CHARACTER_XP_EXPONENT, the combat curve players are on
 *   XP_SCALE          <- CHARACTER_XP_SCALE
 * CLASS_COMBAT_XP_EXPONENT (2.09) is a different, steeper curve used only by
 * class combat disciplines. It must never appear here: reading a character
 * level off it under-levels every player and closes co-op gates the client
 * has already opened. */
const LEGACY_EXPONENT = 1.42, CHARACTER_EXPONENT = 1.65, XP_SCALE = 8;
function rebaseLegacyCombatLevel(level) {
    const bounded = Math.max(1, Math.min(100, Math.floor(Number.isFinite(level) ? level : 1)));
    let earned = 0;
    for (let previous = 1; previous < bounded; previous++)
        earned += Math.floor(90 * Math.pow(previous, LEGACY_EXPONENT) + previous * 35) * XP_SCALE;
    let current = 1, spent = 0;
    while (current < 100) {
        const need = Math.floor(90 * Math.pow(current, CHARACTER_EXPONENT) + current * 35) * XP_SCALE;
        if (spent + need > earned)
            return current;
        spent += need;
        current++;
    }
    return 100;
}
exports.COOP_ROGUELITE_CONFIG = Object.freeze({
    featureFlag: 'coopRogueliteV1',
    enabledByDefault: false,
    routeSchemaVersion: 1,
    routeGeneratorVersion: 'coop-route-v3',
    preBossNodeMin: 5,
    preBossNodeMax: 5,
    choicesPerDepth: 3,
    targetRunMinutesMin: 6,
    targetRunMinutesMax: 8,
    readyCheckMs: 20000,
    liveVoteMs: 8000,
    eventLiveVoteMs: 10000,
    personalChoiceMs: 15000,
    reconnectGraceMs: 60000,
    echoFreshnessMs: 7 * 24 * 60 * 60 * 1000,
    normalizedReadinessFloor: 0.8,
    enhancedRewardChargeCapacity: 3,
    enhancedRewardRechargeMs: 8 * 60 * 60 * 1000,
    enhancedRewardWeeklyLimit: 12,
    tierMinimumLevelOffset: Object.freeze({ 1: 0, 2: 5, 3: 10, 4: 15, 5: 20 }),
});
/** Only these tiers may be selected for NEW runs; higher legacy tiers remain valid for replay and rewards. */
exports.PUBLISHED_COOP_TIERS = [1, 2, 3];
function isPublishedCoopTier(tier) { return exports.PUBLISHED_COOP_TIERS.some(value => value === tier); }
function coopRequiredLevel(baseMinimumLevel, tier) {
    if (!Number.isInteger(baseMinimumLevel) || baseMinimumLevel < 1)
        throw new Error('invalid_expedition_minimum_level');
    return rebaseLegacyCombatLevel(baseMinimumLevel + exports.COOP_ROGUELITE_CONFIG.tierMinimumLevelOffset[tier]);
}
function highestEligibleCoopTier(baseMinimumLevel, characterLevel) {
    if (!Number.isInteger(characterLevel) || characterLevel < 1)
        throw new Error('invalid_character_level');
    for (const tier of [...exports.PUBLISHED_COOP_TIERS].reverse())
        if (characterLevel >= coopRequiredLevel(baseMinimumLevel, tier))
            return tier;
    return undefined;
}
/** Automatic matchmaking is conservative for under-geared characters, but
 * never removes a manually selectable level-unlocked tier. The server alone
 * computes normalizedScore from the verified and frozen loadout. */
function readinessEligibleCoopTier(baseMinimumLevel, characterLevel, normalizedScore) {
    if (!Number.isFinite(normalizedScore) || normalizedScore < exports.COOP_ROGUELITE_CONFIG.normalizedReadinessFloor)
        return undefined;
    const eligible = highestEligibleCoopTier(baseMinimumLevel, characterLevel);
    if (!eligible)
        return undefined;
    for (const tier of [...exports.PUBLISHED_COOP_TIERS].reverse()) {
        if (tier <= eligible && normalizedScore >= exports.COOP_ROGUELITE_CONFIG.normalizedReadinessFloor * constants_1.EXPEDITION.difficultyIndex[tier])
            return tier;
    }
    return 1;
}
/** Role-kit corrections belong to the normalized co-op roster, not to one dungeon. */
exports.COOP_CLASS_ABILITY_MULTIPLIERS = Object.freeze({
    // Load-bearing, not a dial: 1.5 collapses a Stonecaller party's Tier I clear
    // rate from 98.8% to 25.8% over 400 seeded runs. Rebalancing support classes
    // against each other is its own pass; do not nudge this one.
    STONECALLER: Object.freeze({ SC_SHIELD: 2, SC_HEAL: 2 }),
});
/** Asterfall content that takes the co-op attack correction. Both of the
 * region's lines are listed, so neither of its two bosses is free. One
 * definition, shared by node resolution and the regional table that divides
 * the correction back out, so the two can never disagree about a content id. */
function ASTERFALL_COOP_CORRECTED(contentId) {
    return contentId.startsWith('ROOT') || contentId.startsWith('LANTERN') ||
        contentId === 'BOSS_EXP_ROOT' || contentId === 'BOSS_EXP_BELL';
}
exports.ROOTBOUND_COOP_BALANCE_V2 = Object.freeze({
    version: 'rootbound-coop-balance-v2',
    enemyAttackMultiplier: 2.9,
    lateDepthStart: 8,
    lateDepthAttackMultiplier: 1,
});
