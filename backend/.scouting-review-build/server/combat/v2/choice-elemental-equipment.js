"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCompiledElementalGearV2 = exports.COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS = exports.COMBINED_ELEMENTAL_DAMAGE_CAP_BPS = exports.ELEMENTAL_GEAR_CAP_BPS = exports.ELEMENTS = exports.ELEMENTAL_EQUIPMENT_VERSION = void 0;
exports.compileElementalGearV2 = compileElementalGearV2;
/** Private 2.0 candidate equipment effects. Existing affix count is shared.
 * A stored roll is supplied by the trusted item reader, never player JSON.
 * No minting, RNG, reroll, custody verification or production registration. */
const build_contract_1 = require("./build-contract");
exports.ELEMENTAL_EQUIPMENT_VERSION = 'choice-elemental-equipment-v1';
exports.ELEMENTS = ['fire', 'ice', 'shadow', 'arcane', 'nature'];
const damageSlots = ['weapon', 'offhand', 'amulet', 'ring', 'gloves'];
const resistanceSlots = ['helmet', 'chest', 'legs', 'boots', 'cape', 'offhand', 'amulet', 'ring'];
// Candidate per-roll ranges, percentage basis points. Not an additional roll.
const ranges = { T1: [100, 200], T2: [150, 250], T3: [200, 300], T4: [250, 350], T5: [300, 400] };
exports.ELEMENTAL_GEAR_CAP_BPS = 1200;
exports.COMBINED_ELEMENTAL_DAMAGE_CAP_BPS = 2500;
exports.COMBINED_ELEMENTAL_RESISTANCE_CAP_BPS = 2000;
function fail(reason) { throw Error('choice_elemental_equipment_' + reason); }
const own = (record, key) => Object.prototype.hasOwnProperty.call(record, key);
const record = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v));
const id = (v) => typeof v === 'string' && v.trim().length > 0 && !['constructor', 'prototype', '__proto__'].includes(v);
const compiledEvidence = new WeakSet();
const isCompiledElementalGearV2 = (e) => !!e && typeof e === 'object' && compiledEvidence.has(e);
exports.isCompiledElementalGearV2 = isCompiledElementalGearV2;
function compileElementalGearV2(actorId, characterId, selected, instances, definitions, ordinary, affixPolicy, rows = {}) {
    // This review helper must not issue evidence for an ambiguous selection,
    // even when a caller bypasses the outer combined-build validator.
    if (!id(actorId) || !id(characterId) || !record(selected) || !record(instances) ||
        !record(definitions) || !record(ordinary) || !record(affixPolicy?.countsByTierRarity))
        fail('invalid_source_maps');
    const slots = new Map();
    for (const [slot, copy] of Object.entries(selected)) {
        if (!build_contract_1.GEAR_SLOTS_V2.includes(slot) || !id(copy) || slots.has(copy))
            fail('invalid_selection');
        slots.set(copy, slot);
    }
    const outgoing = {}, resistance = {};
    const sources = [];
    if (!record(rows) || Object.keys(rows).length > 10)
        fail('invalid_rows');
    for (const [key, r] of Object.entries(rows).sort(([a], [b]) => a.localeCompare(b))) {
        if (!id(key) || !own(instances, key) || !own(ordinary, key))
            fail('source_mismatch');
        const item = instances[key], def = item && id(item.itemId) && own(definitions, item.itemId) ? definitions[item.itemId] : undefined, normal = ordinary[key], slot = slots.get(key);
        if (!r || !slot || !item || !def || !normal || r.version !== exports.ELEMENTAL_EQUIPMENT_VERSION ||
            r.instanceId !== key || item.id !== key || r.itemId !== item.itemId || r.ownerCharacterId !== characterId || item.ownerCharacterId !== characterId ||
            r.tier !== item.tier || r.rarity !== item.rarity || r.quality !== item.quality || normal.instanceId !== key ||
            normal.tier !== item.tier || normal.rarity !== item.rarity || normal.quality !== item.quality || normal.slot !== slot ||
            def.itemId !== item.itemId || def.slot !== slot || def.tier !== item.tier ||
            !Number.isSafeInteger(item.quality) || item.quality < 0 || item.quality > 100 || !id(item.rarity))
            fail('source_mismatch');
        const budgetKey = r.tier + ':' + r.rarity;
        const range = own(ranges, r.tier) ? ranges[r.tier] : undefined;
        const limit = own(affixPolicy.countsByTierRarity, budgetKey) ? affixPolicy.countsByTierRarity[budgetKey] : undefined;
        if (!range || !exports.ELEMENTS.includes(r.element) || !['damage', 'resistance'].includes(r.kind) ||
            !Number.isSafeInteger(r.bps) || r.bps < range[0] || r.bps > range[1] ||
            !(r.kind === 'damage' ? damageSlots : resistanceSlots).includes(slot))
            fail('invalid_roll');
        if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || !Array.isArray(normal.affixes) ||
            normal.affixes.length + 1 > limit || Array.from(normal.affixes).some(a => !record(a)))
            fail('shared_roll_budget');
        const dest = r.kind === 'damage' ? outgoing : resistance;
        dest[r.element] = (dest[r.element] ?? 0) + r.bps;
        sources.push(Object.freeze({ ...r }));
    }
    const capped = (raw) => Object.freeze(Object.fromEntries(Object.entries(raw).map(([element, bps]) => [element, Math.min(exports.ELEMENTAL_GEAR_CAP_BPS, bps)])));
    // A legitimate loadout must remain usable when a stat cap is reached.
    // Preserve raw totals and source rows for a future inspector to explain excess.
    const evidence = Object.freeze({ actorId, characterId, sources: Object.freeze(sources), outgoing: capped(outgoing), resistance: capped(resistance), rawOutgoing: Object.freeze(outgoing), rawResistance: Object.freeze(resistance) });
    compiledEvidence.add(evidence);
    return evidence;
}
