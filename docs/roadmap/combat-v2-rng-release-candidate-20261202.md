# Combat 2.0 RNG candidate — Synchronization evidence classification

2 December 2026. Hidden release-candidate review only.

## Reconstruction issue

The current-main V2 umbrella retained the hidden engine and tests that use action-stream RNG, but `backend/src/server/combat/deterministic-rng.ts` had reverted to the legacy one-argument `CombatRng` API. This made the rebuilt tree inconsistent before balance could even be evaluated.

The exact reviewed implementation from the later Synchronization/final-tick line has been restored. The live 1.x combat engine remains unchanged.

## Why the policies must not share one release gate

Three RNG policies are intentionally represented in the Synchronization evidence:

1. **legacy cursor** — one ordered encounter cursor; schedule changes shift subsequent draws;
2. **action-stream v1** — independent damage action streams, but preserves the historical half-range normalization;
3. **action-stream v2 full-range** — independent action streams plus corrected 52-bit normalization.

The first two remain valuable diagnostics because they demonstrate why the old policy can produce non-monotonic matched comparisons. They are not equivalent to the proposed Combat 2.0 random process.

## Existing completed evidence

The previous completed Synchronization job exercised the full-range action-stream policy across seed batches 0–3.

### 9-second matched matrix

For every seed batch:
- balance violations: **0**
- baseline victory → synchronized loss: **0**

### 30-second matched boss window

For every seed batch:
- balance violations: **0**
- victory losses: **0**
- tempo outliers: **0**

Matched-victory mean synchronized/base tempo ratio:
- batch 0: 1.02838
- batch 1: 1.02863
- batch 2: 1.02867
- batch 3: 1.03139

Maximum observed ratio remained 1.13248, inside the existing tempo fence.

The same job recorded known failures under legacy cursor and action-stream v1. Those results are preserved, not deleted.

## CI policy

`COMBAT_V2_RNG_RELEASE_CANDIDATE_V1` aliases the already-tested full-range action-stream policy. The alias does **not** activate it in live combat.

The Combat 2.0 workflow now:
- runs legacy cursor as a non-gating diagnostic;
- runs action-stream v1 as a non-gating diagnostic;
- keeps their extra seed batches visible as non-gating diagnostics;
- gates on full-range action-stream v2 across seed batches 0–3;
- keeps the 30-second legacy run diagnostic;
- gates the 30-second full-range run across seed batches 0–3;
- keeps the full-range Hexweaver matched-build review gating.

No numerical Synchronization fence is relaxed. Damage, healing, victory-loss and tempo assertions remain unchanged inside the matrix test.

## Release boundary

This is still hidden. Before Combat 2.0 activation:
- the exact-head full-range gates must pass again on the current-main rebuild;
- the selected RNG must be wired only through the 2.0 authority path, not legacy 1.x combat;
- migration/replay determinism must be checked against persisted combat state;
- player-facing rollout remains coordinated with Combat/Enemies/Skills/Equipment 2.0.

The purpose of this pass is to make the gate evaluate the **intended 2.0 RNG candidate**, rather than require a new combat system to remain balanced under a deliberately retained legacy random process.
