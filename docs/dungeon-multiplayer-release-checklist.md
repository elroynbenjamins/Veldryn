# Dungeon multiplayer and reward release gate

**Status:** not executed. This document lists mandatory staging verification steps.
Do not infer production readiness merely from backend unit tests.

## Preconditions
- Staging migration state matches PR #669: read-only budget (00011), failure claim/quota (00012), read-only failure allowance (00013).
- Four separate authorized test accounts, with tank / two distinct DPS classes / support.
- One lower-geared and one well-equipped party; a Solo test account; disposable wallet currency for receipts.
- Current supported AAB has the pending-combat protocol and chosen-tier display. Enforce minimum supported version **before** gameplay backend is switched.
- Capture anonymized server request IDs / receipts / run IDs for debugging; never copy account secrets to issue comments.

## Multiplayer acceptance scenarios
| Test | Procedure | Expected |
|---|---|---|
| Fair matching | Level-unlocked but low readiness player uses Quick Match | Server chooses a conservative tier, never exceeds level unlock |
| Explicit tier | User selects Tier II while level-eligible for III | Server preserves II, never silently upgrades |
| Group composition | Queue 1 tank, 2 distinct DPS, 1 support | Only one role-valid 4-human roster enters |
| Ready check | 3/4 ready, fourth disconnects | No partial party runs; clear timeout/recovery |
| Unanimous route vote | Four clients vote before deadline | Single decision, one server-owned node resolution |
| Split votes | Multiple choices and conflicting votes | Server tie-break consistent and identical on all clients |
| Deadline expiry | No final vote for 8 seconds (10 for Live events) | First subsequent participant poll advances exactly once |
| Combat playback | Two devices with different polling delays | No premature victory, rewards, enemy outcome or final state; visual playback is progressive |
| Boss fight | 4-human high-tier run | Boss modifiers apply, damage roles useful, encounter within configured Live time band |
| Hard disconnect | One or more clients lose connection and return | Frozen team restored, AI policy and rewards enforced, no duplicate event |
| Failed run | Lose after early room and near boss | Consolation derived from progress; no enhanced charge spent; zero Fellowship |
| Repeat failures | 13 claims in same UTC week | First 12 capped small payouts; thirteenth zero; charges unchanged |
| Weekly reset | Test across week boundary | Consolation and enhanced budgets reset independently |
| Claim retry | Retry after network timeout; call twice concurrently | One credit ledger entry, one budget decrement at most, same idempotent result |
| Successful run | Tier I and Tier V full clears | Correct tier Marks, enhanced charge spent once, first-three successful Live Fellowship awarded once |
| Exhausted charges | Clear after 12 enhanced weekly claims | 20% tier Marks, no new charge consumed |
| Stale AAB | Old Android client after minimum version cutover | Safe upgrade prompt, cannot submit unsupported run state |

## Metrics for release
- **Sample-size baseline:** at least 1,000 seeded simulations per tier/gear band (`pnpm --dir backend test:dungeon-full-matrix`). CI smoke samples alone are not proof.
- Verify clear-rate targets for balanced parties: Tier I ~90–95%, II ~80–90%, III ~70–85%, IV ~60–75%, V ~55–70%. Treat these as starting targets, not guarantees.
- No double claims, lost run progress or misallocated role slots.
- Measure real Live run times by tier (excluding matchmaking), wait time for matchmaking, and failed-run consolation budget consumption.
- **Only after** passing staging tests, AAB smoke, minimum version enforcement, and migration verification should gameplay backend activate.

## Frostmarch (EXP_005) release status

`EXP_005` is fully authored and calibrated but held in `UNRELEASED_DUNGEONS`. Removing it
from that set is the single switch that releases it. Outstanding, in the order they block
release:

1. **Frostmarch is unwinnable for every party containing a HEXWEAVER.** This is what the
   roster disagreement between `coop-published-balance.ts` (0-21%) and
   `frostmarch-dungeon-calibration.ts` (90.0/87.7/69.7%) was concealing. Neither figure
   was the representative one, and the gap between them was not a tuning question:
   - Varying the two harnesses' differing inputs one at a time, with the composition held
     fixed, shows both inputs are load-bearing for Frostmarch and free for the released
     dungeons. On novice starter gear with first-available routing EXP_005 clears 15%; on
     live 2.0 gear with recovery-first routing it clears 87.5%; the two mixed cases give
     67.5% and 77.5%. `EXP_001` and `EXP_003` clear 95-100% in all four cells, which is
     why nobody had to choose between the two fixtures before.
   - Taking the realistic half of each harness -- live 2.0 gear from the calibration
     fixture, the full composition matrix and first-available routing from
     published-balance -- and sweeping all twelve role combinations over 1200 runs gives
     an aggregate 43.9%, but the aggregate is meaningless: the six WAYFINDER/RAVAGER
     combinations clear 74-95% and all six HEXWEAVER/KNIFE_DANCER combinations clear
     **0/100**, with the Bellbeast and the Cantor equally represented (43.4% / 44.4% of
     runs) so it is not a boss lottery.
   - Varying one damage class at a time isolates it to HEXWEAVER alone, not the pair:
     WAYFINDER+RAVAGER 80%, WAYFINDER+KNIFE_DANCER 72%, HEXWEAVER+RAVAGER **0%**,
     HEXWEAVER+KNIFE_DANCER **0%**. KNIFE_DANCER costs 8 points; HEXWEAVER costs all 80.
     No tank or support in the roster compensates -- all six HEXWEAVER combinations are 0.
   - It is specific to Frostmarch, and HEXWEAVER is not a weak class: on the same live 2.0
     gear HEXWEAVER+KNIFE_DANCER clears **99%** of `EXP_001` and **99%** of `EXP_003`,
     beating WAYFINDER+RAVAGER's 90% and 98% on the same runs.
   - **It is not a gear, Combat Power or tuning problem, and an earlier version of this
     entry was wrong to say it was.** `resolveAndFreezeLoadout` normalizes every
     participant to the dungeon's sync level, and it levels the primary stats outright.
     All four damage classes enter `EXP_005` with **attackPower 1906.25 and defense
     2287.5**, whatever they wear. Equipment, weapon archetype and Combat Power decide who
     may ENTER; they never reach the fight. Two probes settle it: scaling a party's attack,
     defense and HP by **2.2x** before freezing leaves HEXWEAVER at **0%** and moves
     WAYFINDER only inside its own noise band (80/80/75/60/75/75/80/90% across the sweep),
     and a field-by-field diff of the frozen snapshots shows the four classes differing
     only in maxHp, accuracy, evasion, critChance and haste.
   - What survives normalization is the **class kit**, and HEXWEAVER's is the outlier.
     `HX_CURSE` is the only damage opener with a cast time -- `castTimeMs: 600`, against 0
     for `WF_QUARRY` and `RV_CRUSH` -- and it pays out as shadow damage **over time**
     rather than on impact. Its maxHp is also the lowest of the four, 2147 against
     2495-2718. The open question is whether Frostmarch's boss timings swallow a delayed,
     ticking opener. Frostmarch is the first dungeon tuned tightly enough to expose it:
     Tier I attack multiplier 1.45 against 1.258 for `EXP_001` and 1.045 for `EXP_003`.

   The failure mode is also not attrition. 80 of 100 HEXWEAVER runs reach the boss, which
   is the same rate as the working compositions, and then lose every single one. The
   party gets there and cannot finish the kill.

   `backend/online/tests/coop-composition-coverage.ts` now measures this permanently and
   **fails today**, naming all twelve affected compositions. Run it with
   `npm --prefix backend run test:composition-coverage` (about 5.5 minutes; it is
   deliberately not wired into `test:online`, both because it is slow and because it is
   red). It asserts only that a legal composition can clear at all, never a rate --
   clear-rate bands stay with the per-dungeon calibration harnesses, which can set them
   per tier.

   The fix is a design decision and is deliberately not taken here, but normalization
   rules most of the earlier candidate list out. Anything acting on gear or Combat Power
   is dead on arrival -- it cannot reach the fight. That leaves three: tune `HX_CURSE` for
   co-op (drop the 600ms cast, or front-load the damage the DoT pays out over time);
   raise HEXWEAVER's normalized maxHp, which is the one surviving stat where it is clearly
   last; or soften Frostmarch's Tier I attack multiplier toward 1.35, which at roughly 20
   points per 0.05 would push WAYFINDER/RAVAGER parties out the top of the calibration
   band and so is the worst of the three. Gating the class out of the dungeon is not an
   option. Confirm the kit hypothesis before building any of them -- that HX_CURSE's cast
   time and DoT payout are what the boss timings swallow is the most probable reading of
   the evidence, not yet a measured fact.
2. The staging run in the Preconditions section above, which has never been executed for
   any region.
3. `EXP_006 Choir Caverns` is still unlisted entirely. It shares the Cantor with
   `EXP_005`, so decide whether it ships as a second Frostmarch dungeon or stays shelved.
4. The entry gate is weaker than intended. `DUNGEON_REQUIREMENTS.EXP_005` uses
   `requiresChapterOne: true` because the `requiresBossId` field the original gate used
   (`DUNGEON_SUNSCAR_CHAPTER_BOSS`) no longer exists on this branch. Restore a boss-clear
   gate before release; it is inert today only because `UNRELEASED_DUNGEONS` holds
   EXP_005 out of `publishedRegularDungeon`.
5. `backend/supabase/migrations/20261220130000_frostmarch_boss_loot_settlement.sql` has
   **not been executed** against any environment. `backend/tests/dungeon-boss-loot-sql-static.cjs`
   checks it only statically, for TS/SQL parity.

## Economy release note
The design workbook provides shop pricing targets, but a complete production Expedition Shop SKU/price/cap grant path is not verified. Do not ship new purchase claims or repricing just because price rows exist in design data.
