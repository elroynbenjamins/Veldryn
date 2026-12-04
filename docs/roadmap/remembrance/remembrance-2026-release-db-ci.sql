-- DISPOSABLE CI ONLY. Minimal schema for the exact retirement candidate.
\set ON_ERROR_STOP on
create table public.live_events(event_id text primary key,enabled boolean not null,starts_at timestamptz,ends_at timestamptz,grace_ends_at timestamptz,modules text[],config jsonb,updated_at timestamptz);
create table public.expedition_runs(expedition_id text);
create function public.online_event_expedition_series_server_v1(p_expedition_id text)
returns text language sql immutable security definer set search_path=public as $$
 select case p_expedition_id
  when 'EVENT_TURNING_CHRONICLE_VAULT' then 'EVT_ANNUAL_001'
  when 'EVENT_HEARTBOND_VOW_GARDEN' then 'EVT_ANNUAL_002'
  when 'EVENT_BLOOMWAKE_THORNHEART_GROVE' then 'EVT_ANNUAL_003'
  when 'EVENT_SUNCREST_SHATTERED_ISLES' then 'EVT_ANNUAL_006'
  when 'EVENT_STARFALL_ASTRAL_RIFT' then 'EVT_ANNUAL_008'
  when 'EVENT_VEILBREAK_GLOAM_BREACH' then 'EVT_ANNUAL_010'
  when 'EVENT_MERCHANT_GILDED_ROAD' then 'EVT_ANNUAL_011'
  when 'EVENT_FROSTFALL_AURORA_HOLLOW' then 'EVT_ANNUAL_012'
 end;
$$;
insert into public.live_events values
 ('EVT_ANNUAL_001_2026',false,'2026-12-29 00:00+00','2027-01-05 00:00+00','2027-01-12 00:00+00',array['overview','rewards','tasks','collection','shop','pets','companions','expedition'],'{"eventBoss":"The Last Hour","eventQuestline":[],"eventExpeditionId":"EVENT_TURNING_CHRONICLE_VAULT","prestigeCurrencyId":"FIRST_DAWN_SEAL","prestigeCurrencyName":"First Dawn Seals","visualKey":"turning_of_the_age"}',now()),
 ('EVT_ANNUAL_012_2026',false,'2026-12-03 00:00+00','2026-12-27 00:00+00','2026-12-29 00:00+00',array['overview','shop','expedition'],'{"eventExpeditionId":"EVENT_FROSTFALL_AURORA_HOLLOW"}',now());
\ir remembrance-2026-legacy-retirement-candidate.sql
do $$declare k text; expected text;begin
 if public.online_event_expedition_series_server_v1('EVENT_TURNING_CHRONICLE_VAULT') is not null then raise exception 'retired route remains';end if;
 for k,expected in select * from (values
 ('EVENT_HEARTBOND_VOW_GARDEN','EVT_ANNUAL_002'),('EVENT_BLOOMWAKE_THORNHEART_GROVE','EVT_ANNUAL_003'),
 ('EVENT_SUNCREST_SHATTERED_ISLES','EVT_ANNUAL_006'),('EVENT_STARFALL_ASTRAL_RIFT','EVT_ANNUAL_008'),
 ('EVENT_VEILBREAK_GLOAM_BREACH','EVT_ANNUAL_010'),('EVENT_MERCHANT_GILDED_ROAD','EVT_ANNUAL_011'),
 ('EVENT_FROSTFALL_AURORA_HOLLOW','EVT_ANNUAL_012')) t(k,v)
 loop
 if public.online_event_expedition_series_server_v1(k) is distinct from expected then raise exception 'other mapping changed';end if;
 end loop;
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_001_2026' and not enabled
 and modules=array['overview','shop']::text[] and config->'remembranceMode'='true'::jsonb
 and not(config ?| array['eventBoss','eventQuestline','eventExpeditionId','prestigeCurrencyId','prestigeCurrencyName'])
 and starts_at=timestamptz '2026-12-29 00:00+00' and ends_at=timestamptz '2027-01-05 00:00+00'
 and grace_ends_at=timestamptz '2027-01-12 00:00+00') then raise exception 'legacy metadata or dates incorrect';end if;
 if not exists(select 1 from public.live_events where event_id='EVT_ANNUAL_012_2026' and not enabled and modules=array['overview','shop','expedition']::text[] and config='{"eventExpeditionId":"EVENT_FROSTFALL_AURORA_HOLLOW"}'::jsonb) then raise exception 'Frostfall changed';end if;
end $$;
select 'PASS: retired Turning mapping, seven preserved mappings, unchanged schedule and Frostfall' as result;
