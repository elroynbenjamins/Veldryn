"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const scouting_elite_review_1 = require("../scouting-elite-review");
const scouting_elite_discovery_roll_review_1 = require("../scouting-elite-discovery-roll-review");
const key = 'private-test-entropy-key-123456789012345';
node_assert_1.strict.equal(scouting_elite_discovery_roll_review_1.SCOUT_ELITE_DISCOVERY_ROLL_RELEASED, false);
node_assert_1.strict.deepEqual(scouting_elite_review_1.SCOUTING_ELITES.map(e => (0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, 60)), [600, 450, 400, 300, 225, 175]);
node_assert_1.strict.deepEqual(scouting_elite_review_1.SCOUTING_ELITES.map(e => (0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, 480)), [4000, 3600, 3200, 2400, 1800, 1400]);
node_assert_1.strict.deepEqual(scouting_elite_review_1.SCOUTING_ELITES.map(e => (0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, 60, scouting_elite_discovery_roll_review_1.SCOUT_ELITE_DISCOVERY_POLICY_V1)), [800, 600, 500, 400, 300, 250]);
node_assert_1.strict.throws(() => (0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)('toString', 60), /invalid_elite_discovery_terms/);
for (const e of scouting_elite_review_1.SCOUTING_ELITES) {
    const s = { accountId: 'a', characterId: 'c', completionId: 'survey_001', routeId: e.routeId, kind: 'survey', explorationLevelAtDispatch: e.explorationLevel, companionCount: 1, trainingMinutes: 60, endsAtMs: 1000, settled: true, policyVersion: scouting_elite_discovery_roll_review_1.SCOUT_ELITE_DISCOVERY_POLICY };
    const d = (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)(s, key, 1000);
    node_assert_1.strict.equal(d.eliteId, e.id);
    node_assert_1.strict.deepEqual((0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)(s, key, 2000), d);
    node_assert_1.strict.equal((0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)({ ...s, explorationLevelAtDispatch: e.explorationLevel - 1 }, key, 1000), null);
    node_assert_1.strict.throws(() => (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)({ ...s, settled: false }, key, 1000), /invalid_elite_survey_evidence/);
    node_assert_1.strict.throws(() => (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)(s, key, 999), /invalid_elite_survey_evidence/);
    node_assert_1.strict.throws(() => (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)({ ...s, trainingMinutes: 61 }, key, 1000), /invalid_elite_survey_evidence/);
    node_assert_1.strict.throws(() => (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)({ ...s, companionCount: 0 }, key, 1000), /invalid_elite_survey_evidence/);
    node_assert_1.strict.throws(() => (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)(s, 'short', 1000), /invalid_elite_survey_evidence/);
    node_assert_1.strict.ok((0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, 5) < (0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, 60));
    node_assert_1.strict.ok((0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, 480) <= 4000);
    const historical = { ...s, policyVersion: scouting_elite_discovery_roll_review_1.SCOUT_ELITE_DISCOVERY_POLICY_V1 };
    node_assert_1.strict.deepEqual((0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)(historical, key, 1000), (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)(historical, key, 2000));
    for (const minutes of [5, 15, 30, 60, 120, 240, 480])
        node_assert_1.strict.ok((0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, minutes) < (0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, minutes, scouting_elite_discovery_roll_review_1.SCOUT_ELITE_DISCOVERY_POLICY_V1));
    const access = { accountId: 'a', characterId: 'c', combatLevel: e.combatLevel, zoneIds: [e.zoneId], areaIds: e.areaId ? [e.areaId] : [] };
    node_assert_1.strict.equal((0, scouting_elite_review_1.scoutingEliteAccessReview)(e.id, 'a', 'c', [d], access).status, d.discovered ? 'eligible_review' : 'undiscovered');
    // deterministic fixture population sanity check, not live player statistics
    const draws = Array.from({ length: 4000 }, (_, i) => (0, scouting_elite_discovery_roll_review_1.decideEliteDiscoveryReview)({ ...s, completionId: 'survey_' + i }, key, 1000).discovered);
    const fraction = draws.filter(Boolean).length / draws.length;
    node_assert_1.strict.ok(Math.abs(fraction - (0, scouting_elite_discovery_roll_review_1.eliteDiscoveryChanceBps)(e.id, 60) / 10000) < .02);
}
console.log('PASS duration-based hidden elite discovery candidate, replay, ownership and floor checks');
