# World Boss V110 — real characters, database and go-live runbook

**Updated 24 December 2026. Status: ready for testers, closed until its gate row exists.** Continues [V109](world-boss-server-and-release-prep-v109.md). To open the mode for testers, follow [Tester runbook](#tester-runbook); the other sections explain what is behind it.

## What V110 adds

### 1. Saved characters fight (`world-boss-roster-live-v110.ts`)
V109 left one port open for real characters. V110 implements it.

- **Read.** The account's authoritative save (`public.online_game_states`) and its ownership rows (`public.characters`) are read on the server. Class, level and name are the server's; a character that is not the account's is refused and leaves nothing behind.
- **Snapshot.** Each character is frozen as plain data — class, level, build, the exact equipped copies and their rolls — and stored under a digest when the attempt is reserved. A retry after a crash fights that stored roster, even if the player changed gear in between. A stored roster that no longer matches its digest is never fought.
- **Policy.** The numbers of Combat 2.0 (class curves, rarity and quality scaling, set and affix limits) are a versioned policy in code. A snapshot names the version it was taken with and is always compiled with that one.
- **Proof.** A fixture character sent through snapshot → JSON → compile fights **exactly** like the fixture the V108 balance was tuned on (identical result, same seed).

### 2. Database (`20261224170100_world_boss_runtime_v110.sql`, `world-boss-store-pg-v110.ts`)
- The schema is a normal migration in `backend/supabase/migrations/`; its rollback is `backend/supabase/release-candidates/world_boss_runtime_v110.rollback.sql`. It creates empty tables that only the function reads, and it does not open the mode: without the gate row every request is refused. CI checks that no migration writes that row.
- Seven tables in a private schema `world_boss_v110`: events, accounts, wallets, rankings, replays, rosters, grants. Row-level security is on with no policy, and no client role has any privilege.
- The store implements the V109 port. Each command locks its own account row. The shared event row is never locked for reading: the world pool is written with a revision check, and a command that lost the race is repeated. The slow fight never holds a lock.
- Rewards (chest loot, shop purchases) go to an outbox table in the same transaction that earned them; `pendingGrants` / `markGrantDelivered` hand each one over once.

### 3. Runtime (`world-boss-runtime-v110.ts`)
One function assembles store, roster source, fight and chests, and one handler answers `overview`, `attack`, `donate`, `open_chest`, `buy`, `rankings` and `replay` for an authenticated account. The Edge function `world-boss` mounts it behind the shared tester gate (`backend/online/tester-gate-v1.ts`); it refuses to build unless `enabled` is passed as `true`.

## Tests
| Suite | Covers |
| --- | --- |
| `backend/.../__tests__/world-boss-roster-live-v110.ts` | Snapshot equivalence with the balance fixture, freeze / thaw, gear change, tampering, missing policy, shared copies, bare characters |
| `backend/tests/world-boss-postgres-v110.mjs` | The schema file applied, rolled back and re-applied on an embedded Postgres; privileges; the whole runtime with real fights: attack, repeat, crash and resume, foreign character, write conflict and retry, rankings, chest, shop, outbox, donation, closed policy, two accounts at once |

Both run in the hidden World Boss CI workflow. The embedded database is a single connection: it proves the SQL, the schema and the retry path, **not** real multi-connection locking.

## How the screen behaves

- **The entry** in More, "Early access", appears for every account the gate names, as soon as the account has two characters. It stays there between events: the screen then says that no boss is awake and shows the Sigils and whatever is left to collect.
- **Chests never expire.** Unopened chests of earlier events are listed under "From earlier events" and are opened there, also while the next boss is running. An attack that was reserved but not finished when its event ended is finished from the same place and counts in its own event.
- **An attack that lost its server.** Starting an attack is counted. When a server died three times on the same attempt, and the last start is 90 seconds old, the attempt is released: the attempt and the tonic come back and the player can attack again.
- **Rewards on their way.** A reward that could not be written into the save at once is delivered on the next visit, also when no event runs. The screen says so and looks again a few times by itself.
- **Companions on a scouting trip do not fight**, whether the trip is stored in the save or on the server. The screen names the companion that is away.
- **Assigned loadouts.** If the loadout saved for World Bosses is gone, cannot be worn or misses items, the character fights in worn gear and the screen says so before the attack.
- **Requests.** Every action answers with the refreshed screen, so one tap is one request. A refusal with status 409 ends the request and reloads the screen; only an unreachable server keeps the request ID for a retry.

## Tester runbook

Nothing here opens the mode by itself except step 6. Run every step on staging first.

1. **Merge and rebuild the bundles.** `gameplay`, `coop`, `choice-loadouts` and `world-boss` all contain changed shared code. Build them from the merged commit.
2. **Apply the migrations**, in this order:
   - `20261224170000_world_boss_chat_emote_ownership_v1.sql`: chat accepts the three World Boss emotes only from accounts that own them. It stops with an error, changing nothing, if the function in the database is not the one it was written for.
   - `20261224170100_world_boss_runtime_v110.sql`: the schema `world_boss_v110`. Keep that schema out of the Data API's exposed schemas.
3. **Set the secret** `WORLD_BOSS_CHEST_SECRET` for the functions: 64 hexadecimal characters, for example from `openssl rand -hex 32`. Keep it for good: it decides chest rolls. Without it the function answers `503 world_boss_not_configured`. Do not set `VELDRYN_WORLD_BOSS_ENABLED`; only the value `false` has an effect (it switches the mode off).
4. **Deploy the functions** `gameplay`, then `coop`, then `choice-loadouts`, then `world-boss`. `gameplay` comes first because it must know the gathering pieces and collectibles before anyone can receive one. The release workflow and `backend/deploy-supabase.sh` do not know `world-boss` yet: deploy it with `supabase functions deploy world-boss --project-ref <ref>` from `backend/supabase` (its settings are in `config.toml`).
5. **Create an event** with a small `worldMaxHp`, so that a handful of testers sees all three phases. See [Size and create an event](#size-and-create-an-event). In the tests a geared party deals about 190,000 to 275,000 damage per attack, so 1,000,000 lasts four to six attacks; weaker testers deal less. Use a separate test event, not the first public one: the damage of the testers stays on its rankings.
6. **Open the gate for the testers.** Look up each tester's account ID (`auth.users.id`, not the character name) and run:

   ```sql
   insert into public.ops_remote_config(config_key,category,label,description,value_type,default_value,current_value,enabled,exposure,risk_tier,rollout_percent)
   values('feature.world_boss.live','features','World Boss','Accounts that can open World Bosses','json','{"mode":"accounts","accounts":[]}','{"mode":"accounts","accounts":["<uuid>","<uuid>"]}',true,'server_only','medium',100)
   on conflict(config_key) do update set current_value=excluded.current_value,enabled=true,updated_at=now();
   ```

   The row must be `server_only`, of type `json`, enabled and at 100 percent rollout. A malformed value, or a list holding anything that is not an account ID, closes the mode for everyone rather than opening it. At most 500 accounts.
7. **The testers need an app build that contains the screen.** There are no over-the-air updates. The build can go to everyone, because the entry stays hidden until the server names the account. An account needs two or more characters.
8. **Check with one tester account:** the entry appears after the game has loaded; attack, watch, open a chest, buy the cheapest supply, close and reopen the app. Check with an account that is not on the list that no entry appears.

**Add or remove a tester:** edit the list. The function applies it on the next request; the menu follows when the game is loaded the next time.

**Close:** `update public.ops_remote_config set enabled=false,updated_at=now() where config_key='feature.world_boss.live';` This stops all actions at once and keeps every result. Rewards already on their way are delivered after the mode is open again.

**Open to everyone:** set `current_value` to `{"mode":"all"}`. Size the event for the real turnout first.

**Roll back the code:** close the gate, then redeploy the previous `world-boss`, `choice-loadouts` and `coop`. **Never redeploy a `gameplay` older than this build once anybody owns a World Boss item**: older versions do not know the item and would reject or drop it. Repair `gameplay` forward instead.

**Remove the data:** only with the gate closed and all rewards delivered, run `world_boss_runtime_v110.rollback.sql`. It deletes events, Sigils, rankings and undelivered rewards for good. `world_boss_chat_emote_ownership_v1.rollback.sql` restores the previous emote rule.

What a test leaves behind: Sigils, chest loot and shop purchases are real and stay on the testers' accounts.

## Size and create an event

`worldMaxHp` is proposed, not guessed (V112 sizing, `world-boss-sizing-v112.ts`):

1. Run `backend/supabase/ops/world-boss-sizing-activity-preview.sql` on production (read only, counts only) and save the result as a file.
2. **Measure strength.** Run `world-boss-sizing-save-sample-preview.sql` (read only; 150 saves of active accounts with two or more characters) and save the result as a local file. From `backend`: `node dist/online/backend/online/world-boss-measure-strength-v112.js --boss <boss> --saves <file> --out strength.json`. It compiles every sampled party as a live attempt does and fights the boss in all three phases, so gear, builds, gems, companions and class choice all count. The output holds averages only. **Delete the saves file afterwards**: it holds whole saves.
3. From `backend`: `node dist/online/backend/online/world-boss-size-event-v112.js --boss <boss> --activity <file> --strength strength.json`. It prints the proposed pool, what it rests on and what happens at half and double the expected turnout. Without `--strength` the damage is only estimated from party level (Impact 0.9 at the boss's level, 0.3 below) and the output says so.
4. The first event has no turnout history: participation (50%), attempts (2.4 of 3) and the kill share (75%) are assumptions the owner sets with the command's flags.
5. From the second event on, also run `world-boss-sizing-previous-event-preview.sql` and pass `--previous <file>`; measure with `--also <previous boss>`. Real participation and attempts replace the assumptions, and the measured damage is scaled by how the previous event's real damage compared with the same measurement of it (tonics, War Camp, who really shows up).
6. `store.addEvent` refuses an event whose window (start to shop close) overlaps another event's, a fourth event in one season and a boss repeated within a season.
7. The owner confirms the number. Create the event with `node dist/online/backend/online/world-boss-create-event-v112.js --event <id> --boss <boss> --starts <time> --ends <time> --shop-closes <time> --hp <number> [--season <id>] --out create-event.sql` (times with a zone, like `2027-01-15T12:00:00Z`). It connects to nothing: it writes a SQL file that applies the same rules as `store.addEvent` in one transaction, and refuses with `EVENT_EXISTS`, `EVENT_OVERLAPS`, `SEASON_FULL` or `SEASON_BOSS_REPEATED`, changing nothing. Read the file, then run it. Nothing in the sizing step writes anything.

## Rules that are settings, not accidents

- **Stat Tree, skills and keystones do not count in World Boss fights.** A fight uses class, level, worn or assigned gear with its rolls and gems, the companion and one tonic. This is the current behaviour and it is kept. If the owner wants them to count, change it together with the boss HP and run the balance test again, because it moves the damage of every party.
- **Guild boss gear scaling (80 to 125 percent) is a different feature and is off.** It needs the file `backend/supabase/release-candidates/guild_boss_gear_v1.sql` applied and the function setting `GUILD_BOSS_GEAR_V1=true`, in that order. While it is off the app hides the strip and every player attacks as before.

## Still required before release
1. ~~Policy, real loadouts and the two game-side ports.~~ Done, see [V111](world-boss-combat-policy-v111.md) and the V112 modules in `backend/online`.
2. ~~Rankings at scale.~~ Done: the Postgres store ranks a board in the database (`boardPage`) and returns only the page, the viewer and the rows around them; the test compares 120 pages with the in-memory rules. A season board still adds up the season's rows on every read, in the database.
3. ~~Busy characters.~~ Done: a character inside a live dungeon run (run still active, the account still holds its run reservation, the character is there as itself and not as a borrowed echo) cannot be reserved; the attack is refused with `character_busy` before an attempt or a tonic is spent, and the screen marks the character and blocks the button. Idle work (hunting, gathering, crafting) does not count.
4. ~~Roster cleanup.~~ Done: `store.pruneRosters(nowMs)` deletes the frozen parties of events that ended more than a day ago (and of events that no longer exist), keeping any party a reserved attempt still names. It runs by itself inside `store.addEvent`, so creating the next event clears the previous one; replays, rankings and rewards are not touched.
5. ~~Collectibles, tonic and the real screen.~~ Done. Open: an economy review with real tester numbers.
6. Before opening to everyone: the test with real connections (`backend/tests/world-boss-concurrency-pg.mjs`) covers 24 accounts at once on a local PostgreSQL, not the turnout of the whole player base.
