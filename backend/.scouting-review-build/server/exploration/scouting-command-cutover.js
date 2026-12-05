"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SCOUTING_CUTOVER_DEFAULT = void 0;
exports.assertScoutingDispatchRoute = assertScoutingDispatchRoute;
exports.scoutingClaimRoute = scoutingClaimRoute;
exports.SCOUTING_CUTOVER_DEFAULT = Object.freeze({ phase: 'legacy', releaseGatesPassed: false });
function assertScoutingDispatchRoute(evidence, kind) {
    if (kind === 'legacy' && evidence.phase === 'legacy')
        return;
    if (kind === 'scouting' && evidence.phase === 'scouting' && evidence.releaseGatesPassed === true)
        return;
    throw Error(kind === 'legacy' ? 'LEGACY_EXPEDITION_DISPATCH_CLOSED' : 'SCOUTING_DISPATCH_CLOSED');
}
/** Claim source comes from the stored assignment, not a client choice or ID prefix.
 * Both claim handlers must remain available for genuine outstanding receipts,
 * including during drain and rollback. Never reroute a reward to the new engine. */
function scoutingClaimRoute(storedSource) {
    if (storedSource === 'legacy' || storedSource === 'scouting')
        return storedSource;
    throw Error('UNKNOWN_SCOUTING_CLAIM_SOURCE');
}
