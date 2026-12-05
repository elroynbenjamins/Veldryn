"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.companionBalancedBaseStats = companionBalancedBaseStats;
exports.companionVerifiedHousingStatMultiplier = companionVerifiedHousingStatMultiplier;
exports.companionInvestmentMultiplier = companionInvestmentMultiplier;
exports.buildCompanionCombatant = buildCompanionCombatant;
exports.buildOwnedCompanionCombatant = buildOwnedCompanionCombatant;
exports.companionAbilityTargetHint = companionAbilityTargetHint;
const content_1 = require("./content");
const COMMON_MAX_INVESTMENT_MULTIPLIER = 1.50;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const ROLE_ANCHORS = {
    damage: { hp: 180, power: 22, defense: 12, attackSpeed: 2.0 },
    tank: { hp: 260, power: 14, defense: 24, attackSpeed: 2.6 },
    support: { hp: 150, power: 12, defense: 10, attackSpeed: 2.2 },
};
/**
 * Legacy Combat Unit content already encoded rarity through raw stats. The expanded
 * Companion system also encodes rarity through level ceiling/scaling, so raw stat
 * variance is compressed around a role anchor before progression is applied.
 * This preserves identity (fast/slow, sturdy/frail) without double-dipping rarity.
 */
function companionBalancedBaseStats(def) {
    const a = ROLE_ANCHORS[def.role], b = def.baseStats;
    return {
        hp: a.hp * clamp(b.hp / a.hp, .95, 1.05),
        power: a.power * clamp(b.power / a.power, .95, 1.05),
        defense: a.defense * clamp(b.defense / a.defense, .95, 1.05),
        attackSpeed: a.attackSpeed * clamp(b.attackSpeed / a.attackSpeed, .90, 1.10),
    };
}
/** Runtime Housing stats are bounded to the maximum verified Master Quarters bonus. */
function companionVerifiedHousingStatMultiplier(progress) {
    return clamp(Number.isFinite(progress.housingStatMultiplier) ? progress.housingStatMultiplier : 1, 1, 1.03);
}
/** Level scaling carries the systematic rarity advantage. */
function companionInvestmentMultiplier(def, progress) {
    const max = content_1.COMPANION_RARITY_MAX_LEVEL[def.rarity];
    const endpoint = COMMON_MAX_INVESTMENT_MULTIPLIER * content_1.COMPANION_RARITY_TARGET[def.rarity];
    const fraction = max <= 1 ? 1 : clamp((progress.level - 1) / (max - 1), 0, 1);
    return 1 + (endpoint - 1) * fraction;
}
function identityModifiers(def, progress) {
    const base = def.identity ?? {}, bond = progress.bondTraitUnlocked ? (base.bond ?? {}) : {};
    const mul = (key) => (base[key] ?? 1) * (bond[key] ?? 1);
    const add = (key) => (base[key] ?? 0) + (bond[key] ?? 0);
    const resonance = progress.bondLevel >= 6;
    const damageResonance = resonance && def.role === 'damage' ? 1.015 : 1, tankResonance = resonance && def.role === 'tank' ? 1.015 : 1, supportResonance = resonance && def.role === 'support' ? 1.015 : 1;
    return { basicDamageMultiplier: mul('basicDamageMultiplier') * damageResonance, defenseMultiplier: mul('defenseMultiplier') * tankResonance, activeDamageMultiplier: mul('activeDamageMultiplier') * damageResonance, activeHealMultiplier: mul('activeHealMultiplier') * supportResonance, activeShieldMultiplier: mul('activeShieldMultiplier') * tankResonance, activeCooldownMultiplier: mul('activeCooldownMultiplier'), mitigationMultiplier: mul('mitigationMultiplier') * tankResonance, utilityMultiplier: mul('utilityMultiplier') * supportResonance, hasteBonus: add('hasteBonus'), activeReflectPct: add('activeReflectPct'), activeExecuteBonus: add('activeExecuteBonus') };
}
function techniqueEffects(progress) { const t = progress.selectedTechniqueId ? (0, content_1.companionTechnique)(progress.selectedTechniqueId) : undefined; return t?.companionId === progress.companionId ? t.effects : []; }
function effectValue(progress, kind) { return techniqueEffects(progress).filter(x => x.kind === kind).reduce((sum, x) => sum + x.value, 0); }
function resolvedTarget(def, ctx) {
    const wanted = ctx.mode === 'character_assist' ? def.active.targeting.assistTarget : def.active.targeting.standaloneTarget;
    if (wanted === 'owner')
        return { target: 'lowest_hp_ally', exactTargetId: ctx.ownerId };
    return { target: wanted };
}
function balancedActiveCoeff(def, progress) {
    const raw = def.active.baseCoeff + def.active.perLevelCoeff * Math.max(0, progress.level - 1);
    // Large legacy damage-coefficient jumps used to be part of rarity. Compress them
    // so abilities keep identity while the new rarity budget remains the main tier edge.
    return def.active.effectKind === 'damage' ? 1 + (raw - 1) * .25 : raw;
}
/** Short status effects shared across authored companion signatures. They use
 * normal engine statuses and short durations, so they cannot become permanent
 * boss debuffs or unbounded passive stat multipliers. */
function companionSignatureEffects(id) {
    switch (id) {
        case 'UNIT_001': return [{ kind: 'debuff', value: -.035, durationMs: 5000, tag: 'damage_done' }];
        case 'UNIT_002': return [{ kind: 'buff', value: -.02, durationMs: 4000, tag: 'damage_taken' }];
        case 'UNIT_003': return [{ kind: 'hot', coeff: .005, tickMs: 2000, durationMs: 4000, tag: 'silver_current' }];
        case 'UNIT_004': return [{ kind: 'debuff', value: .035, durationMs: 5000, tag: 'damage_taken' }];
        case 'UNIT_006': return [{ kind: 'buff', value: -.025, durationMs: 5000, tag: 'damage_taken' }];
        case 'UNIT_008': return [{ kind: 'cleanse', tag: 'dawn_pinion' }];
        case 'UNIT_009': return [{ kind: 'debuff', value: .03, durationMs: 5000, tag: 'damage_taken' }];
        case 'UNIT_010': return [{ kind: 'debuff', value: .035, durationMs: 7000, tag: 'damage_taken' }];
        case 'UNIT_011': return [{ kind: 'debuff', value: .03, durationMs: 6000, tag: 'crit_taken' }];
        case 'EVT_UNIT_009': return [{ kind: 'buff', value: -.025, durationMs: 4000, tag: 'damage_taken' }];
        case 'EVT_UNIT_012': return [{ kind: 'debuff', value: .025, durationMs: 5000, tag: 'damage_taken' }];
        default: return [];
    }
}
function engineEffects(def, progress, context) {
    const identity = identityModifiers(def, progress), levelCoeff = balancedActiveCoeff(def, progress), tDamage = effectValue(progress, 'damage'), tHeal = effectValue(progress, 'heal_strength'), tShield = effectValue(progress, 'shield_strength');
    const signature = companionSignatureEffects(def.id);
    switch (def.active.effectKind) {
        case 'damage': return [{ kind: 'damage', coeff: Math.max(.05, levelCoeff * (1 + tDamage) * identity.activeDamageMultiplier), executeBelowHpPct: .30, executeBonus: Math.min(.30, effectValue(progress, 'execute') + identity.activeExecuteBonus), ...(def.id === 'UNIT_009' ? { bonusVsDebuffed: .12 } : {}), tag: 'companion_active' }, ...signature];
        case 'shield': return [{ kind: 'shield', coeff: Math.max(.01, levelCoeff * (1 + tShield) * identity.activeShieldMultiplier), shieldReflectPct: Math.min(.30, effectValue(progress, 'reflect') + identity.activeReflectPct), tag: 'companion_active' }, ...signature];
        case 'heal': return [{ kind: 'heal', coeff: Math.max(.02, levelCoeff * (1 + tHeal) * identity.activeHealMultiplier), tag: 'companion_active' }, ...signature];
        case 'interrupt': return [{ kind: 'damage', coeff: Math.max(.50, levelCoeff * .9), tag: 'companion_active' }, { kind: 'interrupt', coeff: 1, tag: 'companion_interrupt' }];
        case 'mitigation': return [{ kind: 'buff', value: -Math.max(.01, levelCoeff * identity.mitigationMultiplier), durationMs: 5000, tag: 'damage_taken' }];
        case 'utility':
        default:
            // Support utility must affect a real engine modifier, not a decorative tag.
            if (def.id === 'UNIT_012')
                return [{ kind: 'buff', value: clamp(.05 * identity.utilityMultiplier * (1 + tDamage), .03, .07), durationMs: 6000, tag: 'damage_done' }];
            if (def.role === 'support' && context.mode !== 'character_assist')
                return [{ kind: 'heal', coeff: clamp(levelCoeff * .18, .035, .08) * (1 + tHeal) * identity.activeHealMultiplier * identity.utilityMultiplier, tag: 'companion_utility' }];
            return def.role === 'support' ? [{ kind: 'buff', value: clamp(levelCoeff * identity.utilityMultiplier, .03, .07), durationMs: 5000, tag: 'damage_done' }] : [{ kind: 'damage', coeff: Math.max(.05, levelCoeff * identity.activeDamageMultiplier), tag: 'companion_active' }];
    }
}
function buildCompanionCombatant(def, progress, context) {
    if (progress.companionId !== def.id)
        throw new Error('companion_progress_definition_mismatch');
    const base = companionBalancedBaseStats(def), identity = identityModifiers(def, progress), scale = companionInvestmentMultiplier(def, progress), synergy = clamp(context.teamSynergyMultiplier ?? 1, 1, 1.06), hasteBonus = clamp(context.teamHasteBonus ?? 0, 0, .06), cooldownChange = effectValue(progress, 'cooldown'), target = resolvedTarget(def, context);
    const bond = progress.bondTraitUnlocked ? 1.03 : 1, ascension = 1 + progress.ascensionTier * .006, mastery = Math.min(1.05, Math.max(1, Number.isFinite(progress.masteryStatMultiplier) ? progress.masteryStatMultiplier : 1)), derived = scale * synergy * bond * ascension * mastery * companionVerifiedHousingStatMultiplier(progress);
    const maxHp = Math.round(base.hp * derived), attackPower = Number((base.power * derived).toFixed(2));
    // Standalone Tank/Support coefficients represent percentages/utility in source
    // content. Calibrate healingPower to companion-scale HP so shields/heals matter in
    // companion-only combat without inflating character-assist output.
    const standalone = context.mode !== 'character_assist';
    const healingPower = standalone ? (def.role === 'support' ? maxHp * 2.5 : def.role === 'tank' ? maxHp * 2 : attackPower * .35) : base.power * (def.role === 'support' ? .9 : .35) * derived;
    const ability = { id: def.active.id, name: def.active.name, cooldownMs: Math.max(3000, Math.round(def.active.cooldownMs * identity.activeCooldownMultiplier * (1 + cooldownChange))), castTimeMs: 0, target: def.active.effectKind === 'interrupt' ? 'interruptible_casting_enemy' : def.id === 'UNIT_008' ? 'lowest_hp_ally_with_dot' : target.target, exactTargetId: target.exactTargetId, effects: engineEffects(def, progress, context), priority: def.role === 'support' ? 85 : def.role === 'tank' ? 80 : 70, aiCondition: def.active.effectKind === 'interrupt' ? 'target_casting' : def.id === 'UNIT_008' ? 'ally_below_50_or_dot' : def.active.effectKind === 'heal' ? 'ally_below_80' : 'always', tags: ['combat_companion', def.role, context.mode, ...techniqueEffects(progress).map(x => `technique:${x.kind}:${x.value}`)] };
    return { id: def.id, name: def.name, team: 'players', role: def.role, level: progress.level, stats: { maxHp, attackPower, healingPower: Number(healingPower.toFixed(2)), defense: Number((base.defense * derived * identity.defenseMultiplier * (1 + clamp(effectValue(progress, 'defense'), -.15, .15))).toFixed(2)), accuracy: Math.min(.98, .84 + progress.level * .002), evasion: Math.min(.22, .04 + (def.role === 'damage' ? .03 : 0)), critChance: def.role === 'damage' ? .10 : .05, critMultiplier: 1.5, haste: Math.min(.45, .04 + hasteBonus + identity.hasteBonus + Math.max(0, 2.5 - base.attackSpeed) * .03 + clamp(effectValue(progress, 'haste'), -.15, .15)) }, basicAttackMs: Math.max(850, Math.round(base.attackSpeed * 1000)), basicAttackCoeff: (def.role === 'damage' ? .72 : def.role === 'tank' ? .46 : .40) * identity.basicDamageMultiplier, abilities: [ability], tags: ['combat_companion', def.rarity, def.originId, context.mode] };
}
function buildOwnedCompanionCombatant(progress, context) { const def = (0, content_1.companionServerDefinition)(progress.companionId); if (!def)
    throw new Error('unknown_companion'); return buildCompanionCombatant(def, progress, context); }
function companionAbilityTargetHint(combatant) { return combatant.abilities[0]?.exactTargetId; }
