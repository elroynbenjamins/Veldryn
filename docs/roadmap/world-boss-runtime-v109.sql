-- World Boss V109 — storage PROPOSAL for the reserve / fight / settle service.
-- NOT APPLIED ANYWHERE. Hidden review only: no migration, no route, no grant.
-- Implements the WorldBossStoreV109 port of
-- backend/src/server/combat/v2/world-boss-service-v109.ts.
--
-- Rules the adapter must keep:
--   * One transaction per command, scoped to (event_id, account_id).
--   * Lock order is always: account row, then event row. Never the reverse.
--   * Only the service role reaches this schema. No client policy exists.
--   * The Combat 2.0 fight runs BETWEEN the reserve and settle transactions,
--     never while a row lock is held.

create schema if not exists world_boss_v109;
revoke all on schema world_boss_v109 from public, anon, authenticated;

-- One row per event: the shared world pool and the War Camp.
create table if not exists world_boss_v109.events (
  event_id         text primary key check (event_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
  boss_id          text not null check (boss_id in ('hollowroot','sunscar','frostmarch')),
  starts_at_ms     bigint not null,
  ends_at_ms       bigint not null check (ends_at_ms > starts_at_ms),
  shop_closes_at_ms bigint not null check (shop_closes_at_ms >= ends_at_ms),
  world_max_hp     bigint not null check (world_max_hp between 1 and 10000000000000),
  remaining_hp     bigint not null check (remaining_hp >= 0 and remaining_hp <= world_max_hp),
  revision         bigint not null default 1 check (revision >= 1),
  camp_levels      jsonb  not null default '{"fortifications":0,"fieldProvisions":0,"siegecraft":0}'
);

-- One row per account and event: WorldBossAccountRowV109 as a document
-- (attempts, Sigil ledger, chests, pending reservation, request receipts).
-- At most three attempts, two donations and six chests, so the document stays small.
create table if not exists world_boss_v109.accounts (
  event_id   text not null references world_boss_v109.events(event_id),
  account_id uuid not null,
  doc        jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (event_id, account_id)
);

-- Account-wide World Sigil wallet (WorldSigilWalletV108). Survives events.
create table if not exists world_boss_v109.wallets (
  account_id uuid primary key,
  balance    bigint not null check (balance >= 0),
  doc        jsonb  not null,
  updated_at timestamptz not null default now()
);

-- Per-event boards. Written in the settle transaction; read without locks.
create table if not exists world_boss_v109.rankings (
  event_id            text not null references world_boss_v109.events(event_id),
  account_id          uuid not null,
  display_name        text not null,
  attempts            smallint not null check (attempts between 1 and 3),
  credited_damage     bigint not null check (credited_damage >= 0),
  impact_cents        integer not null check (impact_cents between 0 and 420),
  best_attempt_damage bigint not null check (best_attempt_damage >= 0),
  reached_at_ms       bigint not null,
  primary key (event_id, account_id)
);
create index if not exists rankings_damage_idx on world_boss_v109.rankings (event_id, credited_damage desc, reached_at_ms, account_id);
create index if not exists rankings_impact_idx on world_boss_v109.rankings (event_id, impact_cents desc, reached_at_ms, account_id);

-- The recorded fight of each settled attempt, for the fight screen.
create table if not exists world_boss_v109.replays (
  event_id   text not null,
  account_id uuid not null,
  ordinal    smallint not null check (ordinal between 1 and 3),
  replay     jsonb not null,
  primary key (event_id, account_id, ordinal),
  foreign key (event_id, account_id) references world_boss_v109.accounts(event_id, account_id)
);

-- Reward outbox. A grant is queued in the same transaction that earned it and
-- delivered exactly once by the reward ledger (insert ... on conflict do nothing).
create table if not exists world_boss_v109.grants (
  grant_key    text primary key,
  account_id   uuid not null,
  grant        jsonb not null,
  created_at   timestamptz not null default now(),
  delivered_at timestamptz
);
create index if not exists grants_pending_idx on world_boss_v109.grants (created_at) where delivered_at is null;

alter table world_boss_v109.events   enable row level security;
alter table world_boss_v109.accounts enable row level security;
alter table world_boss_v109.wallets  enable row level security;
alter table world_boss_v109.rankings enable row level security;
alter table world_boss_v109.replays  enable row level security;
alter table world_boss_v109.grants   enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) may read or write.

-- Transaction shape used by every command:
--   begin;
--   select doc from world_boss_v109.accounts where event_id=$1 and account_id=$2 for update;
--   select * from world_boss_v109.events where event_id=$1 for update;   -- settle / donate only; reserve reads without "for update"
--   ... service work ...
--   commit;
-- A first-time account has no row to lock: insert an empty document with
-- "on conflict do nothing" before the "for update" read.
