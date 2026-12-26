# Core gameplay optimization review candidate, 2026-12-25

Base: main `e20aa6288a7d93b7caed4b87c8f26742bf2c8fbe`, followed by correctness PR #2805. No deployment, data migration, production mutation or balance change.

## Correctness prerequisite (#2805)
- Confirmed receipt recovery keeps the newer authoritative state without requiring another GET; original command result is kept and one durable ID is acknowledged.
- Plain storage allocation fills all eligible partial stacks before opening slots; no tagged copies are merged. Craft cancellation uses effective paid capacity of the original active/parked owner, then shared Bank, with all-or-nothing refund and unchanged Gold policy. The current market v24 SQL helper already fills all plain partial stacks. Historic #2107 isolated material SQL is not mounted on main.
- Bulk favorites match single item-wide favorite's settlement-free policy; exact locks retain their previous settlement fence. No overflow deletion or expiry semantics changed.

## Replay / ownership / traffic follow-up
- Combat uses a lazy deterministic timeline; stopped hunts do not plan unreachable encounters. A one-cycle goal with no additional idle rule/review override probes an actual 60-second prefix before the offline upper horizon, and still uses exact boundary search. The eager materialized gathering timeline remains unchanged: an experimental generator materialization increased a synthetic 108,000-action Node run from ~39ms to ~98ms.
- Inventory selection uses one immutable verified ownership and loadout index; individual sell/salvage checks retain storage and gold behavior. Actual disposal commands still validate current state. Multi-lock verifies all exact copies before one record update; duplicate/foreign/unknown custody checks preserved.
- Explicit `?conflict=lean-v1` lets newer gameplay clients receive a small stale revision error before expensive projection. Both receipt reads remain, including the race where the same request commits during load; legacy clients receive their existing full stale snapshot. Dedicated Luxe/Admin QA/support paths unchanged. Client still refreshes an authoritative save and does not retry ambiguous writes under a new ID.
- Root time-based alert computations retain their clock triggers; state-only unlock/ranking/overflow selectors no longer recompute on every clock tick. Forge availability, recipe list and batch slider share one lazily generated queue forecast per state/time. Reservations still validate current authoritative state, not the presentation model.

## Synthetic before/after evidence
Raw Node timing, warmed four-run median, not a native frame-rate, real Edge CPU, database latency or production load result. Exact earlier and candidate compiled engines were evaluated with identical synthetic state and timestamp.

| Scenario | Earlier | Candidate | Outcome |
|---|---:|---:|---|
| Compact Dawnkeeper, 30-hour requested window, injured | 166.60ms | 2.39ms | 0 kills |
| Same, one-cycle goal | 188.73ms | 6.02ms | 1 kill / 5.381s |
| Same, attrition | 119.52ms | 35.07ms | 1663 kills / same qualifying seconds |
| 500 exact records, 100 selected, disposition summary | 384.14ms | 7.94ms | Identical result |
| Same, bulk lock | 213.64ms | 4.60ms | Identical state |
| Mock stale command response | 3686 bytes | 80 bytes | Same conflict code / both receipt reads |

Replay comparison: 304 exact full reward + claim-state matches across all nine classes, preparation, injury/health, elapsed intervals, one-cycle goals and 34 companion definitions, plus existing 211 settlement/45 checkpoint lockout tests. The active hunt timeline, candy/preparation, idle rule and queue recovery fixtures cover deterministic changes. Further production-like Edge CPU and signed native-device UI profiling remain required. Do not infer native performance from Node alone or enable compact snapshot/telemetry changes without profiling.
