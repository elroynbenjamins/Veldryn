"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCOUT_ELITE_DISCOVERY_POLICY = exports.SCOUT_ELITE_DISCOVERY_POLICY_V1 = exports.SCOUT_ELITE_DISCOVERY_ROLL_RELEASED = void 0;
exports.eliteDiscoveryChanceBps = eliteDiscoveryChanceBps;
exports.decideEliteDiscoveryReview = decideEliteDiscoveryReview;
/** Server-private candidate only. No live discovery issuance or wallet mutation.
 * Invoke from authoritative settlement, using frozen survey terms and the
 * secret entropy key bound to reservation. Persist result (including no-drop)
 * with the same transaction. Never expose the draw or accept evidence from clients. */
const node_crypto_1 = require("node:crypto");
const scouting_elite_review_1 = require("./scouting-elite-review");
exports.SCOUT_ELITE_DISCOVERY_ROLL_RELEASED = false;
exports.SCOUT_ELITE_DISCOVERY_POLICY_V1 = 'scout-elite-discovery-v1';
exports.SCOUT_ELITE_DISCOVERY_POLICY = 'scout-elite-discovery-v2';
// Retain the old policy only for replaying previously frozen review receipts.
const oldRates = Object.freeze({
    SCOUT_ELITE_IRONWOOD: 800, SCOUT_ELITE_MINES: 600, SCOUT_ELITE_SUNSPINE: 500,
    SCOUT_ELITE_MIRAGE: 400, SCOUT_ELITE_WHITEPINE: 300, SCOUT_ELITE_WYRMSPINE: 250,
});
const rates = Object.freeze({
    SCOUT_ELITE_IRONWOOD: 600, SCOUT_ELITE_MINES: 450, SCOUT_ELITE_SUNSPINE: 400,
    SCOUT_ELITE_MIRAGE: 300, SCOUT_ELITE_WHITEPINE: 225, SCOUT_ELITE_WYRMSPINE: 175,
});
const minutesAllowed = [5, 15, 30, 60, 120, 240, 480];
const validId = (x) => typeof x === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(x);
/** Bounded, approximately time-proportional chance; team size changes speed,
 * not base reward probability. No companion rarity or purchase multiplier. */
function eliteDiscoveryChanceBps(eliteId, minutes, policy = exports.SCOUT_ELITE_DISCOVERY_POLICY) {
    const table = policy === exports.SCOUT_ELITE_DISCOVERY_POLICY ? rates : policy === exports.SCOUT_ELITE_DISCOVERY_POLICY_V1 ? oldRates : null;
    const rate = table && Object.prototype.hasOwnProperty.call(table, eliteId) ? table[eliteId] : 0;
    if (!rate || !minutesAllowed.includes(minutes))
        throw Error('invalid_elite_discovery_terms');
    return Math.min(policy === exports.SCOUT_ELITE_DISCOVERY_POLICY ? 4000 : 5000, Math.floor(rate * minutes / 60));
}
function decideEliteDiscoveryReview(s, serverKey, nowMs) {
    if (!validId(s.accountId) || !validId(s.characterId) || !validId(s.completionId) || !validId(s.routeId) || s.kind !== 'survey' || (s.policyVersion !== exports.SCOUT_ELITE_DISCOVERY_POLICY && s.policyVersion !== exports.SCOUT_ELITE_DISCOVERY_POLICY_V1) || s.settled !== true || !Number.isSafeInteger(s.endsAtMs) || s.endsAtMs < 0 || !Number.isSafeInteger(nowMs) || nowMs < s.endsAtMs || !Number.isSafeInteger(s.explorationLevelAtDispatch) || s.explorationLevelAtDispatch < 1 || s.explorationLevelAtDispatch > 100 || !Number.isSafeInteger(s.companionCount) || s.companionCount < 1 || s.companionCount > 3 || !minutesAllowed.includes(s.trainingMinutes) || typeof serverKey !== 'string' || serverKey.length < 32)
        throw Error('invalid_elite_survey_evidence');
    const e = scouting_elite_review_1.SCOUTING_ELITES.find(x => x.routeId === s.routeId);
    if (!e || s.explorationLevelAtDispatch < e.explorationLevel)
        return null;
    const odds = eliteDiscoveryChanceBps(e.id, s.trainingMinutes, s.policyVersion);
    const draw = (0, node_crypto_1.createHmac)('sha256', serverKey).update(JSON.stringify([s.policyVersion, s.accountId, s.characterId, s.completionId, e.id])).digest().readUInt32BE(0);
    // Compare against a 32-bit threshold without modulo bias.
    const discovered = draw < Math.floor(odds * 0x100000000 / 10000);
    return { accountId: s.accountId, characterId: s.characterId, completionId: s.completionId, eliteId: e.id, routeId: e.routeId, kind: 'survey', explorationLevelAtDispatch: s.explorationLevelAtDispatch, companionCount: s.companionCount, settled: true, discovered };
}
