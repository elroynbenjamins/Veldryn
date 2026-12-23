"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emptyBattleRhythmReviewV2 = exports.emptyBenedictionReviewV2 = exports.emptyRetaliationReviewV2 = exports.emptyEffectStackReviewV2 = exports.EFFECT_TRIGGER_REVIEW_V2 = void 0;
exports.reviewPredatorHitV2 = reviewPredatorHitV2;
exports.reviewGuardianBarrierV2 = reviewGuardianBarrierV2;
exports.reviewUnyieldingDamageV2 = reviewUnyieldingDamageV2;
exports.reviewSustenanceKillV2 = reviewSustenanceKillV2;
exports.reviewAegisBarrierV2 = reviewAegisBarrierV2;
exports.reviewMercyBarrierV2 = reviewMercyBarrierV2;
exports.reviewGemBarrierAbsorptionV2 = reviewGemBarrierAbsorptionV2;
exports.reviewGemBarrierExpiryV2 = reviewGemBarrierExpiryV2;
exports.reviewGemBarrierRemoveV2 = reviewGemBarrierRemoveV2;
exports.reviewOpportunistApplicationV2 = reviewOpportunistApplicationV2;
exports.reviewOpportunistHitV2 = reviewOpportunistHitV2;
exports.reviewBulwarkTriggerV2 = reviewBulwarkTriggerV2;
exports.reviewEffectStackTransitionV2 = reviewEffectStackTransitionV2;
exports.reviewExecutionDamageV2 = reviewExecutionDamageV2;
exports.reviewOpeningStrikeV2 = reviewOpeningStrikeV2;
exports.reviewRuinDamageV2 = reviewRuinDamageV2;
exports.reviewRetaliationTakenV2 = reviewRetaliationTakenV2;
exports.reviewRetaliationHitV2 = reviewRetaliationHitV2;
exports.reviewLastStandV2 = reviewLastStandV2;
exports.reviewBenedictionActionV2 = reviewBenedictionActionV2;
exports.reviewRenewalApplyV2 = reviewRenewalApplyV2;
exports.reviewRenewalTicksV2 = reviewRenewalTicksV2;
exports.reviewBattleRhythmActionV2 = reviewBattleRhythmActionV2;
exports.EFFECT_TRIGGER_REVIEW_V2 = 'effect-trigger-boundaries-review-v2-20261126';
const fail = (why) => { throw Error('effect_trigger_review_' + why); };
const finite = (x) => Number.isFinite(x) && x >= 0;
function group(g, family) {
    if (g.familyId !== family || g.runtimeEnabled !== false || ![1, 2, 3].includes(g.resonance) ||
        g.copies !== g.resonance || !finite(g.totalValue) || g.totalValue <= 0)
        fail('scope');
    return g;
}
/** Eligibility is resonance-specific; first successful hit opens a
 * target-scoped window for subsequent hits. One window per target. */
function reviewPredatorHitV2(g, target, now, windows, successful) {
    group(g, 'effect_predator');
    if (!target.id || !finite(now))
        fail('predator_input');
    const eligible = target.boss || target.tags.includes('elite') ||
        (g.resonance >= 2 && target.tags.some(t => t === 'miniboss' || t === 'champion'));
    const existing = windows.find(w => w.targetId === target.id);
    const boosted = eligible && g.resonance === 3 && !!existing && existing.expiresAt > now;
    const next = eligible && successful && g.resonance === 3 && !existing ?
        [...windows, { targetId: target.id, expiresAt: now + 8000 }] : [...windows];
    return { eligible, bonus: eligible ? g.totalValue * (boosted ? (g.nativeFamilyId === 'effect2_predator' ? 1.2 : 1.25) : 1) : 0, windows: next, boosted };
}
/** One contribution per caster/recipient, including caster's shared
 * reduction. Refresh on successful nonzero ally barrier. Different
 * sources remain distinct; no unbounded repeated same-source stacking. */
function reviewGuardianBarrierV2(g, casterId, recipientId, now, granted, entries) {
    group(g, 'effect_guardians_gift');
    if (!casterId || !recipientId || !finite(now) || !finite(granted))
        fail('guardian_input');
    const active = entries.filter(e => e.expiresAt > now);
    if (casterId === recipientId || granted === 0)
        return active;
    const put = (recipient, value) => {
        const prior = active.findIndex(e => e.casterId === casterId && e.recipientId === recipient);
        const next = { casterId, recipientId: recipient, value, expiresAt: now + (g.resonance >= 2 ? 6000 : 4000) };
        if (prior >= 0)
            active[prior] = next;
        else
            active.push(next);
    };
    put(recipientId, g.totalValue);
    if (g.resonance === 3)
        put(casterId, g.totalValue * .5);
    return active;
}
function reviewUnyieldingDamageV2(g, now, damage, state, armor, ward) {
    group(g, 'effect_unyielding');
    if (![now, damage, armor, ward, state.readyAt].every(finite))
        fail('unyielding_input');
    const expiries = state.expiries.filter(t => t > now);
    let readyAt = state.readyAt;
    if (damage > 0 && now >= readyAt) {
        if (expiries.length < (g.resonance >= 2 ? 5 : 4))
            expiries.push(now + (g.resonance === 3 ? 7000 : 5000));
        readyAt = now + 750;
    }
    const fraction = expiries.length * g.totalValue;
    return { state: { expiries, readyAt }, fraction, armor: armor * (1 + fraction), ward: ward * (1 + fraction) };
}
/** Sustenance must not reduce an already larger barrier pool. The cap
 * limits this gem's added barrier, not the preexisting shield. */
function reviewSustenanceKillV2(g, now, readyAt, maxHp, hp, shield, eligibleElite) {
    group(g, 'effect_sustenance');
    if (![now, readyAt, maxHp, hp, shield].every(finite) || maxHp <= 0 || hp > maxHp)
        fail('sustenance_input');
    if (now < readyAt)
        return { hp, shield, readyAt, heal: 0, barrier: 0 };
    const amount = maxHp * g.totalValue * (g.resonance >= 2 && eligibleElite ? 3 : 1);
    const heal = Math.min(maxHp - hp, amount);
    const barrier = g.resonance === 3 ? Math.min(Math.max(0, maxHp * .02 - shield), (amount - heal) * .25) : 0;
    return { hp: hp + heal, shield: shield + barrier, readyAt: now + 3000, heal, barrier };
}
function validateBarrierRows(rows) {
    if (new Set(rows.map(r => r.id)).size !== rows.length ||
        rows.some(r => !r.id || !r.casterId || !r.recipientId || !finite(r.remaining) || r.remaining <= 0 ||
            !finite(r.expiresAt) || ![0, .05].includes(r.expiryHealFraction) ||
            (r.origin !== 'aegis_authored' && r.origin !== 'mercy') ||
            (r.origin === 'mercy' && r.expiryHealFraction !== 0)))
        fail('barrier_rows');
}
function grantBarrier(g, origin, id, casterId, recipientId, now, requested, cap, duration, externalShield, rows, expiryHealFraction) {
    validateBarrierRows(rows);
    if (!id || !casterId || !recipientId || rows.some(r => r.id === id) ||
        ![now, requested, cap, duration, externalShield].every(finite) || duration <= 0 ||
        rows.some(r => r.expiresAt <= now))
        fail('barrier_grant_input');
    const existing = externalShield + rows.filter(r => r.recipientId === recipientId).reduce((n, r) => n + r.remaining, 0);
    const granted = Math.min(requested, Math.max(0, cap - existing));
    const next = granted > 0 ? [...rows, { id, casterId, recipientId, origin, remaining: granted,
            expiresAt: now + duration, expiryHealFraction }] : [...rows];
    return { requested, cap, granted, rows: next, expiresAt: now + duration };
}
/** Aegis increases authored barrier output once. Rank 3 increases the
 * supplied base barrier capacity relatively by 5% (candidate reading).
 * Rank 2+ naturally expired unused owned barrier heals recipient 5%.
 * Never run these effects for gem-generated, reflected or recursive shields. */
function reviewAegisBarrierV2(g, input) {
    group(g, 'effect_aegis');
    if (!finite(input.authoredAmount) || !finite(input.baseCapacity))
        fail('aegis_input');
    return grantBarrier(g, 'aegis_authored', input.id, input.casterId, input.recipientId, input.now, input.authored ? input.authoredAmount * (1 + g.totalValue) : 0, input.baseCapacity * (g.resonance === 3 ? 1.05 : 1), input.durationMs, input.externalShield, input.rows, g.resonance >= 2 ? .05 : 0);
}
/** Mercy converts only direct authored overheal. Its small cap accounts
 * for existing recipient shields; never shrinks the existing pool.
 * No Aegis multiplier or expiry healing on Mercy-generated shields. */
function reviewMercyBarrierV2(g, input) {
    group(g, 'effect_mercy');
    if (![input.attempted, input.actual, input.maxHp].every(finite) || input.actual > input.attempted || input.maxHp <= 0)
        fail('mercy_input');
    return grantBarrier(g, 'mercy', input.id, input.casterId, input.recipientId, input.now, input.authoredDirect ? (input.attempted - input.actual) * g.totalValue : 0, input.maxHp * (g.resonance >= 2 ? .04 : .03), g.resonance === 3 ? 10000 : 8000, input.externalShield, input.rows, 0);
}
/** Consume owned segments in expiry order, stable ID tie-break, with
 * explicit recipient scope. Call expire first at the same clock tick. */
function reviewGemBarrierAbsorptionV2(rows, recipientId, now, damage) {
    validateBarrierRows(rows);
    if (!recipientId || !finite(now) || !finite(damage) || rows.some(r => r.expiresAt <= now))
        fail('barrier_absorb_input');
    let remaining = damage;
    const sorted = [...rows].sort((a, b) => a.expiresAt - b.expiresAt || a.id.localeCompare(b.id));
    const next = [];
    for (const r of sorted) {
        const absorbed = r.recipientId === recipientId ? Math.min(r.remaining, remaining) : 0;
        remaining -= absorbed;
        if (r.remaining > absorbed)
            next.push({ ...r, remaining: r.remaining - absorbed });
    }
    return { rows: next, absorbed: damage - remaining, remainingDamage: remaining };
}
/** Natural expiration alone yields a non-proccing heal request. Actual
 * HP clamp/alive checks belong to the future authoritative engine. */
function reviewGemBarrierExpiryV2(rows, now) {
    validateBarrierRows(rows);
    if (!finite(now))
        fail('barrier_expiry_input');
    const expired = rows.filter(r => r.expiresAt <= now);
    return { rows: rows.filter(r => r.expiresAt > now), expired,
        heals: expired.filter(r => r.expiryHealFraction > 0).map(r => ({ recipientId: r.recipientId, casterId: r.casterId,
            barrierId: r.id, amount: r.remaining * r.expiryHealFraction, mayTriggerEffects: false })) };
}
function reviewGemBarrierRemoveV2(rows, id) {
    validateBarrierRows(rows);
    return { rows: rows.filter(r => r.id !== id), heals: [] };
}
/** Fresh authored effect application only, source/target scoped ICD.
 * Refreshes don't rearm. Effect identity must match at hit time. */
function reviewOpportunistApplicationV2(g, casterId, targetId, effectId, now, freshQualifying, windows) {
    group(g, 'effect_opportunist');
    if (!casterId || !targetId || !effectId || !finite(now))
        fail('opportunist_input');
    const previous = windows.find(w => w.casterId === casterId && w.targetId === targetId);
    if (!freshQualifying || (previous && now < previous.cooldownUntil))
        return [...windows];
    return [...windows.filter(w => w !== previous), { casterId, targetId, effectId, readyUntil: now + 4000,
            cooldownUntil: now + (g.resonance >= 2 ? 3000 : 4000), consumed: false }];
}
function reviewOpportunistHitV2(g, casterId, targetId, now, eligibleDirect, successful, critical, currentEffectId, currentEffectExpiry, windows) {
    group(g, 'effect_opportunist');
    if (!casterId || !targetId || !finite(now) || !finite(currentEffectExpiry))
        fail('opportunist_hit_input');
    const entry = windows.find(w => w.casterId === casterId && w.targetId === targetId);
    const ready = !!entry && !entry.consumed && entry.readyUntil > now && eligibleDirect && successful;
    const extension = ready && critical && g.resonance === 3 && entry.effectId === currentEffectId && currentEffectExpiry > now ? 1000 : 0;
    return { bonus: ready ? g.totalValue : 0, extension,
        effectExpiry: currentEffectExpiry + extension,
        windows: windows.map(w => w === entry && ready ? { ...w, consumed: true } : w) };
}
/** Defensive action is explicitly qualified by the future engine.
 * Block starts an inactive effect at any rank; rank 3 refreshes active
 * effect on block. Defensive ability use refreshes at every rank. */
function reviewBulwarkTriggerV2(g, now, expiresAt, trigger) {
    group(g, 'effect_bulwark');
    if (!finite(now) || !finite(expiresAt))
        fail('bulwark_input');
    const active = expiresAt > now;
    const refresh = trigger === 'defensive_ability' || (trigger === 'successful_block' && (!active || g.resonance === 3));
    const next = refresh ? now + (g.resonance >= 2 ? 5000 : 4000) : expiresAt;
    return { expiresAt: next, reduction: next > now ? g.totalValue : 0, refreshed: refresh };
}
const emptyEffectStackReviewV2 = () => ({
    expiries: [], readyAt: 0, lastAt: 0, lastActionSequence: -1, previousAbilityId: null,
});
exports.emptyEffectStackReviewV2 = emptyEffectStackReviewV2;
/** Shared refresh families preserve a fixed first expiry and stagger
 * rank-3 decay by two seconds, mirroring the prior authored convention.
 * Repeated or ineligible actions do not extend their lifespan. */
function reviewEffectStackTransitionV2(g, state, event) {
    const family = g.familyId;
    if (!['effect_momentum', 'effect_critical_surge', 'effect_flow', 'effect_shared_resolve'].includes(family))
        fail('stack_family');
    group(g, family);
    const { now, actionSequence } = event;
    if (![now, state.lastAt, state.readyAt].every(finite) || now < state.lastAt ||
        !Number.isSafeInteger(actionSequence) || actionSequence < 0 ||
        !Number.isSafeInteger(state.lastActionSequence) || state.lastActionSequence < -1 ||
        state.expiries.some(x => !finite(x)))
        fail('stack_input');
    const cap = family === 'effect_momentum' ? (g.resonance >= 2 ? 6 : 5) :
        family === 'effect_shared_resolve' ? (g.resonance === 3 ? 3 : 2) : (g.resonance >= 2 ? 4 : 3);
    if (state.expiries.length > cap)
        fail('stack_cap');
    let expiries = state.expiries.filter(x => x > now).sort((a, b) => a - b);
    let readyAt = state.readyAt, lastActionSequence = state.lastActionSequence;
    let previousAbilityId = state.previousAbilityId, triggered = false;
    const fresh = actionSequence > lastActionSequence;
    // Tick reads never spend an action identity. A failed/ineligible
    // per-target result cannot prevent a later qualifying result of the same
    // action. Only accepted trigger or eligible Flow observation spends it.
    if (fresh && event.eligible && event.successful) {
        if (family === 'effect_momentum' && event.kind === 'direct_hit' && now >= readyAt) {
            if (expiries.length < cap)
                expiries.push(now + 4000);
            expiries = expiries.map((_, i) => now + 4000 + (g.resonance === 3 ? i * 2000 : 0));
            readyAt = now + 500;
            lastActionSequence = actionSequence;
            triggered = true;
        }
        else if (family === 'effect_critical_surge' && event.kind === 'direct_hit' && event.critical === true && now >= readyAt) {
            if (expiries.length < cap) {
                expiries.push(now + 5000);
                triggered = true;
            }
            else if (g.resonance === 3) {
                expiries[0] = now + 5000;
                triggered = true;
            }
            if (triggered && g.nativeFamilyId === 'effect2_momentum' && g.resonance === 3)
                expiries = expiries.map((_, i) => now + 5000 + i * 2000);
            readyAt = now + 750;
            lastActionSequence = actionSequence;
        }
        else if (family === 'effect_flow' && event.kind === 'ability') {
            if (!event.abilityId)
                fail('flow_ability_id');
            const different = previousAbilityId !== null && previousAbilityId !== event.abilityId;
            previousAbilityId = event.abilityId;
            lastActionSequence = actionSequence;
            if (different) {
                if (expiries.length < cap)
                    expiries.push(now + 6000);
                expiries = expiries.map((_, i) => now + 6000 + (g.resonance === 3 ? i * 2000 : 0));
                triggered = true;
            }
        }
        else if (family === 'effect_shared_resolve' && event.kind === 'ally_support') {
            if (expiries.length < cap) {
                expiries.push(now + (g.resonance >= 2 ? 8000 : 6000));
                triggered = true;
            }
            lastActionSequence = actionSequence;
        }
    }
    expiries.sort((a, b) => a - b);
    return { state: { expiries, readyAt, lastAt: now, lastActionSequence, previousAbilityId },
        stacks: expiries.length, bonus: expiries.length * g.totalValue, triggered,
        unit: family === 'effect_momentum' ? 'damage_fraction' : family === 'effect_shared_resolve' ? 'support_output_fraction' : 'haste_fraction',
        releaseEnabled: false };
}
/** Execution uses the target's pre-hit HP; exact threshold equality is
 * excluded. Only eligible authored/basic damage, not secondary procs. */
function reviewExecutionDamageV2(g, hp, maxHp, eligible) {
    group(g, 'effect_execution');
    if (![hp, maxHp].every(finite) || maxHp <= 0 || hp > maxHp)
        fail('execution_input');
    const threshold = g.resonance >= 2 ? .35 : .30;
    const ratio = hp / maxHp;
    return { threshold, bonus: eligible && hp > 0 && ratio < threshold ?
            g.totalValue * (g.resonance === 3 && ratio < .15 ? 1.25 : 1) : 0 };
}
/** Encounter-local opening window. Only an authoritative flagged boss
 * phase can refresh once, without stacking two overlapping windows. */
function reviewOpeningStrikeV2(g, now, state, flaggedBossPhase, eligibleDamage) {
    group(g, 'effect_opening_strike');
    if (!finite(now) || (state && (![state.startedAt, state.expiresAt, state.lastAt].every(finite) || now < state.lastAt)))
        fail('opening_input');
    const duration = g.resonance >= 2 ? 10000 : 8000;
    const prior = state ?? { startedAt: now, expiresAt: now + duration, usedPhase: false, lastAt: now };
    const refresh = g.resonance === 3 && flaggedBossPhase && !prior.usedPhase;
    const next = { ...prior, lastAt: now, expiresAt: refresh ? Math.max(prior.expiresAt, now + duration) : prior.expiresAt,
        usedPhase: prior.usedPhase || refresh };
    return { state: next, bonus: eligibleDamage && now < next.expiresAt ? g.totalValue : 0, refreshed: refresh };
}
/** Distinct qualifying negative-effect categories from the same actor
 * only. Mark freshness is explicit provenance, not a string substring. */
function reviewRuinDamageV2(g, sourceId, targetId, now, eligibleDamage, rows) {
    group(g, 'effect_ruin');
    if (!sourceId || !targetId || !finite(now))
        fail('ruin_input');
    const cap = g.resonance >= 2 ? 3 : 2;
    const unique = new Map();
    for (const e of rows) {
        if (e.sourceId !== sourceId || e.targetId !== targetId || !e.eligible || e.expiresAt <= now)
            continue;
        if (!e.effectId || !e.category || !finite(e.appliedAt) || !finite(e.expiresAt) || e.appliedAt > now)
            fail('ruin_effect');
        const freshMark = e.isMark && now - e.appliedAt < 4000;
        unique.set(e.category, (unique.get(e.category) ?? false) || freshMark);
    }
    const count = Math.min(cap, unique.size + (g.resonance === 3 ? [...unique.values()].filter(Boolean).length : 0));
    return { count, cap, bonus: eligibleDamage ? g.totalValue * count : 0 };
}
const emptyRetaliationReviewV2 = () => ({
    readyUntil: 0, cooldownUntil: 0, healCooldownUntil: 0, lastAt: 0,
});
exports.emptyRetaliationReviewV2 = emptyRetaliationReviewV2;
/** Only actual HP damage from a qualifying hostile hit can arm it.
 * A miss, basic attack, periodic tick or proc cannot consume it. */
function reviewRetaliationTakenV2(g, now, state, maxHp, hpDamage, eligibleHostileHit, alive) {
    group(g, 'effect_retaliation');
    if (![now, maxHp, hpDamage, state.lastAt, state.readyUntil, state.cooldownUntil, state.healCooldownUntil].every(finite) ||
        now < state.lastAt || maxHp <= 0)
        fail('retaliation_input');
    const threshold = g.resonance >= 2 ? .10 : .12;
    const armed = eligibleHostileHit && alive && hpDamage / maxHp >= threshold && now >= state.cooldownUntil;
    return { state: { ...state, lastAt: now, readyUntil: armed ? now + 8000 : state.readyUntil,
            cooldownUntil: armed ? now + 8000 : state.cooldownUntil }, armed, threshold };
}
function reviewRetaliationHitV2(g, now, state, maxHp, hp, eligibleAuthoredDirect, successful, alive) {
    group(g, 'effect_retaliation');
    if (![now, maxHp, hp, state.lastAt, state.readyUntil, state.cooldownUntil, state.healCooldownUntil].every(finite) ||
        now < state.lastAt || maxHp <= 0 || hp > maxHp)
        fail('retaliation_input');
    const consumed = alive && eligibleAuthoredDirect && successful && state.readyUntil > now;
    const healReady = consumed && g.resonance === 3 && now >= state.healCooldownUntil;
    const heal = healReady ? Math.min(maxHp - hp, maxHp * .01) : 0;
    return { state: { ...state, lastAt: now, readyUntil: consumed ? 0 : state.readyUntil,
            healCooldownUntil: healReady ? now + 10000 : state.healCooldownUntil },
        consumed, bonus: consumed ? g.totalValue : 0, heal, mayTriggerEffects: false };
}
function reviewLastStandV2(g, now, state, maxHp, beforeHp, afterHp, eligibleHostileDamage) {
    group(g, 'effect_last_stand');
    if (![now, maxHp, beforeHp, afterHp, state.expiresAt].every(finite) || maxHp <= 0 || beforeHp > maxHp || afterHp > maxHp)
        fail('last_stand_input');
    const threshold = g.resonance >= 2 ? .35 : .30;
    const triggered = !state.used && eligibleHostileDamage && afterHp > 0 && afterHp < beforeHp &&
        beforeHp / maxHp >= threshold && afterHp / maxHp < threshold;
    const next = { used: state.used || triggered, expiresAt: triggered ? now + (g.resonance === 3 ? 8000 : 6000) : state.expiresAt };
    return { state: next, threshold, triggered, reduction: afterHp > 0 && next.expiresAt > now ? g.totalValue : 0 };
}
const emptyBenedictionReviewV2 = () => ({
    expiries: [], hasteUntil: 0, lastActionSequence: -1, lastAt: 0,
});
exports.emptyBenedictionReviewV2 = emptyBenedictionReviewV2;
/** Complete one authored action atomically. Consume at most one prior
 * charge for all qualifying outputs; grant new charge only afterward.
 * Future engine must reserve that charge before resolving the action. */
function reviewBenedictionActionV2(g, now, state, actionSequence, eligibleSupport, qualifyingHealOrBarrier) {
    group(g, 'effect_benediction');
    const cap = g.resonance >= 2 ? 2 : 1;
    if (![now, state.lastAt, state.hasteUntil].every(finite) || now < state.lastAt ||
        !Number.isSafeInteger(actionSequence) || actionSequence < 0 ||
        !Number.isSafeInteger(state.lastActionSequence) || state.lastActionSequence < -1 ||
        state.expiries.length > cap || state.expiries.some(x => !finite(x)))
        fail('benediction_input');
    const expiries = state.expiries.filter(x => x > now).sort((a, b) => a - b);
    const fresh = actionSequence > state.lastActionSequence;
    const consumed = fresh && eligibleSupport && qualifyingHealOrBarrier && expiries.length > 0;
    if (consumed)
        expiries.shift();
    const granted = fresh && eligibleSupport && expiries.length < cap;
    if (granted)
        expiries.push(now + 10000);
    const hasteUntil = consumed && g.resonance === 3 ? now + 4000 : state.hasteUntil;
    return { state: { expiries, hasteUntil, lastAt: now, lastActionSequence: fresh ? actionSequence : state.lastActionSequence },
        consumed, granted, bonus: consumed ? g.totalValue : 0, haste: hasteUntil > now ? .02 : 0 };
}
function validateRenewalRows(rows) {
    if (new Set(rows.map(r => r.id)).size !== rows.length ||
        rows.some(r => !r.id || !r.casterId || !r.targetId || ![r.nextTickAt, r.expiresAt, r.perTick].every(finite) ||
            r.nextTickAt > r.expiresAt || r.perTick <= 0))
        fail('renewal_rows');
}
/** Each successful authored direct heal generates its own exact
 * periodic request. Cap per caster/target; oldest replacement forfeits
 * remaining ticks, never refreshes or multiplies other caster's HoT. */
function reviewRenewalApplyV2(g, input) {
    group(g, 'effect_renewal');
    validateRenewalRows(input.rows);
    const { id, casterId, targetId, now, actualHeal, rows } = input;
    if (!id || !casterId || !targetId || ![now, actualHeal].every(finite) ||
        rows.some(r => r.nextTickAt <= now))
        fail('renewal_input');
    const duration = g.resonance >= 2 ? 6000 : 4000, cap = g.resonance === 3 ? 2 : 1;
    if (!input.authoredDirect || actualHeal === 0 || rows.some(r => r.id === id))
        return { rows: [...rows], total: 0, granted: false };
    const total = actualHeal * g.totalValue * (g.resonance >= 2 ? 1.2 : 1);
    const owned = rows.filter(r => r.casterId === casterId && r.targetId === targetId)
        .sort((a, b) => a.expiresAt - b.expiresAt || a.id.localeCompare(b.id));
    const remove = new Set(owned.slice(0, Math.max(0, owned.length - cap + 1)).map(r => r.id));
    return { rows: [...rows.filter(r => !remove.has(r.id)), { id, casterId, targetId, nextTickAt: now + 2000,
                expiresAt: now + duration, perTick: total / (duration / 2000) }], total, granted: true };
}
/** Inclusive final tick; consume due ticks once. Engine applies only
 * to living recipients and clamps actual healing to missing HP. */
function reviewRenewalTicksV2(rows, now) {
    validateRenewalRows(rows);
    if (!finite(now))
        fail('renewal_tick_input');
    const next = [], heals = [];
    for (const r of rows) {
        let at = r.nextTickAt;
        while (at <= now && at <= r.expiresAt) {
            heals.push({ id: r.id, casterId: r.casterId, targetId: r.targetId, at, amount: r.perTick, mayTriggerEffects: false });
            at += 2000;
        }
        if (at <= r.expiresAt)
            next.push({ ...r, nextTickAt: at });
    }
    heals.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    return { rows: next, heals };
}
const emptyBattleRhythmReviewV2 = () => ({
    previous: null, windowUntil: 0, readyAt: 0, hasteUntil: 0, lastActionSequence: -1, lastAt: 0,
});
exports.emptyBattleRhythmReviewV2 = emptyBattleRhythmReviewV2;
/** One bonus per qualifying authored opposite-category action, not per
 * target/hit. Neutral/basic/proc actions do not arm or consume. Apply
 * catalogue 6s trigger cooldown to empowered alternations. */
function reviewBattleRhythmActionV2(g, now, state, actionSequence, category, eligible, successful) {
    group(g, 'effect_battle_rhythm');
    if (![now, state.lastAt, state.windowUntil, state.readyAt, state.hasteUntil].every(finite) || now < state.lastAt ||
        !Number.isSafeInteger(actionSequence) || actionSequence < 0 ||
        !Number.isSafeInteger(state.lastActionSequence) || state.lastActionSequence < -1)
        fail('rhythm_input');
    const fresh = actionSequence > state.lastActionSequence;
    const qualifies = fresh && eligible && successful && category !== 'neutral';
    const empowered = qualifies && state.previous !== null && state.previous !== category &&
        now < state.windowUntil && now >= state.readyAt;
    const hasteUntil = empowered && g.resonance === 3 ? now + 4000 : state.hasteUntil;
    return { state: { previous: qualifies ? category : state.previous, windowUntil: qualifies ? now + (g.resonance >= 2 ? 12000 : 8000) : state.windowUntil,
            readyAt: empowered ? now + 6000 : state.readyAt, hasteUntil, lastAt: now, lastActionSequence: fresh ? actionSequence : state.lastActionSequence },
        empowered, bonus: empowered ? g.totalValue : 0, haste: hasteUntil > now ? .02 : 0 };
}
