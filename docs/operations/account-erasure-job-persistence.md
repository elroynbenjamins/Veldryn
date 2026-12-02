# Durable erasure job persistence (pass 15)

**Disposable PostgreSQL contract only.** No production queue, live migrations, account operations or provider adapters. Use the pass-13 step-specific evidence contract and pass-14 transaction fence when integrating; a synthetic boolean is never production proof.

The fixture uses one account/job identity, row-locked claim with SKIP LOCKED, stable operation key, per-attempt random lease token, revision CAS, lease expiry quarantine, explicit reconciliation and retry delay. A timed-out or ambiguous effect is never automatically re-dispatched. An expired executor may still have an external side effect in flight: verify its effect and guarantee safe deduplication/fencing before redispatch. Final completion follows all eight ordered stages, not an intake acknowledgement. Separate fixture roles cannot update the underlying tables directly.

Production integration gates:
- Atomically consume the approved intake and fence all writers, including concurrent cancellation/approval; current synthetic approvals are not the live queue.
- Use step-specific verified evidence and durable reconciliation receipts; minimize retained identifiers and establish access/retention policy. The fixture retains attempt outcomes but not detailed reconciliation observations.
- Implement lease renewal or bounded execution, retry budgets and escalation; blocked jobs require a separately authorized resume policy. The 60-second lease and 30-second delay are test defaults, not operational SLAs.
- Validate concurrent claims, crashes across real process/database restarts, actual external idempotency, multi-worker race conditions and real staging Auth/provider/Storage adapters. Single-connection fixture tests do not establish end-to-end durability or exactly-once semantics.
- Do not let a missing provider credential indefinitely prevent erasure; transient errors require recovery, while verified permanent unavailability has a documented fallback.
- Do not enable account deletion or merge this release-hold branch before review, current main reconciliation and exact-head CI.
