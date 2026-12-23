"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.splitAegisGrantReview = splitAegisGrantReview;
exports.createGemMasteryProvenanceReview = createGemMasteryProvenanceReview;
const finite = (n) => Number.isFinite(n) && n >= 0;
const fail = () => { throw Error('private_gem_mastery_provenance'); };
function splitAegisGrantReview(authored, granted) {
    if (!finite(authored) || !finite(granted))
        return fail();
    const native = Math.min(authored, granted);
    return { native, bonus: granted - native };
}
function createGemMasteryProvenanceReview() {
    const baseRemaining = new Map(), untimed = [];
    function recordTimedAegis(segmentId, authored, granted) {
        if (!segmentId || baseRemaining.has(segmentId))
            return fail();
        const split = splitAegisGrantReview(authored, granted);
        if (granted > 0)
            baseRemaining.set(segmentId, split.native);
        return split;
    }
    function consumeTimedAegis(segmentId, before, after) {
        if (!finite(before) || !finite(after) || after > before)
            return fail();
        const base = baseRemaining.get(segmentId);
        if (base === undefined || base > before + 1e-7)
            return fail();
        const amount = Math.min(base, before - after), remaining = Math.max(0, base - amount);
        if (after > 0)
            baseRemaining.set(segmentId, remaining);
        else
            baseRemaining.delete(segmentId);
        return { amount, depleted: amount > 0 && remaining <= 1e-7 };
    }
    function forgetTimedAegis(segmentId) { baseRemaining.delete(segmentId); }
    function grantUntimed(recipientId, kind, amount) {
        if (!recipientId || !finite(amount) || !['aegis_bonus', 'sustenance'].includes(kind))
            return fail();
        if (amount > 0)
            untimed.push({ recipientId, kind, remaining: amount });
    }
    function untimedHp(recipientId, kind) {
        return untimed.filter(r => r.recipientId === recipientId && (!kind || r.kind === kind)).reduce((n, r) => n + r.remaining, 0);
    }
    function absorbUntimed(recipientId, externalPool, totalAbsorbed) {
        if (!finite(externalPool) || !finite(totalAbsorbed))
            return fail();
        const owned = untimedHp(recipientId);
        if (owned > externalPool + 1e-7)
            return fail();
        // Only absorption left after the ordinary external pool may consume
        // an untimed gem bonus. Timed absorption remains the gem ledger's job.
        let left = Math.min(owned, Math.max(0, totalAbsorbed - Math.max(0, externalPool - owned)));
        const consumed = left;
        for (const row of untimed) {
            if (left <= 0)
                break;
            if (row.recipientId !== recipientId)
                continue;
            const amount = Math.min(left, row.remaining);
            row.remaining -= amount;
            left -= amount;
        }
        for (let i = untimed.length - 1; i >= 0; i--)
            if (untimed[i].remaining <= 0)
                untimed.splice(i, 1);
        return consumed;
    }
    return Object.freeze({ recordTimedAegis, consumeTimedAegis, forgetTimedAegis, grantUntimed, untimedHp, absorbUntimed });
}
