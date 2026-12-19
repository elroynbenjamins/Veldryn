-- DISPOSABLE POSTGRES ONLY. Uses exact deployed capture, authority and retirement
-- candidates; synthetic launch and source release evidence never leaves CI.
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
\ir remembrance-2026-food-candidate.sql
select private.backfill_remembrance_food_2026();
\ir remembrance-2026-authority-candidate.sql
\ir remembrance-2026-release-db-ci.sql
\ir remembrance-2026-three-day-claims-candidate.sql
\ir remembrance-2026-handover-candidate.sql
begin;
do $$declare definition text;begin
 definition:=pg_get_functiondef('private.activate_remembrance_2026_v1()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2026-12-28 23:59:59+00'')');
 definition:=pg_get_functiondef('private.close_remembrance_2026_v1()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2027-01-07 23:59:59+00'')');
end $$;
do $$begin
 if private.activate_remembrance_2026_v1()<>'before_start' then raise exception 'early publication';end if;
 if private.close_remembrance_2026_v1() then raise exception 'early closure';end if;
 if exists(select 1 from private.remembrance_2026_launch_control) then raise exception 'auto armed';end if;
 if has_function_privilege('authenticated','private.activate_remembrance_2026_v1()','EXECUTE')
 or has_function_privilege('service_role','private.close_remembrance_2026_v1()','EXECUTE')
 or has_table_privilege('service_role','private.remembrance_2026_launch_control','INSERT') then raise exception 'permission leak';end if;
end $$;
rollback;
begin;
do $$declare definition text;begin
 definition:=pg_get_functiondef('private.activate_remembrance_2026_v1()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2026-12-29 00:01:00+00'')');
end $$;
do $$begin
 if private.activate_remembrance_2026_v1()<>'not_armed' then raise exception 'unapproved publication';end if;
end $$;
insert into private.remembrance_2026_launch_control(singleton,armed_at,evidence_reference) values(true,'2026-12-28 00:00+00','CI FIXTURE ONLY');
do $$begin
 if private.activate_remembrance_2026_v1()<>'source_release_unverified' then raise exception 'missing source gate';end if;
end $$;
insert into private.remembrance_release_attestations_2026(event_id,actual_release_at,verified_at,evidence_reference) values
 ('EVT_ANNUAL_010_2026','2026-10-10 12:00+00','2026-10-11 00:00+00','CI FIXTURE ONLY'),
 ('EVT_ANNUAL_012_2026','2026-12-03 00:00+00','2026-12-04 00:00+00','CI FIXTURE ONLY');
update public.live_events set enabled=true where event_id='EVT_ANNUAL_012_2026';
do $$begin
 if private.activate_remembrance_2026_v1()<>'frostfall_not_closed' then raise exception 'overlap gate';end if;
end $$;
update public.live_events set enabled=false where event_id='EVT_ANNUAL_012_2026';
update private.remembrance_2026_food_capture set backfilled_at=null where singleton;
do $$begin
 if private.activate_remembrance_2026_v1()<>'capture_incomplete' then raise exception 'capture gate';end if;
end $$;
update private.remembrance_2026_food_capture set backfilled_at='2026-12-02 12:00+00' where singleton;
do $$begin
 if private.activate_remembrance_2026_v1()<>'published' then raise exception 'expected publication';end if;
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' and enabled) then raise exception 'not enabled';end if;
 if not exists(select 1 from private.remembrance_release_attestations_2026 where event_id='EVT_ANNUAL_001_2026' and actual_release_at='2026-12-29 00:01+00') then raise exception 'publication attestation missing';end if;
 if private.activate_remembrance_2026_v1()<>'not_armed' then raise exception 'approval not consumed';end if;
end $$;
update public.live_events set enabled=false where event_id='EVT_ANNUAL_001_2026';
do $$begin
 if private.activate_remembrance_2026_v1()<>'not_armed' then raise exception 'emergency stop reversed';end if;
end $$;
update public.live_events set enabled=true where event_id='EVT_ANNUAL_001_2026';
do $$declare definition text;begin
 definition:=pg_get_functiondef('private.close_remembrance_2026_v1()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2027-01-08 00:00:01+00'')');
end $$;
do $$begin
 if not private.close_remembrance_2026_v1() then raise exception 'expected closure';end if;
 if private.close_remembrance_2026_v1() then raise exception 'repeat closure';end if;
 if exists(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' and enabled) then raise exception 'redemption still enabled';end if;
 if not exists(select 1 from private.remembrance_release_attestations_2026 where event_id='EVT_ANNUAL_001_2026') then raise exception 'archive provenance removed';end if;
end $$;
rollback;
select 'PASS: owner approval, cutoff, source provenance, no overlap, capture readiness, one-shot publication, grace closure, archive provenance';
