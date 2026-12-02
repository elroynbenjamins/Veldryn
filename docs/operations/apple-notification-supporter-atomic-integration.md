# Apple Supporter notifications — atomic sessionless settlement (iOS 1.2.0)

**2 December 2026 • Child of #2182 -> #2175 -> #2173 -> #2167 -> #2072 • Release hold; no deployments**

## Purpose

This pass completes a review-only **Supporter subscription worker foundation**, parallel to the VIP/VIP+ permanent-purchase worker. App Store Server Notifications V2 may arrive without a player session. They trigger a fresh, **server-verified** Apple transaction plus status/renewal lookup, never a client-authorized grant or lifetime extension. Exact product is **case-sensitive `Supporter`** (`supporter_monthly` canonical SKU).

## Database and trust boundary

`docs/operations/apple-notification-supporter-atomic-candidate.sql` implements `private.apple_notification_commit_supporter_candidate` as a **SECURITY INVOKER, private-role-only, review candidate**. It is not a migration or public API. The trusted server must independently verify Apple's JWS, app bundle, Sandbox environment, account token and current subscription statuses before calling it. It does **not** verify Apple cryptography inside PostgreSQL.

- Locks the verified notification's account-erasure write fence first, then the exact revision/lease-bound task and existing immutable Apple owner token. Requires a non-anonymous linked account and prevents any cross-account or already-settled notification from changing subscriptions.
- Adds `notification_id` as a mutually exclusive alternative to `session_id` in the **existing** `apple_subscription_requests_candidate`. It never invents an Auth session or changes the existing interactive checkout contract. Both paths use the **same monotonic sequence and subscription snapshot**. A stale interactive response cannot roll back a later verified notification.
- Verifies current signed Supporter transaction and renewal timestamps, expiration, grace billing retry, Apple status (active/expired/retry/grace/revoked), revocation consistency, request freshness and monotonic snapshot sequence. Persists the normalized Apple ledger fact with the existing `apple_record_verified_fact_candidate` guard.
- Calls the existing Supporter badge checkpoint function **before and after** changing Apple subscription coverage, so old verified time is settled before a new expiration/grace period is projected. It computes Apple-only time coverage across chains; Google Play, promo, VIP/VIP+ and previously earned Supporter badge progress are not overwritten. Auto-renew off alone does not remove a paid period. A verified refund removes the Apple source but retains independent Google/promo coverage.
- Inserts the exact notification/task-revision/event-transaction/owner-specific receipt in the **same transaction** as the Apple ledger, source projection and badge update. It grants no lifetime membership and changes no account inventories or player-owned assets.

The unmounted `notification-supporter-settlement.mjs` adapter uses the existing `reconcileAppleSupporter` signed-evidence policy with a validation-only sequence, then passes the normalized facts into SQL which allocates the real sequence. Only a **confirmed database COMMIT** yields `kind: durably_committed` for the worker. Errors, uncertain commits, stale facts, wrong receipts or account mismatches fail closed. No client-controlled authorizer or JWS is accepted by the HTTP ingress. The separate `notification-supporter-runtime.mjs` claims only `reconcile_subscription`; the VIP/VIP+ runtime claims only `reconcile_transaction`.

## Verification on 2 December 2026

The actual repository candidate SQL for the permanent ledger, original subscription schema, original Supporter badge coverage/checkpoint helpers, notification inbox/worker, and new writer were combined inside an **isolated synthetic PostgreSQL schema** on the connected Veldryn Staging database. A single `BEGIN/ROLLBACK` rehearsal passed:

- Active Supporter status, owner/lease binding, replay rejection, transactionally committed receipt and badge activation
- Newer renewal transaction with the same original chain and a shared monotonic sequence; auto-renew off does not terminate paid time
- Grace after paid expiry; invalid grace without verified billing retry rejected
- Signed refund tombstone; Apple-only Supporter coverage removed, Google/promo/VIP sources preserved, accrual paused when no source remains
- **Independent promotional lifetime Supporter** stays active/accruing across an Apple refund, and stops when the independent promo is removed
- Wrong lease, forged dual session+notification origin, expired account fence, no extra receipt or token creation and role grants denied

Post-rollback readback confirmed synthetic schemas absent. This is **not** a production migration or a real purchase. No real user rows or credentials were accessed or changed.

Eight settlement-adapter and six composed-worker JavaScript tests passed in isolated execution harnesses, including provider errors, forged JWS facts, source ownership, uncertain COMMIT, wrong receipts, Supporter-only task selection and release flag refusal. Dedicated Node 22 + PostgreSQL 16 CI has been wired into `.github/workflows/apple-notification-durable-ingress.yml`; exact-head GitHub Actions success is still required.

## Remaining release blockers

1. **Untrusted caller risk:** PostgreSQL cannot itself attest to JWS verification. Before any migration/deployment, audit the **dedicated least-privilege worker DB role**, its restricted execution grants and how the hosted server establishes the signed Apple evidence. Never grant the public, authenticated mobile user, or generic `service_role` execution.
2. **Real Apple Sandbox:** signed transaction/renewal and status chain, billing retry, refund, restore, grace, purchase cancellation, session switch, durable notification history recovery and iPhone signed build tests still required.
3. **Concurrency & recovery:** simulate two workers, reconnect after unknown commit, lease expiry after ledger commit, out-of-order provider snapshots, interactive purchase racing asynchronous notification, account deletion and badge accrual checkpointing. Do not retry unknown external effects merely because a lease expired.
4. **Deployment/release:** the candidate SQL lives under `docs/operations`, not live migrations. No scheduler, environment activation, App Store Connect URL, Apple production credentials, native IAP fuse release or App Store submission occurred.
5. The **account-erasure worker**, Apple authorization revocation and the remaining native iOS release checklist must be completed and tested end-to-end before direct App Store submission.

The target remains **Veldryn 1.2.0 direct App Store publication**, without requiring TestFlight.
