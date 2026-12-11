# Recorded dungeon completions — deployment 2026-12-11

Owner confirmed that recorded completed dungeon runs should be included without retrospective replay-skip adjudication. This is a count of server-recorded completions, not a claim that every run was exploit-free.

- Exact capture SQL at e8771972144ed4f550104670c1e0cd7569d9948f. Staging migration 20261211104047; production 20261211104059, both remembrance_2026_dungeon_capture. Do not blanket-push duplicates.
- Deferred trigger fixture on staging passed with run, entitlement, private state and final node inserted in differing order; echo excluded, repeated backfill added zero, no diagnostics. Staging installed, zero historical qualifying runs.
- Production backfilled 1,736 account-run pairs across 15 accounts, all qmode. Exact source/ledger count matched after install. Three triggers enabled; zero errors and zero frozen snapshots. No authenticated direct SELECT. Earliest recorded eligible completion Oct 30, 06:19 UTC; label partial coverage.
- Eligibility: completed run and private run phase, qmode/live, no practice or event, final combat victory, participant final entitlement, eligible real account. Count once per account/run; no echo assistance, reward-claim multiplicity, failure, or timing heuristic. Real live-mode completion remains untested because no production live matches were present.
- Expanded finalizer candidate and rollback rehearsal now include dungeonRunsCompleted; staging passed. Shared reader contract, eight locales and Adventures display updated; application build and bundle parity remain outstanding. No finalizer activation, reveal, rewards or automatic cleanup change.
