"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.advanceTalentChargeDraft = advanceTalentChargeDraft;
exports.primeTalentChargeDraft = primeTalentChargeDraft;
exports.takeTalentChargeDraft = takeTalentChargeDraft;
const merge = (a, b, p) => Math.min(p.cap, p.additive ? a + b : Math.max(a, b));
function advanceTalentChargeDraft(state, now, action, policy) {
    if (state.active && state.active.expiresAt <= now)
        delete state.active;
    if (state.pending && state.pending.expiresAt <= now)
        delete state.pending;
    const pending = state.pending;
    if (pending && action > pending.primedAction) {
        state.active = { ...pending, amount: merge(state.active?.amount ?? 0, pending.amount, policy) };
        delete state.pending;
    }
}
function primeTalentChargeDraft(state, now, action, amount, durationMs, policy) {
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(durationMs) || durationMs <= 0)
        return false;
    advanceTalentChargeDraft(state, now, action, policy);
    if ((state.active?.primedAction ?? -1) > action || (state.pending?.primedAction ?? -1) > action)
        return false;
    // Old charge remains available for the rest of this action. The refresh
    // becomes eligible only on a later action.
    if (state.active && state.active.primedAction < action) {
        state.pending = { amount: merge(state.pending?.amount ?? 0, amount, policy), expiresAt: now + durationMs, primedAction: action };
    }
    else {
        state.active = { amount: merge(state.active?.amount ?? 0, amount, policy), expiresAt: now + durationMs, primedAction: action };
    }
    return true;
}
function takeTalentChargeDraft(state, now, action, policy) {
    advanceTalentChargeDraft(state, now, action, policy);
    if (!state.active || state.active.primedAction >= action)
        return 0;
    const amount = state.active.amount;
    delete state.active;
    return amount;
}
