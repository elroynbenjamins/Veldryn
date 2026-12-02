-- REVIEW / staging fixture rehearsal only. Never apply as a migration.
-- Read the existing staging policy rows into a temporary copy. Production
-- shape is modeled independently; no writes to public tables or production.
begin;
create temporary table qa_staging_release_policy
  (like public.app_release_policy including defaults including constraints including indexes)
  on commit drop;
insert into pg_temp.qa_staging_release_policy select * from public.app_release_policy;
do $$
begin
  if (select count(*) from pg_temp.qa_staging_release_policy)<>3
    or (select count(*) from pg_temp.qa_staging_release_policy where platform='android')<>1
    or (select count(*) from pg_temp.qa_staging_release_policy where platform='other')<>2
    or exists(select 1 from pg_temp.qa_staging_release_policy where platform='ios')
    then raise exception 'staging_policy_inventory_changed'; end if;
end $$;
-- Proposed staging-only lane. 0.1.0 is a synthetic rehearsal value, not an
-- approved production minimum. Channel remains unique; current iOS builds
-- inherit staging, but a unique explicit platform query need not match channel.
insert into pg_temp.qa_staging_release_policy
  (channel,platform,minimum_version,latest_version,maintenance_mode,ios_store_url)
  values ('staging-ios','ios','0.1.0','0.1.0',false,'https://apps.apple.com/app/id6841435363');

-- Production has a platform primary key and a two-value CHECK instead.
-- Model only the policy fields and constraints needed for this rehearsal.
create temporary table qa_production_release_policy(
  platform text primary key,
  minimum_version text not null,
  latest_version text not null,
  force_after timestamptz,
  maintenance_mode boolean not null default false,
  constraint qa_production_platform_check check(platform in ('android','other'))
) on commit drop;
insert into pg_temp.qa_production_release_policy(platform,minimum_version,latest_version)
  values ('android','1.0.13','1.0.13'),('other','1.0.10','1.0.10');
do $$ begin
  begin
    insert into pg_temp.qa_production_release_policy(platform,minimum_version,latest_version)
      values ('ios','0.1.0','0.1.0');
    raise exception 'original_constraint_should_reject_ios';
  exception when check_violation then null;
  end;
end $$;
alter table pg_temp.qa_production_release_policy drop constraint qa_production_platform_check;
alter table pg_temp.qa_production_release_policy add constraint qa_production_platform_check
  check(platform in ('android','other','ios'));
insert into pg_temp.qa_production_release_policy(platform,minimum_version,latest_version)
  values ('ios','0.1.0','0.1.0');

do $$ begin
  if (select count(*) from pg_temp.qa_staging_release_policy where platform='ios')<>1
     or (select count(*) from pg_temp.qa_production_release_policy where platform='ios')<>1
     then raise exception 'ios_lane_not_unique'; end if;
  if exists(select * from public.app_release_policy
    except select * from pg_temp.qa_staging_release_policy where platform is distinct from 'ios')
    or exists(select * from pg_temp.qa_staging_release_policy where platform is distinct from 'ios'
    except select * from public.app_release_policy)
    then raise exception 'existing_staging_policies_changed'; end if;
  if not exists(select 1 from pg_temp.qa_production_release_policy where platform='android' and minimum_version='1.0.13' and latest_version='1.0.13' and not maintenance_mode)
     or not exists(select 1 from pg_temp.qa_production_release_policy where platform='other' and minimum_version='1.0.10' and latest_version='1.0.10' and not maintenance_mode)
     then raise exception 'existing_production_fixtures_changed'; end if;
  begin
    insert into pg_temp.qa_production_release_policy(platform,minimum_version,latest_version)
      values ('ios','9.0.0','9.0.0');
    raise exception 'duplicate_ios_should_reject';
  exception when unique_violation then null;
  end;
  begin
    insert into pg_temp.qa_production_release_policy(platform,minimum_version,latest_version)
      values ('unknown','0.1.0','0.1.0');
    raise exception 'unknown_platform_should_reject';
  exception when check_violation then null;
  end;
  -- The duplicated legacy other lane is NOT fixed by adding iOS.
  if (select count(*) from pg_temp.qa_staging_release_policy where platform='other')<>2
     or exists(select 1 from pg_temp.qa_staging_release_policy where platform='other' and channel='staging')
     then raise exception 'unexpected_legacy_lane_shape'; end if;
end $$;
rollback;
select 'isolated iOS lane fixture passed' as result,
  to_regclass('pg_temp.qa_staging_release_policy') is null
  and to_regclass('pg_temp.qa_production_release_policy') is null as temporary_tables_removed;
