"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RESOURCE_CAP_V2 = exports.RESOURCE_NAME_V2 = exports.RESOURCE_BY_CLASS_V2 = void 0;
exports.initCombatResourceV2 = initCombatResourceV2;
exports.awardCombatResourceV2 = awardCombatResourceV2;
exports.spendCombatResourceV2 = spendCombatResourceV2;
exports.consumeQueuedCombatBonusV2 = consumeQueuedCombatBonusV2;
const reactive_passive_runtime_1 = require("./reactive-passive-runtime");
exports.RESOURCE_BY_CLASS_V2 = {
    IRONWARDEN: 'guard', BASTION: 'barrier', DREADGUARD: 'dread', WAYFINDER: 'focus',
    RAVAGER: 'fury', HEXWEAVER: 'threads', KNIFE_DANCER: 'rhythm', DAWNKEEPER: 'radiance',
    STONECALLER: 'resonance',
};
exports.RESOURCE_NAME_V2 = {
    guard: 'Guard Marks', barrier: 'Barrier Layers', dread: 'Dread', focus: 'Focus',
    fury: 'Fury', threads: 'Threads', rhythm: 'Rhythm', radiance: 'Radiance', resonance: 'Resonance',
};
exports.RESOURCE_CAP_V2 = {
    guard: 3, barrier: 3, dread: 5, focus: 3, fury: 5, threads: 5, rhythm: 5, radiance: 5, resonance: 5,
};
const TRIGGERS_V2 = {
    guard: ['taunt', 'interrupt', 'shield_absorb'],
    barrier: ['shield_absorb', 'shield_granted'],
    dread: ['taunt', 'damage_taken'],
    focus: ['direct_hit'],
    fury: ['direct_hit', 'damage_taken'],
    threads: ['periodic_hit'],
    rhythm: ['direct_hit', 'evade'],
    radiance: ['effective_heal', 'shield_granted'],
    resonance: ['effective_heal', 'shield_granted'],
};
function initCombatResourceV2(def) {
    const resource = def.combatV2?.resource;
    if (def.team !== 'players' || !resource || !exports.RESOURCE_CAP_V2[resource])
        return undefined;
    return { resource, stacks: 0, maxStacks: exports.RESOURCE_CAP_V2[resource], lastEarnedAt: {}, spentTotal: 0,
        procCounters: {}, procCooldownAt: {}, pendingDamageBonus: 0, pendingCritMultiplierBonus: 0,
        pendingHealingBonus: 0, scheduledTotemAt: [] };
}
/** At most one stack per (trigger, event source, tick), avoiding multi-target / multi-hit farming. */
function awardCombatResourceV2(state, trigger, now, sourceId) {
    const v2 = state.combatV2;
    if (!v2 || !TRIGGERS_V2[v2.resource].includes(trigger) || !Number.isFinite(now) || now < 0)
        return;
    if (!sourceId || /^(GEM_|COMPANION_|V2_CAPSTONE|V2_PASSIVE|V2_TOTEM|V2_COUNTER)/.test(sourceId))
        return;
    // Source ID dedup prevents multi-target, two-hit and repeated intercepts per tick.
    const dedup = trigger + ':' + sourceId;
    if (v2.lastEarnedAt[dedup] === now)
        return;
    v2.lastEarnedAt[dedup] = now;
    if (v2.stacks >= v2.maxStacks)
        return;
    const before = v2.stacks;
    v2.stacks += 1;
    return { atMs: now, type: 'resource_gain', actorId: state.definition.id, abilityId: sourceId,
        resource: v2.resource, resourceBefore: before, resourceAfter: v2.stacks, detail: trigger };
}
/** Cast-time spend. Every spend is bounded by currently held stacks; no negatives. */
function spendCombatResourceV2(state, ability, now) {
    const v2 = state.combatV2, config = ability.combatV2;
    if (!v2 || !config?.spend)
        return { ability };
    const requested = config.spend === 'all' ? v2.stacks : Math.max(0, Math.min(v2.maxStacks, Math.floor(config.spend)));
    const spent = Math.min(v2.stacks, requested);
    if (!spent)
        return { ability };
    const before = v2.stacks;
    v2.stacks -= spent;
    v2.spentTotal += spent;
    const coeffScale = Math.min(1.6, (1 + spent * Math.max(0, Math.min(.12, config.bonusPerStack ?? .05))) *
        (0, reactive_passive_runtime_1.reactiveResourceSpendMultiplierV2)(state));
    const effects = ability.effects.map(effect => ['damage', 'shield', 'heal'].includes(effect.kind) && typeof effect.coeff === 'number'
        ? { ...effect, coeff: Math.round(effect.coeff * coeffScale * 1e6) / 1e6 } : effect);
    return { ability: { ...ability, effects }, event: {
            atMs: now, type: 'resource_spend', actorId: state.definition.id, abilityId: ability.id,
            resource: v2.resource, resourceBefore: before, resourceAfter: v2.stacks, detail: 'spent:' + spent,
        } };
}
/** Consume already primed capstone bonuses on the next eligible skill.
 * Called BEFORE this skill's resource spend, so Void Surge cannot boost
 * the very cast that initially primed it.
 */
function consumeQueuedCombatBonusV2(state, ability) {
    const v2 = state.combatV2;
    if (!v2 || !ability.effects.length)
        return ability;
    let damage = 0, crit = 0;
    const hasDirect = ability.effects.some(e => e.kind === 'damage');
    const hasHeal = ability.effects.some(e => e.kind === 'heal');
    if (hasDirect) {
        damage = v2.pendingDamageBonus;
        crit = v2.pendingCritMultiplierBonus;
        v2.pendingDamageBonus = 0;
        v2.pendingCritMultiplierBonus = 0;
    }
    const heal = hasHeal ? v2.pendingHealingBonus : 0;
    if (heal)
        v2.pendingHealingBonus = 0;
    if (!damage && !crit && !heal)
        return ability;
    const effects = ability.effects.map(e => {
        if (e.kind === 'damage') {
            return { ...e, coeff: typeof e.coeff === 'number' ? Math.round(e.coeff * (1 + damage) * 1e6) / 1e6 : e.coeff,
                critMultiplierBonus: Math.max(0, Math.min(.5, (e.critMultiplierBonus ?? 0) + crit)) };
        }
        if (e.kind === 'heal' && typeof e.coeff === 'number')
            return { ...e, coeff: Math.round(e.coeff * (1 + heal) * 1e6) / 1e6 };
        return e;
    });
    return { ...ability, effects };
}
