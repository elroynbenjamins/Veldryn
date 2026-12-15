-- World Boss V110 — storage for the reserve / fight / settle service.
-- UNAPPLIED release candidate. It is deliberately NOT in supabase/migrations,
-- because `supabase db push` applies everything in that folder. To go live,
-- copy this file there under a new timestamp (see
-- docs/roadmap/world-boss-go-live-v110.md). Undo: world_boss_runtime_v110.rollback.sql.
--
-- Used only by backend/src/server/combat/v2/world-boss-store-pg-v110.ts.
--   * One transaction per command, scoped to (event_id, account_id).
--   * Point mode locks the shared party-account advisory key first, then the
--     event-account row. Preparation and reservation lock the event row;
--     battle settlement uses an optimistic shared world revision check.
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
  starts_at_ms      bigint not null,
  ends_at_ms        bigint not null check (ends_at_ms > starts_at_ms),
  -- NULL exists for historical hidden fixtures only; scheduled V112 rows must supply it.
  battle_starts_at_ms bigint check (battle_starts_at_ms = starts_at_ms + 432000000
    and ends_at_ms = battle_starts_at_ms + 172800000),
  shop_closes_at_ms bigint not null check (shop_closes_at_ms >= ends_at_ms),
  world_max_hp      bigint not null check (world_max_hp between 1 and 10000000000000),
  remaining_hp      bigint not null check (remaining_hp >= 0 and remaining_hp <= world_max_hp),
  revision          bigint not null default 1 check (revision >= 1),
  camp_goals        jsonb,
  camp_recipe_version text check (camp_recipe_version in ('wb_camp_v120','wb_contribution_v121')),
  point_goals jsonb,
  point_counts jsonb,
  camp_counts       jsonb,
  camp_levels       jsonb  not null default '{"fortifications":0,"fieldProvisions":0,"siegecraft":0}',
  created_at        timestamptz not null default now(),
  check (battle_starts_at_ms is null or shop_closes_at_ms = starts_at_ms + 1209600000),
  check ((battle_starts_at_ms is null and camp_goals is null and camp_counts is null and camp_recipe_version is null and point_goals is null and point_counts is null) or
         (battle_starts_at_ms is not null and camp_recipe_version is not distinct from 'wb_camp_v120' and camp_goals is not null and camp_counts is not null and point_goals is null and point_counts is null) or
         (battle_starts_at_ms is not null and camp_recipe_version is not distinct from 'wb_contribution_v121' and camp_goals is null and camp_counts is null and point_goals is not null and point_counts is not null)),
  -- No second scheduled world boss may overlap this realm-wide 14-day cycle.
  exclude using gist (int8range(starts_at_ms, shop_closes_at_ms, '[)') with &&)
    where (battle_starts_at_ms is not null)
);
create index events_window_idx on world_boss_v110.events (starts_at_ms desc);

-- One row per account and event: WorldBossAccountRowV109 as a document
-- (attempts, Sigil ledger, chests, pending reservation, request receipts).
-- At most three attempts, six earned chests and one purchased equipment
-- chest. Point donation receipts are in the separate point_donations table.
-- "doc is null" is the lock row of an account that has done nothing yet.
create table world_boss_v110.accounts (
  event_id   text not null references world_boss_v110.events(event_id) on delete cascade,
  account_id uuid not null,
  doc        jsonb,
  updated_at timestamptz not null default now(),
  primary key (event_id, account_id)
);
create index accounts_account_idx on world_boss_v110.accounts (account_id);

-- V122 point contributions. Dedicated rows prevent an unbounded account JSON
-- receipt array. FK enforces the same event/account identity as combat.
create table world_boss_v110.point_contributors (
 event_id text not null, account_id uuid not null,
 points bigint not null check (points>0), donations bigint not null check (donations>0),
 primary key(event_id,account_id),
 foreign key(event_id,account_id) references world_boss_v110.accounts(event_id,account_id) on delete cascade
);
create index point_contributors_board_idx on world_boss_v110.point_contributors(event_id,points desc,account_id);
create table world_boss_v110.point_donations (
 event_id text not null, account_id uuid not null, request_id text not null,
 receipt jsonb not null,
 primary key(event_id,account_id,request_id),
 foreign key(event_id,account_id) references world_boss_v110.point_contributors(event_id,account_id) on delete cascade
);

-- Exact frozen gathering chest entitlement. NOT a wearable item until the
-- separately verified claim/custody writer connects it to actual equipment.
create table world_boss_v110.gathering_entitlements (
 instance_id text primary key, account_id uuid not null, event_id text not null,
 source_key text not null unique, boss_id text not null check (boss_id in ('hollowroot','sunscar','frostmarch')),
 slot text not null check (slot in ('helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring')),
 doc jsonb not null, created_at timestamptz not null default now(),
 foreign key(event_id,account_id) references world_boss_v110.accounts(event_id,account_id) on delete cascade
);
create index gathering_entitlements_account_idx on world_boss_v110.gathering_entitlements(account_id,created_at);
alter table world_boss_v110.gathering_entitlements add unique(account_id,instance_id);

-- Dedicated gathering presets: one exact copy can occupy only one slot on
-- one character. No combat/Forge item, no fabricated inventory marker.
create table world_boss_v110.gathering_loadouts (
 account_id uuid not null, character_id uuid not null,
 skill text not null check (skill in ('woodcutting','mining','fishing')),
 slot text not null check (slot in ('helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring')),
 instance_id text not null unique,
 primary key(account_id,character_id,skill,slot),
 foreign key(account_id,instance_id) references world_boss_v110.gathering_entitlements(account_id,instance_id) on delete cascade
);
-- Frozen gathering activity evidence and exact-once settlement commands.
-- These tables are review-only; a normal activity switch must close its
-- snapshot in the same gameplay transaction before release.
create table world_boss_v110.gathering_activity_snapshots (
 account_id uuid not null, character_id uuid not null,
 activity_id text not null unique, doc jsonb not null,
 primary key(account_id,character_id)
);
create table world_boss_v110.gathering_activity_receipts (
 account_id uuid not null, request_id text not null, receipt jsonb not null,
 created_at timestamptz not null default now(), primary key(account_id,request_id)
);
create table world_boss_v110.gathering_moves (
 account_id uuid not null, request_id text not null, receipt jsonb not null,
 created_at timestamptz not null default now(), primary key(account_id,request_id)
);

-- Permanent account-wide premium purchases. Same transaction as the real
-- account balance debit and wardrobe ownership write. No second wallet.
create table world_boss_v110.premium_cosmetic_purchases (
 account_id uuid not null, request_id text not null, set_id text not null,
 receipt jsonb not null, created_at timestamptz not null default now(),
 primary key(account_id,request_id), unique(account_id,set_id)
);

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
  attempts            smallint not null check (attempts between 1 and 3),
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
  ordinal    smallint not null check (ordinal between 1 and 3),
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
  delivered_at timestamptz,
  delivery_receipt jsonb,
  failure_count integer not null default 0 check (failure_count between 0 and 1000000),
  last_failure text check (last_failure in ('storage_full','account_unavailable','integration_pending','retry_required')),
  next_attempt_at timestamptz not null default now()
);
create index grants_pending_idx on world_boss_v110.grants (next_attempt_at,created_at) where delivered_at is null;
create index grants_account_idx on world_boss_v110.grants (account_id);

alter table world_boss_v110.gathering_activity_snapshots enable row level security;
alter table world_boss_v110.gathering_activity_receipts enable row level security;
alter table world_boss_v110.gathering_loadouts enable row level security;
alter table world_boss_v110.gathering_moves enable row level security;
alter table world_boss_v110.gathering_entitlements enable row level security;
alter table world_boss_v110.premium_cosmetic_purchases enable row level security;
alter table world_boss_v110.point_contributors enable row level security;
alter table world_boss_v110.point_donations enable row level security;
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

commit;
