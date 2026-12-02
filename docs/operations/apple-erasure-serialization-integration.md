# Apple settlement versus account erasure — shared serial gate (RELEASE HOLD)

**2 December 2026 • iOS 1.2.0 • Child of #2196 -> #2192 -> #2190 -> StoreKit #2072, with a required integration into account-erasure parent #1452**

## Reason

The existing private account-erasure and Apple commerce review candidates lock `private.account_erasure_write_fence_candidate` with `SELECT ... FOR UPDATE`. Under PostgreSQL's row-lock privilege model, that requires an UPDATE-capable principal. Giving a hosted Apple notification worker unrestricted `UPDATE` on the deletion fence would let a compromised worker change `fenced=true` to `false`; that is **not an acceptable release design**.

A separate **per-account serialization gate** allows a worker to lock one dedicated row while holding **no write permission on the erasure fence**. This is a staged, unshipped architectural candidate. It does NOT make the existing settlement SQL safe to deploy until *all* writer and deletion routines adopt the shared protocol.

## Exact review-only source

- `docs/operations/apple-erasure-serialization-gate-candidate.sql`: creates `private.account_erasure_serial_gate_candidate(account_id,lock_slot,created_at)`; `lock_slot` has the invariant `0` and cannot become another value. RLS is enabled. The dedicated `veldryn_apple_settlement_lock_candidate` is NOLOGIN, NOINHERIT, NOBYPASSRLS and may SELECT `account_id,lock_slot`, UPDATE **only lock_slot**, and SELECT `account_id,fenced` on the deletion fence. It may not UPDATE/INSERT/DELETE the fence, view `auth.users`, create/rename/erase gate rows, or invoke the erasure-side helper.
- `private.apple_settlement_account_guard_candidate(account_id)` (SECURITY INVOKER): atomically acquires the gate `FOR UPDATE`, then does a **read-only** check of the fence. Missing/invalid gate or fenced account raises an error. It returns no session, token, signed JWS, permission grant or account mutation.
- `private.account_erasure_serial_gate_begin_candidate(account_id)` (separate SECURITY INVOKER): restricted to a **trusted erasure coordinator**, not the Apple worker. It requires the existing Auth account, can provision a previously absent gate, and acquires that gate `FOR UPDATE`. It never clears the fence. The erasure coordinator must call it in the **same database transaction** as the existing `private.begin_account_erasure_candidate` fence transition, BEFORE its current `INSERT ... ON CONFLICT` / `SELECT ... FOR UPDATE` on the fence. This last coordination is **not yet wired** into parent #1452 and remains a release blocker.

## Required atomic call protocol

**Trusted Apple settlement transaction** (before any ledger, badge or receipt write):

1. Validate signed Apple provider facts outside the transaction using the pinned server-side Apple verification library.
2. Begin a PostgreSQL **READ COMMITTED** transaction; look up the verified notification account.
3. `PERFORM private.apple_settlement_account_guard_candidate(account_uuid)`; hold the lock **until COMMIT**.
4. Recheck immutable Apple token and notification lease/revision, then mutate only the verified Apple source and persist receipt in the same commit.
5. The existing Apple permanent, Supporter and receipt-recovery SQL candidates still use direct fence `FOR UPDATE`; they **must be converted to the gate-first protocol and positively retested** before any restricted execution role is allowed to invoke them.

**Trusted account-erasure transaction:**

1. Begin PostgreSQL **READ COMMITTED**; validate the independently approved request and account.
2. Call `private.account_erasure_serial_gate_begin_candidate(account_uuid)` **inside that transaction** before setting `fenced=true`. A missing gate may be created only by this trusted erasure path or account provisioning, NEVER by the Apple worker.
3. Keep the serialization row lock until the same transaction commits `fenced=true` with the durable erasure job.
4. Future Apple transactions attempting the gate must wait and then see `fenced=true`; Apple cannot reopen a deleted account.
5. ALL other authoritative account mutators must eventually adopt the same fencing protocol. Shared guild, party, market and system-settlement flows need explicit account/beneficiary semantics. This is not a game-wide fence yet.

No `service_role` or mobile client receives the new role. The lock role is NOT a full settlement-writer identity: it has deliberately **no Apple ledger, grant, receipt, task or badge-write privileges**. Those need an independent privilege map, signed-verifier trust boundary and deployed worker identity review.

## Tests conducted

- `backend/tests/fixtures/apple-erasure-serialization-gate.test.sql` exercises the **exact** candidate SQL with synthetic private/Auth schemas, NOLOGIN role, narrowly scoped UPDATE, RLS policy checks, missing gate rejection, unauthorized erasure-helper invocation, account reassignment, invalid lock_slot, unauthorized fence mutation and trusted deletion fencing. Executed successfully on connected Veldryn Staging PostgreSQL 17 in a `BEGIN/ROLLBACK` rehearsal. All temporary role and schemas were absent afterward. Staging's non-superuser test principal required a **temporary transaction-only role membership** to exercise `SET ROLE`, also rolled back.
- `backend/tests/apple-erasure-serialization-race.sh` provisions a distinct, **disposable PostgreSQL 16 CI database**, starts independent worker and erasure sessions, and uses an advisory barrier to verify both orderings (Apple worker first, deletion first) plus missing gate denial. The script refuses to run unless its parent environment is the known disposable CI database. It cannot touch Veldryn staging or production by design.
- The GitHub Actions `Apple durable notification ingress` workflow now runs both the role regression fixture and real multi-connection race script after its earlier notification tests. **Full multi-process results remain unverified until the exact-head CI run passes**.

## Mandatory remaining review and release holds

1. **Cross-branch integration:** add the erasure-only gate helper to the actual begin-erasure transaction in #1452; adopt the gate-first lock in permanent VIP/VIP+, Supporter subscription and receipt recovery candidates in #2182/#2190/#2192; separately reconcile a single versioned schema and functional test fixture. Current prototype alone **does not stop an existing ungated writer**.
2. Review row-lock ordering and READ COMMITTED isolation across all sensitive game writers. Reject any worker request with a missing gate, even for an authenticated player.
3. Review the dedicated *execution* role separately; don't solve permissions by granting UPDATE on account fence or using SECURITY DEFINER to bypass ownership checks.
4. Real Apple Sandbox purchases, provider notifications/history, signed iOS device/StoreKit tests, full deletion/revocation, hosting and production migrations remain undone. Release flags and `APPLE_NATIVE_PURCHASES_RELEASED=false` remain off.

Veldryn 1.2.0 remains targeted for **direct App Store publication without TestFlight**, after release blockers have genuinely passed.
