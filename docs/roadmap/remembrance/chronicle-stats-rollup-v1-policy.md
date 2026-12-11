# Annual statistics retention policy (candidate, not activated)

## Storage and semantics
- Recent raw immutable settlement receipts: at least 14 complete UTC days; atomic move to one account-day record.
- Recent daily detail: at least 90 days; move whole months once their last day is outside the retention window (typically 90–120 days).
- Permanent account-month aggregates: one row per active account per month, with receipt count and compact additive metric object. Monthly reads combine raw, daily and archived monthly layers exactly once. Quarterly/calendar-year results are derived from month-aligned ranges, not stored a second time.
- Immutable year-end Chronicle snapshots are separate. Do not feed the existing 2026 special Dec 31 cutoff from whole-month aggregates: it is not a calendar-month boundary.
- These periods are UTC **settlement-date** statistics, not Amsterdam earning-date realm reports. Offline work settled now is credited to its authoritative settlement period. Delayed ingestion of a previously sealed timestamp is rejected for reconciliation; never restamp an old receipt.
- Additive counters only. Highest levels and ownership are point-in-time/max metrics, unique unlocks are sets, and active days/streaks need separate exact calendar coverage (e.g. monthly day masks). Never sum these as receipt counters.
- Missing historical data remains unknown/partial; coverage metadata and source-specific policy must accompany any published result.

## Replay/retention guarantees and limits
The compactor uses shared/exclusive control-row locks and atomic DELETE RETURNING, so rows cannot simultaneously exist in two accounting layers after commit. A failed upsert rolls back the source deletion and watermark. Replays with identical immutable source ID/timestamp are deduplicated while raw, and rejected for sealed days. Source adapters MUST prove stable settlement timestamps/identities and no restamping after upstream idempotency expiry; if they cannot, use a durable sequence/checkpoint or keep a separate replay registry. Never silently discard a genuinely delayed settlement; route it to reconciliation. No client access or new client requests.

## Deployment gates
- Verify metric conservation and replay, account isolation, error rollback, source identity lifetime, multi-session lock/load behavior and coverage metadata.
- Wire approved adapters only after their receipt contract is audited. Bootstrap any trusted history before advancing the raw watermark. Keep source namespaces disjoint to prevent counting a receipt twice. Do not delete the live 2026 source ledgers until the immutable 2026 snapshot and all consumers have been audited; this candidate does not read or mutate them.
- Schedule the private compactor at 03:20 UTC daily, initially inactive. Enable only after the above gates. Bound transaction time and batch size under representative load; alert on failures, monitor lag, row counts, table size and autovacuum. PostgreSQL may reuse freed space without immediately shrinking the relation file; do not run VACUUM FULL on live tables.
- Staging rollback rehearsal verified mixed raw/daily/monthly totals and full metric equality, duplicate/conflict handling, sealed replays, current-day settlement, per-account isolation, recent-day queries, archived-day rejection, and no direct grants. Scheduler registration was separately rehearsed inactive and rolled back. Disposable CI and migration artifact preparation added; no hosted rollup installation or source cleanup yet.

## Production sizing sample (2026-12-11)
Read-only count of the existing extended Chronicle receipt ledger: 9,553 rows, 271 unique account-days and 114 unique account-months, 2,342,912 bytes including indexes. This is roughly 98.8% fewer permanent monthly rows than retained receipt rows; actual disk savings depend on row widths, indexes, retained hot data and vacuum.
