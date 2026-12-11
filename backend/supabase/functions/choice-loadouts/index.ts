/**
 * Production save-only choice-loadout endpoint.
 *
 * The implementation is deliberately kept in backend/review so the same
 * transaction, identity, gate and fail-closed behavior can be tested by the
 * Node backend build. This entry is the only Supabase deployment adapter.
 */
import "../../../review/choice-loadout-production-edge.ts";
