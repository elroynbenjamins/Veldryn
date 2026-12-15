-- DISPOSABLE DATABASE ONLY, after versioned cutover preparation and before first
-- activation. Exercise the installed guard on synthetic rows; no player data.
-- Run with psql -v ON_ERROR_STOP=1. All temporary gate changes are rolled back.
begin;
do $preflight$
begin
 if public.native_gem_reward_reservations_released_v2() is distinct from false then
  raise exception 'test_requires_unreleased_disposable_database';
 end if;
 if has_function_privilege('authenticated','public.native_gem_reward_reservations_released_v2()','execute')
 or has_function_privilege('anon','public.guard_frozen_gem_reward_version_v2()','execute')
 or not has_function_privilege('service_role','public.native_gem_reward_reservations_released_v2()','execute')
 or not has_function_privilege('service_role','public.guard_frozen_gem_reward_version_v2()','execute')
 then raise exception 'native_gem_version_guard_acl_drift';end if;
end $preflight$;

create temporary table gem_version_fixture(id integer primary key,
 gem_reward_version smallint not null default 1 check(gem_reward_version in (1,2))) on commit drop;
create trigger fixture_freeze before insert or update of gem_reward_version
 on gem_version_fixture for each row execute function public.guard_frozen_gem_reward_version_v2();

insert into gem_version_fixture(id) values(1);
do $prepared$
begin
 begin
  insert into gem_version_fixture values(2,2);
  raise exception 'premature_v2_insert_accepted';
 exception when others then
  if sqlerrm<>'gem_reward_version_not_current' then raise;end if;
 end;
 begin
  update gem_version_fixture set gem_reward_version=2 where id=1;
  raise exception 'legacy_receipt_reclassified';
 exception when others then
  if sqlerrm<>'gem_reward_version_immutable' then raise;end if;
 end;
end $prepared$;

-- Exercise the exact trigger with the released gate, without touching either
-- real reservation table or executing a settlement against an account.
create or replace function public.native_gem_reward_reservations_released_v2()
returns boolean language sql stable set search_path='' as $$select true$$;
alter table gem_version_fixture alter column gem_reward_version set default 2;
insert into gem_version_fixture(id) values(3);
do $released$
begin
 if (select gem_reward_version from gem_version_fixture where id=1) is distinct from 1
 or (select gem_reward_version from gem_version_fixture where id=3) is distinct from 2
 then raise exception 'initial_cutover_changed_frozen_version';end if;
 begin
  insert into gem_version_fixture values(4,1);
  raise exception 'legacy_insert_after_cutover_accepted';
 exception when others then
  if sqlerrm<>'gem_reward_version_not_current' then raise;end if;
 end;
end $released$;

create or replace function public.native_gem_reward_reservations_released_v2()
returns boolean language sql stable set search_path='' as $$select false$$;
alter table gem_version_fixture alter column gem_reward_version set default 1;
insert into gem_version_fixture(id) values(5);
do $paused$
begin
 begin
  update gem_version_fixture set gem_reward_version=1 where id=3;
  raise exception 'paused_native_receipt_reclassified';
 exception when others then
  if sqlerrm<>'gem_reward_version_immutable' then raise;end if;
 end;
 begin
  insert into gem_version_fixture values(6,2);
  raise exception 'paused_native_insert_accepted';
 exception when others then
  if sqlerrm<>'gem_reward_version_not_current' then raise;end if;
 end;
end $paused$;

create or replace function public.native_gem_reward_reservations_released_v2()
returns boolean language sql stable set search_path='' as $$select true$$;
alter table gem_version_fixture alter column gem_reward_version set default 2;
insert into gem_version_fixture(id) values(7);
do $resumed$
begin
 if (select array_agg(gem_reward_version order by id) from gem_version_fixture)
     is distinct from array[1,2,1,2]::smallint[]
 then raise exception 'pause_resume_version_conservation_failed';end if;
 begin
  update gem_version_fixture set gem_reward_version=2 where id=5;
  raise exception 'pause_legacy_receipt_reclassified';
 exception when others then
  if sqlerrm<>'gem_reward_version_immutable' then raise;end if;
 end;
end $resumed$;
rollback;
