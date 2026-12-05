"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TRAINING_PROGRESSION_POLICY = void 0;
exports.resolveTrainingToolBonuses = resolveTrainingToolBonuses;
exports.gatheringActionXp = gatheringActionXp;
exports.trainingOverallXpPerBatch = trainingOverallXpPerBatch;
/** Isolated policy for a trusted completed gathering action. No live grants.
 * Keep the existing 2.0 effort curve and cumulative tool candidate budgets.
 * All snapshot inputs must be loaded from service-owned custody.
 */
const character_progression_1 = require("../progression/v2/character-progression");
exports.TRAINING_PROGRESSION_POLICY = 'eq2-training-progression-v1';
const core_profession_entry_review_1 = require("../progression/v2/core-profession-entry-review");
const xpRanges = [[2, 4], [3, 5], [4, 6], [5, 8], [6, 9]];
const speedRanges = [[2, 4], [3, 5], [4, 6], [5, 7], [6, 8]];
const fail = (s) => { throw Error('eq2_training_progression_' + s); };
function resolveTrainingToolBonuses(skill, level, tools) {
    if (!Number.isSafeInteger(level) || level < 1 || level > 100 || tools.length > 5)
        fail('invalid_profile');
    const tiers = new Set(), copies = new Set();
    let speedBps = 0, xpBps = 0;
    for (const t of tools) {
        const prefix = 'EQ2_GATHER_TOOL_' + skill.toUpperCase() + '_T';
        const tier = Number(t.definitionId.slice(prefix.length));
        if (!t.definitionId.startsWith(prefix) || t.definitionId !== prefix + tier || !Number.isInteger(tier) || tier < 1 || tier > 5 || level < core_profession_entry_review_1.CORE_GATHER_TOOL_ENTRY_LEVELS[tier - 1] ||
            tiers.has(tier) || copies.has(t.copyId) || !/^[A-Za-z0-9_:-]{1,128}$/.test(t.copyId) || t.slot !== 'active')
            fail('tool_identity');
        tiers.add(tier);
        copies.add(t.copyId);
        if (t.roll === null)
            continue;
        const { kind, value } = t.roll;
        // Rare chance requires a registered rare reward catalogue; never silently
        // discard a player's accepted rare affix in a production route.
        if (kind !== 'xp' && kind !== 'speed')
            return fail('unsupported_affix');
        const range = (kind === 'xp' ? xpRanges : speedRanges)[tier - 1];
        if (!Number.isSafeInteger(value) || value < range[0] || value > range[1])
            fail('affix_range');
        if (kind === 'xp')
            xpBps += value * 100;
        else
            speedBps += value * 100;
    }
    return Object.freeze({ speedBps: Math.min(4500, speedBps), xpBps: Math.min(6000, xpBps) });
}
/** Round per completed action, not per claim; split claims are identical. */
function gatheringActionXp(skill, seconds, bonus) {
    const base = (0, character_progression_1.proposeTrustedActivityXpV2)({ settlementId: 'eq2-gather-unit', kind: 'profession', professionId: skill, baseEffortSeconds: seconds, difficultyBasisPoints: 10000 });
    return { professionXp: Math.floor(base.professionXp * (10000 + bonus.xpBps) / 10000), overallXp: base.overallCharacterXp };
}
function trainingOverallXpPerBatch(seconds, profession = 'tailoring') {
    return (0, character_progression_1.proposeTrustedActivityXpV2)({ settlementId: 'eq2-weave-unit', kind: 'profession', professionId: profession, baseEffortSeconds: seconds, difficultyBasisPoints: 10000 }).overallCharacterXp;
}
