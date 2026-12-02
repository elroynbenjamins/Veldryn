# Account erasure worker reference — release hold

This is a synthetic state-machine contract, not a deployed worker or an erasure API.
The implementation under backend/tests/fixtures has no adapters and cannot delete an account.

## Integration gates

- Atomically lock the current intake row, verify server-side fresh reauthentication and approval, transition pending_review to reviewing, and create one durable job. Cancellation must race on the same row. The compound account/request key is required because the intake does not enforce global request ID uniqueness.
- Persist a revision and use atomic compare-and-swap for every transition. A lease alone cannot guarantee exactly-once external effects; adapters must independently deduplicate by operation key or verify the actual target state after ambiguous results. Never repeat an irreversible operation based only on a timeout.
- Fence every gameplay writer (RPCs, RLS/direct writes, Edge and privileged background jobs) and drain pre-existing transactions before dependency discovery. Revoking sessions does not invalidate already-issued JWTs. Test on actual PostgREST and server writers.
- Reconcile guild, party and dungeon ownership with approved retention and settlement rules. Preserve other players' claims; do not fabricate settlement or reassign historical dungeon ownership.
- Provider revocation evidence must distinguish revoked, not linked and documented unavailable credentials; transient failures are not evidence of permanent unavailability. Do not retain tokens/codes in logs or job evidence. Keep a prompt manual fallback for unresolved deletion cases.
- Resolve Storage, identity, retained financial/legal records and all direct/indirect ownership before Auth hard deletion. Recheck fence and dependencies at the destructive boundary.
- Do not report completion based on intake or a successful delete call alone. Independently verify account absence, residual ownership and shared record preservation. Keep minimal justified completion evidence outside cascading Auth references; define retention and access controls.
- No production queue, lease, real approval verifier, fencing, provider adapter, destructive handler, migration or deployment is introduced here. Synthetic boolean proof fields are placeholders for trusted adapters, not authorization inputs. All tests are isolated.
