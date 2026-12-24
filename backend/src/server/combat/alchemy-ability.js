"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.gearAbilityDamageMultiplier = gearAbilityDamageMultiplier;
exports.alchemyAbilityMultiplier = alchemyAbilityMultiplier;
/** Harmony tonics grant ability power: a frozen multiplier on everything a
 * combatant's own authored class abilities do (damage, including their DoT
 * ticks, heals and shields). BASIC attacks and anything not cast from the
 * combatant's own ability list never borrow it. */
/** Equipment Ability Power, damage half: direct and DoT damage from the combatant's own
 * authored class abilities, capped at +50%. Never BASIC. Heals and shields receive the
 * same gear bonus through the frozen healingPower stat instead, so never add it there. */
function gearAbilityDamageMultiplier(definition, abilityId) {
    const bonus = definition.gearAbilityDamage;
    if (!bonus || abilityId === 'BASIC' || !Number.isFinite(bonus))
        return 1;
    return definition.abilities.some(a => a.id === abilityId) ? 1 + Math.max(0, Math.min(.5, bonus)) : 1;
}
function alchemyAbilityMultiplier(definition, abilityId) {
    const ability = definition.alchemyModifiers?.ability;
    if (ability === undefined || ability === 1 || abilityId === 'BASIC')
        return 1;
    if (!Number.isFinite(ability) || ability < 1 || ability > 1.5)
        return 1;
    return definition.abilities.some(a => a.id === abilityId) ? ability : 1;
}
