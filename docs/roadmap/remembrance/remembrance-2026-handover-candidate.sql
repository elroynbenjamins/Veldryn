-- CANDIDATE ONLY. Installation must not arm or schedule the festival.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';

create table private.remembrance_2026_launch_control(
 singleton boolean primary key default true check(singleton),
 armed_at timestamptz not null,
 evidence_reference text not null check(length(btrim(evidence_reference)) between 1 and 420),
 consumed_at timestamptz,
 check(consumed_at is null or consumed_at>=armed_at)
);
alter table private.remembrance_2026_launch_control enable row level security;
revoke all on private.remembrance_2026_launch_control from public,anon,authenticated,service_role;

-- A one-shot owner-approved release. No implicit arming, no client role grants.
-- A scheduled invocation must run as the owner; success consumes the approval.
create function private.activate_remembrance_2026_v1()
returns text language plpgsql security definer set search_path='' as $$
declare at_time timestamptz:=clock_timestamp(); approval private.remembrance_2026_launch_control%rowtype;
begin
 if at_time<timestamptz '2026-12-29 00:00+00' then return 'before_start';end if;
 if at_time>=timestamptz '2027-01-05 00:00+00' then return 'launch_window_closed';end if;
 select * into approval from private.remembrance_2026_launch_control where singleton for update;
 if not found or approval.consumed_at is not null or approval.armed_at>at_time then return 'not_armed';end if;
 -- Acquire both event rows in deterministic order. The existing Frostfall close
 -- job can complete independently; never close Frostfall here.
 perform 1 from public.live_events where event_id in ('EVT_ANNUAL_001_2026','EVT_ANNUAL_012_2026') order by event_id for update;
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_012_2026'
    and not enabled and grace_ends_at=timestamptz '2026-12-29 00:00+00') then return 'frostfall_not_closed';end if;
 if not exists(select 1 from private.remembrance_2026_capture where singleton and backfilled_at is not null)
 or not exists(select 1 from private.remembrance_2026_food_capture where singleton and backfilled_at is not null) then return 'capture_incomplete';end if;
 if (select count(*) from private.remembrance_release_attestations_2026 a
  where a.actual_release_at<=at_time and a.verified_at<=at_time and (
   (a.event_id='EVT_ANNUAL_010_2026' and a.actual_release_at>=timestamptz '2026-10-10 00:00+00' and a.actual_release_at<timestamptz '2026-11-03 00:00+00') or
   (a.event_id='EVT_ANNUAL_012_2026' and a.actual_release_at>=timestamptz '2026-12-03 00:00+00' and a.actual_release_at<timestamptz '2026-12-27 00:00+00')
  ))<>2 then return 'source_release_unverified';end if;
 if exists(select 1 from private.remembrance_release_attestations_2026 where event_id='EVT_ANNUAL_001_2026') then return 'already_published';end if;
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' and not enabled
  and starts_at=timestamptz '2026-12-29 00:00+00' and ends_at=timestamptz '2027-01-05 00:00+00'
  and grace_ends_at=timestamptz '2027-01-12 00:00+00'
  and modules=array['overview','shop']::text[] and config->'remembranceMode'='true'::jsonb
  and not(config ?| array['eventBoss','eventQuestline','eventExpeditionId','prestigeCurrencyId','prestigeCurrencyName']))
 or public.online_event_expedition_series_server_v1('EVENT_TURNING_CHRONICLE_VAULT') is not null then return 'runtime_mismatch';end if;
 -- Re-read real time after waiting on locks. Publication and provenance commit
 -- together; a failed write rolls back both and leaves the approval unconsumed.
 at_time:=clock_timestamp();
 if at_time>=timestamptz '2027-01-05 00:00+00' then return 'launch_window_closed';end if;
 update public.live_events set enabled=true,updated_at=at_time where event_id='EVT_ANNUAL_001_2026';
 insert into private.remembrance_release_attestations_2026(event_id,actual_release_at,verified_at,evidence_reference)
 values('EVT_ANNUAL_001_2026',at_time,at_time,'Owner-approved scheduled runtime publication: '||approval.evidence_reference);
 update private.remembrance_2026_launch_control set consumed_at=at_time where singleton;
 return 'published';
end $$;

-- End only the redemption window, not the durable private archive.
create function private.close_remembrance_2026_v1()
returns boolean language plpgsql security definer set search_path='' as $$
declare at_time timestamptz:=clock_timestamp();changed integer;
begin
 if at_time<timestamptz '2027-01-12 00:00+00' then return false;end if;
 update public.live_events set enabled=false,updated_at=at_time
 where event_id='EVT_ANNUAL_001_2026' and enabled
 and grace_ends_at=timestamptz '2027-01-12 00:00+00'
 and exists(select 1 from private.remembrance_release_attestations_2026 where event_id='EVT_ANNUAL_001_2026');
 get diagnostics changed=row_count;
 return changed=1;
end $$;
revoke all on function private.activate_remembrance_2026_v1(),private.close_remembrance_2026_v1() from public,anon,authenticated,service_role;
commit;
