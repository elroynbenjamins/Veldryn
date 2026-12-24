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

## The shape that fixes it

A precomputed score table, refreshed on a schedule. Not a materialized view:
this project has none, refresh takes a lock, and we want per-account updates.
It already runs thirteen `pg_cron` jobs, including one every minute, so a
scheduled refresh is the pattern the codebase already uses.

```
private.ranking_scores(
  board      text    not null,
  scope      text    not null default '',   -- 'EXP_ASHFELL:3' for Fastest Clear
  account_id uuid    not null,
  value      bigint  not null,
  secondary  numeric not null default 0,
  tertiary   numeric not null default 0,    -- account breadth
  primary key (board, scope, account_id)
);
create index on private.ranking_scores (board, scope, value desc, secondary desc);
```

Only accounts past the Level 15 floor get rows, so the floor stops being a join
and becomes the table's contents.

Three things follow:

**Reads become index scans.** A page is a `LIMIT`/`OFFSET` over an ordered
index. A viewer's own rank is `count(*) where value > mine`, a range count on
the same index. Sub-millisecond at any size we will see.

**Scan once, score many.** Twenty of the boards derive from the same saved
state. Scoring them in one pass costs about what one board costs today (~0.5 s)
instead of twenty times that. The current function re-reads every save per
board, which is the real waste.

**Refresh incrementally.** `online_game_states.updated_at` exists. In the last
15 minutes 32 saves changed; in 24 hours, 448 — against 1,581 total. Rescoring
only what moved is roughly 50× less work than a full rebuild, and it scales
with how active the game is rather than how many accounts have ever existed.

There is **no index on `updated_at`** today. Add one; it is what makes the
incremental path an index scan instead of the full scan it is meant to replace.

Boards fall into three families by what invalidates them, and each needs its own
watermark:

| family | source | watermark |
| --- | --- | --- |
| professions, gold, levels, kills, power | `online_game_states` | `updated_at` |
| dungeon boards | `expedition_runs` | `completed_at` |
| guild boards | guild tables | full rebuild; 8 guilds |

A full rebuild stays available for deploys and for repairing drift.

Staleness is the trade. A board that lags a minute or two is normal and players
expect it; the snapshot can carry its own `computed_at` so the screen can say
so if we ever want it to.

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

**2 — the server.** The score table, the one-pass scorer, the refresh function,
the `updated_at` index and the cron entry, as numbered migrations. The board
function reads the table. Deploy, let it populate, watch the timings before
anything is switched on.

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
