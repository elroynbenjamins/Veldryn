"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIMPLIFIED_SYNC_RULESET_V2 = void 0;
exports.listSimplifiedPartySynchronizationsQA = listSimplifiedPartySynchronizationsQA;
exports.planSimplifiedPartySynchronizationQA = planSimplifiedPartySynchronizationQA;
/** Disabled, versioned synchronization projection for simplified stat policy.
 * The old encounter authority and persisted rule identity are untouched.
 * Scoped healing, shielding and DoT effects are not universal Ability Power.
 */
const party_synchronization_1 = require("./party-synchronization");
exports.SIMPLIFIED_SYNC_RULESET_V2 = 'party-sync-v2-simplified-stats-review-1';
const cap = (stat) => stat === 'speed_pct' ? 1000 : (0, party_synchronization_1.partySynchronizationCapBpsV2)(stat);
function listSimplifiedPartySynchronizationsQA() {
    return (0, party_synchronization_1.listPartySynchronizationsV2)().map(pair => {
        const bonuses = [];
        for (const [stat, bps] of pair.bonuses) {
            // Divine Pursuit retains the authored 3% cadence investment. The old
            // relative evasion-rating bonus is replaced, not added as four points.
            if (stat === 'evasion_rating_pct') {
                if (pair.id !== 'divine_pursuit' || bps !== 400 || !pair.bonuses.some(([k, v]) => k === 'haste_pct' && v === 300))
                    throw Error('simplified_sync_unreviewed_evasion');
                continue;
            }
            if (stat === 'haste_pct') {
                if (!['divine_pursuit', 'phantom_curse'].includes(pair.id) || bps !== 300)
                    throw Error('simplified_sync_unreviewed_haste');
                bonuses.push(['speed_pct', bps]);
            }
            else if (stat === 'armor_penetration_pct') {
                if (!((pair.id === 'steel_vanguard' && bps === 400) || (pair.id === 'shattering_force' && bps === 500)))
                    throw Error('simplified_sync_unreviewed_penetration');
                bonuses.push(['penetration_pct', bps]);
            }
            else
                bonuses.push([stat, bps]);
        }
        if (new Set(bonuses.map(([stat]) => stat)).size !== bonuses.length)
            throw Error('simplified_sync_duplicate_pair_stat');
        return { ...pair, bonuses };
    });
}
function planSimplifiedPartySynchronizationQA(mode, roster) {
    // Reuse verified roster validation and current link scaling, but aggregate
    // canonical stats BEFORE capping. Never sum independently capped aliases.
    const original = (0, party_synchronization_1.planPartySynchronizationV2)(mode, roster);
    const catalogue = new Map(listSimplifiedPartySynchronizationsQA().map(p => [p.id, p]));
    const raw = {};
    const active = original.active.map(p => {
        const row = catalogue.get(p.id);
        if (!row)
            throw Error('simplified_sync_missing_pair');
        const bonuses = row.bonuses.map(([stat, bps]) => {
            const scaled = Math.floor(bps * original.scalePercent / 100);
            raw[stat] = (raw[stat] ?? 0) + scaled;
            return [stat, scaled];
        });
        return { ...p, bonuses };
    });
    const totalsBps = {};
    const cappedStats = [];
    for (const [stat, bps] of Object.entries(raw)) {
        const cappedBps = Math.min(cap(stat), bps);
        totalsBps[stat] = cappedBps;
        if (bps > cappedBps)
            cappedStats.push({ stat, rawBps: bps, cappedBps, discardedBps: bps - cappedBps });
    }
    return { ...original, ruleset: exports.SIMPLIFIED_SYNC_RULESET_V2, previousRuleset: original.ruleset, active, totalsBps, cappedStats: cappedStats.sort((a, b) => a.stat.localeCompare(b.stat)),
        requiresSharedSpeedProjection: true, requiresUniversalWardPenetration: true, cpApproved: false };
}
