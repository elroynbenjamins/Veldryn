# Party Events 2.3 — private mixed checkpoint review

Status: implementation candidate, not runtime validated. No production API,
feature flag, migration or reward authority is enabled.

## Review contract

- Entry point: `reviewPartyHuntMixedCheckpoint23` (disposable fixture only).
- Begin: account/character/revision/request ID, duration in milliseconds, and
  optional partition `standard` or `offset`.
- Advance: same scope, expected sequence and checkpoint digest. No client
  reward, projected save, arbitrary cursor, equipment coefficient or clock.
- Status: same scope; optional `compareRequestId` checks a separately completed
  review of the identical source and horizon with a distinct partition.
- Initial horizon is limited by the locked original account offline entitlement
  (8–30 hours), server clock and 30-hour absolute limit.
- Each lane has its own cursor and clock. Normal combat slices are 30 seconds,
  60 seconds, 120 seconds or 240 seconds by horizon; offset uses 15/16 of that.
  Natural noncombat segments are processed independently, not arbitrarily split
  into new reward seeds. A long single noncombat segment may still be expensive.
- Maximum 600 advances, 32 combat legs and 64 noncombat segments per lane.
  Compact persisted rows are bounded to 2 MiB JSON (with SQL text overhead)
  and 32 MiB total per session. A budget violation aborts without applying rewards.
- A saved state is reused by digest while unchanged; combat cursor completions
  are stored as timestamp/flag suffixes. Restore verifies compact records
  in sequence, loads bounded pages and retains only necessary projections.
- Intermediate combat rewards remain cumulative previews; only the completion
  of a leg updates the projected state. Receipt digests bind completed legs
  and natural noncombat segments to their resulting save and prior receipt.
- A terminal peer comparison requires two different actual checkpoint paths
  and exact matching terminal lanes. It is not independent engine validation,
  not persisted release certification, and does not authorize payouts.

## Validation before rollout (not executed)

1. Compile/typecheck private server and shared mobile modules; confirm existing
   live reward paths have unchanged defaults and generated bundle parity.
2. Apply hidden schema only in a disposable database; test source revision,
   account fence, ownership, append invariants, stale retries, corrupt record
   rejection, storage caps and interrupted transactions.
3. Compare all four signatures and baseline across 5-minute, 2-hour, 8-hour,
   24-hour and 30-hour horizons under distinct partitions. Include mid-fight
   checkpoints, food/overflow stops, candy and meal expiry, preparation,
   champions, queue targets, progression and switching loadouts.
4. Include failed recovery, near-zero remaining horizon, no available next
   activity, paused queues and unsupported compact build effects.
5. Measure peak memory and latency of restore, preview and long single
   noncombat settlement. Repeated cumulative projections and array reconstruction
   may still be expensive. Fail closed if budget or parity is not met.
6. Only after these gates, design separate atomic live settlement using the
   existing authoritative gameplay CAS and receipts. Never promote a QA
   projected save directly to a live save.

The hidden migration is a design artifact, not applied to any database.
