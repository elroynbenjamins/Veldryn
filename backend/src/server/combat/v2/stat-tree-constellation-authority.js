"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CONSTELLATION_POLICY_VERSION_V2 = void 0;
exports.compileConstellationV2 = compileConstellationV2;
exports.compileConstellationEffectFamiliesV2 = compileConstellationEffectFamiliesV2;
exports.constellationFrontierV2 = constellationFrontierV2;
exports.constellationCapV2 = constellationCapV2;
/** Versioned authority for the actual constellation visible in the 2.0 app.
 * Keep raw authored effects separate from effective capped combat bonuses.
 * No conversion of older lattice IDs is permitted. */
const stat_tree_constellation_generated_1 = require("./stat-tree-constellation.generated");
const build_contract_1 = require("./build-contract");
var stat_tree_constellation_generated_2 = require("./stat-tree-constellation.generated");
Object.defineProperty(exports, "CONSTELLATION_POLICY_VERSION_V2", { enumerable: true, get: function () { return stat_tree_constellation_generated_2.CONSTELLATION_POLICY_VERSION_V2; } });
const fail = (reason) => { throw Error('combat_v2_choice_' + reason); };
function compileConstellationV2(classId, level, selected) {
    if (!Object.hasOwn(build_contract_1.CLASS_ROLES_V2, classId) || !Number.isSafeInteger(level) || level < 1 || level > 60 || !Array.isArray(selected) || selected.length > (0, stat_tree_constellation_generated_1.statTreePointsV2)(level))
        return fail('budget_or_class');
    const tree = (0, stat_tree_constellation_generated_1.statTreeV2)(classId), ids = new Set(selected);
    if (ids.size !== selected.length || selected.some(id => typeof id !== 'string' || !tree.byId.has(id)))
        return fail('node_identity');
    if ((0, stat_tree_constellation_generated_1.statTreeSanitizeV2)(tree, selected, level).length !== selected.length)
        return fail('disconnected_nodes');
    const result = Object.create(null);
    for (const { stat, amount } of (0, stat_tree_constellation_generated_1.statTreeTotalsV2)(tree, selected)) {
        if (!Object.hasOwn(stat_tree_constellation_generated_1.STAT_TREE_CAPS_V2, stat) || !Number.isSafeInteger(amount))
            return fail('invalid_class_tree');
        result[stat] = Math.min(stat_tree_constellation_generated_1.STAT_TREE_CAPS_V2[stat], amount);
    }
    return Object.freeze(result);
}
/** Effect families the selected keystones grant, as bare Gems 2.0 family ids.
 * Compiled through the stat path first, so a build that compiler rejects grants
 * no effect either and the two can never disagree about what is allocated. */
function compileConstellationEffectFamiliesV2(classId, level, selected) {
    compileConstellationV2(classId, level, selected);
    const taken = new Set(selected);
    return Object.freeze((0, stat_tree_constellation_generated_1.statTreeV2)(classId).nodes.filter(node => node.kind === 'keystone' && node.effect && taken.has(node.id)).map(node => node.effect).sort());
}
function constellationFrontierV2(classId, level, selected, busy) {
    const effects = compileConstellationV2(classId, level, selected), tree = (0, stat_tree_constellation_generated_1.statTreeV2)(classId), taken = new Set(selected), pointsTotal = (0, stat_tree_constellation_generated_1.statTreePointsV2)(level);
    return { effects, tree, pointsTotal, pointsSpent: taken.size, pointsAvailable: pointsTotal - taken.size,
        availableNodeIds: busy || taken.size >= pointsTotal ? [] : tree.nodes.filter(n => (0, stat_tree_constellation_generated_1.statTreeNodeStateV2)(tree, taken, n.id) === 'available').map(n => n.id).sort(),
        refundableNodeIds: busy ? [] : tree.nodes.filter(n => (0, stat_tree_constellation_generated_1.statTreeCanRefundV2)(tree, taken, n.id)).map(n => n.id).sort(),
        resetAllowed: !busy && taken.size > 0 };
}
function constellationCapV2(stat) { return stat_tree_constellation_generated_1.STAT_TREE_CAPS_V2[stat]; }
