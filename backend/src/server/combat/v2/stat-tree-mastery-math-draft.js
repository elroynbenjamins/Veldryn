"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.masteryMissingHealthFractionDraft = masteryMissingHealthFractionDraft;
exports.masteryProjectionBonusDraft = masteryProjectionBonusDraft;
exports.masteryMissingHealthBonusDraft = masteryMissingHealthBonusDraft;
exports.masteryOverhealShieldDraft = masteryOverhealShieldDraft;
exports.masteryResourceMagnitudeDraft = masteryResourceMagnitudeDraft;
const nonnegative = (v) => Number.isFinite(v) ? Math.max(0, v) : 0;
const fraction = (v) => Math.min(1, nonnegative(v));
function masteryMissingHealthFractionDraft(hp, maxHp) {
    if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0)
        return 0;
    return fraction(1 - hp / maxHp);
}
function masteryProjectionBonusDraft(row, armor, critRate) {
    if (row.trigger !== 'build_projection')
        return 0;
    const source = row.action === 'crit_rate_to_crit_damage' ? fraction(critRate) :
        row.action === 'armor_to_penetration' || row.action === 'armor_to_shield_multiplier' ? nonnegative(armor) : 0;
    return Math.min(row.cap, source * row.value);
}
function masteryMissingHealthBonusDraft(row, hp, maxHp) {
    if (row.action !== 'missing_hp_heal_multiplier' && row.action !== 'missing_hp_damage_multiplier')
        return 0;
    return Math.min(row.cap, row.value * masteryMissingHealthFractionDraft(hp, maxHp));
}
function masteryOverhealShieldDraft(row, attemptedHeal, effectiveHeal, recipientMaxHp) {
    if (row.action !== 'overheal_to_shield' || !Number.isFinite(recipientMaxHp) || recipientMaxHp <= 0 ||
        !Number.isFinite(attemptedHeal) || !Number.isFinite(effectiveHeal) || effectiveHeal < 0 || effectiveHeal > attemptedHeal)
        return 0;
    return Math.floor(Math.min(nonnegative(attemptedHeal - effectiveHeal) * row.value, recipientMaxHp * row.cap));
}
function masteryResourceMagnitudeDraft(row, spent, maxStacks) {
    if (row.trigger !== 'resource_spend' || !Number.isSafeInteger(spent) || !Number.isSafeInteger(maxStacks) ||
        spent <= 0 || spent > maxStacks || maxStacks <= 0)
        return 0;
    return Math.min(row.cap, spent * row.value);
}
