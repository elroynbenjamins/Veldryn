# Account erasure / Apple commerce shared serialization — review-only candidate

**2 December 2026 • Veldryn iOS 1.2.0 • Child of account erasure PR #1452; paired with commerce lock PR #2200**

This change is not a deployed migration. It does not erase real accounts, revoke Apple credentials, change Supabase production/staging schema, enable native purchases or unblock App Store submission.

## What was changed

- Includes the **same byte-for-byte review-only gate candidate** at `docs/operations/apple-erasure-serialization-gate-candidate.sql` as commerce PR #2200.
- Updates the actual private `begin_account_erasure_candidate(account,request,approval)` review function: after confirming the Auth account exists, it calls `private.account_erasure_serial_gate_begin_candidate(account)` **within the same database transaction** and **before** provisioning/locking/updating `private.account_erasure_write_fence_candidate`. The helper creates the gate only for a trusted existing Auth account, locks that gate `FOR UPDATE`, and holds the lock through fence state transition and erasure-job creation.
- If the deletion request is cancelled, mismatched, unapproved, expired, wrong-session or otherwise denied, PostgreSQL rolls back both the attempted gate provisioning and fence/job mutation. Successful and duplicate-intake calls return the existing blocked job receipt; retries must not produce a new job or unfence the account.
- The restricted Apple lock identity is `NOLOGIN/NOINHERIT/NOBYPASSRLS` and **cannot** call the erasure-only gate helper or INSERT/UPDATE/DELETE the fence. Its Apple guard checks the gate first and then reads the fence; a completed erasure therefore blocks subsequent Apple writes.

## Validation

- Updated `backend/tests/fixtures/account-erasure-begin-test.sql` to include the shared gate candidate and assert gate atomicity, successful fence, idempotent retry, no leftover gate after rejected requests, unrelated-account isolation, restricted execution grants and a direct Apple worker guard test after deletion.
- `.github/workflows/account-erasure-begin.yml` now watches the shared gate candidate in addition to the existing erasure begin SQL and regression fixture.
- An independent PostgreSQL staging **BEGIN/ROLLBACK** rehearsal compiled the actual gate and begin functions together in synthetic schemas, passed cancelled-request rollback, successful blocked erasure job, one gate per account, atomic fence activation, idempotent retry and denial of API-role access to the privileged helper. No synthetic schemas or roles persisted.
- The new restricted Apple post-erasure test has been added to the exact GitHub SQL fixture. GitHub Actions exact-head validation is still required; an isolated synthetic staging test does not prove a real deployment.

## Still unsafe to activate

The **Apple permanent, Supporter and receipt recovery candidate functions** in #2182/#2190/#2192 currently lock the original fence directly. All must adopt the **same gate-first** protocol and be retested with the actual restricted executor *before* any new worker credentials or write permissions are issued. The account-erasure parent must also complete live Auth session revocation, Apple authorization grant revocation, physical deletion and shared game/system writer-fencing coverage. This gate serializes only participants that actually use it; it does not magically secure all game writes.

The gate candidate was copied into two **separate draft branches** to allow isolated review. When those branches are consolidated, retain **one** canonical gate migration, one role/grant policy and one common lock protocol. Do not execute duplicate `CREATE ROLE`/table/function statements on a live database.

Keep player-facing account deletion and StoreKit checkout disabled. Continue preparing **direct App Store release of 1.2.0 without a TestFlight requirement**, subject to release validation.
