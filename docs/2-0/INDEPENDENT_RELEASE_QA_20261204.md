# Independent 2.0 acceptance QA — pass 1 (2026-12-04)

Baseline: release candidate #2324, exact commit d07755061da3163f168d3e9bd8e69b73f5bdef7b. Review only. No production reads or writes, release flag edits, gameplay changes or migrations.

## Migration acceptance

Existing disposable SQL rehearsal locks account and full roster, writes sidecars and one immutable receipt, checks entire persisted legacy JSON and revision, rejects unresolved Hunting/class skill policy, and tests rollback and 16 concurrent retries in PGlite. These are source-reviewed tests, not fresh execution evidence or actual production serialization. Existing migration preview keeps original XP and levels. The sidecar rehearsal does NOT reject proposedCombat.requiresAccessReview or requiresSavedLevelReconciliation; the flags are recorded, not resolved. This is acceptable in a private projection but must not be interpreted as a complete activation gate.

Recomputed exact lifetime-XP curve from combat-xp-curve.ts for internally consistent legacy levels:

| Legacy combat | Retained lifetime XP | Proposed combat |
|---:|---:|---:|
| 10 | 118272 | 10 |
| 20 | 765096 | 17 |
| 25 | 1387792 | 21 |
| 30 | 2254840 | 24 |
| 40 | 4842232 | 30 |
| 45 | 6618640 | 32 |
| 50 | 8752056 | 35 |
| 60 | 14189456 | 40 |
| 75 | 25624376 | 47 |
| 100 | 54880136 | 58 |

**Release hold:** preserve previously earned region, boss, travel and equipped-item eligibility using explicit verified historical entitlement mappings, not blanket unlocks. New content remains gated by its authored requirements. Rehearse all three characters, including parked characters and active jobs; verify before/after gold, bank, premium balance, purchases and cosmetics, pets, companions, exact gear copies (quality zero, affixes, enhancements, sockets), inventory overflow, loadouts, receipt history and offline activities. Historical conversion helper equipment-legacy-migration-v24.ts caps upgrade rank and conditionally drops incompatible sockets/enchant flags; do not activate that legacy helper for current catalogue without explicit compensation/retention policy and mapping proof. It is not evidence that any player data has already been lost.

Test next: missing/duplicate/foreign roster, valid cached level drift, Hunting progress, all nine classes with fractional XP carry, active/parked job ownership, revision races, repeated receipt, failure between sidecar and receipt, post-migration legacy client writes, cross-platform relogin, restore rehearsal. For every case compare persisted originals plus usable entitlement/ownership, not just JSON equality. No real player fixtures in CI.

## Equipment economy

Source-derived arithmetic over 498 preview designs, 469 recipes, 80 material identities. Recursively expanded bills with batch outputs amortized, not rounded whole-batch purchases. Lower median for even samples.

| Tier | Recipes | Median assembly gold | Median assembly seconds | Median raw units | Standard hunt/enemy candidate dependency | Median craftable set gold |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 88 | 300 | 113 | 14 | 88 | 900 |
| 2 | 94 | 1100 | 204 | 32 | 94 | 3900 |
| 3 | 94 | 4400 | 357 | 40 | 57 | 15900 |
| 4 | 97 | 8900 | 561 | 97 | 97 | 35000 |
| 5 | 96 | 10600 | 707 | 53 | 60 | 36100 |

Set totals count craftable members, not necessarily full mixed-source sets. Source labels are not evidence of live exclusivity. Preview labels unresolved for EQ2_FROSTFLAX (43 affected recipes), EQ2_FROSTSALT (51), EQ2_THORN_FIBRE (20); training catalogue already contains some canonical source identities, so reconcile preview with actual settlement before declaring missing nodes. Counts overlap.

Priority: T2/T3 affordability cliff, noncombat career access to monster materials while market is deferred, processing cost and whole batch overhead, T4/T5 differentiation, drop source/time and recipe XP versus alternative profession training, then net gold per hour and upgrade/roll replacement costs. Do not change prices until actual trusted acquisition and income rates are reconciled. Existing gathering economy estimate excludes processing and actual equipment recipe costs; existing tailoring simulation assumes gold available.

Reproduce catalogue audit: node tools/qa/independent-launch-economy-audit.mjs. Arithmetic above was independently evaluated against fetched source. New repository runner itself has not yet been executed. No measured live economy or end-to-end migration claimed.
