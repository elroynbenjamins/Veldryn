"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const scouting_api_contracts_1 = require("../scouting-api-contracts");
const scouting_application_1 = require("../scouting-application");
const scouting_command_cutover_1 = require("../scouting-command-cutover");
const scouting_http_application_1 = require("../scouting-http-application");
const snapshot = { account: { accountId: 'a', xp: 100, level: 2, creditedDiscoveryIds: [], retainedSlots: 2 }, character: { characterId: 'c', retainedRegionIds: ['GREENFIELDS'], retainedAreaIds: [], discoveredRouteIds: [] }, assignments: [], camp: { level: 1, capacity: 1, active: 0 }, legacyReports: 0 };
const dispatchResult = { requestId: 'request_01', idempotentReplay: false, assignment: { assignmentId: 'x', characterId: 'c', kind: 'practice', status: 'active', endsAt: new Date(1000).toISOString(), companionIds: [], explorationXp: 10 }, snapshot };
const claimResult = { requestId: 'request_02', assignmentId: 'x', idempotentReplay: false, explorationXpAwarded: 10, reward: null, snapshot };
const migration = { accountId: 'a', alreadyMigrated: false, xp: 100, level: 2, retainedSlots: 2, characters: 1 };
class Memory {
    calls = [];
    snapshot() { this.calls.push('snapshot'); return Promise.resolve(snapshot); }
    dispatch() { this.calls.push('dispatch'); return Promise.resolve(dispatchResult); }
    claim() { this.calls.push('claim'); return Promise.resolve(claimResult); }
    migrateAccount() { this.calls.push('migrate'); return Promise.resolve(migration); }
}
const practice = (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'request_01', kind: 'practice', routeId: 'scout2:SCOUT_GREENFIELDS', companionIds: [], trainingMinutes: 480 });
node_assert_1.strict.equal(practice.command.kind, 'practice');
node_assert_1.strict.equal(practice.command.kind === 'practice' && practice.command.trainingMinutes, 480);
const camp = (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'request_02', kind: 'camp', missionId: 'MISSION_SCOUT_2H', companionIds: ['UNIT_001'], earnExplorationXp: true, food: [{ itemId: 'TRAVEL_RATION', quantity: 34 }] });
node_assert_1.strict.equal(camp.command.kind, 'camp');
node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'short', kind: 'practice', routeId: 'r', companionIds: [], trainingMinutes: 5 }), /INVALID_REQUEST_ID/);
node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'request_03', kind: 'survey', routeId: 'r', companionIds: [], trainingMinutes: 120 }), /INVALID_COMPANION_TEAM/);
node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'request_04', kind: 'practice', routeId: 'r', companionIds: [], trainingMinutes: 7 }), /INVALID_TRAINING_DURATION/);
node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'request_05', kind: 'camp', missionId: 'm', companionIds: ['x', 'x'], earnExplorationXp: false, food: [] }), /INVALID_COMPANION_TEAM/);
node_assert_1.strict.deepEqual((0, scouting_api_contracts_1.parseScoutingClaimBody)({ requestId: 'request_06', assignmentId: 'CA_1' }), { requestId: 'request_06', assignmentId: 'CA_1' });
// Server authority: reject coercion, ambiguous nonces and client-controlled settlement fields.
const routeBody = { requestId: 'request_11', kind: 'route', routeId: 'scout2:SCOUT_GREENFIELDS', companionIds: [] };
for (const requestId of ['request:11', ' request_11', 'request_11 ', 'request/11'])
    node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ ...routeBody, requestId }), /INVALID_REQUEST_ID/);
for (const trainingMinutes of ['5', [5], true, null])
    node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ ...routeBody, kind: 'practice', trainingMinutes }), /INVALID_TRAINING_DURATION/);
for (const quantity of ['34', [34], true, null])
    node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'request_12', kind: 'camp', missionId: 'm', companionIds: ['x'], earnExplorationXp: false, food: [{ itemId: 'TRAVEL_RATION', quantity }] }), /INVALID_FOOD/);
for (const fields of [{ xp: 100000 }, { reward: { gold: 10000 } }, { nowMs: 0 }, { accountId: 'other' }, { trainingMinutes: 5 }])
    node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ ...routeBody, ...fields }), /INVALID_REQUEST_FIELDS/);
node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingClaimBody)({ requestId: 'request_13', assignmentId: 'CA_1', reward: { gold: 10000 } }), /INVALID_REQUEST_FIELDS/);
node_assert_1.strict.throws(() => (0, scouting_api_contracts_1.parseScoutingDispatchBody)({ requestId: 'request_14', kind: 'camp', missionId: 'm', companionIds: ['x'], earnExplorationXp: false, food: [{ itemId: 'TRAVEL_RATION', quantity: 1, healingHp: 99999 }] }), /INVALID_REQUEST_FIELDS/);
node_assert_1.strict.deepEqual((0, scouting_api_contracts_1.parseScoutingDispatchBody)(routeBody), { requestId: 'request_11', command: { kind: 'route', routeId: 'scout2:SCOUT_GREENFIELDS', companionIds: [] } });
const memory = new Memory();
const disabled = new scouting_application_1.ScoutingApplicationService(memory);
node_assert_1.strict.throws(() => disabled.dispatch('a', 'c', routeBody, 1234), /SCOUTING_DISPATCH_CLOSED/);
node_assert_1.strict.deepEqual(memory.calls, []);
for (const phase of ['legacy', 'drain', 'scouting']) {
    for (const releaseGatesPassed of [false, true]) {
        const evidence = { phase, releaseGatesPassed };
        for (const kind of ['legacy', 'scouting']) {
            const allowed = kind === 'legacy' ? phase === 'legacy' : phase === 'scouting' && releaseGatesPassed;
            if (allowed)
                node_assert_1.strict.doesNotThrow(() => (0, scouting_command_cutover_1.assertScoutingDispatchRoute)(evidence, kind));
            else
                node_assert_1.strict.throws(() => (0, scouting_command_cutover_1.assertScoutingDispatchRoute)(evidence, kind), /DISPATCH_CLOSED/);
        }
        node_assert_1.strict.equal((0, scouting_command_cutover_1.scoutingClaimRoute)('legacy'), 'legacy');
        node_assert_1.strict.equal((0, scouting_command_cutover_1.scoutingClaimRoute)('scouting'), 'scouting');
    }
}
node_assert_1.strict.throws(() => (0, scouting_command_cutover_1.assertScoutingDispatchRoute)({ phase: 'unknown', releaseGatesPassed: true }, 'legacy'), /DISPATCH_CLOSED/);
node_assert_1.strict.throws(() => (0, scouting_command_cutover_1.scoutingClaimRoute)('unknown'), /UNKNOWN_SCOUTING_CLAIM_SOURCE/);
node_assert_1.strict.equal(scouting_command_cutover_1.SCOUTING_CUTOVER_DEFAULT.phase, 'legacy');
const service = new scouting_application_1.ScoutingApplicationService(memory, () => ({ phase: 'scouting', releaseGatesPassed: true })), http = new scouting_http_application_1.ScoutingHttpApplication(service, () => 1234);
void Promise.all([
    service.snapshot('a', 'c'), service.dispatch('a', 'c', { requestId: 'request_07', kind: 'route', routeId: 'r', companionIds: [] }, 0),
    service.claim('a', 'c', { requestId: 'request_08', assignmentId: 'CA_1' }, 1), service.migrateAccount('a', 2),
    http.get('a', 'c'), http.dispatch('a', 'c', { requestId: 'request_09', kind: 'practice', routeId: 'r', companionIds: [], trainingMinutes: 5 }), http.claim('a', 'c', { requestId: 'request_10', assignmentId: 'CA_1' })
]).then(() => { node_assert_1.strict.deepEqual(memory.calls.sort(), ['claim', 'claim', 'dispatch', 'dispatch', 'migrate', 'snapshot', 'snapshot']); node_assert_1.strict.throws(() => service.dispatch('', '', 'x', -1)); console.log('scouting server application PASS'); });
