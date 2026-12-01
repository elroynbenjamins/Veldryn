# Regional completion boss counterplay — 27 November 2026

Private QA only. Parent #1943 exact head 2019412acb7ee7bc6fb1e569bacd84f5f4a214a1 integration passed (run 45995605358): 864 executions, 216 matched sets. All four arms won every encounter (72/72 per boss per arm); both enhanced phases fired in every enhanced encounter. Mixed reference gear average seconds:
| Class | Fallen Knight | Sand Tyrant | Frost Wyrm |
|---|---:|---:|---:|
| Bastion | 96 | 65 | 71 |
| Ironwarden | 48 | 41 | 42 |
| Dreadguard | 44 | 35 | 35 |
| Dawnkeeper | 86 | 91 | 85 |
| Stonecaller | 45 | 49 | 45 |
| Ravager | 16 | 17 | 16 |
| Wayfinder | 11 | 12 | 11 |
| Hexweaver | 19 | 19 | 21 |
| Knife Dancer | 13 | 13 | 12 |

Mixed reference and common gear both cleared; neither wipe nor timeout. Boss phases fire but fast builds have less exposure to repeat mechanics. Do not solve this by raising HP alone. Numbers from synthetic engine fixtures, not live gear or gameplay. Parent mobile, Edge, skills and gem runtime remain red.

## New fixed-stat pressure candidate
Retain exact mixed boss HP/AP/DEF, phase thresholds, original shields, debuffs and damage coefficients. Shorten repeat cooldowns by 20% Fallen Knight, 25% Sand Tyrant, 30% Frost Wyrm; retain cast time, telegraph and interruptibility. Add small direct damage pulse at each authored HP threshold (.24/.30/.36 AP coefficient respectively, physical/fire/ice; target current enemy of boss). Phase pulses immediate, not telegraphed; deliberately bounded sensitivity, no HP floor, forced downtime, unavoidable one-shot or positional mechanic. Faster cast repetition may expose slower builds to more pressure; measure survival and avoid assuming it is superior.

## Counterplay and role coverage
324 matched five-arm sets, 1620 additional executions, nine classes/two specs, two same seeds, all three endpoints. Exact source reference/common Q10–30 and partial-tier common loadouts (helmet/legs/cape/ring capped to preceding tier). Preserve original enemy reference from pinned reference loadouts. Compare:
1. mixed_counter: reproduce prior mixed counter loadout (216/216 wins for previously tested gear), plus new mixed gear;
2. pressure_counter: enhanced pressure, same actor and approved starting direct secondary conversion;
3. pressure_default: three legal default skills, same enemy and equipment;
4. pressure_offensive: three legal offensive skills, same enemy and equipment;
5. pressure_counter_basic: counter build, same pressure, approved-start secondary conversion additionally applies to basic attack coefficient only. No ordinary-hunt doubled/widened scaling or attack cadence on boss, no stat/DoT/heal/shield/cooldown changes, Damage classes identical actor definitions. Potential indirect changes in resource/procs and healing measured. This is separate boss-specific sensitivity, not new runtime or player entitlement.

All candidates are preselected, not chosen after results. Counter selection uses existing legal authored effect score and is not proof of optimality or actual counter benefit. Report duration, wins, timeouts, wipes, remaining HP/enemy HP, phase and cast events, interrupts, actual debuff-cleanse events (not all forms of cleanse), phase damage and recovery. Confirm identical stats, thresholds, unchanged player equipment, legal builds, determinism and rejects ordinary-hunt policy on boss (parent), dungeon IDs/party/persisted-state for new boss projection. Private mock digest-bound authority only, no production verification or unlock/grant implementation. New exact-head CI pending.

Next evaluate actual boss pressure tradeoffs and alternative counter-builds; choose lowest viable candidate, don't enforce one class or skill. Ordinary Tank progression remains separate and unresolved; Support leading candidate from #1942 retained. Develop server-owned authenticated, idempotent completion receipts and existing victory migration separately after source/gate verification. Ashlands disabled, T5 preparation separate. No main merge/deploy, no live changes.


## 29 November follow-up — matched outcomes and seed robustness

On the exact Dawnkeeper correction head 23721a47, extend the private counterplay matrix from two seeds to four. Preserve all original two-seed fixtures and the historical 216-win fence; new seeds are diagnostic, not new release gates. 648 matched sets / 3,240 executions / 2,592 pairwise comparisons planned. No new combat tuning.

Compare the following within identical boss, class, specialization, equipment profile and seed:
- mixed counter to pressure counter: isolates the boss pressure candidate;
- pressure default to pressure counter: isolates skill selection;
- pressure offensive to pressure counter: tests the tradeoff with offensive builds;
- pressure counter to pressure counter basic: isolates the proposed tank/support basic attack conversion.

Emit gains and losses separately, both-win and both-fail cases, terminal player and enemy HP, duration only among paired victories, casts, interrupts, cleanses, damage taken and healing. Report by boss/specialization and boss/gear; include exact changed-outcome cases with skill IDs and seed index. Reject duplicate or missing arms and verify transition accounting. These are matched synthetic outcomes, not a population win-rate estimate or proof of equal Combat Power. Existing legacy RNG, generated Edge parity and mobile gates remain binding. Do not select or activate a pressure coefficient until the new exact-head CI evidence is reviewed; no live changes or deployment.


## 29 November follow-up — equipment percentage / specialization interaction

Parent #2005 exact head aa1f4cf3, integration run 46290968002, source job 141434252837: 648 matched sets and 3,240 executions, all five arms won. Counter vs default: -13.168s paired duration, +2.873 percentage points remaining HP. Counter vs offensive: -0.219s, -0.330 points remaining HP, +1.077 interrupts. Basic conversion vs counter: -3.643s across all roles, +1.245 points HP. Pressure vs mixed: +1.821 completed casts, -3.650 points HP. Synthetic fixtures cannot establish win-rate advantages; no equal-CP claim.

Re-use counter and offensive baseline fights from the first two seeds, pinned reference and low-common gear. Three bosses x 18 specs x two strategies x two gear profiles x two seeds = 432 factorial sets. Add 1,296 fights for primary, secondary, combined (1,728 total including existing baselines). Primary is the existing regional V19 role sensitivity. Complementary test-only lane: tanks HP +4% or defense +3%; damage ability damage +3.5% or attack +3%; support defense +3%. These values re-use prior sensitivity magnitudes, not approved innate or random-roll magnitudes. Both lanes are isolated post-compile QA projections on actual source-verified non-set Forge fixtures. Preserve all original affixes and authored skills. Verify disjoint channel order independence, source digest unchanged, finite outcomes and exact unique coverage.

Report each channel's incremental HP, combined HP, healing, damage taken, and the factorial contrast (combined - primary - secondary + base). Duration contrasts include only cases where all required arms win. Report 216 matched skill-selection contrasts and flag identical selections, so identical loadouts are not counted as evidence for distinct builds. Exact victory changes retained. No actual random-roll replacement, set authorization, innate stat allocation, CP equivalence, tuning, release or production change. Next use results to choose narrower source-owned set/innate/affix candidates; do not infer multi-channel item budget balance from this experiment. Legacy Synchronization, mobile core and generated Edge parity remain open. New CI pending.


## 29 November follow-up — set milestone and innate budget audit

Parent #2007 exact head 8cac8639, private integration run 46293259058 job 141441398231 passed all 432 factorial sets / 1,728 arms (all won). Combined channel mean remaining HP gains by class: Hexweaver 4.23pp, Ironwarden 2.20pp, Dreadguard 2.09pp, Bastion 2.05pp, Ravager 1.90pp, Wayfinder .95pp, Dawnkeeper .90pp, Stonecaller .85pp, Knife Dancer .56pp. Of 216 skill contrasts, 40 used identical skills; 176 were distinct. No superiority or item budget conclusion.

New source-only audit enumerates all 15 pinned original sets (42 members) and 48 unissued T1–T4 sets (204 members, 108 bonus concepts). Compare original draft milestone percentages under highest-only versus additive interpretations; expose mismatch between 2/4 authoring thresholds and the 2/3/4 balance draft, without silently choosing a policy. Enumerate legal disjoint-slot milestone pairs in the expanded catalogue, distinguish same-family cross-tier stacking and repeated mechanic channels. Static and conditional candidates remain distinct; neither is implemented or authorized. The pinned source manifest currently has no distinct innate field: do not infer innate values from random affixes or existing base profiles. Recommended next: agree explicit tier-specific budgets, milestone semantics, cross-tier stacking rules and source-owned innate schema before introducing mint or runtime effects. All new evidence runs in the existing private source integration gate. No production changes, coefficients, set activation, or CP approval; fresh CI required.
