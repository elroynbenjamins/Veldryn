"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deriveWorldBossPreparationReviewV2 = deriveWorldBossPreparationReviewV2;
exports.applyWorldBossStartingHpReviewV2 = applyWorldBossStartingHpReviewV2;
exports.initialWorldBossGuardReviewV2 = initialWorldBossGuardReviewV2;
exports.advanceWorldBossGuardReviewV2 = advanceWorldBossGuardReviewV2;
exports.createWorldBossGuardRuntimeReviewV2 = createWorldBossGuardRuntimeReviewV2;
/** Hidden V94A: reuse V11 frozen preparation rules, bind them to the raid,
 * and define the local Guard transition independently of world HP.
 * No global HP, inventory, settlement or public runtime authority. */
const world_boss_war_camp_v11_1 = require("../world-boss-war-camp-v11");
const enemy_engine_authority_1 = require("./enemy-engine-authority");
const finite = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1e12;
function deriveWorldBossPreparationReviewV2(p, scope) {
    if (!p || p.eventId !== scope.eventId || p.bossId !== scope.bossId || p.phase !== scope.phase ||
        p.camp?.eventId !== scope.eventId || !['steady_assault', 'hold_line', 'break_armor'].includes(p.tactic) ||
        !finite(p.guardMax) || !['armored', 'exposed', 'enraged'].includes(p.phase))
        throw Error('world_boss_preparation_scope_mismatch');
    const camp = (0, world_boss_war_camp_v11_1.deriveWorldBossWarCampEffectsV11)(p.camp);
    return { digest: (0, enemy_engine_authority_1.enemyV2SnapshotDigest)(p), startingHpMultiplier: camp.startingHpMultiplier,
        bossIncomingMultiplier: (1 - camp.bossDamageReduction) * (p.tactic === 'hold_line' ? .95 : 1),
        healingMultiplier: camp.healingMultiplier,
        guardBreakMultiplier: camp.guardBreakMultiplier * (p.tactic === 'break_armor' ? 1.05 : 1),
        weakPointMultiplier: camp.weakPointMultiplier,
        initialGuard: p.phase === 'armored' ? p.guardMax : p.guardMax * .45,
        guardMax: p.guardMax, releaseReady: false };
}
/** Post-compiler starting HP only. The other modifiers need their own
 * event-resolution lanes, NOT attack/healing stat approximations. */
function applyWorldBossStartingHpReviewV2(input, effects) {
    return { ...input, players: input.players.map(actor => ({ ...actor, stats: { ...actor.stats,
                maxHp: actor.stats.maxHp * effects.startingHpMultiplier } })) };
}
function initialWorldBossGuardReviewV2(effects) {
    return { remaining: effects.initialGuard, max: effects.guardMax, exposedUntilMs: 0, lastAtMs: 0, totalGuardDamage: 0, totalRestored: 0 };
}
/** Separate Guard from HP; breaking hit consumes only the incoming amount
 * needed for the Guard, no retrospective exposure multiplier.
 * The clock window is a candidate 10s translation of the V25 two-round
 * exposure; requires calibration and a complete pre-HP engine hit stream.
 */
function advanceWorldBossGuardReviewV2(state, effects, event) {
    if (!state || !event || !['hit', 'restore'].includes(event.kind) || !Number.isSafeInteger(event.atMs) ||
        event.atMs < state.lastAtMs || event.atMs > 180000 || !finite(event.amount) ||
        ![state.remaining, state.max, state.totalGuardDamage, state.totalRestored, state.exposedUntilMs, state.lastAtMs].every(finite) ||
        state.remaining > state.max || state.max !== effects.guardMax ||
        !finite(effects.guardBreakMultiplier) || effects.guardBreakMultiplier < 1 ||
        !finite(effects.weakPointMultiplier) || effects.weakPointMultiplier < 1 ||
        (effects.guardPassThrough !== undefined && (!finite(effects.guardPassThrough) || effects.guardPassThrough < 0 || effects.guardPassThrough > 1)))
        throw Error('world_boss_guard_invalid_transition');
    let next = { ...state, lastAtMs: event.atMs }, guardDamage = 0, localHpCandidate = 0, restored = 0, broken = false;
    if (event.kind === 'restore') {
        restored = Math.min(event.amount, state.max - state.remaining);
        next = { ...next, remaining: state.remaining + restored, totalRestored: state.totalRestored + restored,
            exposedUntilMs: restored > 0 ? 0 : state.exposedUntilMs };
    }
    else {
        const exposed = state.remaining === 0 && event.atMs < state.exposedUntilMs;
        guardDamage = Math.min(state.remaining, event.amount * effects.guardBreakMultiplier);
        const remaining = Math.max(0, state.remaining - guardDamage);
        broken = state.remaining > 0 && remaining === 0;
        // The Guard blunts a hit rather than erasing it: `guardPassThrough` of what it absorbs still reaches the boss,
        // so a party too weak to break the Guard still leaves a mark.
        const absorbed = guardDamage / effects.guardBreakMultiplier;
        localHpCandidate = (Math.max(0, event.amount - absorbed) + absorbed * (effects.guardPassThrough ?? 0)) *
            (exposed ? 1.10 * effects.weakPointMultiplier : 1);
        next = { ...next, remaining, totalGuardDamage: state.totalGuardDamage + guardDamage,
            exposedUntilMs: broken ? event.atMs + 10000 : state.exposedUntilMs };
    }
    return { state: next, guardDamage, localHpCandidate, restored, broken,
        globalHpCredited: 0, rewardGranted: false, releaseReady: false };
}
function createWorldBossGuardRuntimeReviewV2(bossId, effects, live = false) {
    let state = initialWorldBossGuardReviewV2(effects);
    const trace = [];
    const port = {
        bossId, ...(live ? { live: true } : {}), bossIncomingMultiplier: effects.bossIncomingMultiplier, healingMultiplier: effects.healingMultiplier,
        resolveHit(atMs, actorId, abilityId, amount) {
            const next = advanceWorldBossGuardReviewV2(state, effects, { kind: 'hit', atMs, amount });
            state = next.state;
            trace.push({ atMs, actorId, abilityId, kind: 'hit', inputAmount: amount, guardDamage: next.guardDamage,
                restored: 0, hpCandidate: next.localHpCandidate, broken: next.broken });
            return next.localHpCandidate;
        },
        restore(atMs, abilityId, amount) {
            const next = advanceWorldBossGuardReviewV2(state, effects, { kind: 'restore', atMs, amount });
            state = next.state;
            trace.push({ atMs, actorId: bossId, abilityId, kind: 'restore', inputAmount: amount, guardDamage: 0,
                restored: next.restored, hpCandidate: 0, broken: false });
        },
    };
    return { port, read: () => ({ state: { ...state }, trace: trace.map(x => ({ ...x })), globalHpCredited: 0, releaseReady: false }) };
}
