# Extended Chronicle capture — deployed 2026-12-11

## Exact reviewed SQL
- Candidate: `remembrance-2026-extended-capture-candidate.sql` at commit `0c66c87c64efa6b888cf5d4ba545ea188e188c30`.
- [Validation run](https://github.com/elroynbenjamins/Veldryn/actions/runs/48756263136): disposable SQL, actual trigger assertions, concurrent writer and independent recovery phases all passed.
- CI-generated migration artifact filename: `20261211094053_remembrance_2026_extended_capture.sql`.
- Applied by the hosted migration API using the exact candidate bytes; staging recorded `20261211094635`, production recorded `20261211094659`, both named `remembrance_2026_extended_capture`.
- These are distinct migration history versions. Do not copy the artifact into automatic migrations and blanket-push it to an already installed environment. Reconcile history and check existing table definitions before generating any follow-up migration. The reviewed SQL is retained here; no duplicate migration is introduced.

## Readback
- Staging: 16 recovered receipts, 11 progression accounts, both triggers enabled, zero diagnostics, both seed/backfill markers completed.
- Production installation: 2026-12-11 09:46:59 UTC. Recovery: 9,553 receipt rows (114 accounts), 585 progression rows, 17,631 crafting actions, both triggers enabled, zero capture failures, zero 2026 snapshots.
- Earliest retained positive duration settlement: 2026-12-04 09:44:32 UTC; crafting settlement: 2026-12-04 11:11:53 UTC. Neither is a guarantee of complete history; report partial coverage.
- Staging advisor notes the private tables have RLS enabled without policies; intentionally deny direct access. Do not add a permissive policy.
- Receipt recovery and progress seed were run in separate transactions with bounded statement and lock timeouts.

## Release boundaries
Capture only. The existing finalizer, scheduled reveal, rewards, and clients are unchanged. Extended metrics will not be visible until a separately reviewed immutable finalizer/reader/UI update. Verify actual post-install receipt and state writes, permissions, diagnostics, and scheduler state before final integration. State observations are latest stored progression, not lifetime acquisitions; craftingActions are batches/actions, not item quantities. Preserve the existing exclusion of 2026 active days. Do not include disputed dungeon metrics before authoritative clear audit.
