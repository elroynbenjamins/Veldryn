-- RELEASE CANDIDATE ONLY. DO NOT apply while any native socket/combat,
-- mobile minimum build, reward/custody or Edge bundle validation is pending.
-- Requires the identity preparation migration and versioned preparation SQL.
-- Deploy compatible mobile and Edge consumers before releasing new receipts.
-- A coordinated operator-controlled release, not an automatic migration.
begin;
lock table public.regional_combat_receipts_v1,public.expedition_runs in access exclusive mode;
do $preflight$
declare v_table text; v_default text; v_region text; v_coop text;
begin
 if public.native_gem_reward_reservations_released_v2() then raise exception 'native_gem_rewards_already_released';end if;
 foreach v_table in array array['regional_combat_receipts_v1','expedition_runs'] loop
  select column_default into v_default from information_schema.columns
   where table_schema='public' and table_name=v_table and column_name='gem_reward_version'
     and is_nullable='NO' and data_type='smallint';
  if v_default is null or v_default not in ('1','1::smallint','''1''::smallint') then
   raise exception 'unexpected_gem_reward_version_default:%',v_table;
  end if;
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=v_table and c.relrowsecurity) then
   raise exception 'gem_reward_reservation_rls_required:%',v_table;
  end if;
  -- Staging retains broad table grants; only SELECT policies were observed.
  -- Refuse any client write policy rather than relying on that observation.
  if exists(select 1 from pg_policies where schemaname='public' and tablename=v_table
      and cmd in ('ALL','INSERT','UPDATE','DELETE')
      and roles && array['public','anon','authenticated']::name[]) then
   raise exception 'gem_reward_reservation_client_write_policy:%',v_table;
  end if;
  if (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid
      join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=v_table and not t.tgisinternal
        and t.tgfoid='public.guard_frozen_gem_reward_version_v2()'::regprocedure
        and t.tgenabled in ('O','A'))<>1 then
   raise exception 'gem_reward_version_guard_missing:%',v_table;
  end if;
 end loop;
 select pg_get_functiondef('public.settle_regional_gem_source_server_v1(uuid,text,text)'::regprocedure) into strict v_region;
 select pg_get_functiondef('public.settle_coop_gem_reward_v1()'::regprocedure) into strict v_coop;
 if strpos(v_region,'public.native_gem_reward_raw_id_v2')=0
    or strpos(v_region,'native_gem_receipt_not_verified')=0
    or strpos(v_region,'public.native_gem_reward_reservations_released_v2()')=0
    or strpos(v_coop,'public.native_gem_reward_raw_id_v2')=0
    or strpos(v_coop,'public.native_gem_cache_choices_v2')=0
    or strpos(v_coop,'r.gem_reward_version')=0 then
  raise exception 'gem_reward_settlement_preparation_required';
 end if;
 if exists(select 1 from public.regional_combat_receipts_v1 where gem_reward_version<>1)
    or exists(select 1 from public.expedition_runs where gem_reward_version<>1) then
  raise exception 'unexpected_native_reservations_before_release';
 end if;
end
$preflight$;

-- Change defaults only: no UPDATE of historical reservations or holdings.
-- Both reservation types and the insert guard change in the same transaction.
alter table public.regional_combat_receipts_v1 alter column gem_reward_version set default 2;
alter table public.expedition_runs alter column gem_reward_version set default 2;
create or replace function public.native_gem_reward_reservations_released_v2()
returns boolean language sql stable set search_path='' as $$select true$$;
revoke all on function public.native_gem_reward_reservations_released_v2() from public,anon,authenticated;
grant execute on function public.native_gem_reward_reservations_released_v2() to service_role;
do $verify$
begin
 if not public.native_gem_reward_reservations_released_v2() then raise exception 'native_gem_release_readback_failed';end if;
 if exists(select 1 from public.regional_combat_receipts_v1 where gem_reward_version<>1)
    or exists(select 1 from public.expedition_runs where gem_reward_version<>1) then
  raise exception 'historical_gem_reservation_changed';
 end if;
end $verify$;
commit;
