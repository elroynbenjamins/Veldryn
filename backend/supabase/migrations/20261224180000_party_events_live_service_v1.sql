-- Party Events: the service layer that makes the weekly event playable.
--
-- Adds, on top of the private v2 foundation (20261108*):
--   1. Party Sigils: wallet, ledger and a shop (gear chests, cosmetics, name styles, a companion).
--   2. The Day 8 reward payout: Gold, XP, Renown and Sigils in one transaction.
--   3. Finale rankings for players, and the titles and badge awarded from them.
--   4. Service-role entry points for the co-op Edge function, and the minute tick.
--
-- Nothing here switches the feature on. Three independent switches stay FALSE, and with the gate
-- on the event is still open only to whom the shared list of hidden modes names (20261224165000):
--   private.party_weekly_event_gate_v2, private.party_event_leaderboard_gate_v2 and
--   public.party_sigil_shop_settings_v1. Every function below is service_role only, except the
--   two name-style functions a signed-in player calls for their own account.
begin;
set local lock_timeout='5s';

-- ---------------------------------------------------------------------------------------------
-- 0. What must be true before anything changes
-- ---------------------------------------------------------------------------------------------
do $check$
declare v_wrong text;
begin
  if to_regprocedure('private.party_event_reward_choose_v2(uuid,uuid,text)') is null
    or to_regclass('private.party_event_boss_leaderboard_entries_v2') is null then
    raise exception 'party_events_foundation_missing';end if;
  if to_regprocedure('private.live_mode_test_record_save_v1(text,text,uuid,text,jsonb,jsonb)') is null
  then raise exception 'party_events_need_live_mode_testers_v1';end if;
  if exists(select 1 from private.party_weekly_event_gate_v2 where enabled) then
    raise exception 'party_events_must_be_closed_first';end if;
  -- On the live project, the functions replaced below must still be the ones this file was written
  -- against (read on 2026-12-24), or already ours. A change made there in the meantime stops the file.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    select string_agg(w.fn,', ') into v_wrong from (values
      ('public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz)','53fa47d77f3d7eccbc1ea79ae8cfb835'),
      ('public.guild_identities(uuid[])','3ca5f8128e91ef5d2baf416004978370'),
      ('public.social_notification_snapshot_v1()','7fc653c0ea84f9059858bac9b5ca64da')) w(fn,hash)
    left join pg_catalog.pg_proc p on p.oid=to_regprocedure(w.fn)
    where p.oid is null or (md5(replace(p.prosrc,E'\r',''))<>w.hash and p.prosrc not like '%party_event%' and p.prosrc not like '%party_sigil%');
    if v_wrong is not null then raise exception 'party_events_live_function_changed: %',v_wrong;end if;
  end if;
end $check$;

-- ---------------------------------------------------------------------------------------------
-- Who the event is open for.
-- The gate (private.party_weekly_event_gate_v2) switches the machinery on. Who sees it is decided in
-- one place for all hidden modes, the settings row feature.party_events_weekly.live, which the owner
-- fills by character or party name (private.live_mode_testers_add_v1, migration 20261224165000).
-- For anyone else the status says "not released" (the app then shows nothing), and planning,
-- starting and joining an event are refused. Nothing else can be reached without an event.
-- ---------------------------------------------------------------------------------------------
-- 'all' once released, 'accounts' while only the listed testers are in, 'closed' otherwise.
create or replace function private.party_event_access_v1()
returns text language sql stable security definer set search_path='' as $$
  select coalesce((select g->>'mode' from private.live_mode_gate_v1('party_events') g),'closed');
$$;
revoke all on function private.party_event_access_v1() from public,anon,authenticated;

-- ---------------------------------------------------------------------------------------------
-- Test events. Testers can start an event in any week, run through it in an evening and fight the
-- finale as often as they like. The database decides it, never the app: a test event needs the gate,
-- the testing switch before its end date, and a listed tester. Opening Party Events to everyone
-- therefore always ends testing. The switch is worked with the functions of 20261224180100.
-- Whatever a test gives or takes is written to the test ledger in the same transaction, and undone
-- by private.live_mode_test_refund_v1 (save) and private.live_mode_test_wipe_party_events_v1 (here).
-- ---------------------------------------------------------------------------------------------
create table if not exists private.party_event_testing_v1(
  id smallint primary key default 1 check(id=1),
  enabled boolean not null default false,
  -- Testing always runs out by itself: fourteen days at most.
  expires_at timestamptz,
  goal_speed smallint not null default 60 check(goal_speed between 1 and 240),
  paid_runs_per_week smallint not null default 10 check(paid_runs_per_week between 0 and 50),
  updated_at timestamptz not null default now(),
  check(not enabled or (expires_at is not null and expires_at<=updated_at+interval '14 days'))
);
insert into private.party_event_testing_v1(id) values(1) on conflict(id) do nothing;
-- One row per account and test run whose reward was collected. Not tied to the event row, so
-- clearing old test events never gives the paid runs of the week back.
create table if not exists private.party_event_test_payouts_v1(
  account_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null,
  week_start date not null,
  paid boolean not null,
  created_at timestamptz not null default now(),
  primary key(account_id,event_id)
);
create index if not exists party_event_test_payouts_week_v1 on private.party_event_test_payouts_v1(account_id,week_start) where paid;
alter table private.party_event_testing_v1 enable row level security;
alter table private.party_event_test_payouts_v1 enable row level security;
revoke all on private.party_event_testing_v1,private.party_event_test_payouts_v1 from public,anon,authenticated;

-- The gate is looked at first: while it is off, no other row is read for anybody.
create or replace function private.party_event_open_for_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select case when not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then false
    when not private.live_mode_allows_v1('party_events',p_account_id) then false
    -- Once testing has run past its end date the testers are outside again too, at that very moment.
    when exists(select 1 from private.party_event_testing_v1 where id=1 and enabled and expires_at<=now()) then private.party_event_access_v1()='all'
    else true end;
$$;
revoke all on function private.party_event_open_for_v1(uuid) from public,anon,authenticated;
grant execute on function private.party_event_open_for_v1(uuid) to service_role;
create or replace function private.party_event_testing_on_v1()
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled)
    and exists(select 1 from private.party_event_testing_v1 where id=1 and enabled and expires_at>now())
    and private.party_event_access_v1()='accounts';
$$;
create or replace function private.party_event_testing_for_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select private.party_event_testing_on_v1() and private.live_mode_allows_v1('party_events',p_account_id);
$$;
-- XP opens levels, points and content and cannot be taken back, so a test that is refunded pays none.
create or replace function private.party_event_pays_xp_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select private.live_mode_testing_v1('party_events',p_account_id)->'refundable' is distinct from 'true'::jsonb;
$$;
revoke all on function private.party_event_pays_xp_v1(uuid) from public,anon,authenticated;
create or replace function private.party_event_test_week_v1()
returns date language sql stable set search_path='' as $$ select date_trunc('week',now() at time zone 'UTC')::date $$;
-- How many test runs of this week can still pay this account.
create or replace function private.party_event_test_paid_left_v1(p_account_id uuid)
returns integer language sql stable security definer set search_path='' as $$
  select greatest(0,(select paid_runs_per_week from private.party_event_testing_v1 where id=1)-(select count(*)
    from private.party_event_test_payouts_v1 where account_id=p_account_id and paid and week_start=private.party_event_test_week_v1()))::integer;
$$;
revoke all on function private.party_event_testing_on_v1(),private.party_event_testing_for_v1(uuid),
  private.party_event_test_week_v1(),private.party_event_test_paid_left_v1(uuid) from public,anon,authenticated;

alter table private.party_weekly_event_instances_v2
  add column if not exists is_test boolean not null default false,
  -- A test event counts play this many times faster and asks for this many times fewer supplies.
  add column if not exists goal_speed smallint not null default 1,
  -- How often the finale of a test event was fought again.
  add column if not exists attempt integer not null default 0;
alter table private.party_weekly_event_instances_v2 drop constraint if exists weekly_party_event_full_utc_week;
alter table private.party_weekly_event_instances_v2 drop constraint if exists party_event_test_only_v1;
alter table private.party_weekly_event_instances_v2
  add constraint weekly_party_event_full_utc_week check(ends_at=starts_at+interval '7 days'
    and (is_test or starts_at=(date_trunc('week',starts_at at time zone 'UTC') at time zone 'UTC'))),
  add constraint party_event_test_only_v1 check(goal_speed between 1 and 240 and attempt>=0 and (is_test or (goal_speed=1 and attempt=0)));
alter table private.party_event_boss_leaderboard_entries_v2 add column if not exists is_test boolean not null default false;

-- A party or a character that is deleted must not be held back by an old event: the event and its
-- ranking row stay, without the party; a deleted character's saved loadout goes with it.
alter table private.party_weekly_event_instances_v2 alter column party_id drop not null;
alter table private.party_event_boss_leaderboard_entries_v2 alter column party_id drop not null;
alter table private.party_weekly_event_instances_v2 drop constraint if exists party_weekly_event_instances_v2_party_id_fkey;
alter table private.party_weekly_event_instances_v2 add constraint party_weekly_event_instances_v2_party_id_fkey
  foreign key(party_id) references public.parties(id) on delete set null;
alter table private.party_event_boss_leaderboard_entries_v2 drop constraint if exists party_event_boss_leaderboard_entries_v2_party_id_fkey;
alter table private.party_event_boss_leaderboard_entries_v2 add constraint party_event_boss_leaderboard_entries_v2_party_id_fkey
  foreign key(party_id) references public.parties(id) on delete set null;
alter table private.party_event_boss_loadouts_v2 drop constraint if exists party_event_boss_loadouts_v2_character_id_fkey;
alter table private.party_event_boss_loadouts_v2 add constraint party_event_boss_loadouts_v2_character_id_fkey
  foreign key(character_id) references public.characters(id) on delete cascade;

-- The members of a party who can take part: everyone in it once the event is open to all, only the
-- listed testers before that. The others are never enrolled, counted or waited for.
create or replace function private.party_event_eligible_members_v1(p_party_id uuid)
returns table(account_id uuid) language sql stable security definer set search_path='' as $$
  select pm.account_id from public.party_members pm
  where pm.party_id=p_party_id and pm.left_at is null and private.party_event_open_for_v1(pm.account_id);
$$;
revoke all on function private.party_event_eligible_members_v1(uuid) from public,anon,authenticated;

-- Replaces 20261108203000: counts the members who can take part, lets a test event start at any
-- moment, and lets go of a deleted party.
create or replace function private.party_event_validate_creation_v2()
returns trigger language plpgsql security definer set search_path='' as $guard$
declare
  v_cadence record;
  v_count integer;
begin
  if tg_op='UPDATE' and new.party_id is null and new.starts_at=old.starts_at and new.ends_at=old.ends_at
    and new.family=old.family and new.member_count=old.member_count then return new;end if;
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if new.is_test then
    -- Moving a test event through its week changes its dates and nothing else.
    if tg_op='UPDATE' and old.is_test and new.party_id is not distinct from old.party_id and new.family=old.family
      and new.member_count=old.member_count and new.starts_at<=old.starts_at then return new;end if;
    if tg_op<>'INSERT' or not private.party_event_testing_on_v1() or new.starts_at is distinct from now() then
      raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
  else
    select * into v_cadence from private.party_event_cadence_v2(new.starts_at);
    if not v_cadence.active or new.starts_at is distinct from v_cadence.event_start
      or new.ends_at is distinct from v_cadence.event_end or new.family is distinct from v_cadence.family
    then raise exception 'PARTY_EVENT_OUTSIDE_ROTATION_WINDOW';end if;
  end if;
  if not exists(select 1 from public.parties where id=new.party_id and status='active') then raise exception 'PARTY_EVENT_PARTY_INACTIVE';end if;
  select count(*) into v_count from private.party_event_eligible_members_v1(new.party_id);
  if v_count<>new.member_count or v_count not between 2 and 4 then raise exception 'PARTY_EVENT_INVALID_ROSTER';end if;
  return new;
end $guard$;

-- As in 20261108184500, except that moving a test event through its week does not ask again
-- whether each member is still in the party.
create or replace function private.party_weekly_event_member_guard_v2()
returns trigger language plpgsql security definer set search_path='' as $guard$
declare v_event private.party_weekly_event_instances_v2%rowtype;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=new.event_id for share;
  if not found or new.week_start is distinct from v_event.starts_at then raise exception 'PARTY_EVENT_INVALID_WEEK_BINDING';end if;
  if tg_op='UPDATE' and v_event.is_test and new.event_id=old.event_id and new.account_id=old.account_id then return new;end if;
  if not exists(select 1 from public.party_members where party_id=v_event.party_id and account_id=new.account_id and left_at is null)
  then raise exception 'PARTY_EVENT_MEMBER_NOT_IN_PARTY';end if;
  return new;
end $guard$;

-- ---------------------------------------------------------------------------------------------
-- 1. Party Sigils
-- ---------------------------------------------------------------------------------------------
create table if not exists public.party_sigil_shop_settings_v1(
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.party_sigil_shop_settings_v1(singleton,enabled) values(true,false)
on conflict(singleton) do nothing;

create table if not exists public.party_sigil_wallets_v1(
  account_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check(balance>=0),
  lifetime_earned bigint not null default 0 check(lifetime_earned>=0),
  updated_at timestamptz not null default now()
);
create table if not exists public.party_sigil_ledger_v1(
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null check(length(source_key) between 8 and 200),
  kind text not null check(kind in ('event_reward','purchase')),
  amount bigint not null check(amount<>0),
  balance_after bigint not null check(balance_after>=0),
  created_at timestamptz not null default clock_timestamp(),
  unique(account_id,source_key)
);

create table if not exists public.party_sigil_name_styles_v1(
  style_id text primary key check(style_id ~ '^party:name:[a-z0-9_]{1,60}$'),
  name text not null,
  mode text not null check(mode in ('solid','gradient')),
  colors text[] not null,
  animation text not null default 'none' check(animation in ('none','flow')),
  check((mode='solid' and cardinality(colors)=1 and animation='none')
     or (mode='gradient' and cardinality(colors) between 2 and 3))
);
insert into public.party_sigil_name_styles_v1(style_id,name,mode,colors,animation) values
 ('party:name:lantern_gold','Lantern Gold','solid',array['#FFB347'],'none'),
 ('party:name:moonfang_silver','Moonfang Silver','solid',array['#B9C7E6'],'none'),
 ('party:name:ward_teal','Wardlight Teal','solid',array['#3FD6C4'],'none'),
 ('party:name:reliquary_violet','Reliquary Violet','solid',array['#B07CFF'],'none'),
 ('party:name:finale_radiance','Finale Radiance','gradient',array['#FFB347','#FF6F91','#B07CFF'],'flow')
on conflict(style_id) do nothing;
create table if not exists public.party_sigil_owned_name_styles_v1(
  account_id uuid not null references auth.users(id) on delete cascade,
  style_id text not null references public.party_sigil_name_styles_v1(style_id),
  acquired_at timestamptz not null default now(),
  primary key(account_id,style_id)
);

-- What a tester wore before putting on their first Sigil name style, so that the end of the test can
-- put it back. style is null when they had none. Empty after the release.
create table if not exists private.party_sigil_name_style_before_v1(
  account_id uuid primary key references auth.users(id) on delete cascade,
  style jsonb,
  noted_at timestamptz not null default now()
);
alter table private.party_sigil_name_style_before_v1 enable row level security;
revoke all on private.party_sigil_name_style_before_v1 from public,anon,authenticated;
create table if not exists public.party_sigil_shop_catalogue_v1(
  offer_id text primary key check(offer_id ~ '^psigil_[a-z0-9_]{1,80}$'),
  name text not null,
  price integer not null check(price>0 and price<1000000),
  grant_kind text not null check(grant_kind in ('gear_chest','profile_collectible','name_style','companion')),
  reward_field text,
  reward_id text,
  gear_tier smallint check(gear_tier between 2 and 5),
  permanent boolean not null default false,
  enabled boolean not null default false,
  check(permanent=(grant_kind<>'gear_chest')),
  check((grant_kind='gear_chest' and gear_tier is not null and reward_id is null and reward_field is null)
     or (grant_kind='profile_collectible' and reward_id is not null and gear_tier is null
         and reward_field in ('unlockedProfileBorderIds','unlockedProfileBackgroundIds','unlockedCosmeticPetIds'))
     or (grant_kind='name_style' and reward_id is not null and gear_tier is null and reward_field is null)
     or (grant_kind='companion' and reward_id is not null and gear_tier is null and reward_field is null))
);
-- Seeded from backend/src/server/party/party-sigil-shop-v1.ts; a parity test compares the two.
-- The four gear chests are the only source of Party Event equipment. They are not part of 2.0.7 (owner, 25 December 2026):
-- not enabled here, so they cannot be bought, and the app leaves them out of the shop.
insert into public.party_sigil_shop_catalogue_v1
(offer_id,name,price,grant_kind,reward_field,reward_id,gear_tier,permanent,enabled) values
 ('psigil_gear_chest_t2','Roadbreaker Arms Chest',80,'gear_chest',null,null,2,false,false),
 ('psigil_gear_chest_t3','Nightfall Spoils Chest',110,'gear_chest',null,null,3,false,false),
 ('psigil_gear_chest_t4','Reliquary Regalia Chest',150,'gear_chest',null,null,4,false,false),
 ('psigil_gear_chest_t5','Unbound Arms Chest',200,'gear_chest',null,null,5,false,false),
 ('psigil_caravan_border','Caravan Lantern Frame',600,'profile_collectible','unlockedProfileBorderIds','party:broken-caravan:lantern-frame',null,true,true),
 ('psigil_caravan_background','Broken Caravan Road',900,'profile_collectible','unlockedProfileBackgroundIds','party:broken-caravan:road',null,true,true),
 ('psigil_nightfall_border','Moonfang Frame',600,'profile_collectible','unlockedProfileBorderIds','party:nightfall-hunt:moonfang-frame',null,true,true),
 ('psigil_nightfall_background','Nightfall Hunting Grounds',900,'profile_collectible','unlockedProfileBackgroundIds','party:nightfall-hunt:hunting-grounds',null,true,true),
 ('psigil_pet_pack_mule','Lantern Pack Mule',800,'profile_collectible','unlockedCosmeticPetIds','PARTY_PET_CARAVAN_001',null,true,true),
 ('psigil_pet_moon_pup','Moonfang Pup',800,'profile_collectible','unlockedCosmeticPetIds','PARTY_PET_NIGHTFALL_001',null,true,true),
 ('psigil_name_lantern_gold','Lantern Gold',1500,'name_style',null,'party:name:lantern_gold',null,true,true),
 ('psigil_name_moonfang_silver','Moonfang Silver',1500,'name_style',null,'party:name:moonfang_silver',null,true,true),
 ('psigil_name_ward_teal','Wardlight Teal',1500,'name_style',null,'party:name:ward_teal',null,true,true),
 ('psigil_name_reliquary_violet','Reliquary Violet',1500,'name_style',null,'party:name:reliquary_violet',null,true,true),
 ('psigil_name_finale_gradient','Finale Radiance',4500,'name_style',null,'party:name:finale_radiance',null,true,true),
 ('psigil_companion_wardling','Runebound Wardling',2000,'companion',null,'PARTY_COMPANION_WARDLING',null,true,true)
on conflict(offer_id) do nothing;

-- What a gear chest of each tier can hold. Every row of a tier is equally likely.
create table if not exists public.party_sigil_gear_pool_v1(
  item_id text primary key check(item_id ~ '^EQ2_PARTY_[A-Z0-9_]{3,80}$'),
  tier smallint not null check(tier between 2 and 5)
);
insert into public.party_sigil_gear_pool_v1(item_id,tier)
select 'EQ2_PARTY_WEAPON_T'||t||'_'||c,t
from unnest(array[2,3,5]) t
cross join unnest(array['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER']) c
on conflict(item_id) do nothing;
insert into public.party_sigil_gear_pool_v1(item_id,tier)
select 'EQ2_PARTY_T'||t||'_'||s.set_key||'_'||slot,t
from unnest(array[3,4]) t
cross join (values
 ('WAYFARERS_PACT',array['BOOTS','GLOVES','CAPE']),('MOONFANG_PURSUIT',array['BOOTS','GLOVES','CAPE']),
 ('RUNEBOUND_VIGIL',array['BOOTS','GLOVES','CAPE']),('ECHOHEART_VESTMENT',array['BOOTS','GLOVES','CAPE']),
 ('SMUGGLERS_GUILE',array['RING','AMULET']),('PREDATORS_MARK',array['RING','AMULET']),
 ('WARDENS_SEAL',array['RING','AMULET']),('CURATORS_OATH',array['RING','AMULET'])
) s(set_key,slots)
cross join lateral unnest(s.slots) slot
on conflict(item_id) do nothing;

create table if not exists public.party_sigil_shop_receipts_v1(
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null check(length(request_id) between 8 and 128),
  offer_id text not null references public.party_sigil_shop_catalogue_v1(offer_id),
  sigils_spent integer not null check(sigils_spent>0),
  balance_after bigint not null check(balance_after>=0),
  permanent boolean not null,
  rewarded_id text not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(account_id,request_id)
);
create unique index if not exists party_sigil_shop_permanent_unique_v1
on public.party_sigil_shop_receipts_v1(account_id,offer_id) where permanent;

alter table public.party_sigil_shop_settings_v1 enable row level security;
alter table public.party_sigil_wallets_v1 enable row level security;
alter table public.party_sigil_ledger_v1 enable row level security;
alter table public.party_sigil_name_styles_v1 enable row level security;
alter table public.party_sigil_owned_name_styles_v1 enable row level security;
alter table public.party_sigil_shop_catalogue_v1 enable row level security;
alter table public.party_sigil_gear_pool_v1 enable row level security;
alter table public.party_sigil_shop_receipts_v1 enable row level security;
revoke all on public.party_sigil_shop_settings_v1,public.party_sigil_wallets_v1,public.party_sigil_ledger_v1,
  public.party_sigil_name_styles_v1,public.party_sigil_owned_name_styles_v1,public.party_sigil_shop_catalogue_v1,
  public.party_sigil_gear_pool_v1,public.party_sigil_shop_receipts_v1 from public,anon,authenticated;
grant select,insert,update on public.party_sigil_shop_settings_v1,public.party_sigil_wallets_v1,public.party_sigil_ledger_v1,
  public.party_sigil_name_styles_v1,public.party_sigil_owned_name_styles_v1,public.party_sigil_shop_catalogue_v1,
  public.party_sigil_gear_pool_v1,public.party_sigil_shop_receipts_v1 to service_role;

-- Credits Sigils exactly once per source key. Private: only the payout below calls it.
create or replace function private.party_sigil_credit_v1(p_account_id uuid,p_source_key text,p_amount bigint)
returns bigint language plpgsql security definer set search_path='' as $$
declare v_balance bigint;
begin
  if p_account_id is null or p_amount is null or p_amount<1 or p_amount>100000 then raise exception 'invalid_party_sigil_credit';end if;
  insert into public.party_sigil_wallets_v1(account_id) values(p_account_id) on conflict(account_id) do nothing;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id for update;
  if exists(select 1 from public.party_sigil_ledger_v1 where account_id=p_account_id and source_key=p_source_key) then return v_balance;end if;
  v_balance:=v_balance+p_amount;
  update public.party_sigil_wallets_v1 set balance=v_balance,lifetime_earned=lifetime_earned+p_amount,updated_at=clock_timestamp()
  where account_id=p_account_id;
  insert into public.party_sigil_ledger_v1(account_id,source_key,kind,amount,balance_after)
  values(p_account_id,p_source_key,'event_reward',p_amount,v_balance);
  return v_balance;
end $$;
revoke all on function private.party_sigil_credit_v1(uuid,text,bigint) from public,anon,authenticated;
grant execute on function private.party_sigil_credit_v1(uuid,text,bigint) to service_role;

-- A gear chest can be bought only by an account whose highest-level character can wear the tier.
-- Wear levels must match PARTY_SIGIL_CHEST_WEAR_LEVEL in party-sigil-shop-v1.ts.
create or replace function private.party_sigil_chest_wear_level_v1(p_tier smallint)
returns integer language sql immutable set search_path='' as $$
  select case p_tier when 2 then 12 when 3 then 26 when 4 then 40 when 5 then 56 end;
$$;
-- The highest level among the account's characters: the active one and every other in the save.
create or replace function private.party_sigil_highest_character_level_v1(p_state jsonb)
returns integer language sql immutable set search_path='' as $$
  select coalesce(max((c.level)::integer),0) from (
    select p_state#>>'{character,level}' as level
    union all
    select e#>>'{character,level}' from jsonb_array_elements(
      case when jsonb_typeof(p_state->'otherCharacters')='array' then p_state->'otherCharacters' else '[]'::jsonb end) e
  ) c where c.level ~ '^[0-9]{1,4}$';
$$;
revoke all on function private.party_sigil_chest_wear_level_v1(smallint) from public,anon,authenticated;
revoke all on function private.party_sigil_highest_character_level_v1(jsonb) from public,anon,authenticated;
grant execute on function private.party_sigil_chest_wear_level_v1(smallint) to service_role;
grant execute on function private.party_sigil_highest_character_level_v1(jsonb) to service_role;

create or replace function public.party_sigil_shop_snapshot_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare
  v_balance bigint:=0;
  v_lifetime bigint:=0;
  v_enabled boolean:=false;
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  select balance,lifetime_earned into v_balance,v_lifetime from public.party_sigil_wallets_v1 where account_id=p_account_id;
  select enabled into v_enabled from public.party_sigil_shop_settings_v1 where singleton;
  v_enabled:=coalesce(v_enabled,false) and private.party_event_open_for_v1(p_account_id);
  return jsonb_build_object(
    'sigils',coalesce(v_balance,0),'lifetimeSigils',coalesce(v_lifetime,0),'shopEnabled',coalesce(v_enabled,false),
    'highestCharacterLevel',coalesce((select private.party_sigil_highest_character_level_v1(g.state)
      from public.online_game_states g where g.account_id=p_account_id),0),
    'offers',(select coalesce(jsonb_agg(jsonb_build_object('offerId',c.offer_id,'price',c.price,'enabled',c.enabled) order by c.offer_id),'[]'::jsonb)
      from public.party_sigil_shop_catalogue_v1 c),
    'ownedOfferIds',(select coalesce(jsonb_agg(r.offer_id order by r.offer_id),'[]'::jsonb)
      from public.party_sigil_shop_receipts_v1 r where r.account_id=p_account_id and r.permanent),
    'ownedNameStyleIds',(select coalesce(jsonb_agg(o.style_id order by o.style_id),'[]'::jsonb)
      from public.party_sigil_owned_name_styles_v1 o where o.account_id=p_account_id));
end $$;
revoke all on function public.party_sigil_shop_snapshot_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.party_sigil_shop_snapshot_server_v1(uuid) to service_role;

-- p_roll is a uniform [0,1) number drawn by the Edge function; it only picks which piece of the
-- tier a gear chest holds. The pool, the price and the wallet are all read here.
create or replace function public.party_sigil_shop_purchase_server_v1(
  p_account_id uuid,p_offer_id text,p_request_id text,p_roll double precision
) returns jsonb language plpgsql security invoker set search_path=public as $$
declare
  v_rec public.party_sigil_shop_receipts_v1%rowtype;
  v_offer public.party_sigil_shop_catalogue_v1%rowtype;
  v_game public.online_game_states%rowtype;
  v_account jsonb;
  v_owned jsonb;
  v_progress jsonb;
  v_inventory jsonb;
  v_bank jsonb;
  v_balance bigint;
  v_enabled boolean:=false;
  v_reward text;
  v_count integer;
  v_stored text:='account';
  v_before jsonb;
begin
  if p_account_id is null or p_offer_id is null or p_request_id is null
    or p_offer_id !~ '^psigil_[a-z0-9_]{1,80}$' or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$'
    or p_roll is null or p_roll<0 or p_roll>=1
  then raise exception 'invalid_party_sigil_shop_request';end if;
  -- Same lock order as every other writer of the saved game: the save first, then the wallet.
  select * into v_game from public.online_game_states where account_id=p_account_id for update;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  -- A retry replays its receipt even if the shop was switched off in between.
  select * into v_rec from public.party_sigil_shop_receipts_v1 where account_id=p_account_id and request_id=p_request_id;
  if found then
    if v_rec.offer_id<>p_offer_id then raise exception 'idempotency_request_mismatch';end if;
    return jsonb_build_object('status','already_purchased','offerId',v_rec.offer_id,'rewardId',v_rec.rewarded_id,
      'sigils',v_rec.balance_after,'requestId',p_request_id);
  end if;
  select enabled into v_enabled from public.party_sigil_shop_settings_v1 where singleton;
  if not coalesce(v_enabled,false) or not private.party_event_open_for_v1(p_account_id) then raise exception 'party_sigil_shop_unreleased';end if;
  select * into v_offer from public.party_sigil_shop_catalogue_v1 where offer_id=p_offer_id;
  if not found or not v_offer.enabled then raise exception 'party_sigil_offer_unavailable';end if;
  if v_offer.permanent and exists(select 1 from public.party_sigil_shop_receipts_v1
    where account_id=p_account_id and offer_id=p_offer_id and permanent)
  then raise exception 'party_sigil_reward_already_owned';end if;

  insert into public.party_sigil_wallets_v1(account_id) values(p_account_id) on conflict(account_id) do nothing;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id for update;
  if v_balance<v_offer.price then raise exception 'insufficient_party_sigils';end if;
  v_before:=v_game.state;

  v_account:=coalesce(v_game.state->'account','{}'::jsonb);
  if jsonb_typeof(v_account)<>'object' then raise exception 'invalid_game_account';end if;

  if v_offer.grant_kind='gear_chest' then
    if private.party_sigil_highest_character_level_v1(v_game.state)<private.party_sigil_chest_wear_level_v1(v_offer.gear_tier)
    then raise exception 'party_sigil_chest_level_locked';end if;
    select count(*) into v_count from public.party_sigil_gear_pool_v1 where tier=v_offer.gear_tier;
    if v_count<1 then raise exception 'party_sigil_gear_pool_empty';end if;
    select item_id into v_reward from public.party_sigil_gear_pool_v1 where tier=v_offer.gear_tier
    order by item_id offset least(v_count-1,floor(p_roll*v_count)::integer) limit 1;
    v_inventory:=v_game.state#>'{inventory,stacks}';
    v_bank:=v_game.state#>'{bank,stacks}';
    if jsonb_typeof(v_inventory)<>'array' or jsonb_typeof(v_bank)<>'array'
      or coalesce(v_game.state#>>'{inventory,capacity}','') !~ '^[0-9]{1,4}$'
      or coalesce(v_game.state#>>'{bank,capacity}','') !~ '^[0-9]{1,4}$'
    then raise exception 'invalid_party_sigil_storage';end if;
    -- Like dungeon drops: one instanced piece, into the bag, or the Bank when the bag is full.
    if jsonb_array_length(v_inventory)<(v_game.state#>>'{inventory,capacity}')::integer then
      v_game.state:=jsonb_set(v_game.state,'{inventory,stacks}',v_inventory||jsonb_build_array(jsonb_build_object(
        'itemId',v_reward,'quantity',1,'instanceId',gen_random_uuid()::text)),false);
      v_stored:='inventory';
    elsif jsonb_array_length(v_bank)<(v_game.state#>>'{bank,capacity}')::integer then
      v_game.state:=jsonb_set(v_game.state,'{bank,stacks}',v_bank||jsonb_build_array(jsonb_build_object(
        'itemId',v_reward,'quantity',1,'instanceId',gen_random_uuid()::text)),false);
      v_stored:='bank';
    else
      raise exception 'party_sigil_storage_full';
    end if;
  elsif v_offer.grant_kind='profile_collectible' then
    v_reward:=v_offer.reward_id;
    v_owned:=coalesce(v_account->v_offer.reward_field,'[]'::jsonb);
    if jsonb_typeof(v_owned)<>'array' then raise exception 'invalid_reward_inventory';end if;
    if v_owned ? v_reward then raise exception 'party_sigil_reward_already_owned';end if;
    v_account:=jsonb_set(v_account,array[v_offer.reward_field],v_owned||to_jsonb(v_reward),true);
  elsif v_offer.grant_kind='name_style' then
    v_reward:=v_offer.reward_id;
    insert into public.party_sigil_owned_name_styles_v1(account_id,style_id) values(p_account_id,v_reward);
    v_owned:=coalesce(v_account->'unlockedNameStyleIds','[]'::jsonb);
    if jsonb_typeof(v_owned)<>'array' then raise exception 'invalid_reward_inventory';end if;
    if not v_owned ? v_reward then
      v_account:=jsonb_set(v_account,'{unlockedNameStyleIds}',v_owned||to_jsonb(v_reward),true);
    end if;
  else
    v_reward:=v_offer.reward_id;
    v_owned:=coalesce(v_account->'unlockedCombatCompanionIds','[]'::jsonb);
    v_progress:=coalesce(v_account->'combatCompanionProgress','{}'::jsonb);
    if jsonb_typeof(v_owned)<>'array' or jsonb_typeof(v_progress)<>'object' then raise exception 'invalid_companion_progress';end if;
    if v_owned ? v_reward or v_progress ? v_reward then raise exception 'party_sigil_reward_already_owned';end if;
    v_account:=jsonb_set(v_account,'{unlockedCombatCompanionIds}',v_owned||to_jsonb(v_reward),true);
    v_account:=jsonb_set(v_account,'{combatCompanionProgress}',jsonb_set(v_progress,array[v_reward],jsonb_build_object(
      'level',1,'xp',0,'ascensionTier',0,'bondLevel',1,'bondXp',0,'bondTraitUnlocked',false,
      'obtainedAtMs',floor(extract(epoch from clock_timestamp())*1000)),true),true);
  end if;

  v_game.state:=jsonb_set(v_game.state,'{account}',v_account,true);
  update public.online_game_states set state=v_game.state,revision=revision+1,updated_at=clock_timestamp() where account_id=p_account_id;
  -- For testers only; for everyone else these two do nothing.
  perform private.live_mode_test_record_save_v1('party_events','sigil-shop',p_account_id,'shop:'||p_request_id,v_before,v_game.state);
  perform private.live_mode_test_note_v1('party_events','sigil-shop',p_account_id,'shop:'||p_request_id,'party_sigils',-v_offer.price);
  v_balance:=v_balance-v_offer.price;
  update public.party_sigil_wallets_v1 set balance=v_balance,updated_at=clock_timestamp() where account_id=p_account_id;
  insert into public.party_sigil_ledger_v1(account_id,source_key,kind,amount,balance_after)
  values(p_account_id,'purchase:'||p_request_id,'purchase',-v_offer.price,v_balance);
  insert into public.party_sigil_shop_receipts_v1(account_id,request_id,offer_id,sigils_spent,balance_after,permanent,rewarded_id)
  values(p_account_id,p_request_id,p_offer_id,v_offer.price,v_balance,v_offer.permanent,v_reward);
  return jsonb_build_object('status','purchased','offerId',p_offer_id,'rewardId',v_reward,'storedIn',v_stored,
    'sigils',v_balance,'requestId',p_request_id);
end $$;
revoke all on function public.party_sigil_shop_purchase_server_v1(uuid,text,text,double precision) from public,anon,authenticated;
grant execute on function public.party_sigil_shop_purchase_server_v1(uuid,text,text,double precision) to service_role;

-- A player puts on a name style they bought with Sigils. Ownership is the only requirement.
create or replace function public.party_sigil_name_style_apply_v1(p_style_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid();
  v_style public.party_sigil_name_styles_v1%rowtype;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
  select s.* into v_style from public.party_sigil_name_styles_v1 s
  join public.party_sigil_owned_name_styles_v1 o on o.style_id=s.style_id and o.account_id=v_uid
  where s.style_id=p_style_id for share of o;
  if not found then raise exception 'NAME_STYLE_NOT_OWNED';end if;
  if private.live_mode_testing_v1('party_events',v_uid)->'refundable'='true'::jsonb then
    insert into private.party_sigil_name_style_before_v1(account_id,style)
    values(v_uid,(select to_jsonb(n) from public.player_name_styles_v1 n where n.account_id=v_uid)) on conflict(account_id) do nothing;
  end if;
  insert into public.player_name_styles_v1(account_id,mode,solid_color,gradient_colors,animation,updated_at)
  values(v_uid,v_style.mode,case when v_style.mode='solid' then v_style.colors[1] end,
    case when v_style.mode='gradient' then v_style.colors else '{}'::text[] end,
    case when v_style.mode='gradient' then v_style.animation else 'none' end,now())
  on conflict(account_id) do update set mode=excluded.mode,solid_color=excluded.solid_color,
    gradient_colors=excluded.gradient_colors,animation=excluded.animation,updated_at=now();
  return jsonb_build_object('styleId',v_style.style_id,'mode',v_style.mode,
    'solidColor',case when v_style.mode='solid' then v_style.colors[1] end,
    'gradientColors',case when v_style.mode='gradient' then v_style.colors else '{}'::text[] end,
    'animation',case when v_style.mode='gradient' then v_style.animation else 'none' end);
end $$;
revoke all on function public.party_sigil_name_style_apply_v1(text) from public,anon;
grant execute on function public.party_sigil_name_style_apply_v1(text) to authenticated;

-- Other players see a Sigil name style because it is owned, with or without a membership.
-- Identical to the live definition (20261129171006: an Ultra Luxe name still comes first) apart
-- from the two Sigil ownership cases at the top of the case.
-- rebased-on: 20261129171006
create or replace function public.guild_identities(p_account_ids uuid[])
returns table(account_id uuid,guild_tag text,guild_tag_color_id text,player_name_style jsonb)
language sql security definer set search_path=''
as $$
  select ids.account_id,g.tag,g.tag_color_id,
    coalesce(private.ultra_luxe_name_style_v1(ids.account_id),case
      when ns.mode='gradient' and exists(select 1 from public.party_sigil_owned_name_styles_v1 o
        join public.party_sigil_name_styles_v1 d on d.style_id=o.style_id
        where o.account_id=ids.account_id and d.mode='gradient' and d.colors=ns.gradient_colors)
        then jsonb_build_object('mode','gradient','gradientColors',ns.gradient_colors,'animation',ns.animation)
      when ns.mode='solid' and exists(select 1 from public.party_sigil_owned_name_styles_v1 o
        join public.party_sigil_name_styles_v1 d on d.style_id=o.style_id
        where o.account_id=ids.account_id and d.mode='solid' and d.colors[1]=ns.solid_color)
        then jsonb_build_object('mode','solid','solidColor',ns.solid_color,'animation','none')
      when ent.supporter and ns.mode='gradient' then jsonb_build_object('mode','gradient','gradientColors',ns.gradient_colors,'animation',ns.animation)
      when (ent.vip_plus or ent.supporter) and ns.mode='solid' then jsonb_build_object('mode','solid','solidColor',ns.solid_color,'animation','none')
      when ent.vip_plus and ns.vip_fallback_color is not null then jsonb_build_object('mode','solid','solidColor',ns.vip_fallback_color,'animation','none')
      else jsonb_build_object('mode','default','animation','none')
    end)
  from unnest(p_account_ids) ids(account_id)
  left join public.guild_members gm on gm.account_id=ids.account_id
  left join public.guilds g on g.id=gm.guild_id
  left join public.player_name_styles_v1 ns on ns.account_id=ids.account_id
  left join lateral private.commerce_entitlements_v1(ids.account_id) ent on true
  where auth.uid() is not null;
$$;
revoke all on function public.guild_identities(uuid[]) from public,anon;
grant execute on function public.guild_identities(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Day 8 reward payout
-- ---------------------------------------------------------------------------------------------
-- A Day 8 reward is Gold and XP (and Party Renown). This replaces the 20261108232000 bundle, which
-- also paid Gem Dust, Companion Essence and Bondstones; those fields stay in the shape, always
-- empty. The third choice is gold only. Must match partyEventRewardBundle in weekly-party-rewards-v2.ts.
create or replace function private.party_event_reward_bundle_v2(
  p_difficulty text,p_band smallint,p_personal_points smallint,p_choice text
) returns jsonb language plpgsql immutable security invoker set search_path='' as $bundle$
declare
  v_mult numeric;
  v_kind text;
  v_gold bigint;
  v_combat_xp bigint:=0;
  v_skill_xp bigint:=0;
  v_renown integer:=0;
begin
  v_mult:=case p_difficulty when 'standard' then 1::numeric when 'veteran' then 1.2::numeric
    when 'heroic' then 1.35::numeric else null end;
  if v_mult is null or p_band is null or p_band not between 1 and 6
    or p_personal_points is null or p_personal_points not between 5 and 60
  then raise exception 'PARTY_EVENT_INVALID_REWARD_SOURCE';end if;
  if p_personal_points<15 then
    if p_choice is not null then raise exception 'PARTY_EVENT_PARTICIPATION_HAS_NO_CACHE';end if;
    v_kind:='participation';
    v_gold:=round((300+p_band*120)*v_mult);
  else
    if p_choice is null or p_choice not in ('warrior','artisan','companion')
    then raise exception 'PARTY_EVENT_INVALID_REWARD_CHOICE';end if;
    v_kind:=p_choice;
    v_gold:=round((1250+p_band*450)*v_mult);
    v_renown:=case p_difficulty when 'standard' then 10 when 'veteran' then 12 else 14 end;
    if p_choice='warrior' then v_combat_xp:=round((1300+p_band*350)*v_mult);
    elsif p_choice='artisan' then v_skill_xp:=round((1800+p_band*450)*v_mult);
    else v_gold:=round((1880+p_band*680)*v_mult);
    end if;
  end if;
  return jsonb_build_object(
    'version','party-event-rewards-v2','kind',v_kind,
    'performanceBand',p_band,'personalPoints',p_personal_points,
    'gold',v_gold,'combatXp',v_combat_xp,'skillXp',v_skill_xp,
    'companionEssence',0,'bondstones',0,
    'partyRenown',v_renown,'materials','{}'::jsonb
  );
end $bundle$;
revoke all on function private.party_event_reward_bundle_v2(text,smallint,smallint,text) from public,anon,authenticated;
grant execute on function private.party_event_reward_bundle_v2(text,smallint,smallint,text) to service_role;

-- Must match partySigilsForReward in party-sigil-shop-v1.ts.
create or replace function private.party_event_reward_sigils_v1(p_difficulty text,p_band smallint,p_participation_only boolean)
returns integer language sql immutable set search_path='' as $$
  select round((case when p_participation_only then 10+4*p_band else 40+20*p_band end)
    *case p_difficulty when 'standard' then 1.0 when 'veteran' then 1.2 when 'heroic' then 1.35 end)::integer;
$$;
revoke all on function private.party_event_reward_sigils_v1(text,smallint,boolean) from public,anon,authenticated;
grant execute on function private.party_event_reward_sigils_v1(text,smallint,boolean) to service_role;

alter table private.party_weekly_event_reward_entitlements_v2
  add column if not exists sigils_granted integer check(sigils_granted is null or sigils_granted>0);

-- Step 1: freeze the member's choice and hand the Edge function the locked bundle together with
-- the save it must be applied to. Nothing is paid here.
create or replace function public.party_event_reward_quote_server_v1(p_account_id uuid,p_event_id uuid,p_choice text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_chosen jsonb;
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_game public.online_game_states%rowtype;
  v_wallet bigint;
  v_pays boolean:=true;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  if v_event.is_test then
    if not private.party_event_testing_for_v1(p_account_id) then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
    v_pays:=private.party_event_test_paid_left_v1(p_account_id)>0;
  end if;
  v_chosen:=private.party_event_reward_choose_v2(p_event_id,p_account_id,p_choice);
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2 where event_id=p_event_id and account_id=p_account_id;
  select * into v_game from public.online_game_states where account_id=p_account_id;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  select gold into v_wallet from public.character_wallets where character_id=v_game.character_id;
  return jsonb_build_object('status',v_reward.status,'bundle',v_reward.reward_payload,'difficulty',v_event.difficulty,'pays',v_pays,
    'sigils',coalesce(v_reward.sigils_granted,private.party_event_reward_sigils_v1(v_event.difficulty,v_reward.boss_reward_band,v_reward.participation_only)),
    'paysXp',private.party_event_pays_xp_v1(p_account_id),
    'state',v_game.state,'revision',v_game.revision,'characterId',v_game.character_id,'walletGold',v_wallet);
end $$;
revoke all on function public.party_event_reward_quote_server_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.party_event_reward_quote_server_v1(uuid,uuid,text) to service_role;

-- Step 2: write the save the Edge function produced from that exact revision, pay the gold and the
-- Sigils and close the entitlement, all or nothing. The gold delta is checked against the frozen
-- bundle here; XP and items are applied by the same reviewed game code that applies every reward.
create or replace function public.party_event_reward_commit_server_v1(
  p_account_id uuid,p_event_id uuid,p_expected_revision bigint,p_state jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_game public.online_game_states%rowtype;
  v_wallet bigint;
  v_saved_gold bigint;
  v_next_gold bigint;
  v_bundle_gold bigint;
  v_sigils integer;
  v_balance bigint;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if p_account_id is null or p_event_id is null or p_expected_revision is null
    or p_state is null or jsonb_typeof(p_state)<>'object' or octet_length(p_state::text)>8388608
  then raise exception 'PARTY_EVENT_INVALID_CLAIM';end if;
  select * into v_game from public.online_game_states where account_id=p_account_id for update;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2
  where event_id=p_event_id and account_id=p_account_id for update;
  if not found then raise exception 'PARTY_EVENT_REWARD_NOT_ELIGIBLE';end if;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id;
  if v_reward.status='granted' then
    return jsonb_build_object('status','already_claimed','bundle',v_reward.reward_payload,
      'sigilsGranted',v_reward.sigils_granted,'sigils',coalesce(v_balance,0));
  end if;
  if v_reward.reward_payload is null then raise exception 'PARTY_EVENT_REWARD_NOT_CHOSEN';end if;
  if v_game.revision<>p_expected_revision then raise exception 'stale_state';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  if v_event.status<>'completed' then raise exception 'PARTY_EVENT_REWARDS_NOT_FINALIZED';end if;
  if v_event.is_test then
    -- The saved game is locked above, so two claims of one account count the paid runs in turn.
    if not private.party_event_testing_for_v1(p_account_id) then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
    if private.party_event_test_paid_left_v1(p_account_id)<1 then raise exception 'PARTY_EVENT_TEST_RUN_UNPAID';end if;
    insert into private.party_event_test_payouts_v1(account_id,event_id,week_start,paid)
    values(p_account_id,p_event_id,private.party_event_test_week_v1(),true);
  end if;

  if v_game.state#>>'{character,id}' is distinct from v_game.character_id::text
    or p_state#>>'{character,id}' is distinct from v_game.character_id::text
    or jsonb_typeof(v_game.state#>'{character,gold}') is distinct from 'number'
    or jsonb_typeof(p_state#>'{character,gold}') is distinct from 'number'
  then raise exception 'PARTY_EVENT_REWARD_STATE_INVALID';end if;
  v_saved_gold:=(v_game.state#>>'{character,gold}')::bigint;
  v_next_gold:=(p_state#>>'{character,gold}')::bigint;
  v_bundle_gold:=(v_reward.reward_payload->>'gold')::bigint;
  if v_bundle_gold<0 or v_next_gold<>v_saved_gold+v_bundle_gold then raise exception 'PARTY_EVENT_REWARD_GOLD_MISMATCH';end if;
  select gold into v_wallet from public.character_wallets where character_id=v_game.character_id for update;
  if not found then raise exception 'PARTY_EVENT_REWARD_WALLET_MISMATCH';end if;
  -- The wallet is what the player really has: the game reads it at every load. A Party reward or a gift taken a moment
  -- ago stands there first, and in the save after the next action.
  if v_wallet is distinct from v_saved_gold then
    v_game.state:=jsonb_set(v_game.state,'{character,gold}',to_jsonb(v_wallet));
    v_next_gold:=v_wallet+v_bundle_gold;p_state:=jsonb_set(p_state,'{character,gold}',to_jsonb(v_next_gold));
  end if;

  update public.online_game_states set state=p_state,revision=revision+1,updated_at=clock_timestamp() where account_id=p_account_id;
  if v_bundle_gold>0 then
    update public.character_wallets set gold=v_next_gold,updated_at=clock_timestamp() where character_id=v_game.character_id;
    update public.characters set gold=v_next_gold,updated_at=clock_timestamp()
    where id=v_game.character_id and account_id=p_account_id;
    if not found then raise exception 'PARTY_EVENT_REWARD_CHARACTER_GOLD_MISMATCH';end if;
  end if;
  -- For testers only. It refuses a reward with XP, which could not be taken back.
  perform private.live_mode_test_record_save_v1('party_events',p_event_id::text,p_account_id,'reward:'||p_event_id::text,v_game.state,p_state);
  v_sigils:=private.party_event_reward_sigils_v1(v_event.difficulty,v_reward.boss_reward_band,v_reward.participation_only);
  v_balance:=private.party_sigil_credit_v1(p_account_id,'event:'||p_event_id::text,v_sigils);
  perform private.live_mode_test_note_v1('party_events',p_event_id::text,p_account_id,'reward:'||p_event_id::text,'party_sigils',v_sigils);
  update private.party_weekly_event_reward_entitlements_v2
  set status='granted',granted_at=now(),sigils_granted=v_sigils where id=v_reward.id;
  return jsonb_build_object('status','claimed','bundle',v_reward.reward_payload,'sigilsGranted',v_sigils,
    'sigils',v_balance,'revision',v_game.revision+1);
end $$;
revoke all on function public.party_event_reward_commit_server_v1(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_reward_commit_server_v1(uuid,uuid,bigint,jsonb) to service_role;

-- Closes the reward of a test run that pays nothing, because the account's paid test runs of the
-- week are used up. Nothing is paid and the saved game is not touched.
create or replace function public.party_event_reward_close_unpaid_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_balance bigint;
begin
  if not private.party_event_testing_for_v1(p_account_id) then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
  perform 1 from public.online_game_states where account_id=p_account_id for update;
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2
  where event_id=p_event_id and account_id=p_account_id for update;
  if not found or not exists(select 1 from private.party_weekly_event_instances_v2 where id=p_event_id and is_test and status='completed')
  then raise exception 'PARTY_EVENT_REWARD_NOT_ELIGIBLE';end if;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id;
  if v_reward.status='granted' then return jsonb_build_object('status','already_claimed','bundle',v_reward.reward_payload,
    'sigilsGranted',v_reward.sigils_granted,'sigils',coalesce(v_balance,0));end if;
  if v_reward.reward_payload is null then raise exception 'PARTY_EVENT_REWARD_NOT_CHOSEN';end if;
  if private.party_event_test_paid_left_v1(p_account_id)>0 then raise exception 'PARTY_EVENT_TEST_RUN_PAYS';end if;
  insert into private.party_event_test_payouts_v1(account_id,event_id,week_start,paid)
  values(p_account_id,p_event_id,private.party_event_test_week_v1(),false);
  update private.party_weekly_event_reward_entitlements_v2 set status='granted',granted_at=now() where id=v_reward.id;
  return jsonb_build_object('status','closed_unpaid','bundle',v_reward.reward_payload,'sigilsGranted',0,'sigils',coalesce(v_balance,0));
end $$;
revoke all on function public.party_event_reward_close_unpaid_server_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.party_event_reward_close_unpaid_server_v1(uuid,uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. Rankings and honours
-- ---------------------------------------------------------------------------------------------
-- Test runs have their own board, which only testers see while testing is on. They never appear
-- in the real rankings and never earn a title.
create or replace function private.party_event_boss_rankings_v3(
  p_event_starts_at timestamptz,p_difficulty text,p_metric text,p_party_size smallint,p_limit integer,p_test boolean
) returns table(
  rank bigint,event_id uuid,party_id uuid,party_name text,family text,party_size smallint,tiers_cleared smallint,
  boss_damage numeric,team_support numeric,team_absorbed numeric,team_interrupts integer,score numeric
) language plpgsql stable security definer set search_path='' as $rankings$
begin
  if not exists(select 1 from private.party_event_leaderboard_gate_v2 where id=1 and enabled) then raise exception 'PARTY_EVENT_LEADERBOARDS_DISABLED';end if;
  if p_event_starts_at is null or p_difficulty is null or p_difficulty not in ('standard','veteran','heroic')
    or p_metric is null or p_metric not in ('damage','depth','support','shielding','mechanics')
    or (p_party_size is not null and p_party_size not between 2 and 4) or p_limit is null or p_limit not between 1 and 100 or p_test is null
  then raise exception 'PARTY_LEADERBOARD_INVALID_QUERY';end if;
  return query with scored as (
    select e.*,case p_metric when 'damage' then e.boss_damage when 'depth' then e.tiers_cleared::numeric
      when 'support' then e.team_healing+e.team_shielding when 'shielding' then e.team_shielding+e.team_absorbed
      else e.team_interrupts::numeric end as metric_score
    from private.party_event_boss_leaderboard_entries_v2 e
    where e.event_starts_at=p_event_starts_at and e.difficulty=p_difficulty and e.is_test=p_test
      and (p_party_size is null or e.party_size=p_party_size)
  ),ranked as (select s.*,rank() over(order by s.metric_score desc) as score_rank from scored s)
  select r.score_rank,r.event_id,r.party_id,r.party_name,r.family,r.party_size,r.tiers_cleared,r.boss_damage,
    r.team_healing+r.team_shielding,r.team_absorbed,r.team_interrupts,r.metric_score
  from ranked r order by r.metric_score desc,r.tiers_cleared desc,r.boss_damage desc,r.recorded_at asc,r.event_id asc limit p_limit;
end $rankings$;
create or replace function private.party_event_boss_rankings_v2(
  p_event_starts_at timestamptz,p_difficulty text,p_metric text,p_party_size smallint default null,p_limit integer default 50
) returns table(
  rank bigint,event_id uuid,party_id uuid,party_name text,family text,party_size smallint,tiers_cleared smallint,
  boss_damage numeric,team_support numeric,team_absorbed numeric,team_interrupts integer,score numeric
) language sql stable security definer set search_path='' as $$
  select * from private.party_event_boss_rankings_v3(p_event_starts_at,p_difficulty,p_metric,p_party_size,p_limit,false);
$$;
revoke all on function private.party_event_boss_rankings_v3(timestamptz,text,text,smallint,integer,boolean) from public,anon,authenticated;
grant execute on function private.party_event_boss_rankings_v3(timestamptz,text,text,smallint,integer,boolean) to service_role;

create or replace function public.party_event_rankings_server_v1(
  p_account_id uuid,p_event_starts_at timestamptz,p_difficulty text,p_metric text,p_party_size smallint,p_limit integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_start timestamptz:=p_event_starts_at;
  v_party uuid;
  v_test boolean:=private.party_event_testing_for_v1(p_account_id);
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_EVENT_LEADERBOARDS_DISABLED';end if;
  -- No week given: the latest week that has any recorded finale.
  if v_start is null then
    select max(event_starts_at) into v_start from private.party_event_boss_leaderboard_entries_v2 where is_test=v_test;
  end if;
  if v_start is null then
    return jsonb_build_object('test',v_test,'eventStartsAt',null,'rows','[]'::jsonb,'ownPartyId',null,'weeks','[]'::jsonb);
  end if;
  select i.party_id into v_party from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=p_account_id and i.is_test=v_test and (v_test or m.week_start=v_start) order by m.joined_at desc limit 1;
  return jsonb_build_object('test',v_test,'eventStartsAt',v_start,'ownPartyId',v_party,
    'weeks',(select coalesce(jsonb_agg(w.s order by w.s desc),'[]'::jsonb) from (
      select distinct event_starts_at s from private.party_event_boss_leaderboard_entries_v2 where is_test=v_test order by 1 desc limit 12) w),
    'rows',(select coalesce(jsonb_agg(jsonb_build_object('rank',r.rank,'partyId',r.party_id,'partyName',r.party_name,
        'family',r.family,'partySize',r.party_size,'tiersCleared',r.tiers_cleared,'bossDamage',r.boss_damage,
        'teamSupport',r.team_support,'teamAbsorbed',r.team_absorbed,'teamInterrupts',r.team_interrupts,'score',r.score)
        order by r.rank,r.tiers_cleared desc,r.boss_damage desc),'[]'::jsonb)
      from private.party_event_boss_rankings_v3(v_start,p_difficulty,p_metric,p_party_size,p_limit,v_test) r));
end $$;
revoke all on function public.party_event_rankings_server_v1(uuid,timestamptz,text,text,smallint,integer) from public,anon,authenticated;
grant execute on function public.party_event_rankings_server_v1(uuid,timestamptz,text,text,smallint,integer) to service_role;

-- As in 20261108230000, plus: a test run goes on the testers' own board, under the calendar week.
CREATE OR REPLACE FUNCTION private.party_event_boss_project_leaderboard_v2()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $project$
DECLARE
  v_event private.party_weekly_event_instances_v2%ROWTYPE;
  v_leader_name text;
  v_party_label text;
  v_healing numeric(18,2);
  v_shielding numeric(18,2);
  v_absorbed numeric(18,2);
  v_interrupts numeric(18,0);
  v_invalid_count integer;
BEGIN
  SELECT * INTO v_event FROM private.party_weekly_event_instances_v2
  WHERE id=NEW.event_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'PARTY_LEADERBOARD_EVENT_MISSING'; END IF;

  SELECT c.name INTO v_leader_name
  FROM public.parties p
  LEFT JOIN public.characters c ON c.id=p.leader_character_id
  WHERE p.id=v_event.party_id;
  v_party_label:=CASE
    WHEN nullif(btrim(v_leader_name),'') IS NOT NULL
      THEN left(btrim(v_leader_name),46)||'''s Party'
    ELSE 'Unnamed Party'
  END;

  IF jsonb_typeof(NEW.result_json->'contributions')<>'array'
    OR jsonb_array_length(NEW.result_json->'contributions')<>NEW.frozen_roster_count
  THEN RAISE EXCEPTION 'PARTY_LEADERBOARD_INVALID_CONTRIBUTIONS'; END IF;

  SELECT
    count(*) FILTER(WHERE
      jsonb_typeof(x.value)<>'object'
      OR jsonb_typeof(x.value->'damage')<>'number'
      OR jsonb_typeof(x.value->'healing')<>'number'
      OR jsonb_typeof(x.value->'shielding')<>'number'
      OR jsonb_typeof(x.value->'absorbedDamage')<>'number'
      OR jsonb_typeof(x.value->'interrupts')<>'number'
    )
  INTO v_invalid_count
  FROM jsonb_array_elements(NEW.result_json->'contributions') x;
  IF v_invalid_count>0 THEN
    RAISE EXCEPTION 'PARTY_LEADERBOARD_INVALID_CONTRIBUTIONS';
  END IF;

  SELECT
    coalesce(sum((x.value->>'healing')::numeric),0),
    coalesce(sum((x.value->>'shielding')::numeric),0),
    coalesce(sum((x.value->>'absorbedDamage')::numeric),0),
    coalesce(sum((x.value->>'interrupts')::numeric),0)
  INTO v_healing,v_shielding,v_absorbed,v_interrupts
  FROM jsonb_array_elements(NEW.result_json->'contributions') x;

  IF v_healing<0 OR v_shielding<0 OR v_absorbed<0 OR v_interrupts<0
    OR v_interrupts<>trunc(v_interrupts)
  THEN RAISE EXCEPTION 'PARTY_LEADERBOARD_INVALID_METRICS'; END IF;

  INSERT INTO private.party_event_boss_leaderboard_entries_v2(
    event_id,party_id,party_name,event_starts_at,difficulty,family,
    party_size,tiers_cleared,highest_tier,boss_damage,
    team_healing,team_shielding,team_absorbed,team_interrupts,recorded_at,is_test
  ) VALUES(
    NEW.event_id,v_event.party_id,v_party_label,
    CASE WHEN v_event.is_test THEN date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' ELSE v_event.starts_at END,
    v_event.difficulty,v_event.family,NEW.frozen_roster_count,
    NEW.tiers_cleared,NEW.highest_tier,NEW.boss_damage,
    v_healing,v_shielding,v_absorbed,v_interrupts,NEW.resolved_at,v_event.is_test
  );
  RETURN NEW;
END $project$;

-- Honours are decided once per event week and difficulty, two days after the week closes, by depth:
-- most finale tiers cleared, then most boss damage. A party must clear at least one tier.
--   rank 1      party_finale_champion  (+ party_heroic_conqueror on Heroic) and the Event Champion badge
--   ranks 2-3   party_finale_vanguard
--   ranks 4-10  party_finale_contender
create table if not exists private.party_event_honours_v1(
  event_starts_at timestamptz not null,
  difficulty text not null check(difficulty in ('standard','veteran','heroic')),
  account_id uuid not null references auth.users(id) on delete cascade,
  party_rank integer not null check(party_rank between 1 and 10),
  title_ids text[] not null,
  badge_awarded boolean not null default false,
  awarded_at timestamptz not null default now(),
  primary key(event_starts_at,difficulty,account_id)
);
create table if not exists private.party_event_honour_runs_v1(
  event_starts_at timestamptz primary key,
  awarded_at timestamptz not null default now(),
  accounts integer not null
);
alter table private.party_event_honours_v1 enable row level security;
alter table private.party_event_honour_runs_v1 enable row level security;
revoke all on private.party_event_honours_v1,private.party_event_honour_runs_v1 from public,anon,authenticated;
grant all on private.party_event_honours_v1,private.party_event_honour_runs_v1 to service_role;

create or replace function private.party_event_award_honours_v1(p_event_starts_at timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare
  v_row record;
  v_titles text[];
  v_owned jsonb;
  v_title text;
  v_count integer:=0;
begin
  if p_event_starts_at is null or now()<p_event_starts_at+interval '9 days' then raise exception 'PARTY_EVENT_HONOURS_NOT_READY';end if;
  insert into private.party_event_honour_runs_v1(event_starts_at,accounts) values(p_event_starts_at,0) on conflict do nothing;
  if not found then return 0;end if;
  for v_row in
    with ranked as (
      select e.event_id,e.difficulty,
        rank() over(partition by e.difficulty order by e.tiers_cleared desc,e.boss_damage desc,e.recorded_at asc,e.event_id asc) as party_rank
      from private.party_event_boss_leaderboard_entries_v2 e
      where e.event_starts_at=p_event_starts_at and e.tiers_cleared>=1 and not e.is_test
    )
    select r.difficulty,r.party_rank::integer as party_rank,m.account_id
    from ranked r
    join private.party_weekly_event_members_v2 m on m.event_id=r.event_id
    where r.party_rank<=10 and m.activity_points+m.special_points>=5
    order by m.account_id
  loop
    v_titles:=case when v_row.party_rank=1 then array['party_finale_champion','party_finale_vanguard','party_finale_contender']
      when v_row.party_rank<=3 then array['party_finale_vanguard','party_finale_contender']
      else array['party_finale_contender'] end;
    if v_row.party_rank=1 and v_row.difficulty='heroic' then v_titles:=array_append(v_titles,'party_heroic_conqueror');end if;
    insert into private.party_event_honours_v1(event_starts_at,difficulty,account_id,party_rank,title_ids,badge_awarded)
    values(p_event_starts_at,v_row.difficulty,v_row.account_id,v_row.party_rank,v_titles,v_row.party_rank=1);
    select coalesce(state#>'{account,unlockedTitleIds}','[]'::jsonb) into v_owned
    from public.online_game_states where account_id=v_row.account_id and state is not null for update;
    if found and jsonb_typeof(v_owned)='array' then
      foreach v_title in array v_titles loop
        if not v_owned ? v_title then v_owned:=v_owned||to_jsonb(v_title);end if;
      end loop;
      update public.online_game_states
      set state=jsonb_set(state,'{account,unlockedTitleIds}',v_owned,true),revision=revision+1,updated_at=clock_timestamp()
      where account_id=v_row.account_id and jsonb_typeof(state->'account')='object';
    end if;
    if v_row.party_rank=1 then
      insert into private.player_collectible_badges_v1(account_id,badge_id) values(v_row.account_id,'event_champion')
      on conflict do nothing;
    end if;
    v_count:=v_count+1;
  end loop;
  update private.party_event_honour_runs_v1 set accounts=v_count where event_starts_at=p_event_starts_at;
  return v_count;
end $$;
revoke all on function private.party_event_award_honours_v1(timestamptz) from public,anon,authenticated;
grant execute on function private.party_event_award_honours_v1(timestamptz) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Service entry points for the co-op Edge function
-- ---------------------------------------------------------------------------------------------
-- Everything one player needs to draw the Party Event screen. Read only.
create or replace function public.party_event_status_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_enabled boolean:=false;
  v_boards boolean:=false;
  v_cadence record;
  v_party public.parties%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_current private.party_weekly_event_instances_v2%rowtype;
  v_result private.party_event_boss_results_v2%rowtype;
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_out jsonb;
  v_balance bigint;
  v_testing boolean:=false;
  v_paid boolean;
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  -- Open for this account: the gate is on and the shared list lets the account in (testers, or everyone).
  v_enabled:=private.party_event_open_for_v1(p_account_id);
  select enabled into v_boards from private.party_event_leaderboard_gate_v2 where id=1;
  v_boards:=coalesce(v_boards,false) and v_enabled;
  v_testing:=v_enabled and private.party_event_testing_for_v1(p_account_id);
  select * into v_cadence from private.party_event_cadence_v2(now());
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  v_out:=jsonb_build_object('released',coalesce(v_enabled,false),'rankingsReleased',coalesce(v_boards,false),
    'serverNow',now(),'sigils',coalesce(v_balance,0),
    'cadence',jsonb_build_object('active',v_cadence.active,'eventStart',v_cadence.event_start,'eventEnd',v_cadence.event_end,
      'nextEventStart',v_cadence.next_event_start,'family',v_cadence.family),
    'party',case when v_party.id is null then null else jsonb_build_object('partyId',v_party.id,
      'isLeader',v_party.leader_account_id=p_account_id,
      -- The members who can take part. Until the event is open to everyone, the others are not counted.
      'memberCount',case when v_enabled then (select count(*) from private.party_event_eligible_members_v1(v_party.id))
        else (select count(*) from public.party_members where party_id=v_party.id and left_at is null) end,
      'partySize',(select count(*) from public.party_members where party_id=v_party.id and left_at is null)) end,
    -- Only a listed tester sees this, and only while testing is on.
    'test',case when v_testing then (select jsonb_build_object('until',s.expires_at,'goalSpeed',s.goal_speed,
      'paidRunsPerWeek',s.paid_runs_per_week,'paidRunsLeft',private.party_event_test_paid_left_v1(p_account_id),
      -- True: what the test gives and takes is undone afterwards, and it pays no XP.
      'refundable',not private.party_event_pays_xp_v1(p_account_id))
      from private.party_event_testing_v1 s where s.id=1) end);
  if not coalesce(v_enabled,false) then return v_out||jsonb_build_object('event',null);end if;

  -- The event this account is bound to: this week's if there is one, else its latest (for the
  -- finale result and an unclaimed reward during the rest weeks). Test events exist only for a
  -- tester, and only while testing is on.
  select i.* into v_event from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=p_account_id and i.status<>'cancelled' and (v_testing or not i.is_test)
  order by m.joined_at desc,i.starts_at desc limit 1;
  if v_testing and v_event.id is null and v_party.id is not null then
    select * into v_event from private.party_weekly_event_instances_v2
    where party_id=v_party.id and is_test and status='active' order by created_at desc limit 1;
  end if;
  if v_cadence.active and v_party.id is not null
    and (v_event.id is null or (not v_event.is_test and v_event.starts_at<>v_cadence.event_start)) then
    -- Not enrolled this week: show the party's event, when it has one, so a member can join it.
    -- Otherwise the last event stays on screen until its reward is collected.
    select * into v_current from private.party_weekly_event_instances_v2
    where party_id=v_party.id and starts_at=v_cadence.event_start and status<>'cancelled';
    if v_current.id is not null then v_event:=v_current;end if;
  end if;
  if v_event.id is null then return v_out||jsonb_build_object('event',null);end if;
  select * into v_result from private.party_event_boss_results_v2 where event_id=v_event.id;
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2 where event_id=v_event.id and account_id=p_account_id;
  select paid into v_paid from private.party_event_test_payouts_v1 where event_id=v_event.id and account_id=p_account_id;
  return v_out||jsonb_build_object('event',jsonb_build_object(
    'isTest',v_event.is_test,'attempt',v_event.attempt,
    'eventId',v_event.id,'partyId',v_event.party_id,'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,
    'family',v_event.family,'variation',v_event.variation,'difficulty',v_event.difficulty,'memberCount',v_event.member_count,
    'stage',v_event.stage,'eventPoints',v_event.event_points,'targetPoints',v_event.target_points,'status',v_event.status,
    'enrolled',exists(select 1 from private.party_weekly_event_members_v2 where event_id=v_event.id and account_id=p_account_id),
    'members',(select coalesce(jsonb_agg(jsonb_build_object('accountId',m.account_id,'name',coalesce(c.name,'Adventurer'),
        'activityPoints',m.activity_points,'specialPoints',m.special_points,
        'loadoutSaved',exists(select 1 from private.party_event_boss_loadouts_v2 l where l.event_id=m.event_id and l.account_id=m.account_id))
        order by m.joined_at,m.account_id),'[]'::jsonb)
      from private.party_weekly_event_members_v2 m
      left join public.online_game_states s on s.account_id=m.account_id
      left join public.characters c on c.id=s.character_id
      where m.event_id=v_event.id),
    'supplyOrders',(select coalesce(jsonb_agg(jsonb_build_object('orderId',o.id,'stage',o.stage,'kind',o.kind,'preparation',o.preparation,
        'itemId',o.item_id,'category',o.category,'tier',o.tier,'targetQuantity',o.target_quantity,'donatedQuantity',o.donated_quantity)
        order by o.stage,o.kind desc,o.item_id),'[]'::jsonb)
      from private.party_weekly_event_supply_orders_v2 o where o.event_id=v_event.id),
    'contracts',(select coalesce(jsonb_agg(jsonb_build_object('stage',c.stage,'slot',c.slot,'kind',c.kind,
        'targetSeconds',c.target_seconds,'progressSeconds',floor(c.progress_seconds),'completed',c.completed_at is not null,
        'ownSeconds',coalesce(floor(s.seconds),0),'ownPoints',coalesce(s.awarded_points,0)) order by c.stage,c.slot),'[]'::jsonb)
      from private.party_event_contracts_v1 c
      left join private.party_event_contract_shares_v1 s on s.event_id=c.event_id and s.stage=c.stage and s.slot=c.slot and s.account_id=p_account_id
      where c.event_id=v_event.id),
    -- The party path. A node is only named once its fork is decided; an open fork shows signs.
    'path',jsonb_build_object('day',least(7,greatest(1,floor(extract(epoch from now()-v_event.starts_at)/86400)::integer+1)),
      'forks',(select coalesce(jsonb_agg(jsonb_build_object('day',f.day,'status',f.status,'closesAt',f.closes_at,
          'chosenSlot',f.chosen_slot,'node',f.node,'outcome',f.outcome,
          'ownSlot',(select b.slot from private.party_event_path_ballots_v1 b where b.event_id=f.event_id and b.day=f.day and b.account_id=p_account_id),
          'options',(select coalesce(jsonb_agg(jsonb_build_object('slot',o.slot,'sign',o.sign,
              'votes',(select count(*) from private.party_event_path_ballots_v1 b where b.event_id=o.event_id and b.day=o.day and b.slot=o.slot)) order by o.slot),'[]'::jsonb)
            from private.party_event_path_options_v1 o where o.event_id=f.event_id and o.day=f.day)) order by f.day),'[]'::jsonb)
        from private.party_event_path_forks_v1 f where f.event_id=v_event.id)),
    'finale',case when v_result.event_id is null then null else jsonb_build_object('resolvedAt',v_result.resolved_at,
      'tiersCleared',v_result.tiers_cleared,'highestTier',v_result.highest_tier,'rewardBand',v_result.reward_band,
      'bossDamage',v_result.boss_damage,'contributions',v_result.result_json->'contributions',
      -- Every tier fought (time, health left, how it ended) and the beats of the fights worth watching.
      'tiers',v_result.result_json->'tiers','replay',v_result.result_json->'replay'->'tiers') end,
    'finaleDue',v_event.status='active' and v_result.event_id is null and now()>=v_event.ends_at+interval '1 hour',
    'reward',case when v_reward.id is null then null else jsonb_build_object('status',v_reward.status,
      'participationOnly',v_reward.participation_only,'choice',v_reward.choice,'bundle',v_reward.reward_payload,
      -- False only for a test run beyond the week's paid ones: it pays nothing.
      'pays',not v_event.is_test or coalesce(v_paid,private.party_event_test_paid_left_v1(p_account_id)>0),
      'rewardBand',v_reward.boss_reward_band,'personalPoints',v_reward.member_event_points,'sigilsGranted',v_reward.sigils_granted,
      'sigils',private.party_event_reward_sigils_v1(v_event.difficulty,v_reward.boss_reward_band,v_reward.participation_only)) end));
end $$;
revoke all on function public.party_event_status_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.party_event_status_server_v1(uuid) to service_role;

-- What the planner needs to size this week's supply orders: the caller's party and each member's
-- gathering levels, read from the saved games. Only the party leader may start the event.
create or replace function public.party_event_planning_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_party public.parties%rowtype;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  return jsonb_build_object('partyId',v_party.id,'test',private.party_event_testing_for_v1(p_account_id),'participants',(
    select coalesce(jsonb_agg(jsonb_build_object('accountId',pm.account_id,'levels',jsonb_build_object(
      'woodcutting',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='woodcutting' limit 1),1),
      'mining',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='mining' limit 1),1),
      'herbalism',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='herbalism' limit 1),1)
    )) order by pm.account_id),'[]'::jsonb)
    from private.party_event_eligible_members_v1(v_party.id) pm left join public.online_game_states s on s.account_id=pm.account_id));
end $$;
revoke all on function public.party_event_planning_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.party_event_planning_server_v1(uuid) to service_role;

-- Supply orders are now sized by quantity, not by gathering time: the story's five resources at
-- 125-250 units per member each (500-1,000 for a full party), plus three optional preparations at
-- half that. This replaces the 20261108203000 definition, whose only difference is the budget
-- check. Must match buildPartyEventSupplyPlan in weekly-party-events-v2.ts.
-- With p_test_family it makes a test event instead: any story, from this moment on, with the supply
-- orders cut by the testing speed. A test event the party still had is given up.
CREATE OR REPLACE FUNCTION private.party_event_create_v3(
  p_party_id uuid, p_difficulty text, p_seed bigint, p_orders jsonb, p_test_family text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $create$
DECLARE
  v_cadence record;
  v_party public.parties%ROWTYPE;
  v_existing private.party_weekly_event_instances_v2%ROWTYPE;
  v_members integer;
  v_target integer;
  v_unit_low integer;
  v_unit_high integer;
  v_required_quantity bigint:=0;
  v_required_count integer:=0;
  v_optional_count integer:=0;
  v_variants text[];
  v_variant text;
  v_row jsonb;
  v_item private.party_event_supply_item_policy_v2%ROWTYPE;
  v_item_id text;
  v_category text;
  v_tier text;
  v_kind text;
  v_preparation text;
  v_stage integer;
  v_quantity integer;
  v_estimated numeric;
  v_expected numeric;
  v_required_seconds numeric:=0;
  v_optional_seconds numeric:=0;
  v_stage_counts integer[]:=ARRAY[0,0,0];
  v_test boolean:=p_test_family IS NOT NULL;
  v_speed integer:=1;
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM private.party_weekly_event_gate_v2 WHERE id=1 AND enabled
  ) THEN RAISE EXCEPTION 'PARTY_WEEKLY_EVENTS_DISABLED'; END IF;
  IF p_party_id IS NULL OR p_difficulty NOT IN ('standard','veteran','heroic')
    OR p_difficulty IS NULL OR p_seed IS NULL OR p_seed<0
    OR p_orders IS NULL OR jsonb_typeof(p_orders)<>'array'
    OR jsonb_array_length(p_orders) NOT BETWEEN 6 AND 8
  THEN RAISE EXCEPTION 'PARTY_EVENT_INVALID_CREATION_INPUT'; END IF;
  IF v_test THEN
    IF NOT private.party_event_testing_on_v1() THEN RAISE EXCEPTION 'PARTY_EVENT_TEST_CLOSED'; END IF;
    IF p_test_family NOT IN ('broken_caravan','nightfall_hunt','broken_wards','lost_reliquary') THEN
      RAISE EXCEPTION 'PARTY_EVENT_INVALID_CREATION_INPUT'; END IF;
    SELECT true AS active,now() AS event_start,now()+interval '7 days' AS event_end,p_test_family AS family INTO v_cadence;
    SELECT goal_speed INTO v_speed FROM private.party_event_testing_v1 WHERE id=1;
    -- The party's earlier test events are given up below.
    PERFORM private.party_event_one_at_a_time_v1();
  ELSE
    SELECT * INTO v_cadence FROM private.party_event_cadence_v2(now());
    IF NOT v_cadence.active THEN RAISE EXCEPTION 'PARTY_EVENT_NOT_SCHEDULED'; END IF;
  END IF;

  -- Serialize creation with party mutations and against another creation call.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'party-event-create:'||p_party_id::text||':'||CASE WHEN v_test THEN 'test' ELSE v_cadence.event_start::text END,0
  ));
  SELECT * INTO v_party FROM public.parties WHERE id=p_party_id FOR UPDATE;
  IF NOT FOUND OR v_party.status<>'active' THEN RAISE EXCEPTION 'PARTY_EVENT_PARTY_INACTIVE'; END IF;
  SELECT * INTO v_existing FROM private.party_weekly_event_instances_v2
  WHERE party_id=p_party_id AND starts_at=v_cadence.event_start FOR UPDATE;
  IF FOUND THEN
    IF v_existing.difficulty<>p_difficulty THEN
      RAISE EXCEPTION 'PARTY_EVENT_ALREADY_STARTED_DIFFERENT_DIFFICULTY';
    END IF;
    RETURN jsonb_build_object('alreadyCreated',true,'eventId',v_existing.id,
      'startsAt',v_existing.starts_at,'endsAt',v_existing.ends_at);
  END IF;

  SELECT count(*) INTO v_members FROM private.party_event_eligible_members_v1(p_party_id);
  IF v_members NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'PARTY_EVENT_REQUIRES_TWO_TO_FOUR'; END IF;
  v_target:=CASE v_members WHEN 2 THEN 100 WHEN 3 THEN 135 ELSE 170 END;
  -- Per member: a Tier 3 order is the smallest a required order can be, a Tier 1 order the largest.
  v_unit_low:=CASE p_difficulty WHEN 'standard' THEN 125 WHEN 'veteran' THEN 150 ELSE 175 END;
  v_unit_high:=CASE p_difficulty WHEN 'standard' THEN 175 WHEN 'veteran' THEN 200 ELSE 250 END;
  v_variants:=CASE v_cadence.family
    WHEN 'broken_caravan' THEN ARRAY['bandits_crossing','fogbound_trail','collapsed_crossing']
    WHEN 'nightfall_hunt' THEN ARRAY['moonfang_pack','hollow_stag','ashclaw_behemoth']
    WHEN 'broken_wards' THEN ARRAY['overgrown_runestones','stormward_spires','blighted_roots']
    ELSE ARRAY['sunken_archive','vault_of_echoes','starlit_crypt'] END;
  v_variant:=v_variants[(p_seed%3+1)::integer];

  IF v_test THEN
    UPDATE private.party_weekly_event_instances_v2 SET status='cancelled'
    WHERE party_id=p_party_id AND is_test AND status<>'cancelled';
  END IF;
  INSERT INTO private.party_weekly_event_instances_v2(
    party_id,starts_at,ends_at,family,variation,difficulty,seed,
    member_count,target_points,is_test,goal_speed
  ) VALUES (
    p_party_id,v_cadence.event_start,v_cadence.event_end,
    v_cadence.family,v_variant,p_difficulty,p_seed,v_members,v_target,v_test,v_speed
  ) RETURNING * INTO v_existing;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_orders) LOOP
    v_item_id:=v_row->>'itemId';
    v_stage:=(v_row->>'stage')::integer;
    v_kind:=v_row->>'kind';
    v_preparation:=nullif(v_row->>'preparation','');
    v_category:=v_row->>'category';
    v_tier:=v_row->>'tier';
    v_quantity:=(v_row->>'quantity')::integer;
    v_estimated:=(v_row->>'estimatedGatherSeconds')::numeric;

    SELECT * INTO v_item FROM private.party_event_supply_item_policy_v2
      WHERE item_id=v_item_id AND enabled;
    IF NOT FOUND OR v_stage NOT BETWEEN 1 AND 3
      OR v_kind NOT IN ('required','optional')
      OR v_quantity IS NULL
      -- Two resources that fell back to the same one share an order, hence twice the largest.
      OR (v_kind='required' AND v_quantity NOT BETWEEN v_members*v_unit_low AND v_members*v_unit_high*2)
      OR (v_kind='optional' AND v_quantity NOT BETWEEN v_members*v_unit_low/2 AND (v_members*v_unit_high+1)/2)
      OR v_category IS DISTINCT FROM v_item.category
      OR v_tier IS DISTINCT FROM v_item.tier
      OR ((v_kind='required') IS DISTINCT FROM (v_preparation IS NULL))
      OR (v_kind='optional' AND (v_preparation NOT IN
        ('reinforced','provisions','specialist') OR v_stage<>2))
    THEN RAISE EXCEPTION 'PARTY_EVENT_INVALID_SUPPLY_ORDER'; END IF;

    v_expected:=v_quantity*v_item.expected_seconds_per_item;
    IF v_estimated IS NULL OR abs(v_expected-v_estimated)>0.1 THEN
      RAISE EXCEPTION 'PARTY_EVENT_INVALID_SUPPLY_VALUATION';
    END IF;

    INSERT INTO private.party_weekly_event_supply_orders_v2(
      event_id,stage,kind,preparation,item_id,category,tier,
      target_quantity,estimated_gather_seconds
    ) VALUES (v_existing.id,v_stage,v_kind,v_preparation,
      v_item_id,v_category,v_tier,ceil(v_quantity::numeric/v_speed)::integer,
      ceil(v_quantity::numeric/v_speed)*v_item.expected_seconds_per_item);
    IF v_kind='required' THEN
      v_required_seconds:=v_required_seconds+v_expected;
      v_required_quantity:=v_required_quantity+v_quantity;
      v_required_count:=v_required_count+1;
      v_stage_counts[v_stage]:=v_stage_counts[v_stage]+1;
    ELSE
      v_optional_seconds:=v_optional_seconds+v_expected;
      v_optional_count:=v_optional_count+1;
    END IF;
  END LOOP;
  -- Five resources' worth of required supplies across all three stages, and three preparations.
  IF 0=ANY(v_stage_counts) OR v_required_count NOT BETWEEN 3 AND 5 OR v_optional_count<>3
    OR v_required_quantity NOT BETWEEN v_members*v_unit_low*5 AND v_members*v_unit_high*5
  THEN RAISE EXCEPTION 'PARTY_EVENT_SUPPLY_BUDGET_MISMATCH'; END IF;

  -- Atomic enrollment: no partial party is created if a member is bound to
  -- another party event this cycle.
  BEGIN
    INSERT INTO private.party_weekly_event_members_v2(event_id,account_id,week_start)
    SELECT v_existing.id,pm.account_id,v_cadence.event_start
    FROM private.party_event_eligible_members_v1(p_party_id) pm;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'PARTY_EVENT_MEMBER_IN_ANOTHER_EVENT';END;
  RETURN jsonb_build_object(
    'alreadyCreated',false,'eventId',v_existing.id,'family',v_existing.family,
    'variation',v_variant,'difficulty',p_difficulty,
    'startsAt',v_cadence.event_start,'endsAt',v_cadence.event_end,
    'enrolledMembers',v_members,'requiredSupplySeconds',v_required_seconds,
    'optionalSupplySeconds',v_optional_seconds
  );
END $create$;
CREATE OR REPLACE FUNCTION private.party_event_create_with_supplies_v2(
  p_party_id uuid, p_difficulty text, p_seed bigint, p_orders jsonb
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  SELECT private.party_event_create_v3(p_party_id,p_difficulty,p_seed,p_orders,NULL);
$$;
REVOKE ALL ON FUNCTION private.party_event_create_v3(uuid,text,bigint,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.party_event_create_v3(uuid,text,bigint,jsonb,text) TO service_role;
REVOKE ALL ON FUNCTION private.party_event_create_with_supplies_v2(uuid,text,bigint,jsonb)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.party_event_create_with_supplies_v2(uuid,text,bigint,jsonb)
  TO service_role;

create or replace function public.party_event_enroll_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  return private.party_weekly_event_enroll_v2(p_event_id,p_account_id);
exception when unique_violation then raise exception 'PARTY_EVENT_IN_ANOTHER_EVENT';
end $$;
-- Replaces 20261108184500: supplies come out of the bag first and then the Bank, a copy with its own
-- identity is never spent, only the stage the party is in takes deliveries, and the event is
-- locked before its order, like everywhere else. A request is still paid for exactly once.
create or replace function private.party_weekly_event_supply_donate_v2(p_account_id uuid,p_order_id uuid,p_quantity integer,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $donate$
declare
  v_order private.party_weekly_event_supply_orders_v2%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_receipt private.party_weekly_event_supply_receipts_v2%rowtype;
  v_game public.online_game_states%rowtype;
  v_stacks jsonb;
  v_new jsonb;
  v_stack jsonb;
  v_locked jsonb;
  v_place text;
  v_left integer:=p_quantity;
  v_have integer;
  v_take integer;
  v_before jsonb;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if p_account_id is null or p_order_id is null or p_quantity is null or p_quantity<1 or p_quantity>20000
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,96}$' then raise exception 'INVALID_PARTY_EVENT_DONATION';end if;
  perform pg_advisory_xact_lock(hashtextextended('party-weekly-supply:'||p_account_id::text,0));
  select * into v_receipt from private.party_weekly_event_supply_receipts_v2 where account_id=p_account_id and request_key=p_request_key;
  if found then
    if v_receipt.order_id<>p_order_id or v_receipt.quantity<>p_quantity then raise exception 'PARTY_EVENT_DONATION_REQUEST_CONFLICT';end if;
    return jsonb_build_object('alreadyProcessed',true,'orderId',p_order_id,'quantity',p_quantity);
  end if;
  -- The saved game first, then the event and its order: the order every writer of a save keeps to, the refund of a test too.
  select * into v_game from public.online_game_states where account_id=p_account_id for update;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'PARTY_EVENT_CHARACTER_REQUIRED';end if;
  v_before:=v_game.state;
  select i.* into v_event from private.party_weekly_event_instances_v2 i
  where i.id=(select o.event_id from private.party_weekly_event_supply_orders_v2 o where o.id=p_order_id) for update;
  if not found then raise exception 'PARTY_EVENT_SUPPLY_NOT_FOUND';end if;
  select * into v_order from private.party_weekly_event_supply_orders_v2 where id=p_order_id for update;
  if not found then raise exception 'PARTY_EVENT_SUPPLY_NOT_FOUND';end if;
  if v_event.status<>'active' or now()<v_event.starts_at or now()>=v_event.ends_at then raise exception 'PARTY_EVENT_SUPPLY_CLOSED';end if;
  if v_order.stage>v_event.stage then raise exception 'PARTY_EVENT_SUPPLY_STAGE_LOCKED';end if;
  if not exists(select 1 from private.party_weekly_event_members_v2 where event_id=v_event.id and account_id=p_account_id)
    or not exists(select 1 from public.party_members where party_id=v_event.party_id and account_id=p_account_id and left_at is null)
  then raise exception 'PARTY_EVENT_MEMBERSHIP_REQUIRED';end if;
  if v_order.donated_quantity+p_quantity>v_order.target_quantity then raise exception 'PARTY_EVENT_SUPPLY_TARGET_EXCEEDED';end if;

  v_locked:=coalesce(v_game.state#>'{settings,lockedItemIds}','[]'::jsonb);
  if jsonb_typeof(v_locked)<>'array' then raise exception 'PARTY_EVENT_INVALID_INVENTORY';end if;
  if v_locked ? v_order.item_id then raise exception 'PARTY_EVENT_ITEM_LOCKED';end if;
  foreach v_place in array array['inventory','bank'] loop
    exit when v_left=0;
    v_stacks:=v_game.state#>array[v_place,'stacks'];
    continue when v_stacks is null or jsonb_typeof(v_stacks)='null';
    if jsonb_typeof(v_stacks)<>'array' then raise exception 'PARTY_EVENT_INVALID_INVENTORY';end if;
    v_new:='[]'::jsonb;
    for v_stack in select value from jsonb_array_elements(v_stacks) loop
      if v_left>0 and v_stack->>'itemId'=v_order.item_id and coalesce((v_stack->>'locked')::boolean,false)=false
        and coalesce(v_stack->>'instanceId','')='' and jsonb_typeof(v_stack->'quantity')='number' then
        v_have:=greatest(0,floor((v_stack->>'quantity')::numeric))::integer;
        v_take:=least(v_have,v_left);
        v_left:=v_left-v_take;
        if v_have>v_take then v_new:=v_new||jsonb_build_array(jsonb_set(v_stack,'{quantity}',to_jsonb(v_have-v_take)));end if;
      else
        v_new:=v_new||jsonb_build_array(v_stack);
      end if;
    end loop;
    v_game.state:=jsonb_set(v_game.state,array[v_place,'stacks'],v_new);
  end loop;
  if v_left>0 then raise exception 'PARTY_EVENT_INSUFFICIENT_ITEMS';end if;
  update public.online_game_states set state=v_game.state,revision=revision+1,updated_at=now() where account_id=p_account_id;
  perform private.live_mode_test_record_save_v1('party_events',v_event.id::text,p_account_id,'supply:'||p_request_key,v_before,v_game.state);
  insert into private.party_weekly_event_supply_receipts_v2(event_id,order_id,account_id,request_key,item_id,quantity)
  values(v_event.id,p_order_id,p_account_id,p_request_key,v_order.item_id,p_quantity);
  update private.party_weekly_event_supply_orders_v2 set donated_quantity=donated_quantity+p_quantity where id=p_order_id;
  return jsonb_build_object('alreadyProcessed',false,'orderId',p_order_id,'itemId',v_order.item_id,'quantity',p_quantity,
    'remaining',v_order.target_quantity-v_order.donated_quantity-p_quantity);
end $donate$;
create or replace function public.party_event_donate_server_v1(p_account_id uuid,p_order_id uuid,p_quantity integer,p_request_key text)
returns jsonb language sql security definer set search_path='' as $$
  select private.party_weekly_event_supply_donate_v2(p_account_id,p_order_id,p_quantity,p_request_key);
$$;
revoke all on function public.party_event_enroll_server_v1(uuid,uuid),public.party_event_donate_server_v1(uuid,uuid,integer,text)
  from public,anon,authenticated;
grant execute on function public.party_event_enroll_server_v1(uuid,uuid),public.party_event_donate_server_v1(uuid,uuid,integer,text)
  to service_role;

-- The party decides its way through the week on the party path (further down), one fork a day.
-- The older stage votes are not used: a stage advances on its Event Points and required supplies
-- alone. This replaces the advance rule of the private foundation, which waited for a stage 2 vote.
create or replace function private.party_weekly_event_maybe_advance_v2(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $advance$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_goal integer;
  v_updated boolean:=false;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  if now()<v_event.starts_at or now()>=v_event.ends_at+interval '1 hour' then raise exception 'PARTY_EVENT_OUTSIDE_SETTLEMENT_WINDOW';end if;
  loop
    exit when v_event.stage>=3;
    v_goal:=round(v_event.target_points*0.25)::integer+case when v_event.stage=2 then round(v_event.target_points*0.50)::integer else 0 end;
    exit when v_event.event_points<v_goal;
    -- Empty orders must never allow free progress: every stage needs a genuine supply sink.
    exit when not exists(select 1 from private.party_weekly_event_supply_orders_v2 o
      where o.event_id=p_event_id and o.stage=v_event.stage and o.kind='required');
    exit when exists(select 1 from private.party_weekly_event_supply_orders_v2 o
      where o.event_id=p_event_id and o.stage=v_event.stage and o.kind='required' and o.donated_quantity<o.target_quantity);
    update private.party_weekly_event_instances_v2 set stage=stage+1 where id=p_event_id returning * into v_event;
    v_updated:=true;
  end loop;
  return jsonb_build_object('eventId',p_event_id,'stage',v_event.stage,'progress',v_event.event_points,'target',v_event.target_points,
    'advanced',v_updated,'completed',false);
end $advance$;
revoke all on function private.party_weekly_event_maybe_advance_v2(uuid) from public,anon,authenticated;
grant execute on function private.party_weekly_event_maybe_advance_v2(uuid) to service_role;

-- The saved game the Edge function freezes into a finale loadout. Only for an enrolled member of
-- a still-active event.
create or replace function public.party_event_loadout_source_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_game public.online_game_states%rowtype;
begin
  if not exists(select 1 from private.party_weekly_event_members_v2 m
    join private.party_weekly_event_instances_v2 i on i.id=m.event_id
    where m.event_id=p_event_id and m.account_id=p_account_id and i.status='active') or not private.party_event_open_for_v1(p_account_id)
  then raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;
  select * into v_game from public.online_game_states where account_id=p_account_id;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  return jsonb_build_object('state',v_game.state,'revision',v_game.revision,'characterId',v_game.character_id,
    'savedHash',(select l.snapshot_hash from private.party_event_boss_loadouts_v2 l where l.event_id=p_event_id and l.account_id=p_account_id));
end $$;
-- Replaces 20261108221500: the character may be changed until the week ends, as before. A member who
-- has none saved by then may still save one until the finale is fought, so a party is never left
-- without its finale; a test event's characters may be saved again for the next try.
create or replace function private.party_event_boss_save_loadout_v2(
  p_event_id uuid,p_account_id uuid,p_character_id uuid,p_loadout_id text,p_revision integer,p_snapshot_hash text,p_snapshot jsonb
) returns jsonb language plpgsql security definer set search_path='' as $save$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_saved private.party_event_boss_loadouts_v2%rowtype;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if p_event_id is null or p_account_id is null or p_character_id is null
    or p_loadout_id is null or length(p_loadout_id) not between 1 and 120 or p_revision is null or p_revision<0
    or p_snapshot_hash is null or p_snapshot_hash !~ '^[a-f0-9]{64}$'
    or p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' or octet_length(p_snapshot::text) not between 128 and 131072
  then raise exception 'PARTY_EVENT_INVALID_LOADOUT';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' or now()<v_event.starts_at then raise exception 'PARTY_EVENT_LOADOUT_SAVE_CLOSED';end if;
  select * into v_saved from private.party_event_boss_loadouts_v2 where event_id=p_event_id and account_id=p_account_id for update;
  if v_saved.frozen_at is not null then raise exception 'PARTY_EVENT_LOADOUT_FROZEN';end if;
  if now()>=v_event.ends_at and v_saved.event_id is not null and not v_event.is_test then raise exception 'PARTY_EVENT_LOADOUT_SAVE_CLOSED';end if;
  if not exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=p_event_id and m.account_id=p_account_id)
    or not exists(select 1 from public.characters c where c.id=p_character_id and c.account_id=p_account_id)
  then raise exception 'PARTY_EVENT_LOADOUT_NOT_OWNED';end if;
  -- Shape checks only: the trusted service has already verified the character it froze.
  if p_snapshot->>'accountId' is distinct from p_account_id::text or p_snapshot->>'characterId' is distinct from p_character_id::text
    or p_snapshot->>'loadoutId' is distinct from p_loadout_id or p_snapshot->>'snapshotHash' is distinct from p_snapshot_hash
    or p_snapshot->>'revision' is distinct from p_revision::text or p_snapshot#>>'{actor,id}' is distinct from p_character_id::text
    or p_snapshot#>>'{actor,team}' is distinct from 'players' or coalesce(p_snapshot#>>'{actor,role}','') not in ('tank','support','damage')
    or jsonb_typeof(p_snapshot#>'{actor,stats}') is distinct from 'object' or jsonb_typeof(p_snapshot#>'{actor,abilities}') is distinct from 'array'
    or jsonb_typeof(p_snapshot->'savedAtMs') is distinct from 'number'
  then raise exception 'PARTY_EVENT_INVALID_FROZEN_SNAPSHOT';end if;
  if abs((p_snapshot->>'savedAtMs')::numeric-extract(epoch from now())*1000)>120000 then raise exception 'PARTY_EVENT_LOADOUT_TIMESTAMP_INVALID';end if;
  insert into private.party_event_boss_loadouts_v2(event_id,account_id,character_id,loadout_id,revision,snapshot_hash,snapshot_json)
  values(p_event_id,p_account_id,p_character_id,p_loadout_id,p_revision,p_snapshot_hash,p_snapshot)
  on conflict(event_id,account_id) do update set character_id=excluded.character_id,loadout_id=excluded.loadout_id,
    revision=excluded.revision,snapshot_hash=excluded.snapshot_hash,snapshot_json=excluded.snapshot_json,saved_at=now();
  return jsonb_build_object('eventId',p_event_id,'accountId',p_account_id,'saved',true,'snapshotHash',p_snapshot_hash);
end $save$;
create or replace function public.party_event_loadout_save_server_v1(
  p_event_id uuid,p_account_id uuid,p_character_id uuid,p_loadout_id text,p_revision integer,p_snapshot_hash text,p_snapshot jsonb
) returns jsonb language sql security definer set search_path='' as $$
  select private.party_event_boss_save_loadout_v2(p_event_id,p_account_id,p_character_id,p_loadout_id,p_revision,p_snapshot_hash,p_snapshot);
$$;
-- Locks the roster of a finished event and returns everything the finale resolver reads.
create or replace function public.party_event_finale_lock_server_v1(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_locked jsonb;
begin
  v_locked:=private.party_event_boss_lock_roster_v2(p_event_id);
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  return v_locked||jsonb_build_object('family',v_event.family,'difficulty',v_event.difficulty,'seed',v_event.seed,
    'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,'serverNow',now(),
    'orders',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('stage',o.stage,'kind',o.kind,'preparation',o.preparation,
      'itemId',o.item_id,'category',o.category,'tier',o.tier,'quantity',o.target_quantity,
      'estimatedGatherSeconds',o.estimated_gather_seconds,'donatedQuantity',o.donated_quantity))
      order by o.stage,o.kind,o.item_id),'[]'::jsonb)
      from private.party_weekly_event_supply_orders_v2 o where o.event_id=p_event_id));
end $$;
create or replace function public.party_event_finale_record_server_v1(p_event_id uuid,p_result jsonb)
returns jsonb language sql security definer set search_path='' as $$
  select private.party_event_boss_record_result_v2(p_event_id,p_result);
$$;
revoke all on function public.party_event_loadout_source_server_v1(uuid,uuid),
  public.party_event_loadout_save_server_v1(uuid,uuid,uuid,text,integer,text,jsonb),
  public.party_event_finale_lock_server_v1(uuid),public.party_event_finale_record_server_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_loadout_source_server_v1(uuid,uuid),
  public.party_event_loadout_save_server_v1(uuid,uuid,uuid,text,integer,text,jsonb),
  public.party_event_finale_lock_server_v1(uuid),public.party_event_finale_record_server_v1(uuid,jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Party contracts: three shared goals per stage, filled by the party's own verified play.
-- Mirrors PARTY_EVENT_CONTRACT_PLAN and partyEventContractTargetSeconds in weekly-party-events-v2.ts.
-- ---------------------------------------------------------------------------------------------
create table if not exists private.party_event_contracts_v1(
  event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
  stage smallint not null check(stage between 1 and 3),
  -- Slots 1-3 are the stage's own contracts; 4-10 are extra ones from the party path (3 + day).
  slot smallint not null check(slot between 1 and 10),
  kind text not null check(kind in ('combat','elite','gathering','crafting')),
  target_seconds integer not null check(target_seconds>0),
  progress_seconds numeric(14,3) not null default 0 check(progress_seconds>=0),
  completed_at timestamptz,
  primary key(event_id,stage,slot)
);
create table if not exists private.party_event_contract_shares_v1(
  event_id uuid not null,stage smallint not null,slot smallint not null,
  account_id uuid not null references auth.users(id) on delete cascade,
  seconds numeric(14,3) not null default 0 check(seconds>=0),
  awarded_points smallint not null default 0 check(awarded_points between 0 and 20),
  primary key(event_id,stage,slot,account_id),
  foreign key(event_id,stage,slot) references private.party_event_contracts_v1(event_id,stage,slot) on delete cascade
);
-- One row per play record already counted, so nothing is counted twice.
create table if not exists private.party_event_contract_receipts_v1(
  event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  source_event_id text not null,
  counted boolean not null default true,
  created_at timestamptz not null default now(),
  primary key(event_id,account_id,source_event_id)
);
alter table private.party_event_contracts_v1 enable row level security;
alter table private.party_event_contract_shares_v1 enable row level security;
alter table private.party_event_contract_receipts_v1 enable row level security;
revoke all on private.party_event_contracts_v1,private.party_event_contract_shares_v1,private.party_event_contract_receipts_v1 from public,anon,authenticated;
grant all on private.party_event_contracts_v1,private.party_event_contract_shares_v1,private.party_event_contract_receipts_v1 to service_role;

create or replace function private.party_event_contract_kinds_v1(p_family text,p_stage smallint)
returns text[] language sql immutable set search_path='' as $$
  select case p_family
    when 'broken_caravan' then case p_stage when 1 then array['gathering','crafting','combat'] when 2 then array['crafting','combat','gathering'] else array['combat','elite','crafting'] end
    when 'nightfall_hunt' then case p_stage when 1 then array['combat','gathering','elite'] when 2 then array['combat','elite','crafting'] else array['elite','combat','gathering'] end
    when 'broken_wards' then case p_stage when 1 then array['gathering','crafting','combat'] when 2 then array['crafting','gathering','elite'] else array['crafting','elite','combat'] end
    when 'lost_reliquary' then case p_stage when 1 then array['combat','crafting','gathering'] when 2 then array['gathering','elite','combat'] else array['elite','crafting','gathering'] end
  end
$$;
create or replace function private.party_event_contract_target_v1(p_kind text,p_difficulty text,p_members integer,p_stage smallint)
returns integer language sql immutable set search_path='' as $$
  select (case p_kind when 'combat' then 90 when 'gathering' then 90 when 'crafting' then 60 when 'elite' then 30 end)*60*p_members
    *(case p_difficulty when 'standard' then 100 when 'veteran' then 140 when 'heroic' then 180 end)
    *(case p_stage when 1 then 80 when 2 then 100 else 120 end)/10000
$$;

-- Writes an event's nine contracts once; safe to call again.
create or replace function private.party_event_contracts_ensure_v1(p_event_id uuid)
returns void language sql security definer set search_path='' as $$
  insert into private.party_event_contracts_v1(event_id,stage,slot,kind,target_seconds)
  select i.id,s.stage,k.slot,k.kind,private.party_event_contract_target_v1(k.kind,i.difficulty,i.member_count,s.stage)
  from private.party_weekly_event_instances_v2 i
  cross join (select generate_series(1,3)::smallint as stage) s
  cross join lateral unnest(private.party_event_contract_kinds_v1(i.family,s.stage)) with ordinality as k(kind,slot)
  where i.id=p_event_id
  on conflict do nothing
$$;

-- Counts one verified play record toward the contracts of the stage the event is in. Everything
-- about the play (who, what kind, how long) is read from the server's own settlement record.
create or replace function private.party_event_contract_record_v1(p_event_id uuid,p_source_event_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_source public.social_contribution_outbox%rowtype;
  v_contract private.party_event_contracts_v1%rowtype;
  v_share record;
  v_seconds numeric;
  v_units numeric;
  v_total numeric;
  v_add numeric;
  v_activity text;
  v_combat boolean;
  v_elite boolean;
  v_elite_seconds numeric;
  v_crafting boolean;
  v_gathering boolean;
  v_points integer;
  v_awarded integer;
  v_completed integer:=0;
begin
  select * into v_source from public.social_contribution_outbox where source_event_id=p_source_event_id for share;
  if not found then raise exception 'PARTY_EVENT_UNVERIFIED_SOURCE';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  if v_source.party_id_at_settlement is distinct from v_event.party_id
    or v_source.created_at<v_event.starts_at or v_source.created_at>=v_event.ends_at then raise exception 'PARTY_EVENT_SOURCE_PARTY_MISMATCH';end if;
  if not exists(select 1 from private.party_weekly_event_members_v2 m
    where m.event_id=p_event_id and m.account_id=v_source.account_id and m.joined_at<=v_source.created_at) then
    raise exception 'PARTY_EVENT_ACCOUNT_NOT_ENROLLED';end if;
  insert into private.party_event_contract_receipts_v1(event_id,account_id,source_event_id)
  values(p_event_id,v_source.account_id,p_source_event_id) on conflict do nothing;
  if not found then return jsonb_build_object('alreadyProcessed',true,'completed',0);end if;

  if coalesce(v_source.event_json#>>'{profile,category}','') not in ('combat','skilling')
    or jsonb_typeof(v_source.event_json->'units')<>'number'
    or jsonb_typeof(v_source.event_json#>'{profile,expectedSecondsPerUnit}')<>'number' then
    raise exception 'PARTY_EVENT_INVALID_SETTLEMENT_PAYLOAD';end if;
  v_seconds:=(v_source.event_json#>>'{profile,expectedSecondsPerUnit}')::numeric;
  v_units:=(v_source.event_json->>'units')::numeric;
  if v_seconds<=0 or v_seconds>3600 or v_units<1 or v_units>100000 or v_units<>trunc(v_units) or v_seconds*v_units>108000 then
    raise exception 'PARTY_EVENT_INVALID_ACTIVITY_DURATION';end if;
  v_total:=v_seconds*v_units;
  v_activity:=coalesce(v_source.event_json->>'activityKind','');
  v_combat:=v_source.event_json#>>'{profile,category}'='combat';
  v_elite:=v_combat and coalesce(v_source.event_json#>>'{profile,challenge}','') in ('elite','boss');
  -- A hunt of ordinary monsters counts for an elite goal with the time spent on its champions.
  v_elite_seconds:=case when v_elite then v_total when v_combat and jsonb_typeof(v_source.event_json->'eliteSeconds')='number'
    then least(v_total,greatest(0,(v_source.event_json->>'eliteSeconds')::numeric)) else 0 end;
  v_crafting:=not v_combat and v_activity in ('crafting','processing','alchemy');
  v_gathering:=not v_combat and v_activity in ('gathering','fishing','hunting');

  perform private.party_event_contracts_ensure_v1(p_event_id);
  for v_contract in
    select * from private.party_event_contracts_v1 c
    where c.event_id=p_event_id and (c.stage=v_event.stage or c.slot>3) and c.completed_at is null
      and ((c.kind='combat' and v_combat) or (c.kind='elite' and v_elite_seconds>0) or (c.kind='crafting' and v_crafting) or (c.kind='gathering' and v_gathering))
    order by c.slot for update
  loop
    v_add:=least(case when v_contract.kind='elite' then v_elite_seconds else v_total end,v_contract.target_seconds-v_contract.progress_seconds);
    continue when v_add<=0;
    insert into private.party_event_contract_shares_v1(event_id,stage,slot,account_id,seconds)
    values(p_event_id,v_contract.stage,v_contract.slot,v_source.account_id,v_add)
    on conflict(event_id,stage,slot,account_id) do update set seconds=private.party_event_contract_shares_v1.seconds+excluded.seconds;
    update private.party_event_contracts_v1 set progress_seconds=progress_seconds+v_add,
      completed_at=case when progress_seconds+v_add>=target_seconds then now() end
    where event_id=p_event_id and stage=v_contract.stage and slot=v_contract.slot;
    continue when v_contract.progress_seconds+v_add<v_contract.target_seconds;

    -- Completed: every member who did at least a quarter of an equal share earns Event Points.
    v_completed:=v_completed+1;v_awarded:=0;
    for v_share in
      select s.account_id,m.special_points from private.party_event_contract_shares_v1 s
      join private.party_weekly_event_members_v2 m on m.event_id=s.event_id and m.account_id=s.account_id
      where s.event_id=p_event_id and s.stage=v_contract.stage and s.slot=v_contract.slot
        and s.seconds*v_event.member_count*4>=v_contract.target_seconds
      order by s.account_id for update of m
    loop
      v_points:=least(2,20-v_share.special_points);
      continue when v_points<=0;
      update private.party_weekly_event_members_v2 set special_points=special_points+v_points
      where event_id=p_event_id and account_id=v_share.account_id;
      update private.party_event_contract_shares_v1 set awarded_points=v_points
      where event_id=p_event_id and stage=v_contract.stage and slot=v_contract.slot and account_id=v_share.account_id;
      v_awarded:=v_awarded+v_points;
    end loop;
    update private.party_weekly_event_instances_v2 set event_points=least(target_points,event_points+v_awarded) where id=p_event_id;
  end loop;
  return jsonb_build_object('alreadyProcessed',false,'completed',v_completed);
end $$;

-- Whoever works through several events in one go waits here first, before it locks any of them. Two of
-- those at once (the minute tick, a tester's button, the refund) would lock them in different orders and
-- throw each other out. Saved games may already be locked: nobody waits for a save while holding this.
create or replace function private.party_event_one_at_a_time_v1()
returns void language sql security definer set search_path='' as $$ select pg_advisory_xact_lock(hashtextextended('party-event-pass',0)) $$;
revoke all on function private.party_event_one_at_a_time_v1() from public,anon,authenticated;
create or replace function private.party_event_contracts_process_v1(p_limit integer default 100,p_since interval default interval '8 days')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_source record;
  v_response jsonb;
  v_processed integer:=0;
  v_completed integer:=0;
  v_rejected integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise exception 'PARTY_EVENT_INVALID_BATCH_LIMIT';end if;
  for v_source in
    select o.source_event_id,o.account_id,e.id as event_id
    from public.social_contribution_outbox o
    join private.party_weekly_event_instances_v2 e on e.party_id=o.party_id_at_settlement
      and o.created_at>=e.starts_at and o.created_at<e.ends_at
    join private.party_weekly_event_members_v2 m on m.event_id=e.id and m.account_id=o.account_id and o.created_at>=m.joined_at
    where e.status='active' and o.created_at>=now()-p_since and o.status in ('processed','processing','pending')
      and not exists(select 1 from private.party_event_contract_receipts_v1 r
        where r.event_id=e.id and r.account_id=o.account_id and r.source_event_id=o.source_event_id)
    order by o.created_at,o.source_event_id limit p_limit
  loop
    begin
      v_response:=private.party_event_contract_record_v1(v_source.event_id,v_source.source_event_id);
      v_processed:=v_processed+1;v_completed:=v_completed+coalesce((v_response->>'completed')::integer,0);
    exception when deadlock_detected or lock_not_available or serialization_failure then
      -- Somebody else has the event right now. The rest stays in line for the next pass.
      exit;
    when others then
      -- A record that cannot be counted is marked so it is not tried every minute.
      insert into private.party_event_contract_receipts_v1(event_id,account_id,source_event_id,counted)
      values(v_source.event_id,v_source.account_id,v_source.source_event_id,false) on conflict do nothing;
      v_rejected:=v_rejected+1;
    end;
  end loop;
  return jsonb_build_object('processed',v_processed,'completed',v_completed,'rejected',v_rejected);
end $$;
revoke all on function private.party_event_contract_kinds_v1(text,smallint),private.party_event_contract_target_v1(text,text,integer,smallint),
  private.party_event_contracts_ensure_v1(uuid),private.party_event_contract_record_v1(uuid,text),
  private.party_event_contracts_process_v1(integer,interval) from public,anon,authenticated;
grant execute on function private.party_event_contract_kinds_v1(text,smallint),private.party_event_contract_target_v1(text,text,integer,smallint),
  private.party_event_contracts_ensure_v1(uuid),private.party_event_contract_record_v1(uuid,text),
  private.party_event_contracts_process_v1(integer,interval) to service_role;

-- ---------------------------------------------------------------------------------------------
-- Where the play comes from. Until now nothing wrote the verified play records that Event Points
-- and event goals read, so an event could never move. Two writers do now:
--   * every saved hunt, gathering trip and craft, from the settlement that already credits the
--     Party's weekly ladder (public.credit_party_weekly_effort_v1, at the end of this section);
--   * every completed co-op dungeon, collected by the minute tick.
-- Records are written as 'processed': the event reads them, no other job has anything to do.
-- ---------------------------------------------------------------------------------------------
-- The time already counted for a member, so the same minute never counts twice.
create table if not exists private.party_event_play_coverage_v1(
  event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  covered tstzmultirange not null default '{}'::tstzmultirange,
  primary key(event_id,account_id)
);
alter table private.party_event_play_coverage_v1 enable row level security;
revoke all on private.party_event_play_coverage_v1 from public,anon,authenticated;
grant all on private.party_event_play_coverage_v1 to service_role;

create or replace function private.party_event_play_record_v1(
  p_source text,p_account_id uuid,p_party_id uuid,p_kind text,p_seconds numeric,p_speed integer,p_occurred_at timestamptz,p_elite_seconds numeric
) returns void language sql security definer set search_path='' as $$
  insert into public.social_contribution_outbox(source_event_id,account_id,party_id_at_settlement,event_json,targets_json,status,processed_at)
  select p_source,p_account_id,p_party_id,jsonb_build_object('sourceEventId',p_source,'accountId',p_account_id,'partyIdAtSettlement',p_party_id,
      'occurredAtMs',floor(extract(epoch from p_occurred_at)*1000),'units',u.units,'activityKind',p_kind,
      'eliteSeconds',least(u.units,floor(greatest(0,coalesce(p_elite_seconds,0))*p_speed)),
      'profile',jsonb_build_object('id','party_event_play_v1','category',case when p_kind in ('combat','dungeon') then 'combat' else 'skilling' end,
        'expectedSecondsPerUnit',1,'challenge',case when p_kind='dungeon' or p_elite_seconds>=p_seconds then 'boss' else 'routine' end)),
    '[]'::jsonb,'processed',now()
  from (select least(100000,floor(p_seconds*p_speed))::integer as units) u where u.units>=1
  on conflict(source_event_id) do nothing;
$$;
-- Writes the play of one settled save. The intervals are the server's own simulation, never the
-- app's; only the time inside the event, the enrolment and the party membership counts.
create or replace function private.party_event_capture_play_v1(p_account_id uuid,p_party_id uuid,p_party_joined_at timestamptz,p_intervals jsonb,p_now timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_event record;
  v_row jsonb;
  v_kind text;
  v_from timestamptz;
  v_to timestamptz;
  v_covered tstzmultirange;
  v_new tstzmultirange;
  v_seconds numeric;
begin
  if p_intervals is null or jsonb_typeof(p_intervals)<>'array' or jsonb_array_length(p_intervals)=0 then return;end if;
  select i.id,i.goal_speed,least(p_now,i.ends_at) as until,greatest(i.starts_at,m.joined_at,p_party_joined_at) as since into v_event
  from private.party_weekly_event_members_v2 m join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=p_account_id and i.party_id=p_party_id and i.status='active' and p_now>=i.starts_at and p_now<i.ends_at
  order by m.joined_at desc limit 1;
  if not found or not private.party_event_open_for_v1(p_account_id) then return;end if;
  insert into private.party_event_play_coverage_v1(event_id,account_id) values(v_event.id,p_account_id) on conflict do nothing;
  select covered into v_covered from private.party_event_play_coverage_v1 where event_id=v_event.id and account_id=p_account_id for update;
  for v_row in select value from jsonb_array_elements(p_intervals) loop
    v_kind:=case v_row->>'kind' when 'combat' then 'combat' when 'skilling' then 'gathering' when 'crafting' then 'crafting' end;
    continue when v_kind is null;
    if v_kind='crafting' and jsonb_typeof(v_row->'units')='number' then
      -- An instant craft counts fifteen seconds, as it does for the Guild project.
      perform private.party_event_play_record_v1('party-event-play:'||gen_random_uuid()::text,p_account_id,p_party_id,v_kind,
        15*least(100,greatest(0,floor((v_row->>'units')::numeric))),v_event.goal_speed,p_now,0);
      continue;
    end if;
    continue when jsonb_typeof(v_row->'startsAtMs') is distinct from 'number' or jsonb_typeof(v_row->'endsAtMs') is distinct from 'number';
    v_from:=greatest(to_timestamp((v_row->>'startsAtMs')::numeric/1000),v_event.since);
    v_to:=least(to_timestamp((v_row->>'endsAtMs')::numeric/1000),v_event.until);
    continue when v_to<=v_from;
    v_new:=tstzmultirange(tstzrange(v_from,v_to,'[)'))-v_covered;
    select coalesce(sum(extract(epoch from upper(r)-lower(r))),0) into v_seconds from unnest(v_new) r;
    continue when v_seconds<1;
    v_covered:=v_covered+v_new;
    perform private.party_event_play_record_v1('party-event-play:'||gen_random_uuid()::text,p_account_id,p_party_id,v_kind,v_seconds,v_event.goal_speed,
      least(v_to,p_now),case when jsonb_typeof(v_row->'eliteSeconds')='number' then (v_row->>'eliteSeconds')::numeric else 0 end);
  end loop;
  update private.party_event_play_coverage_v1 set covered=v_covered where event_id=v_event.id and account_id=p_account_id;
end $$;
-- A completed co-op dungeon counts as ten minutes against a boss for every participant whose party
-- is in an event. A run takes about two minutes on screen, so its clock says too little about it.
create or replace function private.party_event_capture_dungeons_v1(p_since interval default interval '3 hours')
returns integer language plpgsql security definer set search_path='' as $$
declare v_row record;v_count integer:=0;
begin
  for v_row in
    select r.id,m.account_id,i.party_id,i.goal_speed,r.completed_at from public.expedition_runs r
    join public.coop_reward_entitlements e on e.run_id=r.id and e.entitlement_kind='participant' and e.reward_stage='final'
    join private.party_weekly_event_members_v2 m on m.account_id=e.recipient_account_id
    join private.party_weekly_event_instances_v2 i on i.id=m.event_id
    join public.party_members pm on pm.party_id=i.party_id and pm.account_id=m.account_id and pm.left_at is null
    where r.status='completed' and r.completed_at>=now()-p_since and r.completed_at<=now()
      and i.status='active' and r.completed_at>=greatest(i.starts_at,m.joined_at,pm.joined_at) and now()<i.ends_at
      and not exists(select 1 from public.social_contribution_outbox o where o.source_event_id='party-event-run:'||r.id||':'||m.account_id)
    order by r.completed_at limit 500
  loop
    perform private.party_event_play_record_v1('party-event-run:'||v_row.id||':'||v_row.account_id,v_row.account_id,v_row.party_id,'dungeon',600,v_row.goal_speed,v_row.completed_at,600);
    v_count:=v_count+1;
  end loop;
  return v_count;
end $$;
-- Event Points for verified play: as private.party_event_process_verified_outbox_v2, but a pass can
-- look at the recent records only, so the minute tick does not re-read a whole week of them.
create or replace function private.party_event_activity_process_v1(p_limit integer,p_since interval)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_source record;
  v_response jsonb;
  v_processed integer:=0;
  v_rejected integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 2000 or p_since is null then raise exception 'PARTY_EVENT_INVALID_BATCH_LIMIT';end if;
  for v_source in
    select o.source_event_id,e.id as event_id from private.party_weekly_event_instances_v2 e
    join public.social_contribution_outbox o on o.party_id_at_settlement=e.party_id and o.created_at>=e.starts_at and o.created_at<e.ends_at
    join private.party_weekly_event_members_v2 m on m.event_id=e.id and m.account_id=o.account_id and o.created_at>=m.joined_at
    where e.status='active' and o.created_at>=now()-p_since and o.status in ('processed','processing','pending')
      and not exists(select 1 from private.party_weekly_event_activity_receipts_v2 r
        where r.event_id=e.id and r.account_id=o.account_id and r.source_event_id=o.source_event_id)
      and not exists(select 1 from private.party_event_outbox_rejections_v2 bad
        where bad.event_id=e.id and bad.source_event_id=o.source_event_id and bad.attempts>=3)
    order by o.created_at,o.source_event_id limit p_limit
  loop
    begin
      v_response:=private.party_weekly_event_record_activity_v2(v_source.event_id,v_source.source_event_id);
      v_processed:=v_processed+1;
    exception when deadlock_detected or lock_not_available or serialization_failure then
      exit;  -- as above: a busy event is no failed attempt
    when others then
      insert into private.party_event_outbox_rejections_v2(event_id,source_event_id,failure_reason)
      values(v_source.event_id,v_source.source_event_id,left(sqlerrm,200))
      on conflict(event_id,source_event_id) do update set attempts=least(10000,private.party_event_outbox_rejections_v2.attempts+1),
        failure_reason=excluded.failure_reason,last_attempt_at=now();
      v_rejected:=v_rejected+1;
    end;
  end loop;
  return jsonb_build_object('processed',v_processed,'rejected',v_rejected);
end $$;
revoke all on function private.party_event_play_record_v1(text,uuid,uuid,text,numeric,integer,timestamptz,numeric),
  private.party_event_capture_play_v1(uuid,uuid,timestamptz,jsonb,timestamptz),private.party_event_capture_dungeons_v1(interval),
  private.party_event_activity_process_v1(integer,interval) from public,anon,authenticated;
grant execute on function private.party_event_play_record_v1(text,uuid,uuid,text,numeric,integer,timestamptz,numeric),
  private.party_event_capture_play_v1(uuid,uuid,timestamptz,jsonb,timestamptz),private.party_event_capture_dungeons_v1(interval),
  private.party_event_activity_process_v1(integer,interval) to service_role;

-- The live body (read on 2026-12-24) with one block added: while Party Events are on, the same
-- verified intervals go to the event. While they are off this is one extra one-row read, and a
-- failure in the event can never fail or change a player's save.
-- rebased-on: 20261130070818
create or replace function public.credit_party_weekly_effort_v1(p_account uuid,p_intervals jsonb,p_now timestamptz default now())
returns void language plpgsql security definer set search_path='' as $credit$

declare m record;a jsonb;v_start timestamptz;v_end timestamptz;v_week timestamptz;v_next timestamptz;
 v_covered tstzmultirange;v_new tstzmultirange;v_seconds numeric;v_instance uuid;v_total integer;
begin
 perform pg_advisory_xact_lock(hashtextextended('party-account:'||p_account,0));
 select pm.party_id,pm.joined_at into m from public.party_members pm join public.parties p on p.id=pm.party_id
 where pm.account_id=p_account and pm.left_at is null and p.status<>'disbanded';
 if not found then return;end if;
 if jsonb_typeof(p_intervals) is distinct from 'array' then raise exception 'invalid_effort_intervals';end if;
 if exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then
  begin perform private.party_event_capture_play_v1(p_account,m.party_id,m.joined_at,p_intervals,p_now);
  exception when others then raise warning 'party_event_capture_play_v1 failed: %',sqlstate;end;
 end if;
 for a in select * from jsonb_array_elements(p_intervals) loop
  if coalesce(a->>'kind','') not in ('combat','skilling') or jsonb_typeof(a->'startsAtMs') is distinct from 'number'
   or jsonb_typeof(a->'endsAtMs') is distinct from 'number' then continue;end if;
  -- Only this membership's time, never future time. Offline credit has a seven-day grace window.
  v_start:=greatest(to_timestamp((a->>'startsAtMs')::numeric/1000),m.joined_at,p_now-interval '7 days');
  v_end:=least(to_timestamp((a->>'endsAtMs')::numeric/1000),p_now);
  while v_start<v_end loop
   v_week:=date_trunc('week',v_start at time zone 'UTC') at time zone 'UTC';
   v_next:=least(v_end,v_week+interval '7 days');
   insert into public.party_weekly_effort_coverage_v1(account_id,week_start) values(p_account,v_week) on conflict do nothing;
   select covered into v_covered from public.party_weekly_effort_coverage_v1 where account_id=p_account and week_start=v_week for update;
   v_new:=tstzmultirange(tstzrange(v_start,v_next,'[)'))-v_covered;
   select coalesce(sum(extract(epoch from upper(r)-lower(r))),0) into v_seconds from unnest(v_new) r;
   if v_seconds>0 then
    v_instance:=public.create_party_contract_instance_v16('weekly:'||m.party_id||':party_weekly_ladder_v1:'||to_char(v_week at time zone 'UTC','YYYY-MM-DD'),m.party_id,
     'party_weekly_ladder_v1',1,to_char(v_week at time zone 'UTC','YYYY-MM-DD'),v_week,v_week+interval '7 days');
    perform 1 from public.party_contract_instances_v16 where id=v_instance for update;
    update public.party_weekly_effort_coverage_v1 set covered=covered+v_new where account_id=p_account and week_start=v_week;
    insert into public.party_contract_member_progress_v16(instance_id,account_id,effort_seconds,normalized_points)
     values(v_instance,p_account,v_seconds,floor(v_seconds/3.6)::integer)
     on conflict(instance_id,account_id) do update set effort_seconds=public.party_contract_member_progress_v16.effort_seconds+excluded.effort_seconds,
      normalized_points=floor((public.party_contract_member_progress_v16.effort_seconds+excluded.effort_seconds)/3.6)::integer,updated_at=now();
    insert into public.party_contract_progress_v16(instance_id,objective_id,units,normalized_points)
     values(v_instance,'shared_effort',v_seconds,floor(v_seconds/3.6)::integer)
     on conflict(instance_id,objective_id) do update set units=public.party_contract_progress_v16.units+excluded.units,
      normalized_points=floor((public.party_contract_progress_v16.units+excluded.units)/3.6)::integer,updated_at=now();
    select normalized_points into v_total from public.party_contract_progress_v16 where instance_id=v_instance and objective_id='shared_effort';
    -- Re-evaluate every member at each settlement. Late qualifiers remain eligible after Platinum.
    insert into public.party_contract_reward_entitlements_v16(instance_id,account_id,reward_key,reward_json)
     select v_instance,mp.account_id,'tier:'||t.tier,jsonb_build_object('gold',t.gold,'tier',t.tier)
     from public.party_contract_member_progress_v16 mp cross join private.party_weekly_tiers_for_week_v1(v_week) t
     where mp.instance_id=v_instance and v_total>=t.target_points and mp.normalized_points>=t.personal_points
     on conflict(instance_id,account_id,reward_key) do nothing;
   end if;
   v_start:=v_next;
  end loop;
 end loop;
end $credit$;
revoke all on function public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz) to service_role;


-- ---------------------------------------------------------------------------------------------
-- Party path: once a day the party votes on one of three hidden ways forward.
-- A fork shows three signs; the node behind each is rolled here when the fork opens and is only
-- handed out once the vote is decided. What a fork offers depends on every earlier choice.
-- Mirrors weekly-party-path-v1.ts (sign table, cache and toll shares, bonus contract size).
-- ---------------------------------------------------------------------------------------------
create table if not exists private.party_event_path_forks_v1(
  event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
  day smallint not null check(day between 1 and 6),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  status text not null default 'open' check(status in ('open','resolved')),
  chosen_slot smallint check(chosen_slot between 1 and 3),
  node text check(node in ('contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite')),
  outcome jsonb,
  resolved_at timestamptz,
  primary key(event_id,day),
  check((status='open' and chosen_slot is null and node is null) or (status='resolved' and chosen_slot is not null and node is not null))
);
create table if not exists private.party_event_path_options_v1(
  event_id uuid not null,day smallint not null,
  slot smallint not null check(slot between 1 and 3),
  sign text not null check(sign in ('contract','cache','camp','danger','unknown')),
  node text not null check(node in ('contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite')),
  primary key(event_id,day,slot),
  unique(event_id,day,sign),
  foreign key(event_id,day) references private.party_event_path_forks_v1(event_id,day) on delete cascade
);
create table if not exists private.party_event_path_ballots_v1(
  event_id uuid not null,day smallint not null,
  account_id uuid not null references auth.users(id) on delete cascade,
  slot smallint not null check(slot between 1 and 3),
  cast_at timestamptz not null default now(),
  primary key(event_id,day,account_id),
  foreign key(event_id,day) references private.party_event_path_forks_v1(event_id,day) on delete cascade
);
alter table private.party_event_path_forks_v1 enable row level security;
alter table private.party_event_path_options_v1 enable row level security;
alter table private.party_event_path_ballots_v1 enable row level security;
revoke all on private.party_event_path_forks_v1,private.party_event_path_options_v1,private.party_event_path_ballots_v1 from public,anon,authenticated;
grant all on private.party_event_path_forks_v1,private.party_event_path_options_v1,private.party_event_path_ballots_v1 to service_role;

-- A repeatable roll from a text key: the same event, day and earlier choices always roll the same.
create or replace function private.party_event_path_roll_v1(p_key text)
returns integer language sql immutable set search_path='' as $$
  select ('x'||substr(md5(p_key),1,7))::bit(28)::integer
$$;
-- The node a sign hides for a roll of 0-99. Must match PARTY_EVENT_PATH_SIGN_TABLE.
create or replace function private.party_event_path_node_v1(p_sign text,p_roll integer)
returns text language sql immutable set search_path='' as $$
  select case p_sign
    when 'contract' then 'contract'
    when 'cache' then case when p_roll<75 then 'cache' else 'toll' end
    when 'camp' then case when p_roll<70 then 'camp' else 'shrine' end
    when 'danger' then case when p_roll<30 then 'plunder' when p_roll<60 then 'encounter' when p_roll<85 then 'ambush' else 'elite' end
    when 'unknown' then case when p_roll<20 then 'plunder' when p_roll<40 then 'ambush' when p_roll<55 then 'encounter' when p_roll<65 then 'elite'
      when p_roll<75 then 'shrine' when p_roll<83 then 'cache' when p_roll<90 then 'toll' when p_roll<97 then 'contract' else 'camp' end
  end
$$;

-- Opens today's fork for a running event, once the earlier ones are decided. Returns the day
-- opened, or null when there was nothing to open.
create or replace function private.party_event_path_open_v1(p_event_id uuid)
returns smallint language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_day smallint;
  v_path text;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' or now()<v_event.starts_at or now()>=v_event.ends_at then return null;end if;
  v_day:=(floor(extract(epoch from now()-v_event.starts_at)/86400)::integer+1)::smallint;
  -- Six forks, one a day; the seventh day has none: it is the day of the finale.
  if v_day>6 then return null;end if;
  if exists(select 1 from private.party_event_path_forks_v1 f where f.event_id=p_event_id and (f.day>=v_day or f.status='open')) then return null;end if;
  select coalesce(string_agg(f.day||'-'||f.chosen_slot,',' order by f.day),'') into v_path
  from private.party_event_path_forks_v1 f where f.event_id=p_event_id;
  insert into private.party_event_path_forks_v1(event_id,day,opens_at,closes_at)
  values(p_event_id,v_day,now(),least(v_event.ends_at,v_event.starts_at+make_interval(days=>v_day)));
  insert into private.party_event_path_options_v1(event_id,day,slot,sign,node)
  select p_event_id,v_day,(row_number() over(order by t.roll,t.sign))::smallint,t.sign,
    private.party_event_path_node_v1(t.sign,private.party_event_path_roll_v1(v_event.seed||':'||v_day||':'||v_path||':'||t.sign||':node')%100)
  from (select s.sign,private.party_event_path_roll_v1(v_event.seed||':'||v_day||':'||v_path||':'||s.sign) as roll
    from unnest(array['contract','cache','camp','danger','unknown']) as s(sign)
    order by (v_event.is_test and s.sign='danger') desc,2,1 limit 3) t;
  -- A test event always offers a fight: an encounter on odd days, an elite on even ones.
  if v_event.is_test then
    update private.party_event_path_options_v1 set node=case when v_day%2=1 then 'encounter' else 'elite' end
    where event_id=p_event_id and day=v_day and sign='danger';
  end if;
  return v_day;
end $$;

-- Decides a fork once every member has voted or its day is over, and applies what the chosen
-- node does during the week. Most votes win; a tie goes to the leader's choice, then the first path.
create or replace function private.party_event_path_resolve_v1(p_event_id uuid,p_day smallint,p_force boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_fork private.party_event_path_forks_v1%rowtype;
  v_order private.party_weekly_event_supply_orders_v2%rowtype;
  v_members integer;
  v_ballots integer;
  v_top integer;
  v_slot smallint;
  v_node text;
  v_kind text;
  v_target integer;
  v_delta integer;
  v_outcome jsonb:='{}'::jsonb;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found then return jsonb_build_object('resolved',false);end if;
  select * into v_fork from private.party_event_path_forks_v1 where event_id=p_event_id and day=p_day for update;
  if not found then return jsonb_build_object('resolved',false);end if;
  if v_fork.status='resolved' then return jsonb_build_object('resolved',true,'slot',v_fork.chosen_slot,'node',v_fork.node);end if;
  select count(*) into v_members from private.party_weekly_event_members_v2 m where m.event_id=p_event_id;
  select count(*),max(c.votes) into v_ballots,v_top from (
    select count(*) as votes from private.party_event_path_ballots_v1 b where b.event_id=p_event_id and b.day=p_day group by b.slot) c;
  select count(*) into v_ballots from private.party_event_path_ballots_v1 b where b.event_id=p_event_id and b.day=p_day;
  if not p_force and now()<v_fork.closes_at and v_ballots<v_members then return jsonb_build_object('resolved',false);end if;

  if v_top is null then
    -- Nobody voted: the trail picks for the party.
    v_slot:=(1+private.party_event_path_roll_v1(v_event.seed||':'||p_day||':nobody')%3)::smallint;
  else
    select b.slot into v_slot from private.party_event_path_ballots_v1 b
    where b.event_id=p_event_id and b.day=p_day
      and b.account_id=(select p.leader_account_id from public.parties p where p.id=v_event.party_id)
      and (select count(*) from private.party_event_path_ballots_v1 x where x.event_id=p_event_id and x.day=p_day and x.slot=b.slot)=v_top;
    if v_slot is null then
      select c.slot into v_slot from (select b.slot,count(*) as votes from private.party_event_path_ballots_v1 b
        where b.event_id=p_event_id and b.day=p_day group by b.slot) c where c.votes=v_top order by c.slot limit 1;
    end if;
  end if;
  select o.node into v_node from private.party_event_path_options_v1 o where o.event_id=p_event_id and o.day=p_day and o.slot=v_slot;

  if v_node='contract' then
    -- One extra contract at half the usual time. It can be filled in any stage.
    v_kind:=(array['combat','gathering','crafting','elite'])[1+private.party_event_path_roll_v1(v_event.seed||':'||p_day||':kind')%4];
    v_target:=greatest(60,private.party_event_contract_target_v1(v_kind,v_event.difficulty,v_event.member_count,v_event.stage)*50/100);
    insert into private.party_event_contracts_v1(event_id,stage,slot,kind,target_seconds)
    values(p_event_id,v_event.stage,(3+p_day)::smallint,v_kind,v_target) on conflict do nothing;
    v_outcome:=jsonb_build_object('kind',v_kind,'targetSeconds',v_target);
  elsif v_node in ('encounter','elite') then
    -- A fight. The Edge function fights it with the members' saved characters and records the result.
    v_outcome:=jsonb_build_object('pending',true,'tier',1+(p_day-1)/2+case when v_node='elite' then 2 else 0 end);
  elsif v_node in ('cache','toll') then
    -- The required order with the most still to deliver, this stage first.
    select * into v_order from private.party_weekly_event_supply_orders_v2 o
    where o.event_id=p_event_id and o.kind='required' and o.stage>=v_event.stage
      and o.target_quantity>greatest(o.donated_quantity,1)
    order by o.stage,(o.target_quantity-o.donated_quantity) desc,o.item_id limit 1 for update;
    if found and v_node='cache' then
      v_delta:=least(v_order.target_quantity-greatest(v_order.donated_quantity,1),ceil(v_order.target_quantity*40/100.0)::integer);
      update private.party_weekly_event_supply_orders_v2 set target_quantity=target_quantity-v_delta where id=v_order.id;
      v_outcome:=jsonb_build_object('itemId',v_order.item_id,'quantity',v_delta);
    elsif found then
      v_delta:=least(1000000-v_order.target_quantity,ceil(v_order.target_quantity*25/100.0)::integer);
      update private.party_weekly_event_supply_orders_v2 set target_quantity=target_quantity+v_delta where id=v_order.id;
      v_outcome:=jsonb_build_object('itemId',v_order.item_id,'quantity',v_delta);
    elsif v_node='cache' then
      -- Nothing left to lift: the party gets Event Points instead.
      update private.party_weekly_event_instances_v2 set event_points=least(target_points,event_points+3) where id=p_event_id;
      v_outcome:=jsonb_build_object('points',3);
    end if;
  end if;
  update private.party_event_path_forks_v1 set status='resolved',chosen_slot=v_slot,node=v_node,outcome=v_outcome,resolved_at=now()
  where event_id=p_event_id and day=p_day;
  return jsonb_build_object('resolved',true,'slot',v_slot,'node',v_node);
end $$;

create or replace function public.party_event_path_vote_server_v1(p_account_id uuid,p_event_id uuid,p_day integer,p_slot integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_event private.party_weekly_event_instances_v2%rowtype;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if p_day is null or p_day not between 1 and 6 or p_slot is null or p_slot not between 1 and 3 then raise exception 'PARTY_EVENT_PATH_INVALID';end if;
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or v_event.status<>'active' then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  if not exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=p_event_id and m.account_id=p_account_id) then
    raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;
  if not exists(select 1 from private.party_event_path_forks_v1 f
    where f.event_id=p_event_id and f.day=p_day and f.status='open' and now()<f.closes_at) then raise exception 'PARTY_EVENT_PATH_CLOSED';end if;
  insert into private.party_event_path_ballots_v1(event_id,day,account_id,slot) values(p_event_id,p_day::smallint,p_account_id,p_slot::smallint)
  on conflict(event_id,day,account_id) do update set slot=excluded.slot,cast_at=now();
  return private.party_event_path_resolve_v1(p_event_id,p_day::smallint)||jsonb_build_object('voted',true);
end $$;
-- An encounter waiting to be fought: the saved characters and what the fight needs. Read only.
create or replace function public.party_event_path_encounter_source_server_v1(p_event_id uuid,p_day integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_fork private.party_event_path_forks_v1%rowtype;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  select * into v_fork from private.party_event_path_forks_v1 where event_id=p_event_id and day=p_day;
  if v_event.id is null or v_fork.event_id is null or v_fork.status<>'resolved' or v_fork.node not in ('encounter','elite')
    or coalesce(v_fork.outcome->>'pending','')<>'true' then return jsonb_build_object('pending',false);end if;
  return jsonb_build_object('pending',true,'day',v_fork.day,'elite',v_fork.node='elite','family',v_event.family,
    'difficulty',v_event.difficulty,'seed',v_event.seed+coalesce((v_fork.outcome->>'attempt')::integer,0),
    'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,'savedFrom',v_event.starts_at,'savedUntil',now()+interval '2 minutes',
    'roster',(select coalesce(jsonb_agg(l.snapshot_json order by l.account_id),'[]'::jsonb)
      from private.party_event_boss_loadouts_v2 l where l.event_id=p_event_id));
end $$;
-- Writes an encounter's result once. A win pays the party Event Points here; the finale edge is
-- read from the fork by the finale lock. Points must match PARTY_EVENT_PATH_ENCOUNTER_POINTS.
create or replace function public.party_event_path_encounter_record_server_v1(p_event_id uuid,p_day integer,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_fork private.party_event_path_forks_v1%rowtype;
  v_fought boolean;
  v_won boolean;
  v_points integer:=0;
begin
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  select * into v_fork from private.party_event_path_forks_v1 where event_id=p_event_id and day=p_day for update;
  if v_event.id is null or v_fork.event_id is null or v_fork.status<>'resolved' or v_fork.node not in ('encounter','elite') then
    raise exception 'PARTY_EVENT_PATH_INVALID';end if;
  if coalesce(v_fork.outcome->>'pending','')<>'true' then return jsonb_build_object('alreadyRecorded',true);end if;
  if jsonb_typeof(p_result) is distinct from 'object' or jsonb_typeof(p_result->'fought') is distinct from 'boolean'
    or jsonb_typeof(p_result->'won') is distinct from 'boolean' or jsonb_typeof(p_result->'bossLeft') is distinct from 'number'
    or (p_result->>'bossLeft')::numeric not between 0 and 1000 or octet_length(p_result::text)>40000 then raise exception 'PARTY_EVENT_PATH_INVALID_RESULT';end if;
  v_fought:=(p_result->>'fought')::boolean;
  v_won:=v_fought and (p_result->>'won')::boolean;
  if (p_result->>'won')::boolean and (p_result->>'bossLeft')::numeric>0 then raise exception 'PARTY_EVENT_PATH_INVALID_RESULT';end if;
  -- In a test event a fight can be repeated; its Event Points are paid once.
  if v_won and v_event.status='active' and coalesce(v_fork.outcome->>'pointsPaid','')<>'true' then
    v_points:=case when v_fork.node='elite' then 5 else 3 end;
    update private.party_weekly_event_instances_v2 set event_points=least(target_points,event_points+v_points) where id=p_event_id;
  end if;
  update private.party_event_path_forks_v1 set outcome=jsonb_strip_nulls(jsonb_build_object('tier',(v_fork.outcome->>'tier')::integer,
    'fought',v_fought,'won',v_won,'points',nullif(v_points,0),'bossLeft',(p_result->>'bossLeft')::integer,
    'attempt',v_fork.outcome->'attempt','pointsPaid',case when v_event.is_test and (v_points>0 or v_fork.outcome->>'pointsPaid'='true') then true end,
    'durationMs',p_result->'durationMs','replay',case when v_fought then p_result->'replay' end))
  where event_id=p_event_id and day=p_day;
  return jsonb_build_object('alreadyRecorded',false,'won',v_won,'points',v_points);
end $$;
revoke all on function public.party_event_path_encounter_source_server_v1(uuid,integer),
  public.party_event_path_encounter_record_server_v1(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_path_encounter_source_server_v1(uuid,integer),
  public.party_event_path_encounter_record_server_v1(uuid,integer,jsonb) to service_role;
revoke all on function private.party_event_path_roll_v1(text),private.party_event_path_node_v1(text,integer),
  private.party_event_path_open_v1(uuid),private.party_event_path_resolve_v1(uuid,smallint,boolean),
  public.party_event_path_vote_server_v1(uuid,uuid,integer,integer) from public,anon,authenticated;
grant execute on function private.party_event_path_roll_v1(text),private.party_event_path_node_v1(text,integer),
  private.party_event_path_open_v1(uuid),private.party_event_path_resolve_v1(uuid,smallint,boolean),
  public.party_event_path_vote_server_v1(uuid,uuid,integer,integer) to service_role;

-- With the path in place the event start also opens the first fork, and the finale lock decides
-- any fork still open and hands the walked nodes to the resolver.
-- While testing is on, a tester always starts a test event and names its story in p_family.
create or replace function public.party_event_start_server_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb,p_family text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_party public.parties%rowtype;v_created jsonb;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if private.party_event_testing_for_v1(p_account_id) is distinct from (p_family is not null) then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  v_created:=private.party_event_create_v3(v_party.id,p_difficulty,p_seed,p_orders,p_family);
  -- The event's party contracts and its first fork are written with it. (The minute tick also does this, as a backstop.)
  if v_created->>'eventId' is not null then
    perform private.party_event_contracts_ensure_v1((v_created->>'eventId')::uuid);
    perform private.party_event_path_open_v1((v_created->>'eventId')::uuid);
  end if;
  return v_created||jsonb_build_object('memberIds',(select jsonb_agg(m.account_id order by m.account_id)
    from private.party_weekly_event_members_v2 m where m.event_id=(v_created->>'eventId')::uuid));
end $$;
revoke all on function public.party_event_start_server_v1(uuid,text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.party_event_start_server_v1(uuid,text,bigint,jsonb,text) to service_role;
create or replace function public.party_event_finale_lock_server_v1(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_locked jsonb;
begin
  v_locked:=private.party_event_boss_lock_roster_v2(p_event_id);
  perform private.party_event_path_resolve_v1(p_event_id,f.day,true)
  from private.party_event_path_forks_v1 f where f.event_id=p_event_id and f.status='open';
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
  return v_locked||jsonb_build_object('family',v_event.family,'difficulty',v_event.difficulty,'seed',v_event.seed+v_event.attempt,
    'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,'serverNow',now(),
    -- The database decides who may save when; the resolver only refuses a character from outside this event.
    'savedFrom',v_event.starts_at,'savedUntil',now()+interval '2 minutes',
    -- A fought encounter goes in as won or lost; one never fought changes nothing.
    'path',(select coalesce(jsonb_agg(case when f.node in ('encounter','elite') and (f.outcome->>'fought')='true'
        then f.node||case when (f.outcome->>'won')='true' then '_won' else '_lost' end else f.node end order by f.day),'[]'::jsonb)
      from private.party_event_path_forks_v1 f
      where f.event_id=p_event_id and f.status='resolved'),
    'orders',(select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('stage',o.stage,'kind',o.kind,'preparation',o.preparation,
      'itemId',o.item_id,'category',o.category,'tier',o.tier,'quantity',o.target_quantity,
      'estimatedGatherSeconds',o.estimated_gather_seconds,'donatedQuantity',o.donated_quantity))
      order by o.stage,o.kind,o.item_id),'[]'::jsonb)
      from private.party_weekly_event_supply_orders_v2 o where o.event_id=p_event_id));
end $$;

-- The minute tick. Does nothing at all while the event switch is off.
create or replace function private.party_event_tick_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_week timestamptz;
  v_live record;
  v_credit jsonb;
  v_contracts jsonb;
  v_dungeons integer:=0;
  v_expired integer;
  v_failed integer:=0;
  v_honoured integer:=0;
  v_titled boolean:=false;
  -- Every minute the last hour is read; twice an hour the whole week, for anything left behind.
  v_since interval:=case when extract(minute from now())::integer%30=0 then interval '8 days' else interval '1 hour' end;
begin
  if not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then return jsonb_build_object('skipped',true);end if;
  -- Closed with private.live_mode_close_v1: everything waits as it is until it opens again.
  if private.party_event_access_v1()='closed' then return jsonb_build_object('skipped',true,'closed',true);end if;
  -- Titles are written into saved games, so they get a pass of their own, with no event locked.
  for v_week in
    select distinct e.event_starts_at from private.party_event_boss_leaderboard_entries_v2 e
    where not e.is_test and now()>=e.event_starts_at+interval '9 days'
      and not exists(select 1 from private.party_event_honour_runs_v1 h where h.event_starts_at=e.event_starts_at)
  loop
    begin
      v_honoured:=v_honoured+private.party_event_award_honours_v1(v_week);v_titled:=true;
    exception when others then raise warning 'party_event_award_honours_v1 failed: %',sqlstate;end;
  end loop;
  if v_titled then return jsonb_build_object('skipped',false,'honoured',v_honoured);end if;
  -- Another pass is busy: the next minute does this one's work as well.
  if not pg_try_advisory_xact_lock(hashtextextended('party-event-pass',0)) then return jsonb_build_object('skipped',true,'busy',true);end if;
  -- Testing that ran out closes everything it had opened; an event opened to everyone ends every test event.
  if not private.party_event_testing_on_v1() then
    update private.party_weekly_event_instances_v2 set status='cancelled' where is_test and status='active';
    if private.party_event_access_v1()='accounts' and exists(select 1 from private.party_event_testing_v1 where id=1 and enabled) then
      update private.party_event_testing_v1 set enabled=false,updated_at=now() where id=1;
      update private.party_weekly_event_gate_v2 set enabled=false,updated_at=now() where id=1;
      update private.party_event_leaderboard_gate_v2 set enabled=false,updated_at=now() where id=1;
      update public.party_sigil_shop_settings_v1 set enabled=false,updated_at=now() where singleton;
      return jsonb_build_object('skipped',true,'testingEnded',true);
    end if;
  end if;
  -- Completed dungeons, verified hunts, gathering and crafting become Event Points.
  begin
    v_dungeons:=private.party_event_capture_dungeons_v1(least(v_since,interval '1 day'));
  exception when others then raise warning 'party_event_capture_dungeons_v1 failed: %',sqlstate;end;
  v_credit:=private.party_event_activity_process_v1(500,v_since);
  -- The same play fills the party contracts of the stage each event is in.
  perform private.party_event_contracts_ensure_v1(i.id) from private.party_weekly_event_instances_v2 i
  where i.status='active' and now()>=i.starts_at and now()<i.ends_at
    and not exists(select 1 from private.party_event_contracts_v1 c where c.event_id=i.id);
  v_contracts:=private.party_event_contracts_process_v1(500,v_since);
  -- Keep every running event moving: decide and open the forks of the party path, then advance any
  -- stage whose points and supplies are in. One event that fails does not hold up the others.
  for v_live in
    select i.id from private.party_weekly_event_instances_v2 i
    where i.status='active' and now()>=i.starts_at and now()<i.ends_at order by i.id
  loop
    begin
      perform private.party_event_path_resolve_v1(v_live.id,f.day)
      from private.party_event_path_forks_v1 f where f.event_id=v_live.id and f.status='open';
      perform private.party_event_path_open_v1(v_live.id);
      perform private.party_weekly_event_maybe_advance_v2(v_live.id);
    exception when others then
      v_failed:=v_failed+1;raise warning 'party_event_tick_v1 event step failed: %',sqlstate;
    end;
  end loop;
  -- The finale is fought when a member opens the event. One without two saved characters closes
  -- after three days; one that is ready waits four weeks for its party.
  update private.party_weekly_event_instances_v2 i set status='expired'
  where i.status='active' and now()>=i.ends_at+interval '3 days'
    and not exists(select 1 from private.party_event_boss_results_v2 r where r.event_id=i.id)
    and (now()>=i.ends_at+interval '28 days' or (select count(*) from private.party_event_boss_loadouts_v2 l where l.event_id=i.id)<2);
  get diagnostics v_expired=row_count;
  -- Play records older than an event can still use are cleared, once an hour.
  if extract(minute from now())::integer=43 then
    delete from public.social_contribution_outbox where status='processed' and created_at<now()-interval '15 days'
      and (source_event_id like 'party-event-play:%' or source_event_id like 'party-event-run:%');
  end if;
  return jsonb_build_object('skipped',false,'dungeons',v_dungeons,'credit',v_credit,'contracts',v_contracts,'failed',v_failed,'expired',v_expired,'honoured',v_honoured);
end $$;
revoke all on function private.party_event_tick_v1() from public,anon,authenticated;
grant execute on function private.party_event_tick_v1() to service_role;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    if exists(select 1 from cron.job where jobname='veldryn-party-events-v1') then
      perform cron.unschedule('veldryn-party-events-v1');
    end if;
    perform cron.schedule('veldryn-party-events-v1','* * * * *','select private.party_event_tick_v1()');
  end if;
end $$;


-- ---------------------------------------------------------------------------------------------
-- The event's flag in the social answer.
-- The app already asks public.social_notification_snapshot_v1 for its badges. The Party Event's
-- "needs you" flag rides along, so the dot costs no request of its own.
-- ---------------------------------------------------------------------------------------------
-- True when the caller's event has something with a deadline waiting for them: an open fork of the
-- party path without their vote, or a reward not yet collected. Reads only; it says nothing about
-- anyone but the caller. Mirrors partyEventNeedsAttention in the app.
create or replace function public.party_event_attention_v1()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_uid uuid:=auth.uid();
  v_enabled boolean:=false;
  v_event private.party_weekly_event_instances_v2%rowtype;
begin
  if v_uid is null then raise exception 'authentication_required';end if;
  v_enabled:=private.party_event_open_for_v1(v_uid);
  if not coalesce(v_enabled,false) then return jsonb_build_object('released',false,'attention',false);end if;
  -- The same event the status shows: the latest one this account is enrolled in.
  select i.* into v_event from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=v_uid and i.status<>'cancelled' and (not i.is_test or private.party_event_testing_for_v1(v_uid))
  order by m.joined_at desc,i.starts_at desc limit 1;
  if v_event.id is null then return jsonb_build_object('released',true,'attention',false);end if;
  return jsonb_build_object('released',true,'attention',
    exists(select 1 from private.party_weekly_event_reward_entitlements_v2 r
      where r.event_id=v_event.id and r.account_id=v_uid and r.status<>'granted')
    -- The finale is fought when a member opens the event, so a due one asks for a visit.
    or (v_event.status='active' and now()>=v_event.ends_at+interval '1 hour'
      and (select count(*) from private.party_event_boss_loadouts_v2 l where l.event_id=v_event.id)>=2)
    or (v_event.status='active' and now()>=v_event.starts_at and now()<v_event.ends_at
      and exists(select 1 from private.party_event_path_forks_v1 f
        where f.event_id=v_event.id and f.status='open'
          and not exists(select 1 from private.party_event_path_ballots_v1 b
            where b.event_id=f.event_id and b.day=f.day and b.account_id=v_uid))));
end $$;
revoke all on function public.party_event_attention_v1() from public,anon,service_role;
grant execute on function public.party_event_attention_v1() to authenticated;

-- The social answer as before (20261130093130), plus 'partyEvent'. A failed read leaves its key
-- null, so the app keeps what it had instead of clearing a badge.
create or replace function public.social_notification_snapshot_v1()
returns jsonb language plpgsql security invoker set search_path='' as $function$
declare
 v_incoming bigint;
 v_invites jsonb;
 v_chat jsonb;
 v_party_event jsonb;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 begin
  select count(*) into v_incoming from public.friend_request_list() r where r.direction='incoming';
 exception when others then
  raise warning 'social_notification_snapshot_v1 friend count failed: %', sqlstate;
 end;
 begin
  v_invites := public.social_invitation_state_v1();
 exception when others then
  raise warning 'social_notification_snapshot_v1 invitation state failed: %', sqlstate;
 end;
 begin
  v_chat := public.social_chat_attention_state_v1();
 exception when others then
  raise warning 'social_notification_snapshot_v1 chat attention failed: %', sqlstate;
 end;
 begin
  v_party_event := public.party_event_attention_v1();
 exception when others then
  raise warning 'social_notification_snapshot_v1 party event attention failed: %', sqlstate;
 end;
 return jsonb_build_object('incoming',v_incoming,'invites',v_invites,'chat',v_chat,'partyEvent',v_party_event);
end;
$function$;
revoke all on function public.social_notification_snapshot_v1() from public,anon,service_role;
grant execute on function public.social_notification_snapshot_v1() to authenticated;

commit;
