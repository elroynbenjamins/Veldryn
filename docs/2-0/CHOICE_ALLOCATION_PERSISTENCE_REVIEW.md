# Passive allocation storage and interaction contract (hidden 2.0)

Status: private server service and transaction fixture, no applied migration, no public API or final UI. All nine class trees, T1–T5 launch scope.

## Player-facing behavior

- Combat level L provides L−1 stat points. No overall/profession points, no separate currency balance to drift, no one-time level-up grant duplication. Existing class ability talent points remain separate.
- A character begins with no allocated nodes and two adjacent class roots. Tap a connected, affordable node to preview and allocate. Only selected nodes and the immediate frontier may be acted on. The server returns total/spent/available points, capped effects and exact legal allocation/refund IDs.
- Refund one node for one point only if the resulting tree stays connected to a class root. This permits alternate connected paths, not just geometric outer nodes. Reset clears all points in one operation. During an active encounter, allocation/refund/reset are unavailable.
- Free refund/reset in this prototype: no Gold, gems or premium currency withdrawn. Production pricing and confirmation policy require owner approval. Do not equate this with final unrestricted free respec.
- A successful mutation increments revision once. Stale revision rejects; refresh the current view before submitting a new request. An identical request ID and payload returns the original receipt without another write. A reused request ID with another payload rejects. A returned historical receipt may need refreshing if subsequent edits or combat level changes occurred.
- Server-owned point budget and node effects are computed, never trusted from the app. No client class/level override. Do not silently drop old nodes on policy migration.

## Required durable adapter (not implemented)

Keep one allocation row per character, containing account/character identity, class, exact tree policy version, nonnegative monotonic revision, sorted selected node IDs. Do not duplicate combat level or store derived stat totals as authority. A missing row is revision 0, empty allocation, created on first successful mutation. Existing characters start with level-derived available points once the migration has been explicitly approved.

Store a separate idempotency receipt keyed by (account ID, character ID, request ID) with exact command fingerprint, committed revision and response. Use a composite key (no delimiter concatenation). Retain receipts over the documented retry window; stale revisions must still reject after expiry. No direct client writes; restrict reads/mutations to authenticated server roles and exact character owner. Determine actual schema names and account relationships from the current database before authoring an applied migration.

Implement TrustedChoiceTransactionPortV2 as a single transaction, using the same character/activity locking discipline as encounter creation, claiming and level settlement:
1. Authenticate account and lock the canonical character/ownership record, then lock/re-read activity and allocation. Lock order must match all other writers.
2. Load latest combat level, class, busy/settlement state, allocation policy and idempotency receipt.
3. Run the server graph validation and decision on this exact locked snapshot. Reject on any invalid state or policy mismatch; no write on a read, retry, or failure.
4. Commit new allocation and unique receipt atomically with a compare-and-swap revision condition; roll back both on any failure. A competing transaction cannot spend the same point.
5. Freeze the chosen allocation, character identity, policy version and combat level in a new encounter snapshot under the same lock. Persist actual snapshot/digest and receipt before permitting rewards. A later level increase or respec cannot change an already-issued encounter.
6. Never use a permissive fixture callback as a production verifier. The private source helper creates the existing engine-shaped source from a locked read; source revision is storage revision + 1 solely to satisfy the private engine's positive revision convention.

Before release: confirm database ownership and busy rules, implement real adapter, migration and rollback, verify existing character levels, test concurrent claims/level changes/party start, policy upgrade and account deletion, authenticated read/write permissions and duplicate retries. No real data changes or production deployment in this pass.


## Pass 9 — durable PostgreSQL candidate and tree projection

Supersedes "durable adapter not implemented" above: a private pinned-connection implementation now exists in `choice-allocation-sql-store.ts`. It reuses the established Combat V2 SQL pool interface and existing hidden build CAS lock ordering (public.characters -> public.online_game_states -> private allocation). Exact UUID ownership, class, level, online state and injected authoritative busy resolver are required before edits. No REST request sequence, direct player writes, or default permissive busy assumption. Missing rows remain revision zero; first insert, subsequent compare-and-swap update and unique receipt insert are committed in the same transaction. Any failure rolls both back. Old receipts preserve original responses. No separate currency balance.

Candidate DDL lives in `docs/2-0/choice-allocation-storage-review.sql`, deliberately OUTSIDE automatic Supabase migrations. Private tables, foreign-key character cleanup, composite account/character/request receipt key, bounded JSON and revision, RLS enabled, public/anon/authenticated grants revoked; no RPC. No production schema query, migration, role change, database write or deployed API was made. Existing schema references are from the repository's 20261118124500 build migration, not a live schema verification. Before promotion, verify authoritative combat level and canonical class representation, lock order across all modes, provide a real busy resolver and service-only connection, define receipt retention and policy migration, and freeze actual issued encounter snapshots under the same authoritative locks. No actual player data is used. Free prototype refund/reset policy remains provisional.

Added disposable PGlite SQL test (already pinned repository dev dependency) exercising real PostgreSQL-compatible DDL and statements, first write, fresh adapter readback, duplicate receipt, two concurrent requests serialized through the fixture pool, forced receipt insert failure after row update (rollback), encounter busy rejection, denied client table privileges and cascade cleanup. The single-session fixture is NOT evidence of production multi-connection lock behavior. CI must pass before calling the tests verified; production concurrency, ownership/role verification and migration remain required.

Private mobile data projection in `choice-tree-view.ts`: all 216 nodes and 450 edges per class, normalized ring/spoke positions, selected/available/locked states, refund eligibility and block reason, effective stat delta after caps, localized-ready stat keys and display units, aggregate effects and point budget. No account ID or transaction authority in projected payload. Independent structural readback checked all nine class layouts: 216 distinct coordinates per class and no missing stat labels. Added projection tests to existing allocation fixture; actual mobile screen, gesture handling, translations and route integration are still pending. No new class/tier balance values chosen. Previous pass 8 CI remained queued during readback; latest head CI pending. Nothing activated in live game.
