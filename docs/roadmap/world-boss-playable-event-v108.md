# World Boss V108 — one playable event, end to end

**Decision: 6 December 2026 (owner). Status: hidden, not released.** Builds on the [design v2](world-bosses-design-v2.md), the [V58 replay rules](world-boss-replay-and-tonic-v58.md), the V96/V97 chest policy and the V91 shared Combat 2.0 engine.

## Decisions
- **Party:** one attempt is one fight of **one to three of the player's own characters**. Two or three is the expected party; one character must still be able to take part and earn rewards. This replaces the earlier 1–5 roster.
- **Combat 2.0:** every World Boss fight runs on the shared Combat 2.0 engine. The older V25 round engine is no longer the target.
- **Finish line of this pass:** fight, chest, World Sigil shop and rankings work together in the developer preview with tests. Release flags stay off. Nothing is deployed, migrated or granted.
- **Rankings:** a per-event board inside the World Boss screen, independent of the global Rankings feature.

## What one attempt is
A fixed 90-second fight (never shown to the player) against a boss that cannot die locally. The damage the party deals before it falls or the fight ends is its contribution.

| Rule | Value | Where |
| --- | --- | --- |
| Threat | Fixed per boss and worldwide phase. Never scales with gear, level or class. | `world-boss-balance-v108.ts` |
| Party size | Boss attack ×0.40 / ×0.75 / ×1.00 and Guard ×0.34 / ×0.67 / ×1.00 for one / two / three characters. | `WORLD_BOSS_ROSTER_PRESSURE_V108`, `WORLD_BOSS_ROSTER_GUARD_V108` |
| Phases | Armored above 70% world HP (attack ×0.85, defense ×1.35), Exposed above 30%, Enraged below (attack ×1.22, defense ×0.80, area attacks halve healing received). | `WORLD_BOSS_PHASES_V108` |
| Credit | The party's HP damage, floored by the best result of any smaller subset under the same seed: an extra character never lowers credit. | `worldBossCreditedDamageV108` |
| World Impact | Credit ÷ the benchmark for the same boss, phase, party size and roles, capped at 1.4. | `worldBossImpactV108`, 81 frozen benchmark cells |
| Victory | The party stands at the end, **or** it reached Impact 0.8 before falling. | `WORLD_BOSS_SIGILS_V108.victoryImpact` |

Measured with on-band common gear over one event (three attempts, one per phase): one damage dealer earns Impact 2.88 and 75 Sigils, two characters 3.25 and 90, three characters 3.02 and 90, without donations.

## Event rules (`world-boss-season-v108.ts`)
A pure state machine with no clock, storage or randomness of its own, shared by the preview and a future server transaction.

- **Attempts:** three per account per event; a fourth is refused. A closed event settles nothing.
- **World Sigils (maximum 100 per event):** attack 10 on victory / 5 on defeat, ×3; cumulative Impact 0.8 / 1.8 / 3.0 → 5 / 10 / 15; world HP 70% / 30% / 0% → 5 / 10 / 15 for accounts with at least one attempt; two War Supplies donations → 5 + 5. Every entry has a unique key, so reading the event again never pays twice.
- **Residual Echo:** once the boss is down, attempts still earn Impact, Sigils and chests but remove no world HP.
- **Chests (up to six):** War Camp Chest (donated while two tracks reached Tier I), Warrior Chest (three attempts), Realm Victory Chest (world HP at or below 30% with one attempt of your own), and up to three Damage Chests.
- **Damage Chests:** one 10% roll per **0.35 World Impact**. V97 counted raw damage, which gave a full party about four times the rolls of a lone character; Impact gives every party size the same pace (about eight rolls per reference event).
- **Chest loot** (`world-boss-chest-opening-v108.ts`): the V96 table — 450 Gold, 6 Companion Essence, 2 Gem Dust, 2 Tempering Dust, 8 of the boss's main material, and a 10% chance of one gathering-only equipment piece that prefers a slot the account does not own. Results come from secret-keyed per-source entropy: replayable, never re-rollable. Measured equipment rate: 9.8% over 3,000 chests.

## World Sigil shop (`world-boss-sigil-shop-v108.ts`)
One account-wide wallet across all bosses; Sigils are never traded or sold.

| Shelf | Item | Sigils | Limit |
| --- | --- | ---: | --- |
| Always available | Basic Supply Crate (choose 40 Moss Fiber, 40 Greenwood Log, 20 Wolf Pelt or 20 Ironwood Log) | 15 | 2 per event |
| Always available | Advanced Resource Crate (choose 50 Wolf Pelt, 50 Ironwood Log, 25 Dunewood or 25 Sunscale) | 35 | 1 per event |
| Always available | Companion Essence Cache (100) | 50 | 1 per event |
| Always available | Bondstone (1) | 60 | 1 per event |
| Featured boss | Epic profile icon | 120 | once per account |
| Featured boss | Epic border | 180 | once per account |
| Featured boss | Epic background | 240 | once per account |
| Featured boss | Epic pet (Heartwood Sprout, Sunscale Hatchling, Rimebound Wisp) | 360 | once per account |

Only the current boss's collection can be bought; other collections are preview-only until their boss returns, and owned collectibles are kept forever. Purchases are replay-safe: the same request ID returns the original receipt, and reusing it for another purchase is refused. Utility quantities are candidates and need economy approval. The collectible bonuses in the design are display copy only; nothing applies them yet.

## Rankings (`world-boss-rankings-v108.ts`)
Two boards per event: **Damage** (total credited damage) and **World Impact** (fair across party sizes). Standard competition ranks; ties go to whoever reached the score first, then the lower account ID. The viewer's own row is always shown, with "top N%". Finished events are archived with a podium and the viewer's rank. Rankings pay no rewards.

## Developer preview
`apps/mobile/src/components/WorldBossSeasonPreview.tsx`, shown in the World Boss preview hub (debug builds only) and in the browser review harness as **World Boss event (unreleased)**.

The preview runs the real rules above. Only its inputs are recorded in `apps/mobile/src/dev/world-boss-season-fixture-v108.ts`: nine real Combat 2.0 fights (party of one, two and three in each phase, fought with Fortifications I and Field Provisions I since V109) of synthetic characters, sample rival accounts, and chest loot rolled by the server-side chest engine. The fight screen replays the engine's own event log, regrouped into beats. The sample entropy was chosen so that a Damage Chest and an equipment drop appear; the odds are unchanged. Nothing is saved or granted.

Regenerate the fixture from `backend/` after a balance change:

```
node node_modules/typescript/lib/tsc.js -p tsconfig.online.json
WB_WRITE_SEASON_FIXTURE=../apps/mobile/src/dev/world-boss-season-fixture-v108.ts node dist/online/backend/online/tests/world-boss-season-v112.js
```

## Tests
| Suite | Covers |
| --- | --- |
| `backend/online/tests/world-boss-balance-v112.ts` | (V112, real saved characters) 135 benchmark cells, all nine classes alone, parties of one to five, gear, companions and tonic matter, credit floor |
| `backend/online/tests/world-boss-season-v112.ts` | exactly 100 Sigils at best, idempotence, fail-closed cases, five real events on the engine (parties of one to five), replay equals the log, companions in the replay, chest odds, shop, rankings |
| `backend/online/tests/world-boss-service-v112.ts` | reserve / fight / settle on real saves: idempotence, crash and resume, parties of one to five, own companions, one tonic per attempt |
| `apps/mobile/tests/world-boss-season-preview-v108.ts` (`npm run test:world-boss-v108`) | a whole event through the preview with a different party size per attempt |

Both backend suites run in the hidden World Boss CI workflow.

## Not done — required before release
**Updated by [V109](world-boss-server-and-release-prep-v109.md),** which adds the server transaction, a production fight module, item definitions for the gathering gear, War Camp fights, localization and debug-only fixture loading. The current list of what remains is in that document; the list below is the state after V108.

1. **Server binding.** The durable layers (V17–V107: reservation, attempt idempotency, Postgres stores, chest custody, auth) still target the older V25 encounter. They must reserve, fight and settle through the V108 runtime in one transaction. No SQL, route or Edge function was changed.
2. **Real characters.** Fights use the synthetic ten-slot fixture. The roster compiler must read the player's saved characters and equipment.
3. **Item catalogue.** World Boss gathering gear is not a live item. Equipping it no longer throws in combat stats (it contributes zero), but it must be registered in the item catalogue before any chest can grant it.
4. **Collectibles.** The twelve cosmetics and pets have IDs, names and prices but no art, entitlement grant or bonus hook.
5. **Economy review** of utility quantities, the 0.35 Impact roll pace, and upper-band parties with a healer, which still survive Enraged without dying (they deal less than riskier parties, but the fight carries no risk for them).
6. **Localization** of the preview copy, and the fixture's weight in the bundle (73 KB; the screen is debug-only but the file still ships).
7. **War Camp and tonic** are accepted by the fight harness but the preview fights without them.
