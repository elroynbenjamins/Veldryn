-- World Boss V110 — storage for the reserve / fight / settle service.
-- Applying this file opens nothing: the mode stays closed for everybody until the server-only row
-- feature.world_boss.live exists in public.ops_remote_config (docs/roadmap/world-boss-go-live-v110.md).
-- Undo: release-candidates/world_boss_runtime_v110.rollback.sql.
--
-- Used only by backend/src/server/combat/v2/world-boss-store-pg-v110.ts.
--   * One transaction per command, scoped to (event_id, account_id).
--   * The account row is locked first ("for update"). The event row is never
--     locked for reading: the world pool is written with a revision check and
--     the command is retried when another attempt settled in between.
--   * The Combat 2.0 fight runs BETWEEN the reserve and settle transactions.
--   * Only the service role reaches this schema. No client policy exists and
--     the schema must stay out of the Data API's exposed schemas.
begin;

create schema world_boss_v110;
revoke all on schema world_boss_v110 from public, anon, authenticated;
grant usage on schema world_boss_v110 to service_role;

-- One row per event: the shared world pool and the War Camp.
create table world_boss_v110.events (
  event_id          text primary key check (event_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
  boss_id           text not null check (boss_id in ('hollowroot','sunscar','frostmarch')),
  -- One rotation of the three bosses. Season damage adds up the events that share it; null = the event alone.
  season_id         text check (season_id is null or season_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
  starts_at_ms      bigint not null,
  ends_at_ms        bigint not null check (ends_at_ms > starts_at_ms),
  shop_closes_at_ms bigint not null check (shop_closes_at_ms >= ends_at_ms),
  world_max_hp      bigint not null check (world_max_hp between 1 and 10000000000000),
  remaining_hp      bigint not null check (remaining_hp >= 0 and remaining_hp <= world_max_hp),
  revision          bigint not null default 1 check (revision >= 1),
  camp_levels       jsonb  not null default '{"fortifications":0,"fieldProvisions":0,"siegecraft":0}',
  -- War Supplies bundles given per track, and how many raise a track to tier I and II.
  camp_bundles      jsonb  not null default '{"fortifications":0,"fieldProvisions":0,"siegecraft":0}',
  camp_goals        jsonb  not null default '{"tier1At":25,"tier2At":75}',
  created_at        timestamptz not null default now()
);
create index events_window_idx on world_boss_v110.events (starts_at_ms desc);
create index events_season_idx on world_boss_v110.events (season_id) where season_id is not null;

-- One row per account and event: WorldBossAccountRowV109 as a document
-- (attempts, Sigil ledger, chests, pending reservation, request receipts).
-- At most three attempts, two donations and six chests, so it stays small. Testers without an attempt limit
-- keep their latest 20 attempts and one total of the older ones; 5000 is where "unlimited" ends.
-- "doc is null" is the lock row of an account that has done nothing yet.
create table world_boss_v110.accounts (
  event_id   text not null references world_boss_v110.events(event_id) on delete cascade,
  account_id uuid not null,
  doc        jsonb,
  updated_at timestamptz not null default now(),
  primary key (event_id, account_id)
);
create index accounts_account_idx on world_boss_v110.accounts (account_id);

-- Account-wide World Sigil wallet (WorldSigilWalletV108). Survives events.
create table world_boss_v110.wallets (
  account_id uuid primary key,
  balance    bigint not null check (balance >= 0),
  doc        jsonb  not null,
  updated_at timestamptz not null default now()
);

-- Per-event boards. Written in the settle transaction; read without locks.
create table world_boss_v110.rankings (
  event_id            text not null references world_boss_v110.events(event_id) on delete cascade,
  account_id          uuid not null,
  display_name        text not null check (char_length(display_name) between 1 and 64),
  attempts            smallint not null check (attempts between 1 and 5000),
  -- Class and level of each fighter of the account's latest attempt, shown when a row is opened.
  party               jsonb not null default '[]',
  credited_damage     bigint not null check (credited_damage >= 0),
  impact              numeric(8,4) not null check (impact >= 0),
  best_attempt_damage bigint not null check (best_attempt_damage >= 0),
  reached_at_ms       bigint not null,
  primary key (event_id, account_id)
);
create index rankings_damage_idx on world_boss_v110.rankings (event_id, credited_damage desc, reached_at_ms, account_id);
create index rankings_impact_idx on world_boss_v110.rankings (event_id, impact desc, reached_at_ms, account_id);

-- The recorded fight of each settled attempt, for the fight screen.
create table world_boss_v110.replays (
  event_id   text not null,
  account_id uuid not null,
  ordinal    smallint not null check (ordinal between 1 and 5000),
  replay     jsonb not null,
  primary key (event_id, account_id, ordinal),
  foreign key (event_id, account_id) references world_boss_v110.accounts(event_id, account_id) on delete cascade
);

-- The characters of one attempt exactly as they were when it was reserved, so
-- the fight can be repeated after a crash even if the player changed gear.
create table world_boss_v110.rosters (
  account_id uuid not null,
  digest     text not null check (digest ~ '^[a-f0-9]{64}$'),
  event_id   text not null,
  snapshots  jsonb not null,
  created_at timestamptz not null default now(),
  primary key (account_id, digest)
);
create index rosters_created_idx on world_boss_v110.rosters (created_at);

-- Reward outbox. A grant is queued in the same transaction that earned it and
-- delivered exactly once by the reward ledger, which sets delivered_at.
create table world_boss_v110.grants (
  grant_key    text primary key check (char_length(grant_key) between 1 and 400),
  account_id   uuid not null,
  event_id     text not null,
  grant_doc    jsonb not null,
  created_at   timestamptz not null default now(),
  delivered_at timestamptz
);
create index grants_pending_idx on world_boss_v110.grants (created_at) where delivered_at is null;
create index grants_account_idx on world_boss_v110.grants (account_id);

alter table world_boss_v110.events   enable row level security;
alter table world_boss_v110.accounts enable row level security;
alter table world_boss_v110.wallets  enable row level security;
alter table world_boss_v110.rankings enable row level security;
alter table world_boss_v110.replays  enable row level security;
alter table world_boss_v110.rosters  enable row level security;
alter table world_boss_v110.grants   enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) may read or write.
revoke all on all tables in schema world_boss_v110 from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema world_boss_v110 to service_role;

-- The World Boss part of a tester refund: removes everything the mode keeps about these accounts, so that they start
-- like new players. Called by private.live_mode_test_settle_v1 (20261224165000_live_mode_testers_v1.sql), which gives
-- back what went into or out of the save. It refuses once the mode is open to everyone: from then on this is real progress.
create schema if not exists private;
create function private.live_mode_test_wipe_world_boss_v1(p_accounts uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_sigils bigint;v_events integer;v_waiting integer;
begin
  if exists(select 1 from public.ops_remote_config where config_key='feature.world_boss.live' and enabled is true
    and (case when jsonb_typeof(current_value)='string' then (current_value#>>'{}')::jsonb else current_value end)->>'mode'='all')
  then raise exception 'WORLD_BOSS_IS_RELEASED';end if;
  delete from world_boss_v110.rankings where account_id=any(p_accounts);
  -- Attempts, chests and, through the foreign key, the recorded fights.
  with gone as (delete from world_boss_v110.accounts where account_id=any(p_accounts) returning 1) select count(*) into v_events from gone;
  with gone as (delete from world_boss_v110.wallets where account_id=any(p_accounts) returning balance) select coalesce(sum(balance),0) into v_sigils from gone;
  with gone as (delete from world_boss_v110.grants where account_id=any(p_accounts) returning delivered_at) select count(*) filter (where delivered_at is null) into v_waiting from gone;
  delete from world_boss_v110.rosters where account_id=any(p_accounts);
  return jsonb_build_object('events',v_events,'sigils',v_sigils,'undelivered_rewards',v_waiting);
end $$;
revoke all on function private.live_mode_test_wipe_world_boss_v1(uuid[]) from public;
-- The first statement of every World Boss transaction. While the mode is hidden it takes the save row, the row a refund
-- holds, and then asks whether the test of this account still runs. So a request that passed the gate just before the test
-- ended waits for the refund and is refused with LIVE_MODE_TEST_CLOSED, instead of earning Sigils, a rank or a chest that
-- would survive into the release; and a refund and a command always take their locks in the same order. Once the mode is
-- open to everyone, or without the tester foundation, it does nothing.
create function private.world_boss_enter_v1(p_account_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if to_regprocedure('private.live_mode_test_tracked_v1(text,uuid)') is null then return;end if;
  if exists(select 1 from public.ops_remote_config c where c.config_key='feature.world_boss.live'
    and private.live_mode_gate_value_v1(c.current_value)->>'mode'='all') then return;end if;
  perform 1 from public.online_game_states where account_id=p_account_id for update;
  if exists(select 1 from private.live_mode_testers_v1 where mode='world_boss' and account_id=p_account_id and settled_at is not null)
  then raise exception 'LIVE_MODE_TEST_CLOSED';end if;
  perform private.live_mode_test_tracked_v1('world_boss',p_account_id);
end $$;
revoke all on function private.world_boss_enter_v1(uuid) from public;
do $$ declare r text;begin
  foreach r in array array['anon','authenticated','service_role'] loop
    execute format('revoke all on function private.live_mode_test_wipe_world_boss_v1(uuid[]) from %I',r);
    execute format('revoke all on function private.world_boss_enter_v1(uuid) from %I',r);
  end loop;
end $$;

commit;
