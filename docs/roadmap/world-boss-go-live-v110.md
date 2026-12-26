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
- The store implements the V109 port. Each command first calls `private.world_boss_enter_v1`: while the mode is hidden it takes the save row, as a refund does, and refuses once the test of the account has ended. Then it locks its own account row. The committing attack reservation locks the shared event row briefly to freeze its camp and phase against concurrent donations and damage; the initial read does not lock. The world pool is written with a revision check, and a command that lost the race is repeated. The slow fight never holds a lock.
- Rewards (chest loot, shop purchases) go to an outbox table in the same transaction that earned them; `pendingGrants` / `markGrantDelivered` hand each one over once.

### 3. Runtime (`world-boss-runtime-v110.ts`)
One function assembles store, roster source, fight and chests, and one handler answers `overview`, `attack`, `donate`, `open_chest`, `buy`, `rankings` and `replay` for an authenticated account. The Edge function `world-boss` mounts it behind the shared tester gate (`backend/online/tester-gate-v1.ts`); it refuses to build unless `enabled` is passed as `true`.

## Flexible Preparation & Combat (V116)

Owner-selected 25 December 2026: a normal event is one exclusive-end 14-day window. Donations and attacks both become available at the same first instant and stay available together until expiry; there is no extra downtime. The first new normal cycle begins Monday 00:00 UTC, with Hollowroot → Solbrand (Sunscar) → Rimewarden (Frostmarch) looping every 42 days. Each successor starts as its predecessor ends. Existing events and their shop close times are unchanged. Normal accounts have three attempts; a previously configured private tester exemption remains confined to that gate.

Camp levels unlock the existing buffs incrementally. Each committing attack transaction reads the authoritative camp and phase while holding the same event row lock used by donations/damage. The copied levels stay fixed for that reservation, including retries. The current camp can still unlock earned milestone rewards; no committed attempt is changed or refunded just because a camp level or calendar boundary moved. Defeating the realm boss leaves its Residual Echo fightable for remaining attempts through expiry. No fresh attack or donation can begin at expiry; pending attacks finish against their own event, and earned chests/rewards remain collectable. The existing featured-collection rule is “until the next boss awakens” (V109); no additional shop grace is authored. The shop therefore closes at the next start, i.e. event end for future normal events. Unopened earned chests remain available indefinitely, including during the next event. Existing exact paid-receipt replay/refunds are unchanged.

The future-only migration `20261226115540_world_boss_flexible_schedule_v116.sql` installs the DB guard; it does not provision any event or write the public/tester gate. Apply and verify it on disposable/staging data before provisioning. The operator CLI `backend/online/world-boss-create-event-v112.ts` refuses to generate/apply normal schedules missing the guard, refuses shorter windows, and enforces the start/camp-close alignment at the DB. The standalone historical tester script is still accepted only while the public gate is not all and before the first normal cycle is provisioned. Schedule every successor before the boundary (this tool does not automatically provision events). Verify current active and future historical shop windows are closed before scheduling the first normal cycle. Review the migration and operator cadence separately from the fixed 2.0.7 release manifest. Public activation remains a separate explicit decision.

## Tests
| Suite | Covers |
| --- | --- |
| `backend/.../__tests__/world-boss-roster-live-v110.ts` | Snapshot equivalence with the balance fixture, freeze / thaw, gear change, tampering, missing policy, shared copies, bare characters |
| `backend/online/tests/world-boss-unlimited-attempts-v112.ts` | Testers without an attempt limit: 60 attempts, bounded document, reward limits, resume, switching it off, who gets it |
| `backend/tests/world-boss-tester-evening-v112.mjs` | The evening below with real fights: event file, all phases, kill, all chests, shop, test ledger, cleanup, and the shared refund when its migration is in the tree |
| `backend/tests/world-boss-tester-refund-v112.mjs` | Three events with ordinary play in between, every shop item, chest gear of every boss, worn and used; the refunded save equals a twin that never tested; requests that arrive after the end leave nothing |
| `backend/tests/world-boss-refund-race-pg.mjs` (by hand, real PostgreSQL) | Commands, refunds, ordinary saves and random faults at the same time; no lock cycle, nothing gained or lost |
| `backend/tests/world-boss-postgres-v110.mjs` | The schema file applied, rolled back and re-applied on an embedded Postgres; privileges; the whole runtime with real fights: attack, repeat, crash and resume, foreign character, write conflict and retry, rankings, chest, shop, outbox, donation, closed policy, two accounts at once |

They run in the World Boss CI workflow. The embedded database is a single connection: it proves the SQL, the schema and the retry path, **not** real multi-connection locking.

## How the screen behaves

- **The entry** in More, "Early access", appears for every account the gate names, as soon as the account has two characters. It stays there between events: the screen then says that no boss is awake and shows the Sigils and whatever is left to collect.
- **Chests never expire.** Unopened chests of earlier events are listed under "From earlier events" and are opened there, also while the next boss is running. An attack that was reserved but not finished when its event ended is finished from the same place and counts in its own event.
- **An attack that lost its server.** Starting an attack is counted. When a server died three times on the same attempt, and the last start is 90 seconds old, the attempt is released: the attempt and the tonic come back and the player can attack again.
- **Rewards on their way.** A reward that could not be written into the save at once is delivered on the next visit, also when no event runs. The screen says so and looks again a few times by itself.
- **A companion on a scouting trip fights with its character**, like everywhere else in the game. Only a companion on an old Sanctuary Expedition stored in the save stays out; the screen names it.
- **Assigned loadouts.** If the loadout saved for World Bosses is gone, cannot be worn or misses items, the character fights in worn gear and the screen says so before the attack.
- **Requests.** Every action answers with the refreshed screen, so one tap is one request. A refusal with status 409 ends the request and reloads the screen; only an unreachable server keeps the request ID for a retry.

## Tester runbook

Nothing here opens the mode by itself except step 6. Run every step on staging first.

1. **Merge and rebuild the bundles.** `gameplay`, `coop`, `choice-loadouts` and `world-boss` all contain changed shared code. Build them from the merged commit.
2. **Apply the migrations**, in this order:
   - `20261224165000_live_mode_testers_v1.sql`: testers by name, test ledger and refund.
   - `20261224170000_world_boss_chat_emote_ownership_v1.sql`: chat accepts the three World Boss emotes only from accounts that own them. It stops with an error, changing nothing, if the function in the database is not the one it was written for.
   - `20261224170100_world_boss_runtime_v110.sql`: the schema `world_boss_v110` and the cleanup that the refund calls. Keep that schema out of the Data API's exposed schemas.
3. **Set the secret** `WORLD_BOSS_CHEST_SECRET` for the functions: 64 hexadecimal characters, for example from `openssl rand -hex 32`. Keep it for good: it decides chest rolls. Without it the function answers `503 world_boss_not_configured`. Do not set `VELDRYN_WORLD_BOSS_ENABLED`; only the value `false` has an effect (it switches the mode off).
4. **Deploy the functions** `gameplay`, then `coop`, then `choice-loadouts`, then `world-boss`. `gameplay` comes first because it must know the gathering pieces and collectibles before anyone can receive one. Use the Deploy Supabase workflow with `deploy_coop`, `deploy_choice` and `deploy_world_boss` ticked, or `backend/deploy-supabase.sh <staging|production> --with-world-boss`; add `--functions-only` when the migrations of step 2 are already applied.
5. **Create the test event:** paste `backend/supabase/ops/world-boss-test-event.sql` into the SQL editor and run it. It starts at once and lasts four hours. See [One evening of testing](#one-evening-of-testing).
6. **Choose the testers and open the mode for them.** With migration `20261224165000_live_mode_testers_v1.sql` applied, use character names or party names; the guide is `docs/operations/live-mode-testers.md`:

   ```sql
   select * from private.live_mode_testers_preview_v1('Bram, Odin','WOLF','world_boss');  -- shows who that is, changes nothing
   select * from private.live_mode_testers_add_v1('Bram, Odin','WOLF','world_boss');      -- first list: characters, second list: parties
   ```

   This writes the gate row `feature.world_boss.live` in `public.ops_remote_config`:
   `{"mode":"accounts","accounts":["<uuid>"],"testing":{"unlimitedAttempts":true,"refundable":true}}`.
   Without that migration the row can be inserted by hand with the same content; then nothing is refunded. The row must be `server_only`, of type `json`, enabled and at 100 percent rollout. A malformed value, or a list holding anything that is not an account ID, closes the mode for everyone rather than opening it. At most 500 accounts.
7. **The testers need an app build that contains the screen.** There are no over-the-air updates. The build can go to everyone, because the entry stays hidden until the server names the account. An account needs two or more characters.
8. **Check with one tester account:** the entry appears after the game has loaded; attack, watch, open a chest, buy the cheapest supply, close and reopen the app. Check with an account that is not on the list that no entry appears.

**Add or remove a tester:** `private.live_mode_testers_add_v1` and `private.live_mode_testers_remove_v1` (which also refunds). The function applies it on the next request; the menu follows when the game is loaded the next time.

**Close:** `update public.ops_remote_config set enabled=false,updated_at=now() where config_key='feature.world_boss.live';` This stops all actions at once and keeps every result. Rewards already on their way are delivered after the mode is open again.

**End the test and give everything back:** `select * from private.live_mode_test_finish_v1('world_boss');` It closes the mode for the testers, restores what they gained and spent in their saves (tonics, War Supplies, chest loot, shop purchases) and removes their Sigils, attempts, chests and rankings. `private.live_mode_test_refund_preview_v1` shows it first. `REFUND_TOGETHER` means that this player carried something from this test into another one: run `select * from private.live_mode_test_refund_v1();` for all modes at once, then repeat the command.

**Open to everyone:** finish the test as above. End the test event with the statement at the top of `world-boss-test-event.sql`: until its shop closes it is still the current event, and every player would see it. Create the public event, wait a minute, then `select private.live_mode_open_for_everyone_v1('world_boss');`. Size the event for the real turnout first. From then on the limit of three attempts holds for everybody, testers included.

**Roll back the code:** close the gate, then redeploy the previous `world-boss`, `choice-loadouts` and `coop`. **Never redeploy a `gameplay` older than this build once anybody owns a World Boss item**: older versions do not know the item and would reject or drop it. Repair `gameplay` forward instead.

**Remove the data:** only with the gate closed and all rewards delivered, run `world_boss_runtime_v110.rollback.sql`. It deletes events, Sigils, rankings and undelivered rewards for good. `world_boss_chat_emote_ownership_v1.rollback.sql` restores the previous emote rule.

What a test leaves behind: with `"refundable":true` and the finish step, only the damage on the test event's health bar and its War Camp donations. Without them, Sigils, chest loot and shop purchases stay on the testers' accounts.

## One evening of testing

For two to six testers, each with two or more characters. The event file sets 1,500,000 boss health, four hours of fighting, one more hour of shop, and a War Camp that reaches Tier I with a single donation per track.

| Step | What to do | What to see |
| --- | --- | --- |
| 1 | Everybody opens More, "Early access", World Bosses | The boss is Armored; the bar at the bottom says "Unlimited test attempts" |
| 2 | Each tester attacks once with a tonic and watches the fight | Replay, result, first Sigils, a place on the rankings |
| 3 | Two testers donate to two different War Camp tracks | Both tracks reach Tier I; the War Camp Chest appears for those who donated |
| 4 | Keep attacking. A well geared party deals about 200,000 per attack, so about eight attacks in all | Below 70% health the boss is Exposed, below 30% Enraged; the Realm Victory Chest appears, for each account with at least one attack |
| 5 | Each tester attacks at least three times | The Warrior Chest, once |
| 6 | Bring the health to zero | "Defeated"; further attacks still work and still pay no more than the event limit |
| 7 | Open all chests, buy a Basic Supply Crate (15 Sigils) | The items are in the bank after the screen closes; the balance goes down |
| 8 | Close the app during an attack and open it again | "Finish your attack" completes the same fight |
| 9 | Finish the test (see above) | Everything gained and spent is undone |

For another boss on the same evening, end the first event with the statement at the top of the event file, change `v_boss` and run the file again. If the testers are weak and the boss stands too long, lower `v_health` before the event is created.

**What unlimited attempts change.** Only the number of attempts, and only for accounts on the tester list while `testing.unlimitedAttempts` is true. The server reads it from the gate row with every request; nothing in a request can ask for it. Rewards stay within what three attempts can earn in one event: attack Sigils for the first three attempts, 100 Sigils in all, the three-attempts chest once, at most three damage chests from at most twelve rolls. Damage, Impact and rankings count every attempt. The latest 20 attempts and their recordings are kept, older ones as totals; 5,000 attempts in one event is the technical end. When the option is switched off, nothing is lost: the account simply has no attempts left in that event, and an attack that was already started can still be finished. Do not feed a test event to the sizing step for the next event.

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
