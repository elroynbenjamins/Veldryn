-- Release candidate; supersedes the original seven-day claim schedule.
-- Apply only after the legacy retirement migration. No Frostfall mutation.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
do $schedule$
begin
 perform 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' for update;
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026'
  and not enabled and starts_at='2026-12-29T00:00:00Z'::timestamptz
  and ends_at='2027-01-05T00:00:00Z'::timestamptz
  and grace_ends_at in ('2027-01-12T00:00:00Z'::timestamptz,'2027-01-08T00:00:00Z'::timestamptz)
  and config->'remembranceMode'='true'::jsonb)
 then raise exception 'remembrance_schedule_or_state_mismatch';end if;
 if exists(select 1 from private.remembrance_release_attestations_2026 where event_id='EVT_ANNUAL_001_2026')
 then raise exception 'remembrance_already_released';end if;
 update public.live_events set grace_ends_at='2027-01-08T00:00:00Z'::timestamptz,
 config=coalesce(config,'{}'::jsonb)||'{"claimGraceDays":3}'::jsonb,updated_at=clock_timestamp()
 where event_id='EVT_ANNUAL_001_2026' and (grace_ends_at<>'2027-01-08T00:00:00Z'::timestamptz or config->'claimGraceDays' is distinct from '3'::jsonb);
end $schedule$;
commit;
