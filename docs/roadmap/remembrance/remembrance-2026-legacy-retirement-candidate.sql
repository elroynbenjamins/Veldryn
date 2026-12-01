-- Release preparation only. Never enable the festival in this migration.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
do $$
begin
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' and not enabled
   and starts_at=timestamptz '2026-12-29 00:00:00+00'
   and ends_at=timestamptz '2027-01-05 00:00:00+00'
   and grace_ends_at=timestamptz '2027-01-12 00:00:00+00') then raise exception 'remembrance_schedule_or_state_mismatch';end if;
 if exists(select 1 from public.expedition_runs where expedition_id='EVENT_TURNING_CHRONICLE_VAULT') then raise exception 'legacy_turning_runs_require_review';end if;
 if public.online_event_expedition_series_server_v1('EVENT_TURNING_CHRONICLE_VAULT') is distinct from 'EVT_ANNUAL_001' then raise exception 'legacy_mapping_changed';end if;
end $$;

-- Existing start RPC rejects an unknown series before reserving an account or
-- writing a run. Keep every other event mapping unchanged.
create or replace function public.online_event_expedition_series_server_v1(p_expedition_id text)
returns text language sql immutable security definer set search_path=public as $$
 select case p_expedition_id
  when 'EVENT_HEARTBOND_VOW_GARDEN' then 'EVT_ANNUAL_002'
  when 'EVENT_BLOOMWAKE_THORNHEART_GROVE' then 'EVT_ANNUAL_003'
  when 'EVENT_SUNCREST_SHATTERED_ISLES' then 'EVT_ANNUAL_006'
  when 'EVENT_STARFALL_ASTRAL_RIFT' then 'EVT_ANNUAL_008'
  when 'EVENT_VEILBREAK_GLOAM_BREACH' then 'EVT_ANNUAL_010'
  when 'EVENT_MERCHANT_GILDED_ROAD' then 'EVT_ANNUAL_011'
  when 'EVENT_FROSTFALL_AURORA_HOLLOW' then 'EVT_ANNUAL_012'
 end;
$$;

-- Currency column remains for legacy schema compatibility; no currencies are
-- minted here. Retire the obsolete questline and prestige configuration.
update public.live_events
 set modules=array['overview','shop']::text[],
 config=(coalesce(config,'{}'::jsonb)-array['eventBoss','eventQuestline','eventExpeditionId','prestigeCurrencyId','prestigeCurrencyName']::text[])
   || jsonb_build_object('remembranceMode',true,'communityModuleEnabled',false),
 updated_at=clock_timestamp()
 where event_id='EVT_ANNUAL_001_2026' and not enabled;
commit;
