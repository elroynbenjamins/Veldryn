# Combat 2.0 RNG — isolated current-main foundation

2026-12-02 — hidden review only.

## Why this split exists

The previous #2181 child correctly identified the reviewed full-range action-stream RNG candidate, but it implemented the review helpers in the shared live `deterministic-rng.ts` file and inherited the 469-file #2172 umbrella. That made its CI result inseparable from unrelated Skills, Equipment, Enemy, dungeon and migration failures.

This current-main slice moves the Combat 2.0 random-process experiment into an **additive review module**:

- `backend/src/server/combat/v2/action-stream-rng-review.ts`
- `backend/src/server/combat/v2/__tests__/action-stream-rng-isolated-review.ts`

Live `backend/src/server/combat/deterministic-rng.ts` remains byte-owned by 1.x and is not modified.

## Candidate semantics

`COMBAT_V2_RNG_RELEASE_CANDIDATE_V1` names the previously reviewed `action-stream-qa-v2-full-range` policy.

The review preserves two properties separately:

1. **Independent action streams** — each source/target/ability/event-kind pair has its own ordinal. Unrelated action scheduling cannot move another stream.
2. **Full 52-bit normalization** — the exact same digest bytes are divided by `2^52`, rather than the historical live divisor that leaves the legacy cursor in the lower half of [0,1).

A separate full-range cursor review exists only to compare identical legacy digest bytes. It is not a replacement for live `CombatRng`.

## Isolated regression

The focused test proves:

- unrelated streams do not perturb the target action stream;
- an attempted miss still consumes one action ordinal;
- seed changes alter the sequence;
- QA v1 and v2 use identical digest bytes and differ only by normalization;
- live 1.x `CombatRng` retains its existing historical range;
- action-stream and cursor full-range fixed samples cover all ten deciles;
- full-range action-stream mean remains centered;
- full-range cursor selection reaches all members of a four-value candidate set.

## CI boundary

The dedicated workflow fails if:

- the live 1.x RNG file contains the review API;
- the isolated review does not compile/run;
- a live combat source imports the review module.

This PR does **not** make the RNG candidate authoritative for Combat 2.0. The hidden engine must later import it through the server-owned V2 authority path, and the full Synchronization matrices must be rerun there.

## Remaining Combat gate

The earlier completed evidence for the full-range action-stream policy remains useful, but release still requires a current-main hidden-engine integration that preserves all optional authority channels and reruns the short/30-second synchronization gates. No legacy numerical fence is relaxed by this foundation.
