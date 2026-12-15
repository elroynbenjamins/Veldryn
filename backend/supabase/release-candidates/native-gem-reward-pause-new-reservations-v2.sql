-- REVIEW ONLY: emergency pause of NEW V2 reservations.
-- Keep versioned settlement and identity helpers installed; already-reserved
-- V2 rewards must still settle as V2. Never revert to a V1-only Edge consumer.
-- Coordinate the mobile/hunt flags separately. No historical data updates.
begin;
lock table public.regional_combat_receipts_v1,public.expedition_runs in access exclusive mode;
alter table public.regional_combat_receipts_v1 alter column gem_reward_version set default 1;
alter table public.expedition_runs alter column gem_reward_version set default 1;
create or replace function public.native_gem_reward_reservations_released_v2()
returns boolean language sql stable set search_path='' as $$select false$$;
revoke all on function public.native_gem_reward_reservations_released_v2() from public,anon,authenticated;
grant execute on function public.native_gem_reward_reservations_released_v2() to service_role;
commit;
