-- DISPOSABLE CI DATABASE ONLY. The schemas below intentionally match only the
-- columns used by the candidates. Never run this script against Supabase.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema private;
create table auth.users(
 id uuid primary key, created_at timestamptz not null, raw_app_meta_data jsonb not null default '{}'::jsonb
);
create table public.server_action_receipts(
 account_id uuid not null references auth.users(id) on delete cascade,
 action text not null,idempotency_key text not null,response jsonb not null,created_at timestamptz not null,
 primary key(account_id,action,idempotency_key)
);
insert into auth.users(id,created_at,raw_app_meta_data) values
 ('00000000-0000-4000-8000-000000000001','2026-10-25 00:00+00','{}'),
 ('00000000-0000-4000-8000-000000000002','2026-11-20 00:00+00','{}'),
 ('00000000-0000-4000-8000-000000000003','2026-11-20 00:00+00','{"admin_qa":true}'),
 ('00000000-0000-4000-8000-000000000004','2026-12-31 00:00+00','{}');
insert into public.server_action_receipts values
 ('00000000-0000-4000-8000-000000000001','online_game_v1','old-ore','{"result":{"activity":{"kind":"mining"},"reward":{"items":[{"itemId":"COPPER_ORE","quantity":5}]}}}','2026-11-24 00:00+00'),
 ('00000000-0000-4000-8000-000000000003','online_game_v1','qa-old','{"result":{"activity":{"kind":"mining"},"reward":{"items":[{"itemId":"COPPER_ORE","quantity":99}]}}}','2026-11-24 00:00+00');
\ir chronicle-2026-storage-candidate.sql
\ir chronicle-2026-storage-candidate-tests.sql

-- The install commits before historical recovery; live receipts are captured immediately.
do $$begin
 if (select count(*) from private.remembrance_2026_receipt_totals)<>0 then raise exception 'installation unexpectedly scanned historical receipts';end if;
 if (select backfilled_at from private.remembrance_2026_capture where singleton) is not null then raise exception 'backfill marked complete too soon';end if;
end $$;
insert into public.server_action_receipts values
 ('00000000-0000-4000-8000-000000000001','online_game_v1','new-fish','{"result":{"activity":{"kind":"fishing"},"reward":{"items":[{"itemId":"SILVERFIN","quantity":7}]}}}','2026-11-30 00:00+00');
do $$begin
 if (select count(*) from private.remembrance_2026_receipt_totals)<>1 then raise exception 'live trigger unavailable before backfill';end if;
 if private.backfill_remembrance_2026()<>1 then raise exception 'historical backfill should add only unseen receipt';end if;
 if private.backfill_remembrance_2026()<>0 then raise exception 'backfill replay duplicated receipts';end if;
 if (select backfilled_at from private.remembrance_2026_capture where singleton) is null then raise exception 'backfill completion missing';end if;
end $$;

do $$
begin
 if (select count(*) from private.remembrance_2026_receipt_totals)<>2 then raise exception 'backfill or QA exclusion failed';end if;
 if (select ore from private.remembrance_2026_receipt_totals where receipt_id='old-ore')<>5 then raise exception 'backfill count failed';end if;
 if has_table_privilege('anon','private.remembrance_chronicle_snapshots','SELECT') or has_table_privilege('authenticated','private.remembrance_2026_receipt_totals','SELECT') or has_table_privilege('service_role','private.remembrance_chronicle_snapshots','SELECT') then raise exception 'private table leaked';end if;
 begin
  perform private.finalize_remembrance_chronicle_2026();
  raise exception 'early finalization unexpectedly accepted';
 exception when raise_exception then
  if sqlerrm<>'chronicle_before_cutoff' then raise;end if;
 end;
end $$;

-- New, duplicate, pruned and future-dated receipt paths.
insert into public.server_action_receipts values
 ('00000000-0000-4000-8000-000000000001','online_game_v1','future-fish','{"result":{"activity":{"kind":"fishing"},"reward":{"items":[{"itemId":"SILVERFIN","quantity":100}]}}}','2026-12-31 00:00+00');
delete from public.server_action_receipts where idempotency_key='new-fish';
insert into public.server_action_receipts values
 ('00000000-0000-4000-8000-000000000001','online_game_v1','new-fish','{"result":{"activity":{"kind":"fishing"},"reward":{"items":[{"itemId":"SILVERFIN","quantity":7}]}}}','2026-11-30 00:00+00');
do $$
begin
 if (select count(*) from private.remembrance_2026_receipt_totals)<>2 then raise exception 'duplicate or future receipt captured';end if;
 if (select sum(fish) from private.remembrance_2026_receipt_totals)<>7 then raise exception 'fish overcount';end if;
end $$;

-- Isolated synthetic clock: replace only the clock expression in disposable
-- function copies to test the future boundary without changing production SQL.
-- The exact production candidates above already passed install and early guards.
do $$
declare definition text;
begin
 definition:=pg_get_functiondef('private.finalize_remembrance_chronicle_2026()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2026-12-31 00:01:00+00'')');
end $$;
-- Even at reveal, refuse an incomplete backfill. Roll back the injected flag.
begin;
update private.remembrance_2026_capture set backfilled_at=null where singleton;
do $$begin
 begin
  perform private.finalize_remembrance_chronicle_2026();
  raise exception 'incomplete backfill unexpectedly finalized';
 exception when raise_exception then
  if sqlerrm<>'chronicle_backfill_incomplete' then raise;end if;
 end;
end $$;
rollback;
do $$
declare view jsonb;
begin
 if private.finalize_remembrance_chronicle_2026()<>2 then raise exception 'snapshot account count failed';end if;
 if private.finalize_remembrance_chronicle_2026()<>0 then raise exception 'snapshot not immutable';end if;
 select jsonb_build_object('accountId',account_id,'metrics',metrics) into view from private.remembrance_chronicle_snapshots where account_id='00000000-0000-4000-8000-000000000001' and season_year=2026;
 if view is null or view->>'accountId'<>'00000000-0000-4000-8000-000000000001' then raise exception 'private snapshot missing';end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where account_id in ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004')) then raise exception 'excluded account captured';end if;
 if not (view->'metrics' @> '[{"key":"oreMined","value":5,"coverage":"partial"},{"key":"fishCaught","value":7,"coverage":"partial"}]'::jsonb) then raise exception 'snapshot counts incorrect';end if;
end $$;
delete from auth.users where id='00000000-0000-4000-8000-000000000001';
do $$begin
 if exists(select 1 from private.remembrance_chronicle_snapshots where account_id='00000000-0000-4000-8000-000000000001') or exists(select 1 from private.remembrance_2026_receipt_totals where account_id='00000000-0000-4000-8000-000000000001') then raise exception 'account deletion did not cascade';end if;
end $$;
select 'PASS: disposable Chronicle SQL, role restrictions, capture, deduplication, simulated cutoff and deletion' as result;
