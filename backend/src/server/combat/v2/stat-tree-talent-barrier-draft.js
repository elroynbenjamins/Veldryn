"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createTalentBarrierLedgerDraft = createTalentBarrierLedgerDraft;
exports.projectTalentBarrierReplayDraft = projectTalentBarrierReplayDraft;
exports.readTalentBarrierEventsDraft = readTalentBarrierEventsDraft;
exports.talentBarrierDisplayDraft = talentBarrierDisplayDraft;
exports.summarizeTalentBarrierReplayDraft = summarizeTalentBarrierReplayDraft;
const finite = (n) => Number.isFinite(n) && n >= 0;
const key = (r) => JSON.stringify([r.targetId, r.ownerId, r.sourceId]);
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function createTalentBarrierLedgerDraft(emit) {
    const rows = new Map();
    function event(kind, now, row, amount) { emit({ ...row, kind, atMs: now, amount }); }
    function expire(now, alive = () => true) {
        for (const [k, row] of rows) {
            if (row.expiresAt <= now || !alive(row.targetId)) {
                rows.delete(k);
                event(row.expiresAt <= now ? 'expired' : 'recipient_lost', now, { ...row, remaining: 0 }, row.remaining);
            }
        }
    }
    function available(targetId, now, through = now) {
        if (!finite(now) || !finite(through) || through < now)
            return 0;
        let amount = 0;
        for (const r of rows.values())
            if (r.targetId === targetId && r.expiresAt > through)
                amount += r.remaining;
        return amount;
    }
    function grant(now, ownerId, targetId, sourceId, requested, durationMs, capHp) {
        if (![now, requested, durationMs, capHp].every(finite) || durationMs <= 0 || requested <= 0 || !ownerId || !targetId || !sourceId || !Number.isFinite(now + durationMs))
            return 0;
        expire(now);
        const k = key({ ownerId, targetId, sourceId }), prior = rows.get(k);
        const other = available(targetId, now) - (prior?.remaining ?? 0);
        const amount = Math.max(0, Math.min(requested, capHp - other));
        if (amount <= 0)
            return 0;
        if (prior) {
            rows.delete(k);
            event('replaced', now, { ...prior, remaining: 0 }, prior.remaining);
        }
        const row = { ownerId, targetId, sourceId, remaining: amount, expiresAt: now + durationMs };
        rows.set(k, row);
        event('granted', now, row, amount);
        return amount;
    }
    function absorb(now, targetId, requested) {
        if (!finite(now) || !finite(requested) || requested <= 0)
            return 0;
        expire(now);
        let left = requested;
        // Preserve grant ordering (same as the original secondary ledger).
        for (const [k, row] of rows) {
            if (left <= 0)
                break;
            if (row.targetId !== targetId)
                continue;
            const amount = Math.min(left, row.remaining), remaining = row.remaining - amount;
            if (amount <= 0)
                continue;
            const next = { ...row, remaining };
            left -= amount;
            if (remaining > 0)
                rows.set(k, next);
            else
                rows.delete(k);
            event('absorbed', now, next, amount);
        }
        return requested - left;
    }
    /** Gem priority: if an original gem grant arrives after a mastery grant,
     * release only excess mastery HP, newest grants first. This is not a hit,
     * expiry, shield break or recovery trigger. */
    function limitCapacity(now, targetId, capHp) {
        if (!finite(now) || !finite(capHp))
            throw Error('mastery_barrier_capacity');
        expire(now);
        let excess = Math.max(0, available(targetId, now) - capHp);
        for (const [k, row] of [...rows].reverse()) {
            if (excess <= 0)
                break;
            if (row.targetId !== targetId)
                continue;
            const amount = Math.min(excess, row.remaining), remaining = row.remaining - amount;
            excess -= amount;
            const next = { ...row, remaining };
            if (remaining > 0)
                rows.set(k, next);
            else
                rows.delete(k);
            event('budget_limited', now, next, amount);
        }
    }
    function snapshot(now) {
        return [...rows.values()].filter(r => r.expiresAt > now).sort((a, b) => order(key(a), key(b))).map(r => ({ ...r }));
    }
    return Object.freeze({ grant, absorb, expire, available, limitCapacity, snapshot });
}
/** Replay-only projection from authoritative lifecycle events. It uses
 * post-event remaining amounts, so no double subtraction of damage.absorbed.
 * Invalid/unrelated events are ignored by the caller's typed decoder.
 */
function projectTalentBarrierReplayDraft(events, now) {
    const rows = new Map();
    for (const e of events) {
        if (e.atMs > now)
            break;
        const k = key(e);
        if (e.remaining <= 0)
            rows.delete(k);
        else
            rows.set(k, { ownerId: e.ownerId, targetId: e.targetId, sourceId: e.sourceId, remaining: e.remaining, expiresAt: e.expiresAt });
    }
    return [...rows.values()].filter(r => r.expiresAt > now).sort((a, b) => order(key(a), key(b)));
}
const prefix = 'private_qa_mastery:barrier:';
const kinds = ['granted', 'replaced', 'absorbed', 'expired', 'recipient_lost', 'budget_limited'];
/** Read only private review lifecycle records. Ordinary native shields and
 * the aggregate absorbed damage field are not interpreted as talent shields. */
function readTalentBarrierEventsDraft(events) {
    const rows = [];
    for (const e of events) {
        if (!e.detail?.startsWith(prefix) || !e.actorId || !e.targetId || !e.abilityId?.startsWith('V2_MASTERY:'))
            continue;
        const [kind, remainingText, ...rest] = e.detail.slice(prefix.length).split(':');
        if (rest.length || !kinds.includes(kind) || e.type !== (kind === 'granted' ? 'shield' : 'passive_trigger') ||
            !remainingText || !finite(e.atMs) || e.amount === undefined || !finite(e.amount) || e.expiresAtMs === undefined || !finite(e.expiresAtMs))
            continue;
        const remaining = Number(remainingText);
        if (!finite(remaining) || kind === 'granted' && (remaining !== e.amount || remaining <= 0 || e.expiresAtMs <= e.atMs) ||
            kind !== 'granted' && kind !== 'absorbed' && kind !== 'budget_limited' && remaining !== 0)
            continue;
        rows.push({ ownerId: e.actorId, targetId: e.targetId, sourceId: e.abilityId, atMs: e.atMs, kind: kind, amount: e.amount, remaining, expiresAt: e.expiresAtMs });
    }
    return rows.sort((a, b) => a.atMs - b.atMs);
}
/** Display-ready per-recipient remaining mastery protection. The renderer
 * must add native protection separately and must not treat shields as HP. */
function talentBarrierDisplayDraft(events, targetId, now) {
    const segments = projectTalentBarrierReplayDraft(readTalentBarrierEventsDraft(events), now).filter(r => r.targetId === targetId);
    return { remaining: segments.reduce((n, r) => n + r.remaining, 0), segments };
}
/** Time with any active talent shield, rather than sum of segment lifetimes.
 * Separate received absorption from source attribution to prevent double credit. */
function summarizeTalentBarrierReplayDraft(events, targetId, durationMs) {
    const rows = readTalentBarrierEventsDraft(events).filter(r => r.targetId === targetId && r.atMs <= durationMs);
    const active = new Map();
    let cursor = 0, uptimeMs = 0, granted = 0, absorbed = 0, expired = 0, replaced = 0, budgetLimited = 0;
    const advance = (to) => {
        const latest = Math.max(cursor, ...[...active.values()].map(r => r.expiresAt));
        uptimeMs += Math.max(0, Math.min(to, latest) - cursor);
        cursor = to;
        for (const [k, r] of active)
            if (r.expiresAt <= to)
                active.delete(k);
    };
    if (!finite(durationMs))
        return { granted: 0, absorbed: 0, expired: 0, replaced: 0, budgetLimited: 0, uptimeMs: 0, uptimeFraction: 0 };
    for (const r of rows) {
        advance(r.atMs);
        if (r.kind === 'granted')
            granted += r.amount;
        else if (r.kind === 'absorbed')
            absorbed += r.amount;
        else if (r.kind === 'expired')
            expired += r.amount;
        else if (r.kind === 'replaced')
            replaced += r.amount;
        else if (r.kind === 'budget_limited')
            budgetLimited += r.amount;
        const k = key(r);
        if (r.remaining > 0)
            active.set(k, r);
        else
            active.delete(k);
    }
    advance(durationMs);
    return { granted, absorbed, expired, replaced, budgetLimited, uptimeMs, uptimeFraction: durationMs > 0 ? uptimeMs / durationMs : 0 };
}
