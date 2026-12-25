-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261002204048.
-- Original recorded SQL follows unchanged.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
-- Arm the schedule now; active_live_events and reward settlement still enforce
-- starts_at. Upcoming visibility is not permission to earn or claim rewards.
do $$ begin
  if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_010_2026') then
    raise exception 'Veilbreak event definition is missing';
  end if;
end $$;
update public.live_events
set enabled=true, starts_at='2026-10-10 00:00:00+00'
where event_id='EVT_ANNUAL_010_2026';
-- Retain purchase/claim history and already-granted entitlements. Only stop
-- further use of the explicitly labelled, reusable testing codes.
update private.commerce_redeem_codes_v1 set enabled=false
where enabled and label ilike '%test%'
  and max_total_claims is null and max_claims_per_account=20;
comment on function private.is_staff_account_v1(uuid) is
  'Developer/moderator accounts are excluded from normal social membership and player identity surfaces.';
commit
