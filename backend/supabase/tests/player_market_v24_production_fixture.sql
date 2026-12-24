-- ONLY for a disposable local PostgreSQL. NEVER deploy. Load after player_market_concurrency_bootstrap_ci_v6.sql.
--
-- What production adds to the small CI bootstrap and what the Market has to live with there: Supabase's default
-- function grants, the settings table, the signed-in user of a request, and the triggers of the save and the
-- character row. The trigger bodies are the ones production runs (checked 24 December 2026).
create schema if not exists private;
alter default privileges in schema public grant execute on functions to anon,authenticated,service_role;
grant usage on schema public to anon,authenticated,service_role;

create or replace function auth.uid() returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
grant usage on schema auth to anon,authenticated,service_role;

create table public.ops_remote_config(
 config_key text primary key check(config_key ~ '^[a-z][a-z0-9_.:-]{2,119}$'),category text not null default 'general',label text not null,
 description text not null default '',value_type text not null check(value_type in('boolean','integer','number','string','json')),
 default_value jsonb not null,current_value jsonb not null,enabled boolean not null default true,
 exposure text not null default 'server_only' check(exposure in('server_only','client_safe')),risk_tier text not null default 'medium' check(risk_tier in('low','medium','critical')),
 live_change_safe boolean not null default true,rollout_percent numeric(5,2) not null default 100 check(rollout_percent between 0 and 100),
 rollout_seed text not null default gen_random_uuid()::text,active_from timestamptz,active_until timestamptz,constraints_json jsonb not null default '{}'::jsonb,
 notes text not null default '',updated_by uuid references auth.users(id),updated_at timestamptz not null default now(),
 check(active_until is null or active_from is null or active_until>active_from));
alter table public.ops_remote_config enable row level security;
alter table public.online_game_states enable row level security;
alter table public.characters enable row level security;

create or replace function public.protect_online_character_v1() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_id uuid;
begin
 v_id:=coalesce(to_jsonb(new)->>case when tg_table_name='characters' then 'id' else 'character_id' end,to_jsonb(old)->>case when tg_table_name='characters' then 'id' else 'character_id' end)::uuid;
 if exists(select 1 from public.online_game_states g join public.characters c on c.account_id=g.account_id where c.id=v_id)
  and coalesce(current_setting('request.jwt.claim.role',true),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role'),'') in ('anon','authenticated') then
  if tg_table_name='characters' and tg_op='UPDATE' then
   if auth.uid() is not null and auth.uid()::text=to_jsonb(new)->>'account_id'
    and (to_jsonb(new)-'gold'-'updated_at')=(to_jsonb(old)-'gold'-'updated_at')
    and (to_jsonb(new)->>'gold')::bigint>(to_jsonb(old)->>'gold')::bigint
    and (to_jsonb(new)->>'gold')::bigint-(to_jsonb(old)->>'gold')::bigint<=2500
    and exists(select 1 from public.online_game_states g join public.character_wallets w on w.character_id=g.character_id
      where g.account_id=auth.uid() and g.character_id=v_id and g.state#>>'{character,id}'=v_id::text
      and g.state#>>'{character,gold}'=to_jsonb(new)->>'gold' and w.gold=(to_jsonb(new)->>'gold')::bigint)
   then return new; end if;
  end if;
  raise exception 'use_authoritative_gameplay';
 end if;
 if tg_op='DELETE' then return old;else return new;end if;
end $function$;
create trigger protect_online_character before insert or delete or update on public.characters for each row execute function public.protect_online_character_v1();

create or replace function public.guard_chapter_one_region_travel_v1() returns trigger language plpgsql set search_path to '' as $function$
declare
 v_destination text:=new.state->>'currentRegionId';v_prior text;v_defeated jsonb:=coalesce(new.state->'defeatedBossIds','[]'::jsonb);
begin
 if v_destination is null or v_destination not in ('SUNSCAR','FROSTMARCH','ASHLANDS') then return new;end if;
 if tg_op='UPDATE' then
  v_prior:=old.state->>'currentRegionId';
  if v_prior is not distinct from v_destination then return new;end if;
 end if;
 if jsonb_typeof(v_defeated)<>'array' or not (v_defeated ? 'FALLEN_KNIGHT') then raise exception 'Defeat the Fallen Knight before travelling to %',v_destination using errcode='P0001';end if;
 return new;
end $function$;
create trigger online_game_states_chapter_one_travel_gate_v1 before insert or update of state on public.online_game_states for each row execute function public.guard_chapter_one_region_travel_v1();

-- Stands for the three scouting guards: the parts of the save they own must come through a Market write untouched.
create function private.fixture_scouting_guard() returns trigger language plpgsql set search_path to '' as $function$
begin
 perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('scouting-hosted-cutover-v1',0));
 if tg_op='UPDATE' and (new.state#>'{account,explorationProgress}' is distinct from old.state#>'{account,explorationProgress}'
  or new.state#>'{account,companionAssignments}' is distinct from old.state#>'{account,companionAssignments}' or new.state->'activity' is distinct from old.state->'activity')
 then raise exception 'SCOUTING_ACCOUNT_PROJECTION_DRIFT';end if;
 return new;
end $function$;
create trigger scouting_account_projection_guard_v1 before insert or update of state on public.online_game_states for each row execute function private.fixture_scouting_guard();

-- What the shared tester list and its refund read besides the save (migration 20261224165000).
alter table public.characters add column level integer not null default 1,add column xp bigint not null default 0,add column equipment jsonb not null default '{}',add column profile_title text,
 add column profile_background_id text not null default 'asterfall-night',add column created_at timestamptz not null default now();
create table public.player_profiles(account_id uuid primary key references auth.users(id) on delete cascade,display_name text,profile_title text,profile_background_id text not null default 'asterfall-night',
 updated_at timestamptz not null default now(),active_character_id uuid references public.characters(id) on delete set null,social_name text);
create table public.parties(id uuid primary key default gen_random_uuid(),leader_character_id uuid,leader_account_id uuid,status text not null default 'forming',short_name text);
create table public.party_members(party_id uuid not null references public.parties(id) on delete cascade,character_id uuid not null references public.characters(id),account_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'damage',joined_at timestamptz not null default now(),left_at timestamptz,primary key(party_id,character_id));
create table private.reward_inbox_v1(id uuid primary key default gen_random_uuid(),account_id uuid not null references auth.users(id) on delete cascade,source_key text not null,source_kind text not null,source_id uuid not null,
 title text not null,body text not null default '',attachments jsonb not null default '[]',created_at timestamptz not null default now(),claimed_at timestamptz,unique(account_id,source_key));
