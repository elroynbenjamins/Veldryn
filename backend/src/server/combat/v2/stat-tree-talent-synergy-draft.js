"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TALENT_CHANNEL_CAPS = exports.TALENT_SYNERGY_VERSION = void 0;
exports.talentSynergyBreakdownDraft = talentSynergyBreakdownDraft;
exports.talentSynergyTotalDraft = talentSynergyTotalDraft;
/** Candidate synergy math. Pure, source-separated, never a gem custody token.
 * The strongest distinct source contributes fully; others contribute 50%.
 * Duplicate observations of one source never stack. Caps are per channel,
 * NOT per node. A verified gem contribution consumes the shared headroom first.
 * No equipped gems may enter the current private engine until reconciled.
 */
exports.TALENT_SYNERGY_VERSION = 'mastery-synergy-draft-20261215';
exports.TALENT_CHANNEL_CAPS = Object.freeze({
    outgoing_damage: .25, critical_damage: .30, penetration: .15,
    stacking_speed: .08, damage_reduction: .18, missing_hp_heal_multiplier: .25,
    ramping_periodic_damage: .20, armor_to_shield_multiplier: .20,
    secondary_shield: .12, secondary_heal: .10, other_skill_cooldown_reduction: .22,
});
const finite = (n) => Number.isFinite(n) && n >= 0;
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function talentSynergyBreakdownDraft(rows, cap, verifiedGem = 0) {
    if (!finite(cap) || !finite(verifiedGem))
        return { total: 0, contributions: [] };
    const unique = new Map();
    for (const r of rows) {
        if (typeof r.sourceId !== 'string' || !r.sourceId || !finite(r.amount) || r.amount <= 0)
            continue;
        unique.set(r.sourceId, Math.max(unique.get(r.sourceId) ?? 0, r.amount));
    }
    const ordered = [...unique].map(([sourceId, amount]) => ({ sourceId, amount })).sort((a, b) => b.amount - a.amount || order(a.sourceId, b.sourceId));
    let remaining = Math.max(0, cap - verifiedGem);
    const contributions = [];
    for (let i = 0; i < ordered.length && remaining > 0; i++) {
        const r = ordered[i], amount = Math.min(remaining, r.amount * (i === 0 ? 1 : .5));
        if (amount > 0) {
            contributions.push({ sourceId: r.sourceId, amount });
            remaining = Math.max(0, remaining - amount);
        }
    }
    return { total: contributions.reduce((n, r) => n + r.amount, 0), contributions };
}
function talentSynergyTotalDraft(rows, cap, verifiedGem = 0) {
    return talentSynergyBreakdownDraft(rows, cap, verifiedGem).total;
}
