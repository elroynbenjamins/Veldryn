"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENEMY_V2_MAX_SHIELD_RATIO = exports.ENEMY_V2_MAX_DOT_STACKS_PER_SOURCE = void 0;
exports.applyEnemyV2Periodic = applyEnemyV2Periodic;
exports.applyEnemyV2Modifier = applyEnemyV2Modifier;
exports.enemyV2AllowedShieldAmount = enemyV2AllowedShieldAmount;
/**
 * Experimental Enemy 2.0 status policies shared with the Classes V2 engine.
 * Only a server-issued, snapshot-bound authority in the SECOND simulator
 * parameter enables these rules. CombatInput JSON never selects the ruleset.
 * Existing legacy/Q-mode statuses and shields remain unchanged.
 */
exports.ENEMY_V2_MAX_DOT_STACKS_PER_SOURCE = 3;
exports.ENEMY_V2_MAX_SHIELD_RATIO = .10;
function applyEnemyV2Periodic(existing, next) {
    const cappedDot = next.kind === 'dot' && (next.tag === 'bleed' || next.tag === 'poison');
    const cappedHot = next.kind === 'hot' && next.tag === 'regeneration';
    if (!cappedDot && !cappedHot)
        return { entries: [...existing, next], refreshed: false, activeStacks: 1 };
    const matches = existing.map((entry, index) => ({ entry, index }))
        .filter(({ entry }) => entry.sourceId === next.sourceId && entry.tag === next.tag && entry.kind === next.kind);
    const cap = cappedHot ? 1 : exports.ENEMY_V2_MAX_DOT_STACKS_PER_SOURCE;
    if (matches.length < cap)
        return {
            entries: [...existing, next], refreshed: false, activeStacks: matches.length + 1,
        };
    // Refresh earliest expiry; keep insertion position for deterministic replay.
    const oldest = matches.reduce((first, candidate) => candidate.entry.expiresAt < first.entry.expiresAt ||
        (candidate.entry.expiresAt === first.entry.expiresAt && candidate.index < first.index) ? candidate : first);
    const entries = [...existing];
    entries[oldest.index] = next;
    return { entries, refreshed: true, activeStacks: cap };
}
function applyEnemyV2Modifier(existing, next) {
    // Reapplying a timed effect from the same source refreshes it rather than
    // granting infinite multiplicative buffs/debuffs. Different sources stack.
    const index = existing.findIndex(entry => entry.sourceId === next.sourceId && entry.tag === next.tag && entry.kind === next.kind);
    if (index < 0)
        return { entries: [...existing, next], refreshed: false, activeStacks: 1 };
    const entries = [...existing];
    entries[index] = next;
    return { entries, refreshed: true, activeStacks: 1 };
}
function enemyV2AllowedShieldAmount(maxHp, currentShield, requested) {
    if (!Number.isFinite(maxHp) || maxHp <= 0 || !Number.isFinite(currentShield) || !Number.isFinite(requested))
        return 0;
    const cap = Math.max(0, maxHp) * exports.ENEMY_V2_MAX_SHIELD_RATIO;
    return Math.max(0, Math.min(requested, cap - Math.max(0, currentShield)));
}
