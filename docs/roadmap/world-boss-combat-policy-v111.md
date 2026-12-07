# World Boss V111 — Combat 2.0 numbers and re-balance

**6 December 2026. Status: hidden, not released.** Continues [V110](world-boss-go-live-v110.md). Nothing was deployed, migrated or granted.

## What changed
V110 left the "Combat 2.0 policy" slot empty, and the World Boss balance was still tuned on large legacy numbers with invented gear. V111 fills the slot and re-tunes the three bosses on it.

### 1. The policy (`world-boss-combat-policy-v111.ts`)
Version `wb_combat_2_0_compact_v1`. It contains no new numbers. It uses the compact Combat 2.0 scale that the regional story bosses (Sand Tyrant, Frost Wyrm) are balanced on, from the same sources:

| Part | Source | Values |
| --- | --- | --- |
| Class stats at level 1 | regional boss matrix (`choice-progression-tier-matrix`) | tank 180 HP / 20 attack / 24 defense; damage 115 / 28 / 11; support 135 / 18 / 15, healing 29 |
| Level curve | `choiceClassStatsAtLevelV2` | +10 % at level 75, linear; a level above 60 fights with level-60 stats |
| Abilities, basic attack | the nine launch class kits | unchanged |
| Rarity | Forge roller | common 1 · uncommon 1.10 · rare 1.25 · epic 1.42 · legendary 1.65 · mythic 1.85 |
| Quality | Equipment 2.0 | Q0 −25 %, Q50 ±0, Q100 +25 % |
| Rolls per piece | Forge bands | common–rare 1; epic 1 (T1–T2) or 2; legendary 2; mythic 2 (T1–T2) or 3 |
| Roll size | Forge ranges | 0.1 %–10 % envelope (real rolls are 0.2 %–6.6 %) |

The runtime uses this policy by default; nothing has to be passed at go-live.

**Not counted in this version:** set bonuses and the passive tree. A piece that names a set family is refused, so the loader must hand pieces over without it until a later policy version adds sets.

### 2. Bosses on the same scale (`world-boss-balance-v108.ts`)
| Boss | Level / gear tier | Attack (3 characters, Exposed) | Defense | Guard |
| --- | --- | --- | --- | --- |
| Hollowroot | 25 / T2 | 54 | 27 | 600 |
| Solbrand (Sunscar) | 45 / T4 | 84 | 40 | 1,000 |
| Rimewarden (Frostmarch) | 60 / T5 | 104 | 50 | 1,200 |

- Bands follow the 2.0 regions (Sunscar was 40 / T3, Frostmarch 60 / T4).
- Party-size pressure is now 30 % / 65 % / 100 % of the attack for one / two / three characters (was 40 / 75 / 100).
- **Defense constant.** Mitigation is `defense / (defense + constant)`. The engine's default constant (1200) belongs to the old large numbers; with compact stats it makes every defense value worth under 10 %. World Boss fights use `30 + 2 × boss level` (80 / 120 / 150), the constant of the compact class and Forge calibration.

### 3. Result (reference party: Ironwarden, Wayfinder, Stonecaller; common, quality 50)
Damage in one 90-second attempt, and how many are standing at the end.

| Boss / phase | 1 character (Wayfinder) | 2 (Wayfinder + Stonecaller) | 3 | 3, rare Q75 |
| --- | --- | --- | --- | --- |
| Hollowroot Armored | 4,972, falls at 67 s | 7,356, 2 standing | 7,991, 3 | 11,850 |
| Hollowroot Exposed | 4,465, 62 s | 7,678, 2 | 8,884, 3 | 12,887 |
| Hollowroot Enraged | 3,472, 42 s | 4,997, 1 | 5,687, 0 | 13,819 |
| Sunscar Armored | 8,801, 69 s | 12,188, 2 | 13,016, 3 | 19,942 |
| Sunscar Exposed | 7,856, 59 s | 13,504, 2 | 15,279, 3 | 23,415 |
| Sunscar Enraged | 5,872, 40 s | 6,770, 1 | 11,133, 0 | 24,290 |
| Frostmarch Armored | 10,084, 56 s | 10,802, 1 | 19,869, 3 | 30,806 |
| Frostmarch Exposed | 11,229, 54 s | 11,038, 1 | 21,839, 3 | 32,397 |
| Frostmarch Enraged | 7,800, 35 s | 5,031, 1 | 13,813, 0 | 32,978 |

- All nine classes can fight every boss alone, break the Guard and last at least 15 seconds. Solo Impact against the class's own role benchmark ranges 0.46–1.4, median 1.0.
- A party of three damage dealers falls before the end in Enraged.
- The role benchmarks that drive Impact were re-measured on the engine and frozen (rounded to 10); the balance test regenerates all 81 cells.

### 4. One change outside World Boss
`equipment-trait-exact-copy-adapter.ts` refused every T5 piece. It now accepts a T5 piece that carries no trait roll and no signature trait (no T5 trait ranges are authored, so those stay refused). T1–T4 behaviour is unchanged.

## Tests
| Suite | Covers |
| --- | --- |
| `__tests__/world-boss-combat-policy-v111.ts` | Class numbers equal the regional matrix; Forge rarity, quality and roll counts; legal and illegal rolls; set pieces refused; T5 rule; 54 fights (9 classes × 3 bosses × 2 grades), better gear always deals more |
| `__tests__/world-boss-balance-v108.ts` | Re-measured benchmarks, party-size threat, solo viability of every class, reference parties, subset credit floor |
| Service, season, roster and Postgres suites | Unchanged rules, now fought by fixture characters built under the real policy through the saved-character path |

The fixture characters wear the source-linked Equipment 2.0 candidate pieces of `docs/2-0/choice-equipment-*.json` (one legal loadout per class and tier), the same pieces the regional boss matrix uses.

## Known limits
1. **Class numbers are per role, not per class.** The three tanks share stats, as do the four damage classes and the two supports; they differ by abilities and gear. That is the state of the regional matrix. If the story-boss work moves to per-class numbers, register a second policy version and re-measure.
2. **Tanks and supports deal little damage** (about 1,000 against 4,500–11,000 for a damage class). Impact is measured against the class's own role, so rewards are fair, but a tank-only account moves the shared pool slowly.
3. **Two characters in Frostmarch** is the weakest case: a damage dealer with a support deals no more than the damage dealer alone, because it falls earlier. The credit floor guarantees the account is never credited less than its best smaller party.
4. **The regional story-boss matrix uses the engine's default defense constant (1200).** At compact numbers that makes defense nearly worthless there. World Boss does not; the two should agree before either is released.
5. **World pool size.** Damage numbers are roughly a tenth of the old scale. Choose the event's `worldMaxHp` from the table above and the expected number of attempts, not from earlier drafts.
6. Real gear still needs the loadout loader (V110 runbook step 2). Until then a saved character fights bare.
