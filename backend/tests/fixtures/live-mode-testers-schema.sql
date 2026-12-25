-- The tables migration 20261224165000 reads, with the columns and checks production has (read on 2026-12-24).
create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
create schema auth;create schema private;
create table auth.users(id uuid primary key);
create table public.characters(id uuid primary key default gen_random_uuid(),account_id uuid not null references auth.users(id) on delete cascade,name text not null check(char_length(name) between 2 and 20),
  class_id text not null,level integer not null default 1 check(level>=1),xp bigint not null default 0,gold bigint not null default 0 check(gold>=0),equipment jsonb not null default '{}',profile_title text,
  profile_background_id text not null default 'asterfall-night',created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(account_id,name));
create table public.character_wallets(character_id uuid primary key references public.characters(id) on delete cascade,gold bigint not null default 0 check(gold>=0),updated_at timestamptz not null default now());
create table public.player_profiles(account_id uuid primary key references auth.users(id) on delete cascade,display_name text,profile_title text,profile_background_id text not null default 'asterfall-night',
  updated_at timestamptz not null default now(),active_character_id uuid references public.characters(id) on delete set null,social_name text);
create unique index player_profiles_social_name on public.player_profiles(lower(social_name));
create table public.parties(id uuid primary key default gen_random_uuid(),leader_character_id uuid,leader_account_id uuid,status text not null default 'forming',
  short_name text check(short_name is null or short_name ~ '^[A-Z]{3,5}$'));
create unique index parties_short_name on public.parties(short_name) where status<>'disbanded';
create table public.party_members(party_id uuid not null references public.parties(id) on delete cascade,character_id uuid not null references public.characters(id),account_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'damage',joined_at timestamptz not null default now(),left_at timestamptz,primary key(party_id,character_id));
create table public.online_game_states(account_id uuid primary key references auth.users(id) on delete cascade,character_id uuid unique references public.characters(id),state jsonb,
  revision bigint not null default 0 check(revision>=0),updated_at timestamptz not null default now());
create table public.ops_remote_config(config_key text primary key check(config_key ~ '^[a-z][a-z0-9_.:-]{2,119}$'),category text not null default 'general',label text not null,description text not null default '',
  value_type text not null check(value_type in ('boolean','integer','number','string','json')),default_value jsonb not null,current_value jsonb not null,enabled boolean not null default true,
  exposure text not null default 'server_only' check(exposure in ('server_only','client_safe')),risk_tier text not null default 'medium' check(risk_tier in ('low','medium','critical')),live_change_safe boolean not null default true,
  rollout_percent numeric(5,2) not null default 100,active_from timestamptz,active_until timestamptz,constraints_json jsonb not null default '{}',notes text not null default '',updated_by uuid references auth.users(id),updated_at timestamptz not null default now());
create table private.reward_inbox_v1(id uuid primary key default gen_random_uuid(),account_id uuid not null references auth.users(id) on delete cascade,source_key text not null,
  source_kind text not null check(source_kind in ('party','guild','dungeon','gift')),source_id uuid not null,title text not null,body text not null default '',attachments jsonb not null default '[]',
  created_at timestamptz not null default now(),claimed_at timestamptz,unique(account_id,source_key));
alter table public.online_game_states enable row level security;alter table public.ops_remote_config enable row level security;
