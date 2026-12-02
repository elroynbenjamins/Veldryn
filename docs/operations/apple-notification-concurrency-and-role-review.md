# Apple V2 notification queue — real concurrency and private-role review

**2 December 2026 • iOS 1.2.0 • Child of #2192 -> #2190 -> #2182 -> #2175 -> #2173 -> #2167 -> StoreKit #2072 • Release hold**

These changes **do not** install migrations, deploy a notification URL, schedule workers, enable checkout, register Apple credentials, change real player balances or submit an App Store build.

## Real, independent PostgreSQL sessions

`backend/tests/apple-notification-concurrency.sh` is a CI-only Bash harness requiring the exact disposable database name `veldryn_apple_notify_ingress_ci`. It loads the **actual private inbox, task-claim and receipt-recovery candidate functions** using `backend/tests/fixtures/apple-notification-concurrency-setup.sql`, then starts multiple independent `psql` clients against PostgreSQL 16.

1. **Held row:** Connection A locks the oldest ready task and publishes an advisory-lock barrier *after* obtaining its row lock. Connection B must use the existing `FOR UPDATE SKIP LOCKED` procedure to claim the next task within a 500ms lock timeout. Without `SKIP LOCKED`, this should fail.
2. **Seven overlapping workers:** One of four permanent-purchase tasks is already leased. Seven separate client processes race to claim the remaining three; all three IDs must be unique, and every task must have exactly one lease/attempt. An independent Supporter task must remain unclaimed until explicitly selected with `reconcile_subscription`. This checks that the two worker types cannot consume each other's queue.
3. **Double receipt recovery:** Two transactions simultaneously recover the *same* committed receipt; one must return `recovered`, the other `already_done`. Its task revision advances exactly once, with no ledger/receipt rewrite.
4. **Account-erasure race:** A separate transaction updates the account write fence and holds it; another connection attempts to recover a different receipt. It must block until deletion's fence commits, then reject with `RECOVERY_ACCOUNT_FENCED` and leave the task in manual review. A second advisory barrier makes the ordering reproducible.

The harness additionally asserts unchanged transaction and receipt row counts. Every subprocess failure ends the CI job. The GitHub workflow invokes this *after* the earlier disposable SQL fixtures. **This multi-process harness has been committed but its GitHub Actions completion has not yet been observed; do not report the races as passed until CI confirms.**

## Least-privilege observability — not a settlement executor

`docs/operations/apple-notification-observer-role-candidate.sql` creates a **NOLOGIN, NOINHERIT, NOBYPASSRLS** `veldryn_apple_notification_observer` group role, with `USAGE` only on the private schema, and **SELECT only** on the private notification inbox, task and receipt tables. RLS SELECT policies target this explicit role. The role has no Auth user access, Apple signed transaction/ledger access, direct INSERT/UPDATE/DELETE rights, or EXECUTE rights on inbox acceptance, job claiming/finishing or receipt recovery. It must never be granted to a client, Supabase `service_role`, `anon`, `authenticated` or exposed through PostgREST.

`backend/tests/fixtures/apple-notification-observer-role.test.sql` validates the role attributes, privileges, RLS policy presence, SQL reads under the role, and denial of every mutation/work function in the disposable PostgreSQL16 database.

**This observer is NOT a worker execution identity.** The current private `SECURITY INVOKER` settlement functions lock the account-deletion fence `FOR UPDATE`; a working least-privilege settlement role needs an independently reviewed cross-table lock and write protocol. Granting it unrestricted `UPDATE` on the deletion fence would allow a compromised process to unfence accounts. We intentionally **do not** create a privileged login role, grant broad write access to the fence, bypass RLS, or weaken account deletion to make these candidates run.

Before release, design a dedicated executor principal with only necessary procedure execution/DDL privileges and DB-lock-safe account write serialization, prove RLS and Auth permissions, and audit its network/secrets management. Never reuse mobile authentication, publish a Postgres DSN in the app, or treat a staged `service_role` key as an Apple verification credential.

## Validation performed now

- The exact notification inbox, queue claim, and receipt recovery candidate SQL plus synthetic setup passed on connected Veldryn Staging PostgreSQL inside **BEGIN/ROLLBACK**. Readback returned null for the test schemas.
- The observer-role candidate and its RLS/permission assertions were executed against similarly disposable synthetic schemas under **BEGIN/ROLLBACK** on PostgreSQL 17. The rehearsal required a **temporary, transaction-only membership grant to the staging test executor** because non-superuser `CREATEROLE` creates roles with `SET FALSE`. The role, membership and schemas all disappeared after rollback.
- The advisory-lock monitoring query compiled against staging. No multiple staging sessions were held and no player account was touched. The actual parallel tests run solely in the disposable CI database.
- `.github/workflows/apple-notification-durable-ingress.yml` now runs the multi-process harness and read-only role verification. Exact-head GitHub Actions validation remains outstanding.

## Remaining release blockers

Real signed Apple Sandbox current-state notifications and provider history recovery; dedicated least-privilege **write** principal; a versioned reviewed database migration and hosted worker; full account-erasure and Apple authorization revocation; verified native StoreKit purchase/refund/restore; multi-device session reassignment; and App Store Connect submission/review.

Keep `APPLE_NATIVE_PURCHASES_RELEASED=false`, notification worker release gates off, and all SQL as review-only until independent integration validation and formal release approval. Veldryn targets **1.2.0 direct App Store submission**, without a TestFlight beta requirement.
