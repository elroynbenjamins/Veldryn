"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareRegionalBossCounterplayV2 = prepareRegionalBossCounterplayV2;
const enemy_v2_prototype_1 = require("../enemy-v2-prototype");
/**
 * Development-only, opt-in regional boss kits. No current dungeon calls this.
 * Preserve the published encounter ID, name, level, stats and legacy skills.
 * The authoritative server must select a ruleset for a NEW, frozen encounter.
 */
const MARK = 'enemy-v2:boss-profile:regional-2';
const cast = (id, name, cooldownMs, castTimeMs, priority, target, effects, interruptible = false) => ({
    id, name, cooldownMs, castTimeMs, priority, target, effects, interruptible,
});
function ward(boss, pct) { return Math.round(boss.stats.maxHp * pct); }
const v2Phase = (id, name, hpPct, target, effects) => ({ id, name, hpPct, target, effects });
function authored(boss) {
    switch (boss.id) {
        case 'BOSS_EXP_SOLAR': return {
            id: boss.id, name: 'The Buried Heliarch',
            abilities: [
                cast('SOLAR_V2_SUNFALL', 'Sunfall', 19000, 1800, 91, 'all_enemies', [
                    { kind: 'damage', coeff: .48, damageType: 'fire' },
                    { kind: 'dot', coeff: .06, damageType: 'fire', tag: 'burn', durationMs: 4000, tickMs: 2000 },
                    { kind: 'debuff', tag: 'damage_taken', value: .04, durationMs: 4000 },
                ], true),
            ],
            phases: [
                v2Phase('SOLAR_V2_PHASE_70', 'Solar Ascendance', .70, 'self', [
                    { kind: 'shield', flat: ward(boss, .04) },
                    { kind: 'buff', tag: 'damage_done', value: .04, durationMs: 6000 },
                ]),
                v2Phase('SOLAR_V2_PHASE_35', 'Cracked Corona', .35, 'self', [
                    { kind: 'buff', tag: 'damage_done', value: .08, durationMs: 18000 },
                    { kind: 'debuff', tag: 'damage_taken', value: .12, durationMs: 4500 },
                ]),
            ],
        };
        case 'BOSS_EXP_SPHINX': return {
            id: boss.id, name: 'The Veiled Sphinx',
            abilities: [
                cast('SPHINX_V2_MIRAGE', 'Mirage Veil', 23000, 1200, 74, 'self', [
                    { kind: 'shield', flat: ward(boss, .035), shieldReflectPct: .09 },
                ]),
            ],
            phases: [
                v2Phase('SPHINX_V2_PHASE_70', 'Three Reflections', .70, 'self', [
                    { kind: 'shield', flat: ward(boss, .03), shieldReflectPct: .07 },
                ]),
                v2Phase('SPHINX_V2_PHASE_35', 'True Reflection', .35, 'self', [
                    { kind: 'debuff', tag: 'damage_taken', value: .12, durationMs: 5000 },
                ]),
            ],
        };
        case 'BOSS_EXP_BELLBEAST': return {
            id: boss.id, name: 'The Bellbeast of Shiverlake',
            abilities: [
                cast('BELLBEAST_V2_SHATTER', 'Glacial Shatter', 20000, 2000, 92, 'current_target', [
                    { kind: 'damage', coeff: 1.30, damageType: 'ice', executeBelowHpPct: .40, executeBonus: .15 },
                    { kind: 'dot', coeff: .08, damageType: 'physical', tag: 'bleed',
                        durationMs: 4000, tickMs: 2000 },
                ], true),
            ],
            phases: [
                v2Phase('BELLBEAST_V2_PHASE_70', 'Resonant Ice', .70, 'self', [
                    { kind: 'shield', flat: ward(boss, .04) },
                    { kind: 'buff', tag: 'defense_pct', value: .06, durationMs: 6000 },
                ]),
                v2Phase('BELLBEAST_V2_PHASE_35', 'Shattered Horn', .35, 'self', [
                    { kind: 'buff', tag: 'damage_done', value: .09, durationMs: 18000 },
                    { kind: 'debuff', tag: 'damage_taken', value: .10, durationMs: 4500 },
                ]),
            ],
        };
        case 'BOSS_EXP_CANTOR': return {
            id: boss.id, name: 'The Frozen Cantor',
            abilities: [
                cast('CANTOR_V2_DISSONANCE', 'Deep Dissonance', 18000, 1500, 91, 'all_enemies', [
                    { kind: 'damage', coeff: .56, damageType: 'ice' },
                    { kind: 'debuff', tag: 'damage_done', value: -.07, durationMs: 4500 },
                ], true),
            ],
            phases: [
                v2Phase('CANTOR_V2_PHASE_70', 'Broken Harmony', .70, 'all_enemies', [
                    { kind: 'dot', coeff: .08, damageType: 'ice', durationMs: 6000, tickMs: 2000, tag: 'dissonance' },
                    { kind: 'debuff', tag: 'haste', value: -.05, durationMs: 5000 },
                ]),
                v2Phase('CANTOR_V2_PHASE_35', 'Final Echo', .35, 'self', [
                    { kind: 'debuff', tag: 'damage_taken', value: .12, durationMs: 4500 },
                ]),
            ],
        };
        default: return undefined;
    }
}
function prepareRegionalBossCounterplayV2(boss, ruleset) {
    if (ruleset !== enemy_v2_prototype_1.ENEMY_V2_RULESET || boss.team !== 'enemies' || !boss.boss || (boss.tags ?? []).some(tag => tag.startsWith('enemy-v2:boss-profile:')))
        return boss;
    const profile = authored(boss);
    if (!profile || boss.name !== profile.name)
        return boss;
    // No silent replacement of existing kit: preserve its identity and only add
    // experimental actions/phases for explicit 2.0-only test snapshots.
    const traitByBoss = {
        BOSS_EXP_SOLAR: 'searing_exposure',
        BOSS_EXP_SPHINX: 'mirage_reflection',
        BOSS_EXP_BELLBEAST: 'rending_frost',
        BOSS_EXP_CANTOR: 'chilling_dissonance',
    };
    return { ...boss, abilities: [...boss.abilities, ...profile.abilities],
        phases: profile.phases, tags: [...(boss.tags ?? []), MARK,
            'enemy-v2:boss-trait:' + traitByBoss[boss.id]] };
}
