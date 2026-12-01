# Veldryn 2.0 — staging migration gate (2026-12-01)

Status: **HOLD. Source audit only; no staging or production SQL executed.** This is a gate, not permission to deploy.

## Pinned baseline

- Main inspected: `68d60b293286a08bf07449f87cc1e210af92f94e`.
- Hidden Gathering integration inspected: `a75defa1560be7c0bdbfe485528d8c1afbd8cb46` (#2012).
- Hidden World Boss integration inspected: `2940b9075ea2237c2c11aaa7eb7ef4038858e6d4` (#1917).
- Compare exact migration histories with the chosen staging target before any apply. The actual deployed migration ledger has NOT been checked in this pass.
- Existing isolated PG17 test job passed on an earlier core integration commit (run 46737692727, job 142965940297). Current exact-head CI remains pending; historical evidence is not current approval.

## Migration classification

| File / subsystem | Source status | Required gate |
|---|---|---|
| `backend/supabase/migrations/20261118124500_combat_v2_build_persistence_hidden_v1.sql` | Actual hidden migration; absent on inspected main | Review ownership, revision CAS, grants, RLS, preexisting state |
| `backend/supabase/migrations/20261118213000_combat_v2_solo_snapshot_hidden_v1.sql` | Actual hidden migration; absent on inspected main | Apply only after build persistence in isolated QA; immutable first-write and stale-revision race |
| `docs/operations/sql-drafts/20261119_combat_v2_solo_rewards_ledger_REVIEW_ONLY.sql` | Review-only; not a deployable migration | Real transaction-local wallet, XP, custody, Inbox and issuer |
| `docs/2-0/choice-allocation-storage-review.sql` and `choice-loadout-storage-review.sql` | Review SQL; not deployable migrations | Character ownership, revision, request idempotency, busy-state and legacy compatibility |
| `tools/qa/regional-completion-pg17-review.sql` | Disposable synthetic schema/roles; never a migration | Isolated PG17 only, no player progression credit |
| World Boss / Party Event / Market 2.0 | Separate retained branches, not fully reconciled | Verify source registry, real settlement and all required SQL dependencies before promotion |

Do not copy any review SQL into the migration directory as a shortcut.

## Staging go/no-go checklist

1. Confirm an isolated, approved staging project and connection target; never use production credentials or deploy against main as part of this review. Read metadata and compare exact schema/migration history first. Freeze source commit and two generated Edge hashes; require byte parity on the actual staging candidate, not an upstream artifact.
2. Inventory existing tables, functions, roles and grants, plus dependent clients, active sessions, activity queues, loadouts, inventory and currency ledgers. Capture an approved recoverable backup and demonstrate restore on an isolated copy; record recovery point/time requirements and schema/Edge rollback versions. Do not copy real player data into CI.
3. Rehearse the two real hidden migration files in timestamp order against fresh PG17 fixtures. Check SQL application, RLS, denied public/anon/authenticated access, service-only RPCs, ownership, stale revision, 16 independent sessions, first-write and lost acknowledgment recovery. Verify no hidden route is mounted.
4. On approved isolated staging, rehearse legacy account read compatibility, a representative synthetic character at each tier, active/parked characters, in-flight activity, exact gear and saved loadouts. Preserve Gold, gems, resources, pets, companions, cosmetics, entitlement state and receipt identity. No bulk player conversion until a separately reviewed mapping and dry-run conservation report exist.
5. Keep all 2.0 release and reward gates disabled until persistent source ownership and approved economy policies are wired, all transaction legs commit atomically, and same-encounter replay, duplicate delivery and rollback tests pass. Do not treat synthetic QA receipt digests as production authority.
6. Stop on any schema drift, public grant exposure, stale revisions, reward discrepancy, missing dependency, parity failure or failed recovery rehearsal. Roll back application/Edge to a known compatible version first; do not drop tables containing first-write receipts, ledger history or player progression. Any database rollback requires explicit reviewed forward/compensating migration or tested restore, with accounting for new writes.
7. Record exact-head CI results, migration hashes, isolated test output, approval and remaining blockers. Keep Frostfall and existing release branches untouched.

## Disposable guard

The regional-completion QA script must refuse missing opt-in, unexpected DB name, non-loopback/libpq service connection overrides, wrong PostgreSQL version, existing game schemas/roles or populated public schema, and re-execution against an already populated review database. The dedicated workflow now includes negative guard tests and the original eight-session concurrency/rollback test. This is a safeguard for the disposable runner, not authentication of a staging environment.

No migration, production feature flag, player balance or actual staging state was changed in this pass.
