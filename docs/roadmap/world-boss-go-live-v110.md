# World Boss V110 — real characters, database and go-live runbook

**6 December 2026. Status: hidden, not released.** Continues [V109](world-boss-server-and-release-prep-v109.md). Nothing was deployed, migrated or granted; no route or Edge function was changed.

## What V110 adds

### 1. Saved characters fight (`world-boss-roster-live-v110.ts`)
V109 left one port open for real characters. V110 implements it.

- **Read.** The account's authoritative save (`public.online_game_states`) and its ownership rows (`public.characters`) are read on the server. Class, level and name are the server's; a character that is not the account's is refused and leaves nothing behind.
- **Snapshot.** Each character is frozen as plain data — class, level, build, the exact equipped copies and their rolls — and stored under a digest when the attempt is reserved. A retry after a crash fights that stored roster, even if the player changed gear in between. A stored roster that no longer matches its digest is never fought.
- **Policy.** The numbers of Combat 2.0 (class curves, rarity and quality scaling, set and affix limits) are a versioned policy in code. A snapshot names the version it was taken with and is always compiled with that one.
- **Proof.** A fixture character sent through snapshot → JSON → compile fights **exactly** like the fixture the V108 balance was tuned on (identical result, same seed).

### 2. Database (`world_boss_runtime_v110.sql`, `world-boss-store-pg-v110.ts`)
- The schema is a ready-to-apply file in `backend/supabase/release-candidates/`, with a rollback next to it. It is **not** in `supabase/migrations`, because `supabase db push` applies everything there; CI fails if it appears there early.
- Seven tables in a private schema `world_boss_v110`: events, accounts, wallets, rankings, replays, rosters, grants. Row-level security is on with no policy, and no client role has any privilege.
- The store implements the V109 port. Each command locks its own account row. The shared event row is never locked for reading: the world pool is written with a revision check, and a command that lost the race is repeated. The slow fight never holds a lock.
- Rewards (chest loot, shop purchases) go to an outbox table in the same transaction that earned them; `pendingGrants` / `markGrantDelivered` hand each one over once.

### 3. Runtime (`world-boss-runtime-v110.ts`)
One function assembles store, roster source, fight and chests, and one handler answers `overview`, `attack`, `donate`, `open_chest`, `buy`, `rankings` and `replay` for an authenticated account. It is not mounted on any route, and it refuses to build unless `enabled` is passed as `true`.

## Tests
| Suite | Covers |
| --- | --- |
| `backend/.../__tests__/world-boss-roster-live-v110.ts` | Snapshot equivalence with the balance fixture, freeze / thaw, gear change, tampering, missing policy, shared copies, bare characters |
| `backend/tests/world-boss-postgres-v110.mjs` | The schema file applied, rolled back and re-applied on an embedded Postgres; privileges; the whole runtime with real fights: attack, repeat, crash and resume, foreign character, write conflict and retry, rankings, chest, shop, outbox, donation, closed policy, two accounts at once |

Both run in the hidden World Boss CI workflow. The embedded database is a single connection: it proves the SQL, the schema and the retry path, **not** real multi-connection locking.

## Go-live runbook
**Step 1 is done since [V111](world-boss-combat-policy-v111.md):** a policy is registered and the bosses are re-balanced on it. The runtime uses it by default.

Each step is separate and needs the owner's approval. Steps 1–3 are the blockers.

1. **Approve a Combat 2.0 policy.** Register one `WorldBossCombatPolicyV110` (class curves for all nine classes, rarity and quality scaling, set and affix limits) and set it as the current version. None exists: every policy in the repository is a test fixture. Without one, attacks answer `world_boss_v110_no_combat_policy` and everything else still works.
2. **Connect real loadouts.** The default loader gives every character its default build and **no gear**, because saved Combat 2.0 builds and Equipment 2.0 are not released. Bare characters deal roughly half the damage the balance assumes (one bare Ravager: 20,598 against 39,750 geared), so releasing on the default loader would make the boss far too strong. Replace `WorldBossLoadoutLoaderV110` with one that reads the saved build and the Equipment 2.0 ledger.
3. **Connect the two game-side ports.** `supplies` (take a War Supplies bundle from the save; donations are refused without it) and the reward ledger that drains the outbox into inventories. The server inventory must accept the gathering pieces first.
4. **Apply the schema.** Copy `world_boss_runtime_v110.sql` into `backend/supabase/migrations/` under a new timestamp, run it on staging, then production. Keep `world_boss_v110` out of the Data API's exposed schemas.
5. **Staging check.** Run the attack / retry / two-accounts flow against staging with real connections; the embedded test cannot prove locking.
6. **Mount the route** behind the release gate, passing the account ID from the verified session, a 32-byte chest secret from server configuration and `enabled: true`.
7. **Create the first event** with `store.addEvent` and build the real screen on the overview.

Undo: unmount the route, then run `world_boss_runtime_v110.rollback.sql` (it deletes all World Boss data, including undelivered rewards).

## Still required before release
1. Steps 2–3 above (step 1 is done, see [V111](world-boss-combat-policy-v111.md)).
2. **Rankings at scale.** A board read loads every row of the event and ranks in memory. Fine for thousands of accounts; page it in SQL before a larger audience.
3. **Busy characters.** A character that is in a dungeon or another activity can still be frozen; add the activity check to the reader when Combat 2.0's activity guard exists.
4. **Roster cleanup.** Stored rosters are never deleted; drop those older than the event after it closes.
5. Unchanged from V109: collectibles (art, entitlement, bonus), economy review, tonic, and the real screen.
