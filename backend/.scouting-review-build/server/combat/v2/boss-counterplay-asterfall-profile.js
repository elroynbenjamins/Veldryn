"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prepareAsterfallBossCounterplayV2 = prepareAsterfallBossCounterplayV2;
const enemy_v2_prototype_1 = require("../enemy-v2-prototype");
/**
 * First handcrafted Boss 2.0 pilot: existing Asterfall identities only.
 * Never change a live/legacy encounter snapshot. Call only when the server has
 * selected and persisted the versioned Enemy 2.0 ruleset for a NEW run.
 */
const V2_TAG = 'enemy-v2:boss-profile:asterfall-2';
function prepareAsterfallBossCounterplayV2(boss, ruleset) {
    if (ruleset !== enemy_v2_prototype_1.ENEMY_V2_RULESET || boss.team !== 'enemies' || !boss.boss ||
        (boss.tags ?? []).some(tag => tag.startsWith('enemy-v2:boss-profile:')))
        return boss;
    let abilities;
    let phases;
    switch (boss.id) {
        case 'BOSS_EXP_ROOT': {
            // Defensive phases introduce short offensive windows without invulnerability.
            abilities = [...boss.abilities, {
                    id: 'ROOT_V2_LIVING_BARK', name: 'Living Bark', cooldownMs: 28000,
                    castTimeMs: 1200, target: 'self', priority: 76,
                    effects: [{ kind: 'shield', flat: Math.round(boss.stats.maxHp * .04),
                            shieldReflectPct: .08 }],
                }];
            phases = [
                { id: 'ROOT_V2_PHASE_70', name: 'Bark Awakens', hpPct: .70, target: 'self',
                    effects: [{ kind: 'shield', flat: Math.round(boss.stats.maxHp * .04),
                            shieldReflectPct: .06 }] },
                { id: 'ROOT_V2_PHASE_35', name: 'Heart Exposed', hpPct: .35, target: 'self',
                    effects: [
                        { kind: 'buff', tag: 'damage_done', value: .10, durationMs: 14000 },
                        { kind: 'debuff', tag: 'damage_taken', value: .12, durationMs: 4000 },
                    ] },
            ];
            break;
        }
        case 'BOSS_EXP_BELL': {
            abilities = [...boss.abilities, {
                    id: 'BELL_V2_SOUL_CURSE', name: 'Soul Curse', cooldownMs: 14000,
                    castTimeMs: 1350, target: 'current_target', priority: 78,
                    effects: [
                        { kind: 'damage', coeff: .65, damageType: 'shadow' },
                        { kind: 'debuff', tag: 'damage_done', value: -.07, durationMs: 4500 },
                        { kind: 'debuff', tag: 'healing_received', value: -.10, durationMs: 4000 },
                    ],
                }, {
                    id: 'BELL_V2_VEIL_MIRROR', name: 'Veil Mirror', cooldownMs: 22000,
                    castTimeMs: 1150, target: 'self', priority: 72,
                    effects: [{ kind: 'shield', flat: Math.round(boss.stats.maxHp * .035) }],
                }];
            phases = [
                { id: 'BELL_V2_PHASE_70', name: 'Echoing Toll', hpPct: .70, target: 'all_enemies',
                    effects: [{ kind: 'damage', coeff: .34, damageType: 'shadow' },
                        { kind: 'dot', coeff: .045, damageType: 'shadow', tag: 'echo',
                            durationMs: 4000, tickMs: 2000 }] },
                { id: 'BELL_V2_PHASE_35', name: 'Shattered Veil', hpPct: .35, target: 'self',
                    effects: [{ kind: 'debuff', tag: 'damage_taken', value: .12, durationMs: 4000 }] },
            ];
            break;
        }
        default: return boss;
    }
    return { ...boss, abilities, phases, tags: [...(boss.tags ?? []), V2_TAG,
            boss.id === 'BOSS_EXP_ROOT' ? 'enemy-v2:boss-trait:reflective_bark' :
                'enemy-v2:boss-trait:weakening_hex'] };
}
