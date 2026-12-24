"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LAUNCH_SKILL_SHARE_TUNING = void 0;
exports.launchSkillShareTuning = launchSkillShareTuning;
exports.withLaunchSkillShare = withLaunchSkillShare;
exports.launchPlayer = launchPlayer;
exports.rootboundHeartBoss = rootboundHeartBoss;
exports.bellWardenBoss = bellWardenBoss;
const stats = (maxHp, attackPower, healingPower, defense, accuracy, evasion, critChance = .08, haste = .05) => ({ maxHp, attackPower, healingPower, defense, accuracy, evasion, critChance, critMultiplier: 1.5, haste });
const dmg = (id, name, coeff, cooldownMs, priority, extra = {}) => ({ id, name, cooldownMs, castTimeMs: 0, target: 'current_target', priority, effects: [{ kind: 'damage', coeff, damageType: 'physical' }], ...extra });
// Class-skill share of each class's damage: skills deliver 20% (tanks) to 35%
// (skill-focused damage classes) of damage, basic attacks the rest. skill scales
// every damage effect of the class's own abilities (threat per cast is kept),
// basic scales basicAttackCoeff; together they keep total damage unchanged.
// Heals and shields are the support role's job and are not moved.
// Applied once, where live players become combatants (snapshot-adapter), so
// stored/published loadouts and their hashes keep the authored kit.
exports.LAUNCH_SKILL_SHARE_TUNING = {
    Ironwarden: { skill: .526, basic: 1.29 },
    Bastion: { skill: .625, basic: 1.176 },
    Dreadguard: { skill: .55, basic: 1.30 },
    Wayfinder: { skill: .516, basic: 1.861 },
    Ravager: { skill: .469, basic: 1.944 },
    Hexweaver: { skill: .636, basic: 1.444 },
    'Knife Dancer': { skill: .53, basic: 1.912 },
    Dawnkeeper: { skill: .909, basic: 1.045 },
    Stonecaller: { skill: .778, basic: 1.125 },
};
const GAME_CLASS_LAUNCH_NAMES = {
    IRONWARDEN: 'Ironwarden', BASTION: 'Bastion', DREADGUARD: 'Dreadguard', WAYFINDER: 'Wayfinder', RAVAGER: 'Ravager',
    HEXWEAVER: 'Hexweaver', KNIFE_DANCER: 'Knife Dancer', DAWNKEEPER: 'Dawnkeeper', STONECALLER: 'Stonecaller',
};
function launchSkillShareTuning(classId) {
    return exports.LAUNCH_SKILL_SHARE_TUNING[GAME_CLASS_LAUNCH_NAMES[classId] ?? classId];
}
function tuneSkillShare(classId, abilities) {
    const k = launchSkillShareTuning(classId)?.skill ?? 1;
    return abilities.map(ability => ({ ...ability, effects: ability.effects.map(effect => effect.kind === 'damage' || effect.kind === 'dot'
            ? { ...effect, coeff: effect.coeff === undefined ? effect.coeff : effect.coeff * k, ...(effect.kind === 'damage' && effect.threatMultiplier !== undefined ? { threatMultiplier: effect.threatMultiplier / k } : {}) }
            : effect) }));
}
/** Moves each class's damage split to its skill-share target (total unchanged). */
function withLaunchSkillShare(definition) {
    const tuning = launchSkillShareTuning(definition.classId ?? '');
    if (!tuning)
        return definition;
    return { ...definition, basicAttackCoeff: definition.basicAttackCoeff * tuning.basic, abilities: tuneSkillShare(definition.classId, definition.abilities) };
}
function launchPlayer(classId, level = 25) {
    const scale = level / 25;
    const common = { team: 'players', level, basicAttackMs: 2400, basicAttackCoeff: .70 };
    const make = (name, role, s, abilities) => ({ id: `P_${classId}`, classId, name, ...common, role, stats: s, abilities });
    switch (classId) {
        case 'Ironwarden': return make('Ironwarden', 'tank', stats(5200 * scale, 420 * scale, 180 * scale, 1500 * scale, 680, 180, .05, .03), [
            { id: 'IW_TAUNT', name: 'Rune Challenge', cooldownMs: 9000, castTimeMs: 0, target: 'current_target', priority: 95, effects: [{ kind: 'taunt', value: 500 }, { kind: 'damage', coeff: .55, threatMultiplier: 4 }] },
            { id: 'IW_WARD', name: 'Oathwall', cooldownMs: 12000, castTimeMs: 0, target: 'self', priority: 90, aiCondition: 'self_below_50', effects: [{ kind: 'shield', coeff: 2.4 }] },
            dmg('IW_BASH', 'Rune Bash', 1.05, 6500, 70, { target: 'interruptible_casting_enemy', effects: [{ kind: 'damage', coeff: 1.05, threatMultiplier: 2.2 }, { kind: 'interrupt' }], aiCondition: 'target_casting' })
        ]);
        // Newer solo tanks retain their relative base HP/ATK/DEF budgets against
        // Ironwarden (164/155,14/15,20/19 and 150/155,17/15,17/19).
        case 'Bastion': return make('Bastion', 'tank', stats(5200 * 164 / 155 * scale, 420 * 14 / 15 * scale, 180 * scale, 1500 * 20 / 19 * scale, 680, 180, .05, .03), [
            { id: 'BT_CHALLENGE', name: 'Bastion Challenge', cooldownMs: 9000, castTimeMs: 0, target: 'current_target', priority: 95, effects: [{ kind: 'taunt', value: 500 }, { kind: 'damage', coeff: .45, threatMultiplier: 4 }] },
            { id: 'BT_FORTRESS', name: 'Layered Fortress', cooldownMs: 12000, castTimeMs: 0, target: 'self', priority: 90, aiCondition: 'self_below_50', effects: [{ kind: 'shield', coeff: 2.7 }] },
            dmg('BT_REBUFF', 'Fortress Rebuff', .8, 7500, 70, { target: 'interruptible_casting_enemy', effects: [{ kind: 'damage', coeff: .8, threatMultiplier: 2.2 }, { kind: 'interrupt' }], aiCondition: 'target_casting' })
        ]);
        case 'Dreadguard': return make('Dreadguard', 'tank', stats(5200 * 150 / 155 * scale, 420 * 17 / 15 * scale, 180 * scale, 1500 * 17 / 19 * scale, 680, 180, .05, .03), [
            { id: 'DG_CHALLENGE', name: 'Dread Challenge', cooldownMs: 9000, castTimeMs: 0, target: 'current_target', priority: 95, effects: [{ kind: 'taunt', value: 500 }, { kind: 'damage', coeff: .75, threatMultiplier: 4 }] },
            { id: 'DG_SUSTAIN', name: 'Grim Resolve', cooldownMs: 6500, castTimeMs: 0, target: 'self', priority: 90, aiCondition: 'self_below_50', effects: [{ kind: 'heal', coeff: 3 }] },
            dmg('DG_BIND', 'Binding Chain', .95, 6500, 70, { target: 'interruptible_casting_enemy', effects: [{ kind: 'damage', coeff: .95, threatMultiplier: 2.2 }, { kind: 'interrupt' }], aiCondition: 'target_casting' })
        ]);
        case 'Dawnkeeper': return make('Dawnkeeper', 'support', stats(3600 * scale, 300 * scale, 720 * scale, 820 * scale, 720, 230, .07, .08), [
            { id: 'DK_HEAL', name: 'Dawn Mend', cooldownMs: 4200, castTimeMs: 500, target: 'lowest_hp_ally', priority: 100, aiCondition: 'ally_below_50', effects: [{ kind: 'heal', coeff: 1.25 }] },
            { id: 'DK_HOT', name: 'Sunthread', cooldownMs: 8000, castTimeMs: 0, target: 'threatened_ally', priority: 80, aiCondition: 'ally_below_80_or_targeted', effects: [{ kind: 'hot', coeff: .34, durationMs: 6000, tickMs: 2000 }] },
            dmg('DK_SMITE', 'Sun Smite', .75, 5500, 40)
        ]);
        case 'Stonecaller': return make('Stonecaller', 'support', stats(4100 * scale, 340 * scale, 570 * scale, 1050 * scale, 690, 190, .06, .04), [
            { id: 'SC_SHIELD', name: 'Resonant Armor', cooldownMs: 7000, castTimeMs: 0, target: 'threatened_ally', priority: 90, aiCondition: 'ally_below_80_or_targeted', effects: [{ kind: 'shield', coeff: 1.1 }] },
            { id: 'SC_HEAL', name: 'River Stone', cooldownMs: 6500, castTimeMs: 0, target: 'lowest_hp_ally', priority: 85, aiCondition: 'ally_below_50', effects: [{ kind: 'heal', coeff: .8 }] },
            dmg('SC_THUNDER', 'Thunder Totem', .95, 6000, 55, { effects: [{ kind: 'damage', coeff: .95, damageType: 'nature' }, { kind: 'debuff', tag: 'damage_taken', value: .05, durationMs: 4000 }] })
        ]);
        case 'Wayfinder': return make('Wayfinder', 'damage', stats(3300 * scale, 610 * scale, 100, 700 * scale, 810, 270, .15, .10), [dmg('WF_QUARRY', 'Perfect Quarry', 1.75, 7000, 90), dmg('WF_SHOT', 'Windshot', 1.10, 4500, 70)]);
        case 'Ravager': return make('Ravager', 'damage', stats(4000 * scale, 650 * scale, 80, 900 * scale, 700, 160, .12, .05), [dmg('RV_CRUSH', 'Crush Guard', 1.60, 6500, 85, { effects: [{ kind: 'damage', coeff: 1.6 }, { kind: 'debuff', tag: 'damage_taken', value: .08, durationMs: 5000 }] }), dmg('RV_SWING', 'Titan Swing', 1.15, 4200, 65)]);
        case 'Hexweaver': return make('Hexweaver', 'damage', stats(3000 * scale, 650 * scale, 120, 620 * scale, 790, 250, .13, .09), [
            { id: 'HX_CURSE', name: 'Black Thread', cooldownMs: 6500, castTimeMs: 0, target: 'current_target', priority: 90, effects: [{ kind: 'damage', coeff: .70, damageType: 'shadow' }, { kind: 'dot', coeff: .30, damageType: 'shadow', durationMs: 6000, tickMs: 2000 }, { kind: 'debuff', tag: 'damage_taken', value: .04, durationMs: 6000 }] },
            { id: 'HX_NEEDLE', name: 'Arcane Needle', cooldownMs: 4500, castTimeMs: 0, target: 'current_target', priority: 75, effects: [{ kind: 'damage', coeff: 1.25, damageType: 'arcane' }] }
        ]);
        case 'Knife Dancer': return make('Knife Dancer', 'damage', stats(3150 * scale, 640 * scale, 70, 660 * scale, 800, 330, .18, .14), [dmg('KD_LOOP', 'Scarlet Loop', 1.35, 5000, 85), dmg('KD_FEINT', 'Feintstep', 1.0, 3800, 75)]);
        default: throw new Error(`unknown_class:${classId}`);
    }
}
function rootboundHeartBoss(level = 25) {
    return { id: 'BOSS_EXP_ROOT', name: 'Rootbound Heart', team: 'enemies', role: 'enemy', level, boss: true, basicAttackMs: 2700, basicAttackCoeff: .82, stats: stats(42000, 520, 0, 1000, 720, 120, .05, .02), abilities: [
            { id: 'ROOT_SLAM', name: 'Root Slam', cooldownMs: 8000, castTimeMs: 1000, target: 'current_target', priority: 80, interruptible: false, effects: [{ kind: 'damage', coeff: 1.5, damageType: 'nature' }] },
            { id: 'BRIAR_PULSE', name: 'Briar Pulse', cooldownMs: 11000, castTimeMs: 1400, target: 'all_enemies', priority: 90, interruptible: true, effects: [{ kind: 'damage', coeff: .78, damageType: 'nature' }, { kind: 'dot', coeff: .16, damageType: 'nature', durationMs: 6000, tickMs: 2000 }] },
            { id: 'THORN_RAGE', name: 'Thorn Rage', cooldownMs: 18000, castTimeMs: 0, target: 'self', priority: 70, effects: [{ kind: 'buff', tag: 'damage_done', value: .12, durationMs: 7000 }] }
        ], phases: [
            { id: 'ROOT_PHASE_60', hpPct: .60, target: 'all_enemies', effects: [{ kind: 'damage', coeff: .38, damageType: 'nature' }, { kind: 'dot', coeff: .10, damageType: 'nature', durationMs: 6000, tickMs: 2000 }] },
            { id: 'ROOT_PHASE_30', hpPct: .30, target: 'self', effects: [{ kind: 'buff', tag: 'damage_done', value: .20, durationMs: 30000 }] }
        ] };
}
function bellWardenBoss(level = 25) {
    return { id: 'BOSS_EXP_BELL', name: 'Bell-Warden', team: 'enemies', role: 'enemy', level, boss: true, basicAttackMs: 2500, basicAttackCoeff: .78, stats: stats(39000, 500, 0, 960, 740, 150, .06, .03), abilities: [
            { id: 'BELL_TOLL', name: 'Funeral Toll', cooldownMs: 9500, castTimeMs: 1600, target: 'all_enemies', priority: 95, interruptible: true, effects: [{ kind: 'damage', coeff: .88, damageType: 'shadow' }] },
            { id: 'WARDEN_STRIKE', name: 'Warden Strike', cooldownMs: 6500, castTimeMs: 500, target: 'current_target', priority: 75, effects: [{ kind: 'damage', coeff: 1.42, damageType: 'physical' }] },
        ], phases: [
            { id: 'BELL_PHASE_50', hpPct: .50, target: 'all_enemies', effects: [{ kind: 'damage', coeff: .52, damageType: 'shadow' }, { kind: 'debuff', tag: 'damage_taken', value: .08, durationMs: 8000 }] }
        ] };
}
