-- STAGING CANDIDATE. Apply only after the reviewed Chronicle storage candidate.
-- No activation, release attestations, or production writes in this file.
begin;
create table private.remembrance_release_attestations_2026 (
 event_id text primary key check(event_id in ('EVT_ANNUAL_010_2026','EVT_ANNUAL_012_2026','EVT_ANNUAL_001_2026')),
 actual_release_at timestamptz not null,
 verified_at timestamptz not null default clock_timestamp(),
 evidence_reference text not null check(length(btrim(evidence_reference)) between 1 and 500),
 check(actual_release_at<=verified_at)
);
alter table private.remembrance_release_attestations_2026 enable row level security;
revoke all on private.remembrance_release_attestations_2026 from public,anon,authenticated,service_role;
-- Owner/operator inserts a row only after independently verifying actual live
-- publication, not merely a planned date or test preview. No client mutation.

create function public.remembrance_authority_server_2026(p_account_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'accountCreatedAtMs',floor(extract(epoch from u.created_at)*1000)::bigint,
  'releasedSourceEventIds',coalesce((
   select jsonb_agg(a.event_id order by a.event_id) from private.remembrance_release_attestations_2026 a
   where a.event_id in ('EVT_ANNUAL_010_2026','EVT_ANNUAL_012_2026')
    and a.actual_release_at<=statement_timestamp() and a.verified_at<=statement_timestamp()
  ),'[]'::jsonb),
  'festivalReleased',exists(select 1 from private.remembrance_release_attestations_2026 a
    where a.event_id='EVT_ANNUAL_001_2026' and a.actual_release_at>=timestamptz '2026-12-29 00:00:00+00'
      and a.actual_release_at<timestamptz '2027-01-05 00:00:00+00' and a.actual_release_at<=statement_timestamp() and a.verified_at<=statement_timestamp())
 )
 from auth.users u where u.id=p_account_id
  and coalesce(u.raw_app_meta_data->>'admin_qa','false')<>'true'
  and not (coalesce(u.raw_app_meta_data->'roles','[]'::jsonb) ? 'admin_qa')
$$;

-- Service-role transport derives the account from the verified bearer token;
-- never accept a mobile-supplied account ID. DB enforces the reveal independently.
create function public.remembrance_chronicle_read_server_2026(p_account_id uuid,p_year integer)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('accountId',s.account_id,'year',s.season_year,
  'cutoffAtMs',floor(extract(epoch from s.cutoff_at)*1000)::bigint,
  'accountCreatedAtMs',floor(extract(epoch from s.account_created_at)*1000)::bigint,
  'capturedAtMs',floor(extract(epoch from s.captured_at)*1000)::bigint,
  'metrics',s.metrics)
 from private.remembrance_chronicle_snapshots s
 where s.account_id=p_account_id and s.season_year=p_year and p_year=2026
  and statement_timestamp()>=timestamptz '2026-12-31 00:00:00+00'
  and s.captured_at<=statement_timestamp()
  and exists(select 1 from private.remembrance_release_attestations_2026 a
   where a.event_id='EVT_ANNUAL_001_2026' and a.actual_release_at>=timestamptz '2026-12-29 00:00:00+00'
   and a.actual_release_at<timestamptz '2027-01-05 00:00:00+00' and a.actual_release_at<=statement_timestamp() and a.verified_at<=statement_timestamp())
$$;
revoke all on function public.remembrance_authority_server_2026(uuid),public.remembrance_chronicle_read_server_2026(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.remembrance_authority_server_2026(uuid),public.remembrance_chronicle_read_server_2026(uuid,integer) to service_role;
commit;
