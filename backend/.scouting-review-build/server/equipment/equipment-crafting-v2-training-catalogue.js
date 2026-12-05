"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REGIONAL_COMPONENT_PROCESSING = exports.ASTERFALL_COMPONENT_PROCESSING = exports.SMITHING_PROCESSING_RECIPES = exports.MULTI_TRAINING_POLICY = exports.T4_SMITHING_TRAINING_RECIPE = exports.TRAINING_RECIPES = exports.FROSTMARCH_SOURCE_IDENTITIES = exports.TRAINING_POLICY = exports.TRAINING_RELEASED = void 0;
exports.resolveFrostmarchSourceIdentity = resolveFrostmarchSourceIdentity;
exports.trainingRecipe = trainingRecipe;
exports.assertTrainingReleased = assertTrainingReleased;
exports.processingRecipe = processingRecipe;
/** Hidden launch catalogue. This is not a live item registration or grant. */
const core_profession_entry_review_1 = require("../progression/v2/core-profession-entry-review");
exports.TRAINING_RELEASED = false;
exports.TRAINING_POLICY = 'eq2-fibre-training-v1';
exports.FROSTMARCH_SOURCE_IDENTITIES = Object.freeze([
    Object.freeze({ draftItemId: 'EQ2_T5_FROSTFLAX', itemId: 'EQ2_FROSTFLAX', nodeId: 'EQ2_T5_FROSTFLAX_PATCH', skill: 'herbalism', level: 46, zoneId: 'FROSTMARCH', areaId: 'ZONE_011' }),
    Object.freeze({ draftItemId: 'EQ2_GATHER_FROST_SALT', itemId: 'EQ2_FROSTSALT', nodeId: 'EQ2_GATHER_NODE_GATHER_FROST_SALT', skill: 'mining', level: 46, zoneId: 'FROSTMARCH', areaId: 'ZONE_011' }),
]);
/** Resolve a trusted source catalogue record, never an arbitrary inventory
 * key or a player's submitted alias. Exact node/skill/item tuple required.
 */
function resolveFrostmarchSourceIdentity(nodeId, skill, draftItemId) {
    return exports.FROSTMARCH_SOURCE_IDENTITIES.find(r => r.nodeId === nodeId && r.skill === skill && r.draftItemId === draftItemId)?.itemId ?? null;
}
const row = (id, input, quantity, output, level, xp, seconds, baseGold) => Object.freeze({
    id, input, quantity, output, level, xp, seconds, baseGold, gold: Math.ceil(baseGold * 6 / 5), outputQuantity: 1,
    profession: 'tailoring', repeatableTraining: true,
});
exports.TRAINING_RECIPES = Object.freeze([
    row('WEAVE_EQ2_MOSS_CLOTH', 'MOSS_FIBER', 4, 'EQ2_MOSS_CLOTH', (0, core_profession_entry_review_1.requireCoreTrainingEntry)('tailoring', 1, 'WEAVE_EQ2_MOSS_CLOTH'), 90, 32, 27),
    row('WEAVE_EQ2_THORN_CLOTH', 'EQ2_THORN_FIBRE', 4, 'EQ2_THORN_CLOTH', (0, core_profession_entry_review_1.requireCoreTrainingEntry)('tailoring', 2, 'WEAVE_EQ2_THORN_CLOTH'), 165, 42, 50),
    row('TAILOR_DUNE_CLOTH', 'EQ2_DUNE_FIBRE', 4, 'EQ2_DUNE_CLOTH', (0, core_profession_entry_review_1.requireCoreTrainingEntry)('tailoring', 3, 'TAILOR_DUNE_CLOTH'), 250, 86, 134),
    row('WEAVE_EQ2_SOULWEAVE_CLOTH', 'EQ2_SOUL_FIBRE', 5, 'EQ2_SOULWEAVE_CLOTH', (0, core_profession_entry_review_1.requireCoreTrainingEntry)('tailoring', 4, 'WEAVE_EQ2_SOULWEAVE_CLOTH'), 404, 140, 218),
    row('WEAVE_EQ2_FROSTFLAX_WEAVE', 'EQ2_FROSTFLAX', 3, 'EQ2_FROSTFLAX_WEAVE', (0, core_profession_entry_review_1.requireCoreTrainingEntry)('tailoring', 5, 'WEAVE_EQ2_FROSTFLAX_WEAVE'), 432, 185, 318),
]);
const byId = new Map(exports.TRAINING_RECIPES.map(r => [r.id, r]));
if (byId.size !== 5 || new Set(exports.TRAINING_RECIPES.map(r => r.output)).size !== 5)
    throw Error('eq2_training_duplicate_recipe');
function trainingRecipe(id) { return byId.get(id); }
function assertTrainingReleased() { if (!exports.TRAINING_RELEASED)
    throw Error('eq2_training_not_released'); }
/** Dedicated T4 Smithing definition. Private multi-input pilot only. */
exports.T4_SMITHING_TRAINING_RECIPE = Object.freeze({
    id: 'SMELT_EQ2_GLASSBOUND_ALLOY_BAR', outputId: 'EQ2_GLASSBOUND_ALLOY_BAR',
    level: (0, core_profession_entry_review_1.requireCoreTrainingEntry)('smithing', 4, 'SMELT_EQ2_GLASSBOUND_ALLOY_BAR'),
    inputs: Object.freeze([Object.freeze({ id: 'SUNSTONE_ORE', quantity: 2 }), Object.freeze({ id: 'EQ2_GLASSBOUND_DUST', quantity: 3 })]),
    outputQuantity: 1, xp: 370, seconds: 128, baseGold: 200, gold: 240, profession: 'smithing', repeatableTraining: true, releaseEnabled: false,
});
/** Versioned multi-input adapter shared by the private processing queue.
 * Keep historical fibre catalogue and receipts readable. */
exports.MULTI_TRAINING_POLICY = 'eq2-multi-training-v1';
const smelt = (tier, id, output, outputQuantity, xp, seconds, baseGold, inputs) => Object.freeze({
    id, profession: 'smithing', level: (0, core_profession_entry_review_1.requireCoreTrainingEntry)('smithing', tier, id), output, outputQuantity, xp, seconds, gold: Math.ceil(baseGold * 6 / 5), inputs: Object.freeze(inputs.map(i => Object.freeze({ ...i }))),
});
/** Exact snapshots of the four existing repeatable smelting definitions.
 * The live catalogue is untouched; regression compares all authored terms. */
exports.SMITHING_PROCESSING_RECIPES = Object.freeze([
    smelt(1, 'SMELT_COPPER_INGOT', 'COPPER_INGOT', 5, 100, 36, 30, [{ id: 'COPPER_ORE', quantity: 10 }, { id: 'GREENWOOD_LOG', quantity: 2 }]),
    smelt(2, 'SMELT_ASTER_IRON_INGOT', 'ASTER_IRON_INGOT', 4, 165, 42, 50, [{ id: 'ASTER_IRON_ORE', quantity: 8 }, { id: 'IRONWOOD_LOG', quantity: 2 }]),
    smelt(3, 'SMELT_SUNSTONE_INGOT', 'SUNSTONE_INGOT', 3, 520, 180, 280, [{ id: 'SUNSTONE_ORE', quantity: 6 }, { id: 'DUNEWOOD', quantity: 4 }]),
    Object.freeze({ ...exports.T4_SMITHING_TRAINING_RECIPE, output: exports.T4_SMITHING_TRAINING_RECIPE.outputId }),
    smelt(5, 'SMELT_FROSTIRON_INGOT', 'FROSTIRON_INGOT', 3, 980, 420, 720, [{ id: 'FROSTIRON', quantity: 6 }, { id: 'WHITEPINE_LOG', quantity: 4 }]),
]);
/** Existing Asterfall graph bills, with provisional timed assembly budgets.
 * No alternate recipes; old fibre/smelting and starter receipt contracts stay.
 * Non-training components award effort-based XP, not a boosted training rate. */
const component = (id, profession, level, output, seconds, baseGold, inputs) => Object.freeze({
    id, profession, level, output, seconds, xp: seconds, gold: Math.ceil(baseGold * 6 / 5), outputQuantity: 1,
    inputs: Object.freeze(inputs.map(i => Object.freeze({ ...i }))),
});
exports.ASTERFALL_COMPONENT_PROCESSING = Object.freeze([
    component('PROCESS_EQ2_GREENWOOD_PLANK', 'woodcutting', 1, 'EQ2_GREENWOOD_PLANK', 21, 10, [{ id: 'GREENWOOD_LOG', quantity: 3 }]),
    component('PROCESS_EQ2_WISP_POLISH', 'alchemy', 1, 'EQ2_WISP_POLISH', 36, 20, [{ id: 'WISP_DUST', quantity: 2 }, { id: 'GREENWOOD_LOG', quantity: 1 }]),
    component('PROCESS_EQ2_IRONWOOD_PLANK', 'woodcutting', 7, 'EQ2_IRONWOOD_PLANK', 36, 18, [{ id: 'IRONWOOD_LOG', quantity: 3 }]),
    component('PROCESS_EQ2_WOLF_LEATHER', 'tailoring', 8, 'EQ2_WOLF_LEATHER', 42, 35, [{ id: 'WOLF_PELT', quantity: 3 }]),
    component('PROCESS_EQ2_IRONWOOD_FASTENING', 'smithing', 8, 'EQ2_IRONWOOD_FASTENING', 48, 45, [{ id: 'ASTER_IRON_INGOT', quantity: 1 }, { id: 'IRONWOOD_FANG', quantity: 1 }, { id: 'EQ2_IRONWOOD_PLANK', quantity: 1 }]),
]);
/** Exact regional graph bills; provisional budgets, not source grants. */
exports.REGIONAL_COMPONENT_PROCESSING = Object.freeze([
    component('PROCESS_EQ2_TREATED_DUNEWOOD', 'woodcutting', 26, 'EQ2_TREATED_DUNEWOOD', 75, 45, [{ id: 'DUNEWOOD', quantity: 4 }]),
    component('PROCESS_EQ2_SHELL_LAMINATE', 'smithing', 30, 'EQ2_SHELL_LAMINATE', 100, 75, [{ id: 'EQ2_SUNSCAR_SCALE', quantity: 2 }, { id: 'SUNSTONE_INGOT', quantity: 2 }, { id: 'EQ2_TREATED_DUNEWOOD', quantity: 1 }]),
    component('PROCESS_EQ2_DUNE_ARMOR_LINING', 'tailoring', 26, 'EQ2_DUNE_ARMOR_LINING', 100, 65, [{ id: 'EQ2_DUNE_CLOTH', quantity: 2 }, { id: 'EQ2_SUNSCAR_LEATHER', quantity: 1 }]),
    component('PROCESS_EQ2_FEATHER_FLETCHING', 'tailoring', 35, 'EQ2_FEATHER_FLETCHING', 90, 60, [{ id: 'EQ2_ASH_FEATHER', quantity: 2 }, { id: 'EQ2_DUNE_FIBRE', quantity: 3 }]),
    component('PROCESS_EQ2_GLASSBOUND_RIVETS', 'smithing', 37, 'EQ2_GLASSBOUND_RIVETS', 120, 100, [{ id: 'SUNSTONE_INGOT', quantity: 2 }, { id: 'EQ2_GLASSBOUND_PLATE', quantity: 1 }]),
    component('PROCESS_EQ2_HARDENED_SUNSCAR_LEATHER', 'tailoring', 34, 'EQ2_HARDENED_SUNSCAR_LEATHER', 135, 105, [{ id: 'EQ2_SUNSCAR_LEATHER', quantity: 2 }, { id: 'CHARBARK', quantity: 2 }, { id: 'EQ2_GLASSBOUND_DUST', quantity: 1 }]),
    component('PROCESS_EQ2_MIRAGE_THREAD', 'tailoring', 36, 'EQ2_MIRAGE_THREAD', 125, 95, [{ id: 'EQ2_DUNE_FIBRE', quantity: 4 }, { id: 'EQ2_MIRAGE_ESSENCE', quantity: 1 }, { id: 'MIRAGE_BLOOM', quantity: 1 }]),
    component('PROCESS_EQ2_AMBER_FOCUS', 'smithing', 36, 'EQ2_AMBER_FOCUS', 130, 110, [{ id: 'AMBERGLASS', quantity: 2 }, { id: 'EQ2_GLASSBOUND_DUST', quantity: 2 }, { id: 'EQ2_MIRAGE_ESSENCE', quantity: 1 }]),
    component('PROCESS_EQ2_REED_BINDING', 'tailoring', 32, 'EQ2_REED_BINDING', 85, 55, [{ id: 'SAFFRON_REED', quantity: 2 }, { id: 'EQ2_DUNE_FIBRE', quantity: 3 }]),
    component('PROCESS_EQ2_VENOM_TREATED_GRIP', 'alchemy', 33, 'EQ2_VENOM_TREATED_GRIP', 100, 75, [{ id: 'SCORPION_VENOM', quantity: 1 }, { id: 'EQ2_SUNSCAR_LEATHER', quantity: 1 }, { id: 'CHARBARK', quantity: 1 }]),
    component('PROCESS_EQ2_DUNE_BOWSTRING', 'tailoring', 26, 'EQ2_DUNE_BOWSTRING', 80, 55, [{ id: 'EQ2_DUNE_FIBRE', quantity: 3 }, { id: 'SUNSCALE', quantity: 2 }]),
    component('PROCESS_EQ2_DUNE_RESIN', 'alchemy', 26, 'EQ2_DUNE_RESIN', 65, 45, [{ id: 'SUNSCALE', quantity: 2 }, { id: 'DUNEWOOD', quantity: 1 }]),
    component('PROCESS_EQ2_WHITEPINE_PLANK', 'woodcutting', 46, 'EQ2_WHITEPINE_PLANK', 120, 85, [{ id: 'WHITEPINE_LOG', quantity: 4 }]),
    component('PROCESS_EQ2_RIMEWOLF_LEATHER', 'tailoring', 47, 'EQ2_RIMEWOLF_LEATHER', 135, 105, [{ id: 'EQ2_RIMEWOLF_HIDE', quantity: 3 }]),
    component('PROCESS_EQ2_INSULATED_LINING', 'tailoring', 50, 'EQ2_INSULATED_LINING', 160, 130, [{ id: 'EQ2_SNOWHORN_FUR', quantity: 3 }, { id: 'EQ2_FROSTCLOTH', quantity: 1 }]),
    component('PROCESS_EQ2_FROSTIRON_FASTENING', 'smithing', 47, 'EQ2_FROSTIRON_FASTENING', 165, 135, [{ id: 'FROSTIRON_INGOT', quantity: 1 }, { id: 'EQ2_RIMEWOLF_LEATHER', quantity: 1 }]),
    component('PROCESS_EQ2_WINTER_OIL', 'alchemy', 48, 'EQ2_WINTER_OIL', 115, 90, [{ id: 'WINTERMINT', quantity: 2 }, { id: 'WHITEPINE_LOG', quantity: 1 }]),
    component('PROCESS_EQ2_SALT_TEMPERED_PLATE', 'smithing', 48, 'EQ2_SALT_TEMPERED_PLATE', 190, 170, [{ id: 'FROSTIRON_INGOT', quantity: 2 }, { id: 'EQ2_FROSTSALT', quantity: 1 }, { id: 'EQ2_WINTER_OIL', quantity: 1 }]),
    component('PROCESS_EQ2_SALT_CURED_LEATHER', 'tailoring', 48, 'EQ2_SALT_CURED_LEATHER', 180, 160, [{ id: 'EQ2_RIMEWOLF_LEATHER', quantity: 2 }, { id: 'EQ2_FROSTSALT', quantity: 1 }, { id: 'EQ2_WINTER_OIL', quantity: 1 }]),
    component('PROCESS_EQ2_RIMEFANG_CLASP', 'smithing', 47, 'EQ2_RIMEFANG_CLASP', 160, 150, [{ id: 'EQ2_RIME_FANG', quantity: 1 }, { id: 'FROSTIRON_INGOT', quantity: 1 }]),
    component('PROCESS_EQ2_RIMEFANG_FOCUS', 'tailoring', 54, 'EQ2_RIMEFANG_FOCUS', 180, 160, [{ id: 'EQ2_RIME_FANG', quantity: 1 }, { id: 'EQ2_RIME_ESSENCE', quantity: 1 }, { id: 'EQ2_FROSTCLOTH', quantity: 1 }]),
    component('PROCESS_EQ2_INSIGNIA_SETTING', 'smithing', 50, 'EQ2_INSIGNIA_SETTING', 175, 155, [{ id: 'EQ2_FROSTBOUND_INSIGNIA', quantity: 1 }, { id: 'FROSTIRON_INGOT', quantity: 1 }]),
    component('PROCESS_EQ2_HORN_INLAY', 'smithing', 46, 'EQ2_HORN_INLAY', 155, 140, [{ id: 'EQ2_SNOWHORN_HORN', quantity: 1 }, { id: 'EQ2_WHITEPINE_PLANK', quantity: 1 }]),
    component('PROCESS_EQ2_RIMECAP_FOCUS', 'tailoring', 54, 'EQ2_RIMECAP_FOCUS', 190, 170, [{ id: 'EQ2_RIMECAP_HEART', quantity: 1 }, { id: 'EQ2_RIME_ESSENCE', quantity: 1 }, { id: 'EQ2_FROSTFLAX_WEAVE', quantity: 1 }]),
]);
const allProcessing = Object.freeze([...exports.TRAINING_RECIPES.map(f => Object.freeze({ ...f, inputs: Object.freeze([Object.freeze({ id: f.input, quantity: f.quantity })]) })), ...exports.SMITHING_PROCESSING_RECIPES, ...exports.ASTERFALL_COMPONENT_PROCESSING, ...exports.REGIONAL_COMPONENT_PROCESSING]);
const processingById = new Map(allProcessing.map(r => [r.id, r]));
if (processingById.size !== 39 || new Set(allProcessing.map(r => r.output)).size !== 39)
    throw Error('eq2_processing_duplicate_recipe');
function processingRecipe(id) {
    return processingById.get(id);
}
