/**
 * 2.0.7 ends every expedition and scouting camp that was already running, once per account and at full reward,
 * because the role and affinity requirements changed. Shared by the gameplay and the scouting server.
 */
export const ROLLOUT_SETTLEMENT_ID='2.0.7';
/**
 * The saved mark decides that an account is done. This date is the second lock: should an older server version
 * ever drop the mark from a save, a trip started from this moment on is still never paid out early.
 * It has to lie after the server deploy of 2.0.7.
 */
export const ROLLOUT_STARTED_BEFORE_MS=Date.parse('2027-01-10T00:00:00Z');
export const startedBeforeRollout=(startedAtMs:number,nowMs:number)=>Number.isFinite(startedAtMs)&&startedAtMs<=nowMs&&startedAtMs<ROLLOUT_STARTED_BEFORE_MS;
/** How long the app may still show what was paid out. */
export const ROLLOUT_NOTICE_MS=14*86_400_000;
