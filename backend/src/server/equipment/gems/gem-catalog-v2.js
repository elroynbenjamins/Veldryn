"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.V1_TO_V2_GEM_CONVERSION = exports.EFFECT_GEM_CLASS_AFFINITY_V2 = exports.EFFECT_GEMS_V2 = exports.STAT_GEMS_V2 = exports.GEM_GRADE_NAMES_V2 = void 0;
exports.findStatGemV2 = findStatGemV2;
exports.findEffectGemV2 = findEffectGemV2;
exports.gemItemIdV2 = gemItemIdV2;
exports.rawGemItemIdV2 = rawGemItemIdV2;
exports.validateGemCatalogV2 = validateGemCatalogV2;
exports.GEM_GRADE_NAMES_V2 = { 1: 'Cut', 2: 'Polished', 3: 'Refined', 4: 'Flawless', 5: 'Radiant' };
const vals = (a, b, c, d, e) => ({ 1: a, 2: b, 3: c, 4: d, 5: e });
// ── Stat gems: 12 → 7 ─────────────────────────────────────────────
// Standalone gems keep original values.
// Merged gems give ~70% of each constituent so 2 merged ≈ 1 of each original.
exports.STAT_GEMS_V2 = [
    { familyId: 'stat2_might', name: 'Might',
        primary: { stat: 'attack', unit: 'percent', values: vals(.01, .015, .02, .0275, .035) } },
    { familyId: 'stat2_vitality', name: 'Vitality',
        primary: { stat: 'maxHp', unit: 'percent', values: vals(.015, .02, .0275, .0375, .05) } },
    { familyId: 'stat2_fortitude', name: 'Fortitude',
        primary: { stat: 'armor', unit: 'percent', values: vals(.007, .011, .014, .019, .025) },
        secondary: { stat: 'ward', unit: 'percent', values: vals(.0035, .005, .007, .009, .011) } },
    { familyId: 'stat2_ferocity', name: 'Ferocity',
        primary: { stat: 'critRate', unit: 'percentage_point', values: vals(.0018, .0025, .0032, .0042, .0056) },
        secondary: { stat: 'critDamage', unit: 'percent', values: vals(.011, .014, .018, .025, .035) } },
    { familyId: 'stat2_sharpness', name: 'Sharpness',
        primary: { stat: 'accuracy', unit: 'percentage_point', values: vals(.003, .004, .005, .0063, .008) },
        secondary: { stat: 'penetration', unit: 'percentage_point', values: vals(.002, .0032, .0042, .0056, .007) } },
    { familyId: 'stat2_swift', name: 'Swift',
        primary: { stat: 'haste', unit: 'percent', values: vals(.005, .007, .009, .012, .015) } },
    { familyId: 'stat2_potent', name: 'Potent',
        primary: { stat: 'potency', unit: 'percent', values: vals(.005, .007, .009, .012, .014) },
        secondary: { stat: 'tenacity', unit: 'percent', values: vals(.004, .0056, .007, .009, .011) } },
];
// ── Effect gems: 20 → 14 ──────────────────────────────────────────
exports.EFFECT_GEMS_V2 = [
    // ─── Damage (6→4) ───
    { familyId: 'effect2_momentum', name: 'Momentum', category: 'damage',
        values: vals(.0015, .0019, .0023, .0028, .0033), maxEquippedCopies: 3,
        baseDescription: 'Direct attacks build stacking damage for 4s (max 5). Critical hits also grant a Haste stack for 5s (max 3).',
        resonance2: 'Maximum damage stacks becomes 6; maximum Haste stacks becomes 4.',
        resonance3: 'Both stack types decay one at a time after expiry.',
        triggerCooldownMs: 500, durationMs: 4000,
        mergedFrom: ['effect_momentum', 'effect_critical_surge'] },
    { familyId: 'effect2_execution', name: 'Execution', category: 'damage',
        values: vals(.008, .01, .012, .015, .018), maxEquippedCopies: 3,
        baseDescription: 'Increases direct and periodic damage to targets below 30% HP.',
        resonance2: 'Activation threshold becomes 35% HP.',
        resonance3: 'Total Execution bonus is 25% stronger below 15% HP.',
        mergedFrom: ['effect_execution'] },
    { familyId: 'effect2_predator', name: 'Predator', category: 'damage',
        values: vals(.006, .0075, .009, .011, .013), maxEquippedCopies: 3,
        baseDescription: 'Increases damage against Elite and Boss enemies. For the first 8s of combat, also increases all damage.',
        resonance2: 'Opening window becomes 10s; also affects minibosses and Champions.',
        resonance3: 'Refreshes opening burst once on a flagged boss phase. First hit grants +20% Predator effectiveness for 8s.',
        durationMs: 8000,
        mergedFrom: ['effect_predator', 'effect_opening_strike'] },
    { familyId: 'effect2_ruin', name: 'Ruin', category: 'damage',
        values: vals(.0025, .003, .0035, .004, .005), maxEquippedCopies: 3,
        baseDescription: 'Increases damage per different qualifying negative effect on target; max 2.',
        resonance2: 'Counts up to 3 effects.',
        resonance3: 'A fresh player Mark counts as two effects for 4s.',
        mergedFrom: ['effect_ruin'] },
    // ─── Defense (5→4) ───
    { familyId: 'effect2_bulwark', name: 'Bulwark', category: 'defense',
        values: vals(.005, .006, .0075, .009, .011), maxEquippedCopies: 3,
        baseDescription: 'Blocking or defensive abilities grant damage reduction for 4s. Taking damage builds stacking Armor and Ward (max 4).',
        resonance2: 'DR duration becomes 5s; maximum defensive stacks becomes 5.',
        resonance3: 'Successful blocks refresh DR duration. Stacks last 7s.',
        triggerCooldownMs: 750, durationMs: 4000,
        mergedFrom: ['effect_bulwark', 'effect_unyielding'] },
    { familyId: 'effect2_aegis', name: 'Aegis', category: 'defense',
        values: vals(.01, .0125, .015, .0175, .02), maxEquippedCopies: 3,
        baseDescription: 'Increases barriers generated by the player.',
        resonance2: 'Naturally expired barriers heal 5% of unused value.',
        resonance3: 'Maximum barrier cap increases by 5%.',
        mergedFrom: ['effect_aegis'] },
    { familyId: 'effect2_last_stand', name: 'Last Stand', category: 'defense',
        values: vals(.015, .019, .023, .027, .032), maxEquippedCopies: 3,
        baseDescription: 'Once per combat, dropping below 30% HP grants DR for 6s.',
        resonance2: 'Threshold becomes 35% HP.',
        resonance3: 'Duration becomes 8s.',
        durationMs: 6000,
        mergedFrom: ['effect_last_stand'] },
    { familyId: 'effect2_retaliation', name: 'Retaliation', category: 'defense',
        values: vals(.015, .019, .023, .027, .032), maxEquippedCopies: 3,
        baseDescription: 'A hit of at least 12% Max HP empowers the next damaging ability.',
        resonance2: 'Trigger threshold becomes 10% Max HP.',
        resonance3: 'Consuming Retaliation restores 1% Max HP.',
        triggerCooldownMs: 8000,
        mergedFrom: ['effect_retaliation'] },
    // ─── Support (5→3) ───
    { familyId: 'effect2_mercy', name: 'Mercy', category: 'support',
        values: vals(.035, .045, .055, .065, .075), maxEquippedCopies: 3,
        baseDescription: 'A portion of overhealing becomes an 8s barrier (cap 3% target Max HP). Direct healing also leaves a heal-over-time for 4s.',
        resonance2: 'Barrier cap becomes 4% Max HP. HoT duration becomes 6s and healing +20%.',
        resonance3: 'Barrier duration becomes 10s. Up to 2 HoTs may coexist per target.',
        durationMs: 8000,
        mergedFrom: ['effect_mercy', 'effect_renewal'] },
    { familyId: 'effect2_benediction', name: 'Benediction', category: 'support',
        values: vals(.006, .008, .01, .012, .014), maxEquippedCopies: 3,
        baseDescription: 'Support abilities grant a 10s charge empowering the next direct heal or barrier. Buffing or shielding another player also grants Potency for 6s (max 2).',
        resonance2: 'May hold 2 charges. Potency duration becomes 8s.',
        resonance3: 'Consuming a charge grants 2% Haste for 4s. Potency max stacks becomes 3.',
        durationMs: 10000,
        mergedFrom: ['effect_benediction', 'effect_shared_resolve'] },
    { familyId: 'effect2_guardians_gift', name: "Guardian's Gift", category: 'support',
        values: vals(.0025, .0035, .0045, .0055, .0065), maxEquippedCopies: 3,
        baseDescription: 'Barrier applied to another player grants them DR for 4s.',
        resonance2: 'Duration becomes 6s.',
        resonance3: 'Caster receives 50% of the DR.',
        durationMs: 4000,
        mergedFrom: ['effect_guardians_gift'] },
    // ─── Hybrid (4→3) ───
    { familyId: 'effect2_sustenance', name: 'Sustenance', category: 'hybrid',
        values: vals(.0015, .002, .0025, .003, .0035), maxEquippedCopies: 3,
        baseDescription: 'Defeating an enemy restores Max HP.',
        resonance2: 'Elite/Champion kills restore 3x.',
        resonance3: '25% of overheal becomes a barrier capped at 2% Max HP.',
        triggerCooldownMs: 3000,
        mergedFrom: ['effect_sustenance'] },
    { familyId: 'effect2_cadence', name: 'Cadence', category: 'hybrid',
        values: vals(.004, .005, .006, .0075, .009), maxEquippedCopies: 3,
        baseDescription: 'Using different abilities consecutively builds Haste (max 3). Alternating offensive and defensive/support abilities empowers the next opposite-category ability.',
        resonance2: 'Maximum Haste stacks becomes 4. Alternation window becomes 12s.',
        resonance3: 'Stacks decay one at a time. Successful alternation grants bonus Haste.',
        triggerCooldownMs: 6000, durationMs: 6000,
        mergedFrom: ['effect_battle_rhythm', 'effect_flow'] },
    { familyId: 'effect2_opportunist', name: 'Opportunist', category: 'hybrid',
        values: vals(.007, .009, .011, .013, .015), maxEquippedCopies: 3,
        baseDescription: 'Applying a new Mark/debuff/exposed/control state empowers the next direct hit within 4s.',
        resonance2: 'Per-target cooldown becomes 3s.',
        resonance3: 'A critical empowered hit extends the triggering effect by 1s once.',
        triggerCooldownMs: 4000,
        mergedFrom: ['effect_opportunist'] },
];
// ── Class affinities ───────────────────────────────────────────────
exports.EFFECT_GEM_CLASS_AFFINITY_V2 = {
    Ironwarden: ['effect2_bulwark', 'effect2_last_stand', 'effect2_retaliation', 'effect2_cadence'],
    Bastion: ['effect2_aegis', 'effect2_bulwark', 'effect2_guardians_gift', 'effect2_benediction'],
    Dreadguard: ['effect2_retaliation', 'effect2_last_stand', 'effect2_sustenance', 'effect2_execution'],
    Wayfinder: ['effect2_momentum', 'effect2_predator', 'effect2_ruin', 'effect2_opportunist'],
    Ravager: ['effect2_execution', 'effect2_predator', 'effect2_momentum', 'effect2_retaliation'],
    Hexweaver: ['effect2_ruin', 'effect2_opportunist', 'effect2_cadence', 'effect2_momentum'],
    'Knife Dancer': ['effect2_momentum', 'effect2_cadence', 'effect2_predator', 'effect2_execution'],
    Dawnkeeper: ['effect2_mercy', 'effect2_benediction', 'effect2_cadence', 'effect2_sustenance'],
    Stonecaller: ['effect2_guardians_gift', 'effect2_aegis', 'effect2_benediction', 'effect2_bulwark'],
};
// ── Conversion map: v1 → v2 ───────────────────────────────────────
// Every v1 family maps to exactly one v2 family. Grade is preserved.
exports.V1_TO_V2_GEM_CONVERSION = {
    // stat gems
    stat_might: 'stat2_might',
    stat_vitality: 'stat2_vitality',
    stat_iron: 'stat2_fortitude',
    stat_ward: 'stat2_fortitude',
    stat_precision: 'stat2_sharpness',
    stat_keen: 'stat2_ferocity',
    stat_savage: 'stat2_ferocity',
    stat_piercing: 'stat2_sharpness',
    stat_swift: 'stat2_swift',
    stat_potent: 'stat2_potent',
    stat_elusive: 'stat2_swift',
    stat_resolute: 'stat2_potent',
    // effect gems
    effect_momentum: 'effect2_momentum',
    effect_critical_surge: 'effect2_momentum',
    effect_execution: 'effect2_execution',
    effect_opening_strike: 'effect2_predator',
    effect_predator: 'effect2_predator',
    effect_ruin: 'effect2_ruin',
    effect_bulwark: 'effect2_bulwark',
    effect_unyielding: 'effect2_bulwark',
    effect_aegis: 'effect2_aegis',
    effect_last_stand: 'effect2_last_stand',
    effect_retaliation: 'effect2_retaliation',
    effect_mercy: 'effect2_mercy',
    effect_renewal: 'effect2_mercy',
    effect_benediction: 'effect2_benediction',
    effect_shared_resolve: 'effect2_benediction',
    effect_guardians_gift: 'effect2_guardians_gift',
    effect_sustenance: 'effect2_sustenance',
    effect_battle_rhythm: 'effect2_cadence',
    effect_flow: 'effect2_cadence',
    effect_opportunist: 'effect2_opportunist',
};
// ── Helpers ─────────────────────────────────────────────────────────
function findStatGemV2(familyId) { return exports.STAT_GEMS_V2.find(v => v.familyId === familyId); }
function findEffectGemV2(familyId) { return exports.EFFECT_GEMS_V2.find(v => v.familyId === familyId); }
function gemItemIdV2(familyId, grade) { return `gem:${familyId}:g${grade}`; }
function rawGemItemIdV2(familyId, grade) { return `raw_gem:${familyId}:g${grade}`; }
function validateGemCatalogV2() {
    const errors = [];
    const ids = [...exports.STAT_GEMS_V2.map(v => v.familyId), ...exports.EFFECT_GEMS_V2.map(v => v.familyId)];
    if (new Set(ids).size !== ids.length)
        errors.push('duplicate_family_id');
    if (exports.STAT_GEMS_V2.length !== 7)
        errors.push(`stat_family_count:expected_7_got_${exports.STAT_GEMS_V2.length}`);
    if (exports.EFFECT_GEMS_V2.length !== 14)
        errors.push(`effect_family_count:expected_14_got_${exports.EFFECT_GEMS_V2.length}`);
    for (const e of exports.EFFECT_GEMS_V2)
        if (e.maxEquippedCopies !== 3)
            errors.push(`${e.familyId}:max_copies`);
    const v1Keys = Object.keys(exports.V1_TO_V2_GEM_CONVERSION);
    const v2Ids = new Set(ids);
    for (const target of Object.values(exports.V1_TO_V2_GEM_CONVERSION))
        if (!v2Ids.has(target))
            errors.push(`conversion_target_missing:${target}`);
    if (v1Keys.length !== 32)
        errors.push(`conversion_map_count:expected_32_got_${v1Keys.length}`);
    return errors;
}
