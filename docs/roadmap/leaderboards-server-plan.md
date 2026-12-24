# Leaderboards: how this reaches main, and what the server needs first

Measured against production (`nyjwigipamnvpdvpauuv`) on 2026-12-23. Every number
below came from that database, not from an estimate.

## What is actually live today

`public.rankings_board_server_v2` is deployed and accepts twenty boards. For the
player boards it returns **nothing**:

| board | entries returned |
| --- | --- |
| `mining` | 0 |
| `profession_total` | 0 |
| `dungeon_clears` | 0 |
| `guild` | 8 |

The reason is not a bug in the ranking code. v2 scores professions from
`public.characters join public.character_skills`, and `character_skills` holds
**0 rows** against 1,454 characters. Skills moved into the saved state long ago
and nothing writes that table any more. `guild` works because it reads
`public.guilds`, which is still populated.

So the feature cannot ship on what is deployed. This is not a choice between v2
and v3; v2 has no data to rank.

## Why v3 cannot ship as written either

v3 scores from `public.online_game_states.state`, which is where the data really
is. That is correct, and it is expensive:

- 1,581 saves, 19 MB, averaging 7 KB of JSONB each.
- One profession-shaped pass — expand `state->'skills'`, filter, group —
  measured at **491 ms** (`EXPLAIN ANALYZE`, 23,714 shared blocks hit). Almost
  all of it is detoasting the JSONB, not row count.
- The account-breadth tiebreak makes a profession board **two** such passes.
- Guild Combat Power and Guild Profession Levels reuse a player metric, so once
  scores are precomputed they are a sum over members, not another scan.

That is per request, with no cache, at 1,581 players. At ten thousand it is
linear in both directions: more saves, and more people opening the board.

## The score table

Built in `20261224100000_leaderboard_scores_v1.sql`. Deployed to
production on 2026-12-24. The first run scored 1,928 accounts in 2.1 s.

- `private.ranking_scores` holds one row per board, scope and account.
- `private.ranking_refresh_v1()` runs every hour, at seven minutes past, and rescores only the
  accounts whose save changed. It runs in full once a day at 04:37 UTC, which
  also repairs drift that is not a save write, such as a deleted character.
- `public.rankings_board_server_v3` reads the table. Privacy, blocks, the Level
  10 floor and guild membership are applied when a board is read, so hiding a
  profile takes effect at once.
- The time a board shows is when its scores were computed. Before the first
  refresh it fails with `RANKINGS_NOT_READY` rather than showing an empty board.

Changed from the original plan:

- **No index on `updated_at`.** Every save rewrites its row and would have to
  write that index too. Finding changed saves without opening them took 1 ms in
  production, so the index would cost more than it saves.
- **Staff and test accounts are never scored**: anyone with a server-set `*_qa`
  flag or `admin_qa` role, and anyone `is_staff_account_v1` recognises. Mark a new
  test account in `app_metadata` and it drops out at the next refresh.
- **Revisions, not a watermark.** Each account remembers the save revision it
  was scored from. There is no time window that a late commit can fall out of.
- **Accounts below Level 10 are scored too**, because they count toward their
  guild's totals. They are left out when a player board is read.
- **Dungeon boards read `expedition_runs`**, not the 67 MB of private run state.
  The two agreed on status and tier for all 2,795 settled entitlements.

Measured on generated data, 20,000 accounts on a small test machine (production
has about 1,900 saves, 40 of them with a main character at Level 15, the floor at
the time; it is now Level 10):

| | time |
| --- | --- |
| first run, everyone | 10.7 s |
| run with nothing changed | 1.0 s |
| run with 100 saves changed | 1.0 s |
| open a player board | 0.12 s |
| open a guild board | 0.02 s |

The unchanged second is the dungeon and Combat Power boards, which are
recomputed whole each run. That is the first thing to make incremental if it
ever matters. To see how it is doing: `select * from private.ranking_refresh_state`.

## Which boards exist

26 a player can see, plus Arena's two while Arena is unreleased:

| group | boards |
| --- | --- |
| Account | 8 |
| Professions | 12 |
| Dungeons | 3 |
| Guilds | 3: Guild Level, Guild Combat Power, Guild Profession Levels |

There is no Events group. If Party Events or World Bosses get standings, they
go inside those features, and nothing here scores them. Guild Standing and
Guild Contribution are out for now. The board once named Guild Prestige always
ranked guild level, then guild XP, so it is now called Guild Level.

Combat Power stays, but main carries temporary rating-only reductions, so
expect it to move until that tuning settles.

## Getting there in three merges

**1 — the client, now.** 17 commits, 43 files. Catalogue, screen, scope
plumbing, art, i18n in eight languages, and the tests. `RANKINGS_RELEASED` is
`false` and the repository's `v3Enabled` is `false`, so nothing reaches a player
and the server contract is unchanged. This is already green and can go to main
on its own.

**2 — the server.** Done. The table fills itself; watch
`private.ranking_refresh_state` for a while before switching anything on.

**3 — the switch.** `v3Enabled`, then `RANKINGS_RELEASED` once the UI is signed
off. Two flags, two separate decisions.

## Loose ends worth naming

- `public.character_skills` (0 rows) and `public.ranking_skill_level_from_xp_v1`
  are dead with v2's profession path. Removing them is cleanup, not part of this.
- `rankings_board_server_v1` is still deployed alongside v2.
- Party Events already ships `party_rankings_board_v16/v17` and
  `party_event_boss_rankings_v2`. They are separate functions with their own
  shape. Folding them into one system is worth doing, but after this lands, not
  during it.

## The switch, prepared (not yet deployed)

The co-op function serves the boards at `/coop/rankings` and reads v3. The app
has `RANKINGS_RELEASED=true` and `EXPO_PUBLIC_RANKINGS_V1=true` in every base
EAS profile. In order:

1. Deploy the `coop` function to staging, then production.
2. Check `select * from private.ranking_refresh_state` and open a board.
3. Only then build the app. A build made before step 1 shows an error on the screen.

Staging also needs the four 2026-12-24 migrations; that has not been verified.

