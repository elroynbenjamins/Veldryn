# Apple V2 notification queue and reconciliation worker — iOS 1.2.0 release hold

**2 December 2026. Child of PR #2167 / StoreKit parent #2072. Not deployed.**

This pass connects the previously proposed verified Apple V2 signed-notification inbox to a **server-only, durable, lease-fenced processing queue**. It does not expose a server endpoint, enable checkout, activate membership, change production schema, or make an actual Apple API call.

## Exact workflow

1. The existing `acceptAppleNotification` requires Apple's signed outer and nested JWS validation and server-owned account binding. `apple_accept_notification_candidate` now atomically inserts the immutable inbox row and **exactly one** private processing task for actionable transaction/subscription notifications. Identical notifications deduplicate; mismatched UUID, payload digest, owner or transaction are rejected. TEST is permanently acknowledged, unknown types stay in review, and neither creates tasks.
2. `private.apple_notification_claim_candidate()` atomically claims one due task via `FOR UPDATE SKIP LOCKED`, incrementing its revision and attempt count and creating a 60-second lease token. Work is never processed before the claim COMMIT. Expired leases enter `reconcile` instead of automatic replay, since an external Apple/ledger operation may still be in flight.
3. `createAppleNotificationReconciliationWorker` verifies the account belongs to the task, is linked and not anonymous or write-fenced, then calls a **trusted injected current-state reconciler**. That reconciler MUST independently retrieve and verify current Apple transaction/subscription evidence and commit the source-aware ledger and a matching private receipt, under a fresh account-fence lock. The historical notification alone is never permission to grant or revoke benefits. **The reconciler/receipt writer is not implemented or deployed in this pass.**
4. `private.apple_notification_finish_candidate` requires the exact unexpired lease and revision. `done` requires a durable receipt bound to this task revision, original transaction, account and transaction. A receipt may only be minted in the same committed transaction as separately verified settlement; the candidate SQL checks the receipt's existence and identity but does **not** cryptographically verify Apple's signature or ledger commit itself.
5. The only automatic retry requires independently verified **no external effect** and a bounded retry delay, for at most five attempts. A provider timeout, unknown DB COMMIT, expired lease or invalid receipt goes to review/reconciliation, not blind dispatch. The queue retains only minimal verified event identifiers and whitelisted error categories, never raw signed payloads or secrets.

## Tests and verification

- Added `backend/tests/fixtures/apple-notification-worker-lease.test.sql` and corresponding candidate SQL; an isolated schema-based transaction of the exact source functions passed on **Veldryn Staging PostgreSQL 17.6** under `BEGIN/ROLLBACK` with synthetic identifiers. It checked inbox+task atomicity, duplicate suppression, claim binding, wrong lease and missing receipt rejections, no-effect retry requirements, receipt-bound completion, replay protection, second-job claim, delayed retry, expired-lease quarantine, and denial of anonymous/service-role permissions. Post-rollback lookup returned `worker_schema_after_rollback=null`—no player or database change persisted.
- New seven database adapter tests and seven reconciliation orchestration tests passed in an isolated JS behavior harness; actual Node 22 + PostgreSQL 16 CI is now configured in `.github/workflows/apple-notification-durable-ingress.yml`, with exact-head GitHub Actions results to be verified.
- Review-only candidate SQL remains **outside** `backend/supabase/migrations`. No privileged role has been granted access; there is no scheduler, public URL or production runtime activation.

## Apple delivery semantics

Apple's [Responding to App Store Server Notifications](https://developer.apple.com/documentation/appstoreservernotifications/responding-to-app-store-server-notifications) documentation notes that **V2 production** notifications have five retries on failure, while **Sandbox sends once without retries**. A staging 503 is appropriate for an unacknowledged failure but cannot be relied upon to cause a sandbox redelivery. Build a verified [Get Notification History](https://developer.apple.com/documentation/appstoreserverapi/get-notification-history) recovery path and transaction/subscription periodic reconciliation before rollout.

## Remaining release blockers

The host's dedicated least-privilege PostgreSQL role and real durable migrations, actual Apple Server API current-state reconciliation, settlement receipt minted in the same DB transaction as the verified ledger write, real App Store Sandbox signed notifications/history recovery, account-erasure write fencing, secure secrets, monitoring, queue retention, retry budgets and real multi-worker/process crash tests are still required. Do not treat these candidate functions as secure public RPCs or turn on `APPLE_NATIVE_PURCHASES_RELEASED` on this basis.

Veldryn's iOS target remains **direct App Store release of 1.2.0**, with TestFlight optional and not required.
