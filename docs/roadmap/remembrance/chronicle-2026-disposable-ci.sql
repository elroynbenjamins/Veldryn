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
-- The optimized installation no longer scans historical rows under the receipt lock.
do $$begin
 if private.backfill_remembrance_2026()<>1 then raise exception 'expected one retained receipt';end if;
 if private.backfill_remembrance_2026()<>0 then raise exception 'duplicate recovery';end if;
end $$;
\ir remembrance-2026-authority-candidate.sql
\ir chronicle-2026-storage-candidate-tests.sql

do $$
begin
 if (select count(*) from private.remembrance_2026_receipt_totals)<>1 then raise exception 'backfill or QA exclusion failed';end if;
 if (select ore from private.remembrance_2026_receipt_totals where receipt_id='old-ore')<>5 then raise exception 'backfill count failed';end if;
 if has_table_privilege('anon','private.remembrance_chronicle_snapshots','SELECT') or has_table_privilege('authenticated','private.remembrance_2026_receipt_totals','SELECT') or has_table_privilege('service_role','private.remembrance_chronicle_snapshots','SELECT') then raise exception 'private table leaked';end if;
 if has_function_privilege('anon','public.remembrance_authority_server_2026(uuid)','EXECUTE') or has_function_privilege('authenticated','public.remembrance_chronicle_read_server_2026(uuid,integer)','EXECUTE') then raise exception 'client RPC exposed';end if;
 if not has_function_privilege('service_role','public.remembrance_chronicle_read_server_2026(uuid,integer)','EXECUTE') then raise exception 'service reader unavailable';end if;
 if (public.remembrance_authority_server_2026('00000000-0000-4000-8000-000000000001')->>'festivalReleased') is distinct from 'false' then raise exception 'unattested release active';end if;
 if public.remembrance_authority_server_2026('00000000-0000-4000-8000-000000000003') is not null then raise exception 'QA authority leaked';end if;
 if public.remembrance_chronicle_read_server_2026('00000000-0000-4000-8000-000000000001',2026) is not null then raise exception 'prereveal leaked';end if;
 begin
  perform private.finalize_remembrance_chronicle_2026();
  raise exception 'early finalization unexpectedly accepted';
 exception when raise_exception then
  if sqlerrm<>'chronicle_before_cutoff' then raise;end if;
 end;
end $$;

-- New, duplicate, pruned and future-dated receipt paths.
insert into public.server_action_receipts values
 ('00000000-0000-4000-8000-000000000001','online_game_v1','new-fish','{"result":{"activity":{"kind":"fishing"},"reward":{"items":[{"itemId":"SILVERFIN","quantity":7}]}}}','2026-11-30 00:00+00'),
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
 definition:=pg_get_functiondef('public.remembrance_chronicle_read_server_2026(uuid,integer)'::regprocedure);
 execute replace(definition,'statement_timestamp()', '(timestamptz ''2026-12-31 00:01:00+00'')');
end $$;
insert into private.remembrance_release_attestations_2026(event_id,actual_release_at,verified_at,evidence_reference)
 values('EVT_ANNUAL_001_2026','2026-12-29 00:00+00','2026-12-29 00:01+00','DISPOSABLE CI FIXTURE');
do $$
declare view jsonb;
begin
 if private.finalize_remembrance_chronicle_2026()<>2 then raise exception 'snapshot account count failed';end if;
 if private.finalize_remembrance_chronicle_2026()<>0 then raise exception 'snapshot not immutable';end if;
 view:=public.remembrance_chronicle_read_server_2026('00000000-0000-4000-8000-000000000001',2026);
 if view is null or view->>'accountId'<>'00000000-0000-4000-8000-000000000001' then raise exception 'private snapshot missing';end if;
 if not (view->'metrics' @> '[{"key":"oreMined","value":5,"coverage":"partial"},{"key":"fishCaught","value":7,"coverage":"partial"}]'::jsonb) then raise exception 'snapshot counts incorrect';end if;
 if public.remembrance_chronicle_read_server_2026('00000000-0000-4000-8000-000000000001',2027) is not null then raise exception 'wrong year leaked';end if;
 if public.remembrance_chronicle_read_server_2026('00000000-0000-4000-8000-000000000003',2026) is not null then raise exception 'QA snapshot generated';end if;
 if public.remembrance_chronicle_read_server_2026('00000000-0000-4000-8000-000000000004',2026) is not null then raise exception 'post-cutoff account snapshot generated';end if;
end $$;
delete from auth.users where id='00000000-0000-4000-8000-000000000001';
do $$begin
 if exists(select 1 from private.remembrance_chronicle_snapshots where account_id='00000000-0000-4000-8000-000000000001') or exists(select 1 from private.remembrance_2026_receipt_totals where account_id='00000000-0000-4000-8000-000000000001') then raise exception 'account deletion did not cascade';end if;
end $$;
select 'PASS: disposable Chronicle SQL, role restrictions, capture, deduplication, simulated cutoff and deletion' as result;
