"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CORE_GATHER_TOOL_ENTRY_LEVELS = exports.CORE_PROFESSION_ENTRY = exports.CORE_PROFESSION_ENTRY_RELEASED = exports.CORE_PROFESSION_ENTRY_POLICY = void 0;
exports.requireCoreTrainingEntry = requireCoreTrainingEntry;
exports.reviewCoreProfessionEntry = reviewCoreProfessionEntry;
/** Core T1–T5 training-entry policy, distinct from general tier licences.
 * REVIEW ONLY. This is not a travel, crafting, equip, or migration grant.
 * Minimum authored entry is not permission to use every node/recipe in a tier.
 */
const character_progression_1 = require("./character-progression");
exports.CORE_PROFESSION_ENTRY_POLICY = 'eq2-core-profession-entry-v1';
exports.CORE_PROFESSION_ENTRY_RELEASED = false;
const entry = (level, targetId) => Object.freeze({ level, targetId });
exports.CORE_PROFESSION_ENTRY = Object.freeze({
    mining: Object.freeze([entry(1, 'GREENFIELDS_COPPER_OUTCROP'), entry(8, 'ASTER_IRON_VEIN'), entry(26, 'SUNSTONE_OUTCROP'), entry(34, 'EQ2_GLASSBOUND_SHARD_SEAM'), entry(46, 'FROSTIRON_VEIN')]),
    woodcutting: Object.freeze([entry(1, 'GREENWOOD_TREE'), entry(7, 'IRONWOOD_TREE'), entry(26, 'DUNEWOOD_TREE'), entry(40, 'EQ2_GATHER_NODE_GATHER_GLASSWOOD_LOG'), entry(46, 'WHITEPINE_TREE')]),
    fishing: Object.freeze([entry(1, 'MEADOW_PERCH_POOL'), entry(8, 'RIVER_EEL_POOL'), entry(26, 'OASIS_CARP_POOL'), entry(36, 'GLASSFIN_POOL'), entry(46, 'ICEFISH_POOL')]),
    herbalism: Object.freeze([entry(1, 'EQ2_GATHER_NODE_MOSS_FIBER'), entry(8, 'EQ2_THORN_FIBRE_PATCH'), entry(26, 'EQ2_DUNE_FIBRE_PATCH'), entry(34, 'EQ2_SOUL_FIBRE_PATCH'), entry(46, 'EQ2_T5_FROSTFLAX_PATCH')]),
    tailoring: Object.freeze([entry(1, 'WEAVE_EQ2_MOSS_CLOTH'), entry(8, 'WEAVE_EQ2_THORN_CLOTH'), entry(26, 'TAILOR_DUNE_CLOTH'), entry(34, 'WEAVE_EQ2_SOULWEAVE_CLOTH'), entry(46, 'WEAVE_EQ2_FROSTFLAX_WEAVE')]),
    smithing: Object.freeze([entry(1, 'SMELT_COPPER_INGOT'), entry(8, 'SMELT_ASTER_IRON_INGOT'), entry(26, 'SMELT_SUNSTONE_INGOT'), entry(34, 'SMELT_EQ2_GLASSBOUND_ALLOY_BAR'), entry(46, 'SMELT_FROSTIRON_INGOT')]),
});
exports.CORE_GATHER_TOOL_ENTRY_LEVELS = Object.freeze([1, 12, 26, 40, 46]);
/** Explicit exact-target assertion for the initial training path. Never use
 * this to infer access to all items in a tier or alter existing tool licences.
 */
function requireCoreTrainingEntry(skill, tier, targetId) {
    if (!Object.hasOwn(exports.CORE_PROFESSION_ENTRY, skill) || !Number.isSafeInteger(tier) || tier < 1 || tier > 5)
        throw Error('eq2_core_entry_invalid_scope');
    const row = exports.CORE_PROFESSION_ENTRY[skill][tier - 1];
    if (!row || row.targetId !== targetId)
        throw Error('eq2_core_entry_target_mismatch');
    return row.level;
}
function reviewCoreProfessionEntry(skill, tier, xp) {
    if (!Object.hasOwn(exports.CORE_PROFESSION_ENTRY, skill) || !Number.isSafeInteger(tier) || tier < 1 || tier > 5)
        throw Error('eq2_core_entry_invalid_scope');
    const level = (0, character_progression_1.professionLevelFromXpV2)(xp), row = exports.CORE_PROFESSION_ENTRY[skill][tier - 1];
    return { skill, tier, level, entryLevel: row?.level ?? null, entryTargetId: row?.targetId ?? null,
        hasTrainingLevel: row !== null && level >= row.level,
        historicalCareerFloor: character_progression_1.PROFESSION_TIER_FLOORS_V2[tier - 1],
        toolCandidateFloor: skill === 'mining' || skill === 'herbalism' || skill === 'woodcutting' || skill === 'fishing' ? exports.CORE_GATHER_TOOL_ENTRY_LEVELS[tier - 1] : null,
        releaseEnabled: false, mayAuthorize: false, requiresExactTargetEligibility: true };
}
