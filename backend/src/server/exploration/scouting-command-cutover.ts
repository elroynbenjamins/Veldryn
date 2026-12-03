/** Server-owned cutover contract. Not a persisted runtime switch.
 * Invoke from the same authoritative transaction that reserves the assignment.
 * The application check is defense in depth, never a substitute for that lock. */
export type ScoutingCutoverPhase='legacy'|'drain'|'scouting';
export type ScoutingCutoverEvidence={phase:ScoutingCutoverPhase;releaseGatesPassed:boolean};
export const SCOUTING_CUTOVER_DEFAULT:Readonly<ScoutingCutoverEvidence>=Object.freeze({phase:'legacy',releaseGatesPassed:false});
export function assertScoutingDispatchRoute(evidence:Readonly<ScoutingCutoverEvidence>,kind:'legacy'|'scouting'){
 if(kind==='legacy'&&evidence.phase==='legacy')return;
 if(kind==='scouting'&&evidence.phase==='scouting'&&evidence.releaseGatesPassed===true)return;
 throw Error(kind==='legacy'?'LEGACY_EXPEDITION_DISPATCH_CLOSED':'SCOUTING_DISPATCH_CLOSED');
}
/** Claim source comes from the stored assignment, not a client choice or ID prefix.
 * Both claim handlers must remain available for genuine outstanding receipts,
 * including during drain and rollback. Never reroute a reward to the new engine. */
export function scoutingClaimRoute(storedSource:unknown):'legacy'|'scouting'{
 if(storedSource==='legacy'||storedSource==='scouting')return storedSource;
 throw Error('UNKNOWN_SCOUTING_CLAIM_SOURCE');
}
