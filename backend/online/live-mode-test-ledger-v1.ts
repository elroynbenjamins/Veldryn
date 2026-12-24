/**
 * The test ledger of the hidden modes, for code that writes a save over its own database connection (World Boss).
 * A mode that writes saves in SQL calls the same function there: private.live_mode_test_record_save_v1.
 *
 * Call it in the transaction that changes the save, after the change, while the save row is still locked. For anybody
 * who is not testing with refunds on it reads one settings row and does nothing, so it is safe on every write.
 * It throws, and so rolls the whole action back, when
 *   LIVE_MODE_TEST_CLOSED              the test of this account ended while the action was running;
 *   LIVE_MODE_TEST_XP_NOT_REFUNDABLE   the change contains XP. XP cannot be taken back safely: pay none while refundable;
 *   LIVE_MODE_TEST_UNTRACKED_CHANGE    the change touches something the refund could not undo;
 *   LIVE_MODE_TEST_RECEIPT_REUSED      the receipt already stands for another change.
 */
import type {LiveModeTestingV1,LiveModeV1} from './tester-gate-v1';
export interface LiveModeTestSqlV1{query(sql:string,params:unknown[]):Promise<unknown>}
export interface LiveModeTestSaveChangeV1{
 mode:LiveModeV1;
 /** The event, run, offer or shop this belongs to; shown to the owner. */
 runId:string;
 accountId:string;
 /** Unique per change of a save within the mode and account: reuse the mode's own idempotency key or grant id. */
 receipt:string;
 /** The save as it was locked, and as it was written. What changed is worked out by comparing them. */
 before:unknown;after:unknown;
}
export const LIVE_MODE_TEST_RECORD_SQL_V1='select private.live_mode_test_record_save_v1($1::text,$2::text,$3::uuid,$4::text,$5::text::jsonb,$6::text::jsonb)';
export async function recordLiveModeTestSaveV1(sql:LiveModeTestSqlV1,change:LiveModeTestSaveChangeV1):Promise<void>{
 await sql.query(LIVE_MODE_TEST_RECORD_SQL_V1,[change.mode,change.runId,change.accountId,change.receipt,JSON.stringify(change.before),JSON.stringify(change.after)]);
}
/** XP moves levels, points and unlocks, so it cannot be refunded: a refundable test shows the XP but does not pay it. */
export const liveModeTestPaysXpV1=(testing:LiveModeTestingV1):boolean=>testing.refundable!==true;
