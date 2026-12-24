-- Disposable PostgreSQL only: creates the tables it needs, then prunes them.
-- Run from the repository root with psql -v ON_ERROR_STOP=1.
\set QUIET on
do $$ declare r text; begin foreach r in array array['anon','authenticated','service_role'] loop
  if not exists(select 1 from pg_roles where rolname=r) then execute 'create role '||r; end if; end loop; end $$;
create schema cron; create table cron.job(jobname text primary key,schedule text,command text);
create table public.expedition_runs(id int primary key,status text,coop_mode text,completed_at timestamptz);
create table public.coop_outbox(run_id int references public.expedition_runs(id));
create table public.coop_run_client_snapshots(run_id int references public.expedition_runs(id));
create table public.coop_node_results(run_id int references public.expedition_runs(id));
create table public.coop_run_private_state(run_id int references public.expedition_runs(id),state_json jsonb);
create table public.coop_idempotency_receipts(id int,created_at timestamptz);
create table public.coop_due_jobs(id int,status text,due_at timestamptz);
\ir ../migrations/20261221094500_coop_runtime_retention_v1.sql
\ir ../migrations/20261224130000_coop_retention_keeps_unclaimed_event_rewards_v1.sql

insert into public.expedition_runs values
 (1,'completed','qmode',now()-interval '90 days'),
 (2,'completed','event',now()-interval '90 days'),  -- reward not collected
 (3,'completed','event',now()-interval '90 days'),  -- reward collected
 (4,'failed','event',now()-interval '90 days'),     -- pending, but nothing to collect
 (5,'active','qmode',null),
 (6,'completed','qmode',now()-interval '13 days'),
 (7,'completed',null,now()-interval '90 days'),
 (8,'abandoned','qmode',now()-interval '20 days');
insert into public.coop_outbox select id from public.expedition_runs;
insert into public.coop_run_client_snapshots select id from public.expedition_runs;
insert into public.coop_node_results select id from public.expedition_runs;
insert into public.coop_run_private_state select id,case id when 3 then '{"run":{"settlement":"claimed"}}'
  when 2 then '{"run":{"settlement":"pending"}}' when 4 then '{"run":{"settlement":"pending"}}' else '{"run":{}}' end::jsonb
  from public.expedition_runs;
insert into public.coop_idempotency_receipts values(1,now()-interval '15 days'),(2,now()-interval '13 days');
insert into public.coop_due_jobs values(1,'complete',now()-interval '15 days'),(2,'pending',now()-interval '15 days'),
  (3,'leased',now()-interval '15 days'),(4,'complete',now()-interval '13 days');

create function pg_temp.left_in(t text,c text default 'run_id') returns text language plpgsql as $$
declare v text; begin execute format('select string_agg(%1$I::text,'','' order by %1$I) from public.%2$I',c,t) into v; return v; end $$;
create function pg_temp.ok(actual text,expected text,label text) returns void language plpgsql as $$
begin if actual is distinct from expected then raise exception 'COOP_RETENTION_FAILED: %: % instead of %',label,actual,expected; end if; end $$;

-- A batch limit is respected per table.
select pg_temp.ok(private.prune_coop_runtime_v1(interval '14 days',1)->>'coop_outbox','1','one row per batch');
do $$ begin for i in 1..8 loop perform private.prune_coop_runtime_v1(interval '14 days',1); end loop; end $$;
select pg_temp.ok(pg_temp.left_in('coop_outbox'),'5,6','event stream');
select pg_temp.ok(pg_temp.left_in('coop_run_client_snapshots'),'2,5,6','snapshots keep the uncollected reward');
select pg_temp.ok(pg_temp.left_in('coop_idempotency_receipts','id'),'2','receipts by age');
select pg_temp.ok(pg_temp.left_in('coop_due_jobs','id'),'2,3,4','only old finished jobs');
select pg_temp.ok(pg_temp.left_in('coop_node_results')||' '||pg_temp.left_in('coop_run_private_state'),
  '1,2,3,4,5,6,7,8 1,2,3,4,5,6,7,8','run evidence is not touched by the hourly job');

-- Collected at last: nothing left to protect.
update public.coop_run_private_state set state_json='{"run":{"settlement":"claimed"}}' where run_id=2;
select private.prune_coop_runtime_v1(interval '14 days',10) \g /dev/null
select pg_temp.ok(pg_temp.left_in('coop_run_client_snapshots'),'5,6','a collected reward is pruned');
update public.coop_run_private_state set state_json='{"run":{"settlement":"pending"}}' where run_id=2;

-- Run evidence waits for the 2026 Chronicle.
insert into cron.job values('veldryn-remembrance-2026-chronicle-finalize','*/5 * 31 12 *','x');
do $$ begin
  begin perform private.prune_coop_run_evidence_v1(interval '45 days',100);
  exception when others then perform pg_temp.ok(sqlerrm,'remembrance_2026_chronicle_pending','chronicle guard'); return; end;
  raise exception 'COOP_RETENTION_FAILED: evidence pruned before the Chronicle';
end $$;
delete from cron.job;
select private.prune_coop_run_evidence_v1(interval '45 days',100) \g /dev/null
select pg_temp.ok(pg_temp.left_in('coop_run_private_state'),'2,5,6,8','evidence keeps the uncollected reward');
select pg_temp.ok(pg_temp.left_in('coop_node_results'),'5,6,8','room results');
do $$ begin
  perform pg_temp.ok((has_function_privilege('anon','private.prune_coop_runtime_v1(interval,integer)','execute')
    or has_function_privilege('authenticated','private.prune_coop_run_evidence_v1(interval,integer)','execute'))::text,'false','clients cannot prune');
end $$;
\echo 'coop retention PASS'
