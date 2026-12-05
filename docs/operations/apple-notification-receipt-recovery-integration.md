# Apple notification orphaned receipt recovery — iOS 1.2.0 release hold

**2 December 2026 • Child of #2190 -> #2182 -> #2175 -> #2173 -> #2167 -> StoreKit #2072 • NOT deployed**

## Problem and recovery rule

An Apple transaction/renewal/refund may be verified and **atomically committed** to the private ledger, Apple source projection, Supporter badge checkpoints and notification receipt, but the worker's network/database acknowledgment can be lost. In this case the worker must NEVER repeat a potentially completed settlement. The existing worker quarantines unknown COMMIT outcomes to `review` or `reconcile`; this pass adds a separate, **receipt-only** recovery path.

The recovery code **never contacts Apple's API, grants benefits, charges a user, replays a transaction or changes entitlement/badge data**. It only closes an orphaned notification task when preexisting, privately minted committed evidence is independently confirmed under locks.

## Components and guarantees

- `docs/operations/apple-notification-receipt-recovery-candidate.sql`: review-only `SECURITY INVOKER` `private.apple_notification_recover_receipt_candidate(notification_uuid)`. It reads the immutable verified inbox, locks the account-erasure write fence first, validates the linked non-anonymous account, locks the task, and permits recovery **only** when state is `review` or `reconcile` (or an already `done` idempotent read). An active `leased` task is rejected even if a receipt is present, because the original settlement may still be running.
- The function counts receipts and refuses multiple conflicting receipts. The sole receipt must match notification, account, original chain, event transaction ID and an older task revision. For VIP/VIP+, the matching Apple transaction ledger fact must be persisted. For Supporter, the exact typed sessionless notification request must be persisted along with an account- and token-bound Supporter transaction in the original chain; a newer current transaction ID than the historical event is allowed.
- When no receipt exists, the function returns `receipt_missing` **without changing the task state**. That is intentionally *not* permission to retry; it remains a manual investigation/reconciliation case. A valid receipt transitions an orphan from `review`/`reconcile` to `done` exactly once and clears stale lease/error markers; repeated reads return `already_done`. Account deletion fences block recovery.
- `backend/apple-signed-data/notification-receipt-recovery.mjs`: injected owner-only PostgreSQL pool, parameterized UUID, bounded scan of existing receipts from review/reconcile tasks and a private read/finish function. The scan is not a reservation: the SQL recovery function **rechecks** the account, lease and receipt under canonical locks. Both scan and recover require a confirmed PostgreSQL COMMIT before returning; uncertain commits fail closed and discard the connection.
- Privileged config requires staging, `workerReleased` and **independently reviewed** `receiptRecoveryVerified`. The client, anonymous and authenticated users, and generic service-role clients have no EXECUTE privilege. No public endpoint, scheduler, DB migration or production activation has been created.

## Validation

- Executed the exact candidate recovery function with a disposable synthetic schema on connected Veldryn Staging PostgreSQL inside `BEGIN/ROLLBACK`, covering:
  - Already-committed VIP/VIP+ receipt recovery and idempotent second read
  - Supporter event/current transaction mismatch handled through typed notification request and original chain
  - Active lease denial; no-receipt manual hold; cross-account receipt rejection; ledger/request missing; multiple receipt conflict
  - Account-erasure write fence, privilege denial, **zero duplicate ledger or receipt writes**
- The post-rollback readback confirmed both synthetic schemas absent. The positive settlement and receipt *co-commit* are independently tested in the earlier full permanent and Supporter settlement fixtures; this targeted fixture uses minimal synthetic tables to test the recovery function's predicates and state transitions.
- Seven adapter behavioral tests passed in a synthetic JS harness, including known/unknown COMMIT, malformed input, idempotent recovery, no work and gating. Added Node 22 + PostgreSQL 16 checks to `.github/workflows/apple-notification-durable-ingress.yml`. **Exact-head GitHub Actions validation is still required.**

## Remaining release blockers

1. Real least-privilege hosted service, dedicated private PostgreSQL execution grants and a reviewed, versioned schema migration. The existing review candidate is not an operational procedure until these are proved.
2. Run real two-worker overlap and process termination tests, including a stalled transaction holding the task lock while another scans, unknown COMMIT, and account-erasure write fencing. No automated retry on `receipt_missing` or other ambiguous external outcomes.
3. Prove real App Store Sandbox signed notification, current provider status/history, restore, renewal, refund, billing retry and Supporter badge progression on signed iOS builds.
4. Finish account-deletion Apple revocation and durable erasure tests; verify native CI, App Store policies and actual signed iOS archive.
5. The native IAP fuse `APPLE_NATIVE_PURCHASES_RELEASED=false` and all server-side release gates remain off.

Veldryn 1.2.0 remains targeted for **direct App Store submission without a TestFlight beta requirement**. No App Store or live database deployment occurred here.
