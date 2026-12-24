-- Disposable PostgreSQL only. The production tables the leaderboard migration
-- reads, reduced to the columns it uses, with the same types and keys.
create role anon; create role authenticated; create role service_role;
create schema private; create schema auth; create schema cron;
create table auth.users(id uuid primary key,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
create table public.characters(id uuid primary key,account_id uuid not null references auth.users(id) on delete cascade);
create index characters_account_id_idx on public.characters(account_id);
create table public.online_game_states(account_id uuid primary key references auth.users(id) on delete cascade,
  character_id uuid unique references public.characters(id),state jsonb,revision bigint not null default 0,updated_at timestamptz not null default now());
create table public.player_profiles(account_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,profile_visibility text not null default 'public');
create table public.player_blocks(blocker_id uuid,blocked_id uuid,primary key(blocker_id,blocked_id));
create table public.guilds(id uuid primary key,name text not null,tag text,tag_color_id text not null default 'x',level integer not null,xp bigint not null);
create table public.guild_members(guild_id uuid references public.guilds(id) on delete cascade,
  account_id uuid references auth.users(id) on delete cascade,primary key(guild_id,account_id));
create table public.echo_profiles(id uuid primary key default gen_random_uuid(),character_id uuid not null references public.characters(id),
  profile_version integer not null,loadout_snapshot jsonb not null,published_at timestamptz not null default now(),unique(character_id,profile_version));
create table public.expedition_runs(id uuid primary key,expedition_id text not null,tier smallint not null,status text not null,
  created_at timestamptz not null,completed_at timestamptz);
create table public.coop_reward_entitlements(id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.expedition_runs(id) on delete cascade,
  recipient_account_id uuid not null references auth.users(id) on delete cascade,
  entitlement_kind text not null,reward_stage text not null,unique(run_id,recipient_account_id,entitlement_kind,reward_stage));
create table private.staff_stub(account_id uuid primary key);
create function private.is_staff_account_v1(uuid) returns boolean language sql stable as
  'select exists(select 1 from private.staff_stub where account_id=$1)';
create function private.player_badges_v1(uuid) returns jsonb language sql stable as 'select null::jsonb';
-- v2 stand-in: only its board list matters here.
create function public.rankings_board_server_v2(p_requester uuid,p_board text,p_limit integer,p_offset integer)
returns jsonb language plpgsql as $$ begin
  if p_board not in ('arena_rating','arena_wins') then raise exception 'INVALID_RANKING_BOARD'; end if;
  return jsonb_build_object('board',p_board,'entries','[]'::jsonb,'prestigeOnly',true);
end $$;
create table cron.job(jobname text primary key,schedule text,command text);
create function cron.schedule(text,text,text) returns bigint language sql as
  'insert into cron.job values($1,$2,$3) on conflict(jobname) do update set schedule=excluded.schedule,command=excluded.command returning 1::bigint';
