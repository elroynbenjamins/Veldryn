-- Disposable Postgres fixture. Never run on hosted staging or production.
-- Models the already deployed ledger contracts; exact hosted-schema assertions
-- are also run separately in rollback transactions.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,created_at timestamptz not null,raw_app_meta_data jsonb);
create table public.online_game_states(account_id uuid);
create table public.player_activity_daily(account_id uuid references auth.users(id) on delete cascade,activity_date date,first_seen_at timestamptz,last_seen_at timestamptz,primary key(account_id,activity_date));
create table public.server_action_receipts(account_id uuid);
create table public.scouting_assignments_v1(account_id uuid);
create table public.expedition_runs(id uuid);
create table public.coop_run_private_state(run_id uuid);
create table public.coop_reward_entitlements(run_id uuid);
create table public.coop_node_results(run_id uuid);
create function private.remembrance_eligible_receipt_account_2026(p_account uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_account and coalesce(u.raw_app_meta_data->>'admin_qa','false')<>'true'
 and not(coalesce(u.raw_app_meta_data->'roles','[]'::jsonb)?'admin_qa'));
$$;
create table private.remembrance_2026_capture(singleton boolean primary key,tracked_since timestamptz,backfilled_at timestamptz);
create table private.remembrance_2026_food_capture (like private.remembrance_2026_capture including all);
create table private.remembrance_2026_dungeon_capture (like private.remembrance_2026_capture including all);
create table private.remembrance_2026_scouting_capture (like private.remembrance_2026_capture including all);
create table private.remembrance_2026_extended_meta(singleton boolean primary key,duration_tracked_since timestamptz,crafting_tracked_since timestamptz,backfilled_at timestamptz,progress_seeded_at timestamptz);
create table private.remembrance_2026_skill_capture(singleton boolean primary key,seeded_at timestamptz);
insert into private.remembrance_2026_capture values(true,'2026-11-24','2026-12-01');
insert into private.remembrance_2026_food_capture values(true,'2026-11-25','2026-12-02');
insert into private.remembrance_2026_dungeon_capture values(true,'2026-12-11','2026-12-11');
insert into private.remembrance_2026_scouting_capture values(true,'2026-12-11','2026-12-11');
insert into private.remembrance_2026_extended_meta values(true,'2026-12-04','2026-12-04','2026-12-11','2026-12-11');
insert into private.remembrance_2026_skill_capture values(true,'2026-12-11');
create table private.remembrance_2026_receipt_totals(account_id uuid references auth.users(id) on delete cascade,action text,receipt_id text,settled_at timestamptz,monsters bigint,ore bigint,wood bigint,fish bigint,herbs bigint,primary key(account_id,action,receipt_id));
create table private.remembrance_2026_food_receipts(account_id uuid references auth.users(id) on delete cascade,action text,receipt_id text,settled_at timestamptz,portions bigint,primary key(account_id,action,receipt_id));
create table private.remembrance_2026_extended_receipts(account_id uuid references auth.users(id) on delete cascade,receipt_id text,settled_at timestamptz check(settled_at>='2026-01-01' and settled_at<'2026-12-31'),durations_ms jsonb check(jsonb_typeof(durations_ms)='object'),crafting_actions bigint check(crafting_actions>=0),primary key(account_id,receipt_id));
create table private.remembrance_2026_extended_progress(account_id uuid primary key references auth.users(id) on delete cascade,revision bigint,observed_at timestamptz check(observed_at<'2026-12-31'),metrics jsonb check(jsonb_typeof(metrics)='object'));
create table private.remembrance_2026_skill_observations(like private.remembrance_2026_extended_progress including all);
create table private.remembrance_2026_dungeon_runs(account_id uuid references auth.users(id) on delete cascade,run_id uuid,completed_at timestamptz check(completed_at>='2026-01-01' and completed_at<'2026-12-31'),primary key(account_id,run_id));
create table private.remembrance_2026_scouting_claims(account_id uuid references auth.users(id) on delete cascade,assignment_id uuid,kind text check(kind in ('route','survey','camp','practice')),settled_at timestamptz check(settled_at>='2026-01-01' and settled_at<'2026-12-31'),primary key(account_id,assignment_id));
create table private.remembrance_chronicle_snapshots(account_id uuid references auth.users(id) on delete cascade,season_year integer,cutoff_at timestamptz,account_created_at timestamptz,captured_at timestamptz,metrics jsonb,primary key(account_id,season_year));
\ir chronicle-2026-extended-finalizer-candidate.sql
begin;
\ir chronicle-2026-extended-finalizer-assertions.sql
rollback;
-- Keep the isolated writer at a simulated post-cutoff clock for two-session tests.
do $$declare definition text;begin
 definition:=pg_get_functiondef('private.finalize_remembrance_chronicle_2026()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2026-12-31 00:01:00+00'')');
end $$;
select 'PASS: extended Chronicle fixture, pre-cutoff guards, historic dungeon dedupe, scouting kinds, QA, immutable retry and ACL';
