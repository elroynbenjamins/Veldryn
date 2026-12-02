-- Fresh disposable Postgres only. No hosted connection.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,created_at timestamptz not null,raw_app_meta_data jsonb);
create table public.server_action_receipts(account_id uuid not null references auth.users(id),action text not null,idempotency_key text not null,response jsonb not null,created_at timestamptz not null,primary key(account_id,action,idempotency_key));
\ir chronicle-2026-storage-candidate.sql
select private.backfill_remembrance_2026();
insert into auth.users values ('c1c10000-0000-4000-8000-000000000001','2026-11-20 00:00+00','{}'),('c1c10000-0000-4000-8000-000000000002','2026-11-20 00:00+00','{"admin_qa":true}');
insert into public.server_action_receipts values
 ('c1c10000-0000-4000-8000-000000000001','online_game_v1','food-old','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":7,"kills":1}}}','2026-11-25 00:00+00');
\ir remembrance-2026-food-candidate.sql
insert into public.server_action_receipts values
 ('c1c10000-0000-4000-8000-000000000001','online_game_v1','food-live','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":999,"activityResults":[{"activity":{"kind":"combat"},"reward":{"foodConsumed":3,"kills":1}},{"activity":{"kind":"combat"},"reward":{"foodConsumed":5}},{"activity":{"kind":"mining"},"reward":{"foodConsumed":1000}}]}}}',clock_timestamp()),
 ('c1c10000-0000-4000-8000-000000000002','online_game_v1','food-qa','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":1000}}}',clock_timestamp()),
 ('c1c10000-0000-4000-8000-000000000001','online_game_v1','food-unknown','{"result":{"activity":{"kind":"combat"},"reward":{"foodConsumed":"4"}}}',clock_timestamp());
do $$begin
 if (select coalesce(sum(portions),0) from private.remembrance_2026_food_receipts)<>8 then raise exception 'live/nested capture wrong';end if;
 if private.backfill_remembrance_food_2026()<>1 then raise exception 'backfill not one';end if;
 if private.backfill_remembrance_food_2026()<>0 then raise exception 'duplicate backfill';end if;
 if (select sum(portions) from private.remembrance_2026_food_receipts)<>15 then raise exception 'food total wrong';end if;
 if has_table_privilege('authenticated','private.remembrance_2026_food_receipts','SELECT') or has_function_privilege('service_role','private.backfill_remembrance_food_2026()','EXECUTE') then raise exception 'private permission leak';end if;
 if private.remembrance_extract_food_2026('{"result":{"activity":{"kind":"combat"},"reward":{}}}') is not null then raise exception 'missing field treated as zero';end if;
end $$;
do $$declare d text;begin
 d:=pg_get_functiondef('private.finalize_remembrance_chronicle_2026()'::regprocedure);
 execute replace(d,'clock_timestamp()','(timestamptz ''2026-12-31 00:00:05+00'')');
end $$;
select private.finalize_remembrance_chronicle_2026();
do $$begin
 if not exists(select 1 from private.remembrance_chronicle_snapshots where account_id='c1c10000-0000-4000-8000-000000000001' and metrics @> '[{"key":"foodEaten","value":15,"coverage":"partial"},{"key":"monstersDefeated","value":2,"coverage":"partial"}]') then raise exception 'food or original snapshot metric missing';end if;
 if private.finalize_remembrance_chronicle_2026()<>0 then raise exception 'repeat finalization';end if;
end $$;
select 'PASS: combat food receipt capture, nested deduplication, historical backfill, QA exclusion, permissions and frozen snapshot';
