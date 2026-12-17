-- OPERATOR SCRIPT, NOT A MIGRATION. Execute only after explicit release approval,
-- verified mobile/Edge builds and source attestations. Never run automatically.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
do $preflight$
begin
 if clock_timestamp()>=timestamptz '2027-01-05 00:00+00' then raise exception 'launch_window_closed';end if;
 if not exists(select 1 from private.remembrance_2026_launch_control where singleton and consumed_at is null and armed_at<=clock_timestamp())
 then raise exception 'owner_approval_required';end if;
 if obj_description(to_regprocedure('private.finalize_remembrance_chronicle_2026()'),'pg_proc') is distinct from 'remembrance-2026-extended-v2-recorded-dungeons' then raise exception 'extended_finalizer_not_installed';end if;
 if obj_description(to_regprocedure('private.guard_remembrance_redemption_2026()'),'pg_proc') is distinct from 'remembrance-2026-append-only-voucher-guard-v1'
 or not exists(select 1 from pg_trigger where tgrelid='public.online_game_states'::regclass
 and tgname='remembrance_redemption_2026_guard' and not tgisinternal and tgenabled in ('O','A'))
 then raise exception 'redemption_guard_not_installed';end if;
 if not exists(select 1 from private.remembrance_2026_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_food_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_extended_meta where singleton and backfilled_at is not null and progress_seeded_at is not null)
 or not exists(select 1 from private.remembrance_2026_dungeon_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_scouting_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_skill_capture where singleton and seeded_at is not null)
 then raise exception 'capture_incomplete';end if;
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' and not enabled
 and starts_at=timestamptz '2026-12-29 00:00+00' and ends_at=timestamptz '2027-01-05 00:00+00'
 and grace_ends_at=timestamptz '2027-01-08 00:00+00' and config->'claimGraceDays'='3'::jsonb)
 then raise exception 'runtime_mismatch';end if;
 if (select count(*) from private.remembrance_release_attestations_2026 a
 where a.actual_release_at<=clock_timestamp() and a.verified_at<=clock_timestamp()
 and ((a.event_id='EVT_ANNUAL_010_2026' and a.actual_release_at>=timestamptz '2026-10-10 00:00+00' and a.actual_release_at<timestamptz '2026-11-03 00:00+00')
 or (a.event_id='EVT_ANNUAL_012_2026' and a.actual_release_at>=timestamptz '2026-12-03 00:00+00' and a.actual_release_at<timestamptz '2026-12-27 00:00+00')))<>2
 then raise exception 'source_release_unverified';end if;
 if not exists(select 1 from cron.job where jobname='veldryn-frostfall-2026-close' and active)
 or not exists(select 1 from cron.job where jobname='veldryn-remembrance-2026-chronicle-finalize' and active
  and schedule='*/5 * 31 12 *' and command like '%private.finalize_remembrance_chronicle_2026()%'
  and command like '%2027-01-01 00:00:00+00%')
 then raise exception 'required_scheduler_missing';end if;
 if exists(select 1 from cron.job where jobname in ('veldryn-remembrance-2026-activate','veldryn-remembrance-2026-close'))
 then raise exception 'existing_schedule_requires_review';end if;
end $preflight$;
-- Extend the already installed Dec 31 finalizer's retry period through the
-- claim window. Alter that exact job, not a second finalizer. Preserve its
-- existing database/owner and keep the original immutable writer.
select cron.alter_job(j.jobid,schedule:='*/5 * * * *',command:=$finalize$
SET lock_timeout='2s';
SET statement_timeout='30s';
DO $job$
DECLARE inserted bigint;
BEGIN
 IF clock_timestamp()<timestamptz '2026-12-31 00:00+00' THEN RETURN;END IF;
 IF clock_timestamp()>=timestamptz '2027-01-08 00:00+00' THEN
  RAISE WARNING 'Remembrance finalizer recovery deadline reached; review frozen ledgers and use owner recovery';
  IF NOT cron.unschedule('veldryn-remembrance-2026-chronicle-finalize') THEN RAISE EXCEPTION 'chronicle_scheduler_cleanup_failed';END IF;
  RETURN;
 END IF;
 IF obj_description(to_regprocedure('private.finalize_remembrance_chronicle_2026()'),'pg_proc') IS DISTINCT FROM 'remembrance-2026-extended-v2-recorded-dungeons' THEN
  RAISE EXCEPTION 'extended_finalizer_not_installed';
 END IF;
 inserted:=private.finalize_remembrance_chronicle_2026();
 RAISE NOTICE 'Remembrance 2026 Chronicle finalized: % snapshots inserted',inserted;
 IF NOT cron.unschedule('veldryn-remembrance-2026-chronicle-finalize') THEN RAISE EXCEPTION 'chronicle_scheduler_cleanup_failed';END IF;
END $job$;
$finalize$)
from cron.job j where j.jobname='veldryn-remembrance-2026-chronicle-finalize' and j.active;
select cron.schedule('veldryn-remembrance-2026-activate','* * * * *',$launch$
SET lock_timeout='2s';
SET statement_timeout='15s';
DO $job$
DECLARE result text;
BEGIN
 if obj_description(to_regprocedure('private.guard_remembrance_redemption_2026()'),'pg_proc') is distinct from 'remembrance-2026-append-only-voucher-guard-v1'
 or not exists(select 1 from pg_trigger where tgrelid='public.online_game_states'::regclass
 and tgname='remembrance_redemption_2026_guard' and not tgisinternal and tgenabled in ('O','A'))
 then raise exception 'redemption_guard_not_installed';end if;
 result:=private.activate_remembrance_2026_v1();
 IF result in ('published','already_published','not_armed','launch_window_closed') THEN
  IF NOT cron.unschedule('veldryn-remembrance-2026-activate') THEN RAISE EXCEPTION 'launch_cleanup_failed';END IF;
 END IF;
 RAISE NOTICE 'Remembrance launch: %',result;
END $job$;
$launch$);
select cron.schedule('veldryn-remembrance-2026-close','* * * * *',$close$
SET lock_timeout='2s';
SET statement_timeout='15s';
DO $job$
BEGIN
 IF clock_timestamp()<timestamptz '2027-01-08 00:00+00' THEN RETURN;END IF;
 PERFORM private.close_remembrance_2026_v1();
 IF EXISTS(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' and enabled) THEN
  RAISE EXCEPTION 'remembrance_closure_requires_review';
 END IF;
 IF NOT cron.unschedule('veldryn-remembrance-2026-close') THEN RAISE EXCEPTION 'closure_cleanup_failed';END IF;
END $job$;
$close$);
commit;
