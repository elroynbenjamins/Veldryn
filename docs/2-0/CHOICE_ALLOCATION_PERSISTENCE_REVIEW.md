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
