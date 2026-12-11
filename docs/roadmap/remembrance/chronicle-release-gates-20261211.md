# Chronicle release gates — 2026-12-11

## Verified production state
- Skill capture has processed one post-install observation; no new scouting claims yet; both error counts zero, no frozen snapshots.
- Existing finalizer scheduler is active for December 31 only (every five minutes, with UTC guard and bounded timeouts). No schedule or event flag was changed.
- Re-ran exact extended finalizer with installed staging capture tables and rollback fixture: passed; no snapshots persisted.
- The previous celebration CI app failure was TS1117 in two duplicate identical countdown translations. Removed only the duplicate lines; a fresh complete build is required.
- Prior isolated rollup database CI passed. Prior Edge artifact was generated from obsolete head 72ba11a; don't use it. Regenerate both bundles from exact latest source with `pnpm --dir backend build:online`; review both diffs, ensure 650 roster threshold, run `node tools/verify-gameplay-edge.mjs` and `pnpm --dir backend test:remembrance`; commit both generated outputs together. Deploy compatible readers before installing expanded finalizer. Run mobile typecheck and UI test. Do not blanket-push previously applied capture migrations.

## Dungeon source audit — read-only
Production expedition_runs has 1,736 completed qmode runs, 35 failed, 4 active; event runs are separate. All 1,736 completed non-event, non-practice runs have an identified controller, exactly one successful final combat victory node, and a matching participant final entitlement. Echo assistance entitlements are not clears. All completed qmode runs have a completion timestamp. Median run wall time 95.8 seconds; 1,248 runs' wall time was shorter than their sum of simulated encounter durations. Wall-time discrepancy is not proof of exploitation (replay acceleration and server simulation can explain it). No reliable anti-skip cutover evidence yet. Do not blacklist players, delete rewards, or publish dungeon totals based on this timing heuristic. Omit the dungeon metric until authoritative completion proof and exploit mitigation are confirmed; then capture only verified eligible real-account runs, deduped by run and account, with honest coverage.

## Permanent tracking
Added exception-only reconciliation queue (compact metrics, immutable receipt identity/timestamp, revision and reason; no full payload) and checked compaction wrapper. Actual staging rollback trigger rehearsal proved revision replay is not counted, is queued, blocks compaction, and has no authenticated grants. The guarded cron registration rehearsal passed and was rolled back. It remains inactive/uninstalled.
- The guard only blocks Chronicle compaction, not the upstream 7-day receipt pruning job. If extraction itself fails, metrics may be absent; recover source promptly before source retention expires. Add source-retention reconciliation/alerting before live activation. Do not automatically accept revision resets or delete pending rows.
- Still need operator proof/reconciliation for legitimate reset or failed receipt, representative lock contention validation, and exact-head build validation. No raw 2026 ledger deletion or production rollup installation.
