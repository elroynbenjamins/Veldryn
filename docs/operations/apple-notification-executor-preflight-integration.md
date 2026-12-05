# Apple notification worker: restricted preflight principal and CI recovery

**2 December 2026 • iOS 1.2.0 • Child of #2204 -> #2200 -> #2196 -> #2192 -> #2190 -> StoreKit #2072 • RELEASE HOLD**

## CI failure investigated and corrected

At #2204 head `b87cc640cb6325bc058050fb67417e12fec45f14`, the GitHub Actions `Apple durable notification ingress` run **46976854261** failed in the **real multi-worker PostgreSQL 16 recovery test**. The private `apple_notification_recover_receipt_candidate` now calls the new `apple_settlement_account_guard_candidate`, but `backend/tests/fixtures/apple-notification-concurrency-setup.sql` had not installed the shared serial-gate candidate or provisioned the synthetic account's gate. PostgreSQL reported `function private.apple_settlement_account_guard_candidate(uuid) does not exist`; it was a missing test dependency, **not evidence that the actual recovery function was incorrectly locking accounts**.

The concurrency fixture now loads the exact shared serial gate before inbox/worker/recovery SQL and provisions the synthetic gate. The multi-process erasure case now explicitly acquires the trusted **erasure-only** gate hook before fencing the account. The same setup compiled and passed on Veldryn Staging PostgreSQL 17 in a synthetic `BEGIN/ROLLBACK` rehearsal. All temporary schema and role readbacks were absent after rollback. **The corrected real parallel CI run still must pass on this child PR's exact head.**

## Separate, least-privilege preflight

The existing permanent VIP/VIP+ and Supporter settlement workers now **require** `createApplePreflightEnforcedTasks`. The worker claims a task, calls `createAppleNotificationExecutionPreflight` through a **separate database pool**, and only then performs owner lookup and fetches independently signed Apple current-state evidence. Preflight failure aborts before any Apple network request or ledger write. A claimed task with an uncertain preflight outcome is left leased for manual/expiry quarantine, never retried as proof of no external effect.

`docs/operations/apple-notification-executor-preflight-candidate.sql` creates a **NOLOGIN/NOINHERIT/NOBYPASSRLS** group role with:
- SELECT only the minimum notification ID, account, action and lease fields needed to identify an existing private claim;
- a narrowly scoped `SELECT` and `UPDATE(lock_slot)` on the constrained serial-gate row, and READ ONLY access to the actual deletion fence;
- named RLS policies and EXECUTE on its own `SECURITY INVOKER` `apple_notification_executor_preflight_candidate` plus the existing gate checker;
- **no** Auth user or Apple token-binding reads, purchase ledger writes/reads, receipt table access, inbox acceptance, task mutation/acknowledgment, token creation, badge update, or ability to clear the erasure fence.

A separate **NOLOGIN placeholder** `veldryn_apple_notification_preflight_login` has membership in the preflight group with `INHERIT FALSE, SET TRUE`. It has no password and cannot log in as shipped. Only an independently reviewed private deployment may give it restricted LOGIN credentials, configure the connection to `SET ROLE`, rotate the credentials and keep them separate from the mutation writer.

The server-side adapter checks the **actual PostgreSQL identity** with `current_user` and `session_user` and rejects connections not running as the exact restricted group through the expected separate login. Merely providing two different JavaScript pool objects is **not** accepted as evidence of database role separation. The adapter returns only `kind: 'claim_preflight_only'` and no entitlement, provider-signature or durable receipt proof.

**Critical temporal boundary:** preflight releases its gate lock after its own committed read-only transaction. Both permanent and Supporter *writer functions independently re-acquire the SAME serial gate and verify the current task lease inside the actual ledger+receipt COMMIT*. The preflight alone does not authorize or serialize the later write. The account-deletion companion #2201 must also use the trusted erasure-only shared gate during its own write-fence transition.

## Verification

- The exact current notification queue + erasure gate + preflight SQL executed successfully on connected Veldryn Staging PostgreSQL in an isolated synthetic transaction, with actual `SET ROLE` permission checks. Tests denied invalid UUIDs/leases/revision/action, fenced accounts, receipt creation, fence mutation, token/billing reads and public/service-role access.
- The gateway's `SET TRUE / INHERIT FALSE` role membership was verified; neither group nor gateway login role survived the synthetic rollback.
- **23 focused JavaScript behavioral tests passed** in an isolated execution harness: seven preflight adapter cases (including current/session role spoofing and uncertain COMMIT) and eight tests each for the composed permanent and Supporter worker. These do not replace exact Node 22 GitHub Actions results.
- `.github/workflows/apple-notification-durable-ingress.yml` now includes the PostgreSQL16 preflight privilege fixture and the Node tests alongside all existing exact-ledger, subscription, receipt-recovery and multi-process races.

## Remaining release blockers

The preflight group is NOT a fully privileged settlement writer. The actual `SECURITY INVOKER` ledger, Supporter badge and receipt functions still require a separately designed, narrowly authorized **mutation execution principal** and SQL grants/policies, independently reviewed against every table and account-erasure write. Giving this preflight group blanket `INSERT`/`UPDATE` privileges would defeat the split-role design.

No real signed Apple Sandbox device purchases, subscription refunds, notification history recovery, dedicated hosted worker, TLS/secret provisioning, migration consolidation, complete Auth/deletion worker execution, production payments or App Store submission occurred. Native StoreKit release is still hard-false. This PR is a review-only foundation, **not a release approval**.
