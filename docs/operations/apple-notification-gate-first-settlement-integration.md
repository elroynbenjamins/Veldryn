# Apple notification settlement: shared account gate-first integration

**2 December 2026 • Veldryn iOS 1.2.0 • Child of commerce PR #2200 • Paired deletion PR #2201 • RELEASE HOLD**

The pre-existing permanent-purchase, Supporter-subscription and receipt-recovery SQL candidates all previously performed `SELECT ... FROM private.account_erasure_write_fence_candidate FOR UPDATE`. That requires broad update permissions on an account-deletion fence, which a compromised Apple worker could use to unfence a player. This change replaces that unsafe direct fence-row lock in **all three actual code paths**, not merely in standalone documentation.

## SQL changes

1. **VIP / VIP+ settled purchase and refund**: `docs/operations/apple-notification-permanent-atomic-candidate.sql` looks up the immutable inbox account, invokes `private.apple_settlement_account_guard_candidate(account_id)`, then reads the deletion-fence flag without `FOR UPDATE`, before task, owner-binding, ledger and receipt locks. Its atomic Apple-only source projection and receipt semantics are otherwise unchanged.
2. **Supporter renewal, grace, expiry and refund**: `docs/operations/apple-notification-supporter-atomic-candidate.sql` performs the exact same guarded lock ordering ahead of the subscription snapshot, badge checkpoint, source projection and transactionally committed receipt. Existing monotonic sequence, promotion/Google Play isolation and badge accrual safeguards are retained.
3. **Receipt-only orphan recovery**: `docs/operations/apple-notification-receipt-recovery-candidate.sql` acquires the shared gate and reads the fence without writing to it before the receipt validation and one-time task completion. A missing gate cannot recover a receipt even if the Apple ledger previously committed.

The shared gate candidate and lock-only role are defined by **parent PR #2200**. Its trusted erasure-only helper is now called by the actual private `begin_account_erasure_candidate` in companion **PR #2201**, before activating `fenced=true` or creating the erasure job. Both paths must be consolidated into **one** reviewed versioned migration, with a consistent `READ COMMITTED` lock order, before either can become a production guarantee.

## Exact combined database rehearsals

The three **existing** disposable SQL fixtures were updated to include the actual gate schema and a provisioned per-account gate before settlement or recovery, and to use the trusted deletion gate helper when simulating erasure. Additional negative assertions delete the gate temporarily and require the precise `APPLE_SERIAL_GATE_MISSING` rejection; no Apple ledger, badge receipt or notification state may change. The tests also prove the limited NOLOGIN lock role has no direct Apple transaction/receipt write permission or execution access to the actual settlement and receipt-recovery routines.

All three combined tests passed against connected Veldryn Staging PostgreSQL 17 in isolated synthetic `BEGIN/ROLLBACK` schemas:

- **VIP / VIP+** purchase, duplicate prevention, same-chain refund, independent source preservation, erasure fencing, missing gate rejection and no lock-role entitlement execution.
- **Supporter** active, renewal/latest signed chain, paid expiry, verified grace, refund, badge checkpointing, promotional lifetime isolation, wrong lease/receipt, erasure fencing, missing gate rejection and limited role privileges.
- **Receipt-only recovery** valid permanent and Supporter receipts, idempotency, live lease exclusion, missing ledger/typed request, duplicate receipt, erased account, missing gate, and no lock-role task mutation.

Each post-rollback readback returned `null` for the synthetic Auth and private schemas and `false` for the created lock-role existence. No real player, private credential, payment receipt, Auth account or deployed database object was modified.

GitHub Actions `.github/workflows/apple-notification-durable-ingress.yml` already executes these three test fixtures and the separate genuine multi-process PostgreSQL16 race scripts. **Exact-head CI and actual two-process race success remain unverified until GitHub reports completion.** A synthetic single-transaction rehearsal is not equivalent to a passed parallel-process CI run.

## Mandatory remaining security/release holds

- **Privileged execution model** remains unresolved. The NOLOGIN gate-only role is deliberately **not** authorized to access `auth.users` or mutate the Apple ledger, Supporter badge, task, or receipt tables. A real dedicated settlement executor would need reviewed grants or narrow owner-controlled procedures, signed provider trust boundaries, RLS, secret management and audit. Do not solve this by granting it unrestricted fence UPDATE or generic service-role access.
- The lock-only role's existing column-level UPDATE permission could permit excessive cross-account row locking/denial of service by a compromised process. Before deployment, constrain use to independently authorized task identities and enforce queue ownership, resource timeouts and statement budgets. The current design is a **prototype**, not a production-ready security boundary.
- The gate table has a foreign key to `auth.users` with `ON DELETE RESTRICT`. The real account-deletion worker must remove or retire the gate **only during its verified destructive stage**, without prematurely making the account eligible for writes or breaking durable deletion proof retention. This lifecycle is **not implemented** here.
- The erasure integration is in **separate draft PR #2201**; overlapping gate DDL must be reconciled before merging. Existing ungated gameplay, Auth, guild, party, market and direct-write paths also require a complete fence audit.
- Native `APPLE_NATIVE_PURCHASES_RELEASED=false` remains unchanged. No real signed Apple Sandbox transactions, provider-history recovery, physical-device purchase/refund/restore, production schema migration, worker hosting or App Store submission occurred.

**Release target** remains Veldryn **1.2.0**, direct App Store submission without a TestFlight beta requirement, subject to all real release-blocker checks.
