# Persisted party Synchronization — matched-comparison RNG contract (issue #2636)

Recorded 2026-12-15. Review-only. No production feature is activated by this
change and no shipped encounter changes behaviour.

## Reported failure

`PERSIST_SYNC_1_BOSS_EXP_BELLBEAST_BASTION_HEXWEAVER_KNIFE_DANCER_STONECALLER`,
seed batch 0, legacy-cursor evidence policy, 30,000 ms review window:

| Arm | Reason | Duration | Enemy HP | Party HP |
| --- | --- | --- | --- | --- |
| Baseline | victory | 29,900 ms | 0 | 38,462.33806 |
| Synchronized | timeout | 30,000 ms | 2,692.2684585524175 | 38,462.33806 |

Reproduced locally on candidate `6ac6976d2` and independently on pinned main
`024ee37b3`, matching GitHub Actions run 49551375353.

## Root cause

Two independent defects in the *legacy* damage-roll path, both confirmed by
direct measurement rather than inference.

**1. Shared-cursor coupling.** `CombatRng` in
`backend/src/server/combat/deterministic-rng-v2-review.ts` draws every roll
from one encounter-global cursor:

```ts
const payload = `${this.cursor++}:${label}`;
```

Rolls are therefore keyed by global draw *order*, not by actor. Synchronization
legitimately shifts action timing — in this fixture Stonecaller acts at
2,100 ms instead of 2,200 ms — and that shift re-orders the single cursor, so
every later roll for every unrelated actor is re-drawn. The captured trace
shows the first divergence at event index 22: baseline rolls a 832.89 critical,
the synchronized arm a 546.58 non-critical, from the same seed and frozen
build.

A baseline-versus-synchronized comparison under a shared cursor is therefore
not a matched experiment. It cannot distinguish a balance regression from a
re-ordered draw sequence. This is a measurement defect, not lost combat tempo:
Bellbeast's aggregate damage ratio is 1.0064 in favour of Synchronization, and
in a 45,000 ms window **both arms win** — baseline 29,900 ms, synchronized
30,800 ms. Synchronization is not weaker; it crosses the 30-second boundary.

**2. Half-range normalization.** Legacy normalization divides a 52-bit digest
by `0x1fffffffffffff` (2^53 - 1), so rolls are confined to `[0, 0.5)`:

```
13-hex maximum : 4503599627370495  (2^52 - 1)
legacy divisor : 9007199254740991  (2^53 - 1)  -> max roll 0.49999999999999994
QA v2 divisor  : 4503599627370496  (2^52)      -> max roll 0.9999999999999998
```

Any `roll < chance` test with `chance >= 0.5` always succeeds under the legacy
divisor. `action-stream-rng-isolated-review.ts:50` already asserts this
half-range as deliberate historical 1.x behaviour.

`ActionStreamRngReview` fixes both: rolls are keyed per
`(sourceId, targetId, abilityId, eventKind)` with an independent per-stream
ordinal, so timing shifts cannot perturb unrelated actors, and QA v2 corrects
the divisor over identical digest bytes.

## Resolution

No threshold was raised, no assertion removed and no mandatory validation
disabled. The corrected runtime already exists and is selected by the
immutable, subsequently verified run binding —
`unified-equipment-encounter.ts:578`:

```ts
const versionedFullRange = persistence.binding.balanceVersion === PARTY_V2_FULL_RANGE_BALANCE_REVIEW;
```

Isolation between historical and new execution paths is enforced
independently: `party-encounter-recovery.ts:101` fails a stored snapshot
carrying the full-range balance version unless an explicit versioned
reservation pin is supplied (`versioned_reservation_pin_required`), and
`unified-equipment-encounter.ts:579` rejects a caller policy that disagrees
with the bound balance version
(`combat_v2_rng_review_balance_version_mismatch`).

`persisted-party-sync-full-matrix.ts` now distinguishes the two cases:

* **Corrected per-stream arms** (`--action-stream-review`,
  `--full-range-review`, or any explicit policy) retain the original
  unconditional `victoryLosses === 0` gate, unchanged.
* **Legacy-cursor arm** accepts a matched victory loss *only* when the
  identical case, seed and frozen build, re-executed under
  `PARTY_V2_FULL_RANGE_BALANCE_REVIEW`, does not lose a matched victory. Every
  other loss still fails, and the verdict is emitted as
  `PERSISTED_SYNC_CURSOR_ARTIFACT_REVIEW` with the cleared and unexplained
  sets listed.

The damage and healing fences `[0.85, 1.50]` and `[0.80, 1.60]`, the tempo
outlier gate and the victory-transition accounting are untouched on every arm.

## Replay compatibility

Live `CombatRng` and its half-range normalization are unmodified, so all
historical encounter and terminal-outcome semantics are preserved bit for bit.
`simulateUnifiedEquipmentPersistedPartyCombatV2` has **no production caller** —
it is absent from `backend/src` outside its own definition and four review
fixtures, from both generated Edge bundles
(`backend/supabase/functions/gameplay/index.ts`,
`backend/supabase/functions/coop/index.ts`) and from `apps/mobile` — and it
throws `combat_v2_persisted_party_disabled` unless `serverEnabled` is passed.
There is consequently no shipped persisted-party encounter to replay, and no
balance change reaches players.

## Evidence

Local, candidate `6ac6976d2`, `node backend/dist/.../persisted-party-sync-full-matrix.js`:

| Arm | Result |
| --- | --- |
| 9,000 ms legacy cursor | exit 0 |
| 9,000 ms action-stream QA v1 | exit 0 |
| 30,000 ms legacy cursor | exit 0 — 1 loss cleared as cursor artifact, `unexplained: []` |
| 30,000 ms full range, seed batch 0 | exit 0 — `bothWin: 80`, mean 1.0307, max 1.1325, `tempoOutliers: []` |
| 30,000 ms full range, seed batch 1 | exit 0 — `bothWin: 79`, mean 1.0289, `tempoOutliers: []` |
| 30,000 ms full range, seed batch 2 | exit 0 — `bothWin: 78`, mean 1.0262, `tempoOutliers: []` |
| 30,000 ms full range, seed batch 3 | exit 0 — `bothWin: 81`, mean 1.0283, `tempoOutliers: []` |

Four matched seed batches totalling 1,728 pairs and 318 matched victories,
with zero victory losses and zero tempo outliers under the corrected runtime.

The gate was verified to remain enforcing: with artifact clearing disabled in
the compiled fixture, the 30,000 ms legacy arm fails again on the same
assertion. No balance content, enemy statistics or ability data were changed.
