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

## Atomic shadow settlement and claim continuation (passes 183–190)

The private mixed checkpoint review now retains each settled activity's
reward bundle and exact settlement time. It does not record a cumulative
unfinished-leg preview as a settled reward. Terminal comparison verifies
the entire ordered journal as well as both resulting states.

After two completed distinct partition reviews match, the status command
can return a canonical commit-shape rehearsal: expected and next wallet,
revision, combat XP/Gold/kills, exact segment identities, guild effort
intervals and legacy contribution compatibility blockers. This is not a
live canonical command and must not be sent to a gameplay write RPC.

With an additional internal `atomicRequestId` the same disposable fixture
transaction can rehearse a CAS on **shadow tables only**. The original
online save and wallet are re-read under locks. The transaction creates
or reads one shadow head for the original account revision, atomically
updates shadow state/wallet/revision, inserts one immutable request
receipt, and records the complete per-segment packet. Stable segment keys
are based on account/revision/ordinal rather than monster or recipe.
A deferred SQL constraint rejects a commit without the matching receipt
and a complete chronological segment list. Exact retries read back the
same shadow result; a different request cannot consume that original
source revision again. Both review session IDs and terminal checkpoint
digests are recorded in the shadow receipt. No live reward authority,
canonical receipt, gold wallet or online save is modified.

A separate private exact-encounter continuation rehearsal can settle a
first ordinary unqueued hunt window ending exactly at a completed
encounter, rebase to a second reward window and retain signature ICDs,
the original session seed, cumulative kill/champion counters, support
state and fractional reward remainders. Its two comparison lanes use
the same signature with distinct checkpoint partitions. It does not
accept or persist a client cursor and cannot resume a mid-encounter
claim across newly applied progression. Both windows are currently
bounded to five minutes and the original offline allowance.

### Remaining release blockers

- The canonical gameplay command's server-owned preprocessing,
  entitlement/grant projection, Forge/companion/seasonal reconciliation,
  receipt replay and postprocessing must still be integrated. Never
  promote a disposable projected save directly to production.
- Verify current canonical RPC SQL against the repository's legacy
  four-contribution cap and request+target source identity. A mixed
  claim needs exact segment identities and settled end clocks; do not
  flatten earlier intervals into commit time or discard overflow entries.
- Review segment-aware guild Muster activity attribution, guild effort,
  Party Event EP sources and existing canonical receipt retention.
- Define production cursor custody, exact mid-encounter plan continuation,
  offline-cap discard semantics, activity mutation fences and safe
  rejection/recovery. The exact-boundary rebase is a private candidate,
  not a production save format.
- Validate the new shadow migration in disposable Postgres only. Exercise
  retries, stale source and wallet, competing request IDs, corrupt/missing
  peer proof, rollback after shadow CAS, missing or overlapping segment
  rows, account erasure cascades and transaction isolation.
- Run the original 30-hour partition/runtime validation and end-to-end
  canonical parity before any live feature activation.

No tests, builds, migration application, or deployments were performed
as part of this source-only development batch.
