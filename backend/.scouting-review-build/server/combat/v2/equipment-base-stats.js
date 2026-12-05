"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveVerifiedEquipmentBaseV2 = resolveVerifiedEquipmentBaseV2;
const skill_catalog_1 = require("./skill-catalog");
const keys = [
    'maxHp', 'attackPower', 'healingPower', 'defense', 'accuracy', 'evasion', 'critChance', 'critMultiplier', 'haste',
];
const round = (n) => Math.round(n * 1e6) / 1e6;
const validNumber = (x) => typeof x === 'number' && Number.isFinite(x);
function allowedStats(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record))
        throw Error('combat_v2_invalid_item_primary_stats');
    const selected = Object.keys(record);
    if (selected.length < 1 || selected.length > 2 || selected.some(k => !keys.includes(k)) ||
        selected.some(k => !validNumber(record[k]) ||
            (record[k] ?? 0) <= 0))
        throw Error('combat_v2_item_must_have_one_or_two_positive_base_stats');
    return selected;
}
function assertActor(actor, classId) {
    if (actor.team !== 'players' || !actor.combatV2 ||
        !actor.tags?.includes('combat-v2-class-base-only') ||
        actor.tags.includes('combat-v2-gear-base-resolved') ||
        (actor.classId !== skill_catalog_1.CLASS_NAMES_V2[classId] && actor.classId !== classId))
        throw Error('combat_v2_class_only_actor_required');
    if (keys.some(key => !validNumber(actor.stats[key]) || actor.stats[key] < 0) ||
        actor.stats.maxHp <= 0 || actor.stats.critMultiplier < 1)
        throw Error('combat_v2_invalid_class_stat_baseline');
}
/** Pure additive base-stats pass; does not mutate an actor or instance. */
function resolveVerifiedEquipmentBaseV2(actor, classId, characterId, requestedBySlot, validated, instances, definitions, policy, serverEnabled = false) {
    if (!serverEnabled)
        return { actor, sources: [], classLevelStats: actor.stats, equipmentStats: {} };
    assertActor(actor, classId);
    if (!validated.valid)
        throw Error('combat_v2_invalid_build_for_gear_base');
    if (!characterId)
        throw Error('combat_v2_invalid_verified_character');
    for (const key of keys) {
        const ceiling = policy.ceilings[key];
        if (!validNumber(ceiling) || ceiling <= 0)
            throw Error('combat_v2_missing_approved_base_stat_ceiling:' + key);
    }
    const totals = {};
    const used = new Set();
    const sources = [];
    for (const [slot, id] of Object.entries(requestedBySlot)) {
        if (!id || used.has(id))
            throw Error('combat_v2_duplicate_equipped_instance');
        used.add(id);
        const entry = instances[id];
        if (!entry || entry.id !== id || entry.ownerCharacterId !== characterId)
            throw Error('combat_v2_base_gear_instance_not_owned');
        const def = definitions[entry.itemId];
        if (!def || def.itemId !== entry.itemId || def.slot !== slot ||
            def.tier !== entry.tier || !/^T[1-5]$/.test(def.tier))
            throw Error('combat_v2_invalid_authoritative_base_definition');
        // Equipment/Crafting 2.0 may persist FINAL rolled base stats, which this
        // authoritative resolver would otherwise multiply a second time.
        // Never infer the raw authored base from a pre-scaled crafting receipt.
        if (def.statSource === 'craft-frozen-pre-scaled-v2' ||
            def.rarityAndQualityAlreadyApplied === true ||
            def.sourceSchema === 'eq2-cv2-exact-source-v1')
            throw Error('combat_v2_crafting_pre_scaled_item_requires_exact_adapter');
        if (def.statSource !== undefined && def.statSource !== 'authored-unscaled-v2' ||
            def.rarityAndQualityAlreadyApplied !== undefined &&
                def.rarityAndQualityAlreadyApplied !== false ||
            def.sourceSchema !== undefined && def.sourceSchema !== 'authored-unscaled-v2')
            throw Error('combat_v2_unapproved_equipment_source_provenance');
        if (!Number.isSafeInteger(entry.quality) || entry.quality < 0 || entry.quality > 100)
            throw Error('combat_v2_invalid_item_quality');
        const rarity = policy.rarityMultipliers[entry.rarity];
        const quality = policy.qualityMultiplier(entry.quality);
        if (!validNumber(rarity) || rarity <= 0 || rarity > 10 || !validNumber(quality) || quality <= 0 || quality > 10)
            throw Error('combat_v2_missing_approved_rarity_quality_multiplier');
        const statKeys = allowedStats(def.primaryStats);
        const scaled = {};
        for (const key of statKeys) {
            const increase = round(def.primaryStats[key] * rarity * quality);
            if (!validNumber(increase) || increase <= 0)
                throw Error('combat_v2_invalid_scaled_equipment_stat');
            scaled[key] = increase;
            totals[key] = round((totals[key] ?? 0) + increase);
        }
        sources.push({
            instanceId: id, itemId: entry.itemId, tier: entry.tier, rarity: entry.rarity,
            quality: entry.quality, scaledStats: scaled,
        });
    }
    const stats = { ...actor.stats };
    for (const key of keys) {
        const value = round(actor.stats[key] + (totals[key] ?? 0));
        if (!validNumber(value) || value > policy.ceilings[key])
            throw Error('combat_v2_base_equipment_exceeds_approved_stat_ceiling:' + key);
        stats[key] = value;
    }
    return {
        actor: { ...actor, stats, tags: [...actor.tags, 'combat-v2-gear-base-resolved'] },
        sources, classLevelStats: { ...actor.stats }, equipmentStats: totals,
    };
}
