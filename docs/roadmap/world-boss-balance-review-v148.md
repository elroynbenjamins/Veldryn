# World Boss 2.2 balance review — V148

No real player participation or production economy telemetry was read. These
are authored policy calculations, not a balance certification.

| Reward / rule | Current candidate |
| --- | --- |
| Preparation | 5 days; three shared tracks, five tiers each |
| Personal milestone points | 250 / 500 / 1,000 / 2,500 / 5,000 |
| Premium | 5 per milestone, max 25 per event |
| Sigils | Up to 10 from donations, 90 from combat and global milestones |
| Permanent cosmetic set | 250 Premium Currency (ten fully rewarded events) |
| Attacks | Three per event, one to three owned characters |
| Gear | 10% per earned chest; 10 pieces per regional gathering set |
| Extra damage chests | 10% per 0.35 Impact slice; capped at three |
| First boss HP | 125% of explicit forecast, frozen when provisioned |

Community capacity at 100 contributors is 375,000 points across the three
tracks, versus 500,000 points for everyone to complete their personal rewards.
V148 permits limited catch-up after full community preparation, not unlimited
overflow. Buffs remain capped. A single item may overshoot 5,000 by less than
its point value. No extra reward tier or rank prize.

The first boss should be demanding but fair. Use the existing role/party/phase
damage benchmarks with explicit scenario assumptions through
`world-boss-balance-forecast-v148.ts`. Input cohorts must represent distinct
accounts; damageMultiplier is an assumption, not a measured result. The
phase distribution is an assumption too; do not treat it as a simulated
shared HP trajectory. Review actual 2.0 build balance and real event attendance
before locking HP. Never dynamically reduce an already-provisioned event's HP.
Later event targets remain separately operator-approved.

At 3 earned chests the chance of at least one gear drop is 27.1% (independent
10% rolls); six chests gives 46.86%. Expected pieces per event are 0.3 to 0.6
at those respective chest counts, before duplicate/slot rules. These rates
and the 10-event cosmetic horizon are intentionally left unchanged pending
user balance approval. Check actual chest availability, slot selection,
resource income and supply-crate pricing before launch.

All candidate changes remain disabled and unvalidated.

## V149 — duplicate protection and completion horizon

Point-mode ownership now verifies one actual entitlement and source receipt per owned slot under the account transaction. The existing loot policy guarantees a missing slot on a successful gear roll until all ten slots are owned. Gear copies on other characters count. After completion, duplicates remain useful for roll upgrades and additional character loadouts. Corrupt ownership evidence aborts opening rather than suppressing a missing slot. Legacy fixture selection remains unchanged.

The pure forecast helper models the exact capped damage-chest distribution and independent equipment rolls; no telemetry or combat simulation. Conditional fixed earning scenarios for a new ten-piece set:

| Milestone chests | Impact rolls | Expected total chests | Gear per appearance | Mean appearances to first set | Rotation weeks |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 5 | 2.50 | 0.250 | 40.3 | 242 |
| 3 | 8 | 3.79 | 0.379 | 26.7 | 160 |
| 3 | 12 | 4.17 | 0.417 | 24.4 | 146 |

Weeks use six weeks per boss appearance as a steady-state rate, not a calendar prediction (initial wait varies). This makes the current 10% rate a multi-year set-completion chase. Preserve it until the owner decides whether to accelerate progression. Recommend considering a higher gear chance, a bounded pity mechanism, or additional earned chest access; do not implement any of those silently. No change to chest odds, resource amounts, Sigil utility shop, or cosmetic cost. UI now explains guaranteed missing-slot-first behavior. No tests run.

## V151 — shop-assisted completion

Owner retained 10% earned-chest equipment rate. Provisional shop cost is 80 Sigils and one guaranteed featured-set piece per event. Under 3 milestone chests and 8 damage rolls per appearance, conditional independent purchase scenarios are:

| Purchase frequency | Gear per appearance | Mean appearances | Rotation weeks | Weeks after first appearance |
| --- | ---: | ---: | ---: | ---: |
| 0% | 0.38 | 26.7 | 160.5 | 154.5 |
| 50% | 0.88 | 11.7 | 70.1 | 64.1 |
| 100% | 1.38 | 7.5 | 44.9 | 38.9 |

Assumes sufficient Sigils on every purchased appearance; the 50% case is a probability assumption, not a deterministic budget schedule. No combat or economy telemetry. Spending 80 of the maximum 100 Sigils per event on equipment leaves at most 20 for utility or saving. Lower earners can save across events. No price, rarity, limit, or drop-rate change. Exact purchase identity is now embedded in the immutable chest receipt, which is verified on initial and repeated purchases. This is a prelaunch candidate change; any V150-only staged receipts would need explicit compatibility review rather than fabricated purchase proof.
