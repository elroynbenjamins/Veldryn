# World Boss V109 — server transaction and release preparation

**6 December 2026. Status: hidden, not released.** Continues [V108](world-boss-playable-event-v108.md). Nothing was deployed, migrated or granted; no route or Edge function was changed.

## What V109 adds

### 1. Server transaction (`world-boss-service-v109.ts`)
The V108 rules are pure. V109 is what a route calls: every command loads and saves through one storage port (`WorldBossStoreV109`) and is safe to retry.

| Command | Idempotent by | Notes |
| --- | --- | --- |
| `attackWorldBossV109` | request ID | Reserve → fight → settle, see below |
| `donateWorldBossSuppliesV109` | request ID | Bundle is consumed with the Sigils or not at all |
| `openWorldBossChestV109` | chest source key | Same loot on every call, one grant |
| `buyWorldSigilItemV109` | request ID | One grant per purchase |
| `worldBossOverviewV109` | — | Also pays what the realm unlocked since the last visit |
| `worldBossRankingsV109`, `worldBossReplayV109` | — | Read only |

An attack is three steps so that the slow Combat 2.0 fight never holds a database lock:

1. **Reserve** (transaction): freeze the attempt number, worldwide phase, server seed, verified characters and War Camp levels.
2. **Fight** (no lock): deterministic from the reservation alone.
3. **Settle** (transaction): world HP, Impact, Sigils, chests, wallet, ranking row and replay commit together.

Consequences, all covered by `__tests__/world-boss-service-v109.ts` with real fights:
- Repeating a request never fights or pays twice; reusing a request ID for a different party is refused.
- A worker that dies after reserving loses nothing. The attempt is not spent, no second fight can start, and repeating the request fights the same fight with the same seed. The overview exposes the pending request ID.
- Gear changed while an attempt is pending does not change that fight: the frozen characters are used.
- The same request sent twice at once settles once; two accounts attacking at the same moment both land on the shared pool.
- An attempt reserved before the event ends still settles (inside the event window); a new one afterwards is refused.
- Only IDs are taken from the client. Account, clock, seed and phase are the server's.

The matching storage is now the V110 release candidate `backend/supabase/release-candidates/world_boss_runtime_v110.sql` (see [V110](world-boss-go-live-v110.md)), which replaces the V109 proposal. It has not been applied to any database.

### 2. Fights for any compiled character (`world-boss-fight-v109.ts`)
The attempt (full party, every smaller subset for the credit floor, replay export) moved out of the test harness into a production module that takes compiled characters as input. The synthetic fixture and a player's saved characters now go through the same code; the V108 balance benchmarks are unchanged.

`WorldBossRosterSourceV109` is the single port a real-character loader has to implement: verify ownership, compile the current build and equipment, persist the frozen snapshot under a digest, and return it again for the fight.

### 3. Gathering equipment as items
The 30 World Boss gathering pieces resolve through `itemDef` as zero-stat gear, so a save or chest receipt that holds one is readable. They are deliberately not in `ITEMS`: no shop, loot table, codex, market or crafting list can enumerate them. Rarity, quality and gathering bonuses belong to the rolled copy.

### 4. Preview
- **War Camp:** the recorded fights are now fought with Fortifications I and Field Provisions I, and the preview shows the bonuses in force.
- **Localization:** all event copy (92 strings) is in `src/i18n/world-boss-event.ts` in the eight supported languages. A test checks that every language is complete, that placeholders match, and that the preview uses only catalogue keys. Shop item, chest loot and boss names are content names and stay as authored.
- **Bundle:** the recorded fights (about 75 KB) are loaded behind `__DEV__`, so a release bundle does not contain them.

## Tests
| Suite | Covers |
| --- | --- |
| `backend/.../__tests__/world-boss-service-v109.ts` | The service against an in-memory store with real Combat 2.0 fights (13 scenarios) |
| `apps/mobile/tests/world-boss-item-catalog-v109.ts` | 30 pieces resolve, none is listed, zero combat stats |
| `apps/mobile/tests/world-boss-event-i18n-v109.ts` | Copy catalogue, preview localization, debug-only fixture, War Camp bonuses |

The mobile tests run with `npm run test:world-boss-v108`; the backend suite runs in the hidden World Boss CI workflow.

## Still required before release
**Updated by [V110](world-boss-go-live-v110.md),** which adds the Postgres store, the ready-to-apply schema, the saved-character roster source and the assembled runtime. The current list is in that document; the list below is the state after V109.

1. **Combat 2.0 character compiler for live saves.** Combat 2.0 and Equipment 2.0 are themselves unreleased: no code in the repository compiles a player's saved character into a Combat 2.0 build with equipment receipts. World Boss cannot fight real characters until that exists; it then plugs into `WorldBossRosterSourceV109`.
2. **Postgres adapter and route.** Implement `WorldBossStoreV109` on the proposed schema (or bind it to the V17–V107 tables), mount an authenticated route, and run the concurrency scenarios against a real database. The reward outbox must be connected to the reward ledger, and `contributeSupplies` to the War Camp transaction (V27).
3. **Server item catalogue.** The mobile definitions exist; the server-side inventory must accept the gathering pieces before a chest grant can be delivered, and an equip rule for gathering loadouts must be approved.
4. **Collectibles.** The twelve cosmetics and pets still have no art, entitlement grant or bonus hook.
5. **Economy review** (owner decision): utility quantities, the 0.35 Impact roll pace, and upper-band parties with a healer, which survive Enraged without dying.
6. **Tonic.** The Combat 2.0 fight has tactics and War Camp but no tonic; the V58 tonic needs a design decision before it is added.
7. **The real screen.** The preview is a QA surface. The released World Boss screen still has to be designed and built on the same controller and copy.
