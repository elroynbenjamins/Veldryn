/** Review-only limits. Live offline caps and ordinary settlement are unchanged.
 * Long sessions deliberately trade checkpoint granularity for bounded storage.
 * Keep the hidden incremental ledger SQL constraints in sync. */
export const PARTY_INCREMENTAL_SHORT_MS23=300000;
export const PARTY_INCREMENTAL_MEDIUM_MS23=1800000;
export const PARTY_INCREMENTAL_UNINTERRUPTED_MAX_MS23=7200000;
export const PARTY_INCREMENTAL_EXTENDED_MS23=14400000;
export const PARTY_INCREMENTAL_MAX_MS23=108000000;
export const PARTY_INCREMENTAL_MAX_STEP_MS23=60000;
export const PARTY_INCREMENTAL_MAX_STEPS23=600;
// Search+attack timing bounds ordinary encounters. Keep the explicit
// budget within canonical digest limits, including both comparison lanes.
export const PARTY_INCREMENTAL_MAX_KILLS23=90000;
export function partyIncrementalMaxStepMs23(horizonMs:number){
 return horizonMs>PARTY_INCREMENTAL_EXTENDED_MS23?240000:horizonMs>PARTY_INCREMENTAL_UNINTERRUPTED_MAX_MS23?120000:PARTY_INCREMENTAL_MAX_STEP_MS23;
}
export function partyIncrementalMinStepMs23(horizonMs:number){
 return horizonMs>PARTY_INCREMENTAL_EXTENDED_MS23?180000:horizonMs>PARTY_INCREMENTAL_MEDIUM_MS23?60000:horizonMs>PARTY_INCREMENTAL_SHORT_MS23?30000:1000;
}
export function partyIncrementalMaxSteps23(horizonMs:number){
 return Math.ceil(horizonMs/partyIncrementalMinStepMs23(horizonMs));
}
export function partyIncrementalKillBudget23(horizonMs:number){
 return Math.min(PARTY_INCREMENTAL_MAX_KILLS23,Math.max(300,Math.ceil(horizonMs/500)));
}
