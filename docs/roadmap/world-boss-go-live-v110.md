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
5. **Staging check.** Run the attack / retry / two-accounts flow against staging with real connections; the embedded test cannot prove locking. A local version of this exists: `backend/tests/world-boss-concurrency-pg.mjs` runs 24 accounts attacking, donating, opening chests and buying at once on a real PostgreSQL with the function's own pool settings (passed on PostgreSQL 17.6, 23 December 2026). It is not in CI. Staging is still worth one run: it has the real `online_game_states` schema and network latency.
6. **Mount the route** behind the release gate, passing the account ID from the verified session, a 32-byte chest secret from server configuration and `enabled: true`.
7. **Size and create the first event.** `worldMaxHp` is proposed, not guessed (V112 sizing, `world-boss-sizing-v112.ts`):
   1. Run `backend/supabase/ops/world-boss-sizing-activity-preview.sql` on production (read only, counts only) and save the result as a file.
   2. **Measure strength.** Run `world-boss-sizing-save-sample-preview.sql` (read only; 150 saves of active accounts with two or more characters) and save the result as a local file. From `backend`: `node dist/online/backend/online/world-boss-measure-strength-v112.js --boss <boss> --saves <file> --out strength.json`. It compiles every sampled party as a live attempt does and fights the boss in all three phases, so gear, builds, gems, companions and class choice all count. The output holds averages only. **Delete the saves file afterwards**: it holds whole saves.
   3. From `backend`: `node dist/online/backend/online/world-boss-size-event-v112.js --boss <boss> --activity <file> --strength strength.json`. It prints the proposed pool, what it rests on and what happens at half and double the expected turnout. Without `--strength` the damage is only estimated from party level (Impact 0.9 at the boss's level, 0.3 below) and the output says so.
   4. The first event has no turnout history: participation (50%), attempts (2.4 of 3) and the kill share (75%) are assumptions the owner sets with the command's flags.
   5. From the second event on, also run `world-boss-sizing-previous-event-preview.sql` and pass `--previous <file>`; measure with `--also <previous boss>`. Real participation and attempts replace the assumptions, and the measured damage is scaled by how the previous event's real damage compared with the same measurement of it (tonics, War Camp, who really shows up).
   6. `store.addEvent` refuses an event whose window (start to shop close) overlaps another event's, a fourth event in one season and a boss repeated within a season.
   7. The owner confirms the number. Create the event with `node dist/online/backend/online/world-boss-create-event-v112.js --event <id> --boss <boss> --starts <time> --ends <time> --shop-closes <time> --hp <number> [--season <id>] --out create-event.sql` (times with a zone, like `2027-01-15T12:00:00Z`). It connects to nothing: it writes a SQL file that applies the same rules as `store.addEvent` in one transaction, and refuses with `EVENT_EXISTS`, `EVENT_OVERLAPS`, `SEASON_FULL` or `SEASON_BOSS_REPEATED`, changing nothing. Read the file, then run it. Nothing in the sizing step writes anything.

Undo: unmount the route, then run `world_boss_runtime_v110.rollback.sql` (it deletes all World Boss data, including undelivered rewards).

## Tester-only release

The mode can be opened to chosen accounts first. Everyone else gets the same answer as if it did not exist: no entry in More, no World Bosses row in loadouts, `404 feature_disabled` from the function.

1. The testers need an app build that contains the screen. There are no over-the-air updates, so that is a store build (a normal release, or the Play internal track / TestFlight). The build can go to everyone: the entry stays hidden until the server releases the account.
2. Do the go-live steps above once (schema, the three functions, the chest secret, one event). For a test, create a short event with a small `worldMaxHp` using the create-event command of step 7.
3. Look up each tester's account ID (the `auth.users` ID, not the character name).
4. Set the server-only `public.ops_remote_config` row `feature.world_boss.live` to `{"mode":"accounts","accounts":["<uuid>","<uuid>"]}` (at most 500). A value that is malformed, or a list holding anything that is not an account ID, closes the mode for everyone rather than opening it.
5. Testers need two or more characters, as everyone will.
6. To add or remove a tester, edit the list; it applies on their next request. To open to everyone, set `{"mode":"all"}`. To close, disable the row.

What a test leaves behind: rewards the testers earn (Sigils, chest loot, shop purchases) are real and stay on their accounts, and their damage is on the rankings of that event. Use a separate test event, not the first public one, if that matters.

## Still required before release
1. Steps 2–3 above (step 1 is done, see [V111](world-boss-combat-policy-v111.md)).
2. ~~Rankings at scale.~~ Done: the Postgres store ranks a board in the database (`boardPage`) and returns only the page, the viewer and the rows around them; the test compares 120 pages with the in-memory rules. A season board still adds up the season's rows on every read, in the database.
3. ~~Busy characters.~~ Done: a character inside a live dungeon run (run still active, the account still holds its run reservation, the character is there as itself and not as a borrowed echo) cannot be reserved; the attack is refused with `character_busy` before an attempt or a tonic is spent, and the screen marks the character and blocks the button. Idle work (hunting, gathering, crafting) does not count.
4. ~~Roster cleanup.~~ Done: `store.pruneRosters(nowMs)` deletes the frozen parties of events that ended more than a day ago (and of events that no longer exist), keeping any party a reserved attempt still names. It runs by itself inside `store.addEvent`, so creating the next event clears the previous one; replays, rankings and rewards are not touched.
5. Unchanged from V109: collectibles (art, entitlement, bonus), economy review, tonic, and the real screen.
