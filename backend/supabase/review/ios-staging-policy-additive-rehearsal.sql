-- REVIEW ONLY: staging shape rehearsal, no live public row or schema writes.
-- Preserve ALL existing channel rows. Do not copy the destructive earlier
-- canonicalization proposal or alter the Android/legacy policy.
begin;
create temporary table qa_ios_staging_policy
 (like public.app_release_policy including defaults including constraints including indexes)
 on commit drop;
insert into pg_temp.qa_ios_staging_policy select * from public.app_release_policy;
do $$ begin
 if (select count(*) from pg_temp.qa_ios_staging_policy)<>3
 or (select count(*) from pg_temp.qa_ios_staging_policy where platform='android' and channel='staging')<>1
 or (select count(*) from pg_temp.qa_ios_staging_policy where platform='other' and channel in ('preview','production'))<>2
 or exists(select 1 from pg_temp.qa_ios_staging_policy where minimum_version<>'0.1.0' or latest_version<>'0.1.0' or maintenance_mode or force_after is not null)
 then raise exception 'staging_policy_baseline_changed'; end if;
end $$;
-- Synthetic policy matches existing compatibility minimum: an older server
-- still checking all rows cannot accidentally enforce a stricter minimum.
insert into pg_temp.qa_ios_staging_policy(channel,platform,minimum_version,latest_version,maintenance_mode,ios_store_url)
values ('staging-ios','ios','0.1.0','0.1.0',false,'https://apps.apple.com/app/id6841435363');
do $$ begin
 if (select count(*) from pg_temp.qa_ios_staging_policy)<>4
 or (select count(*) from pg_temp.qa_ios_staging_policy where platform='ios' and channel='staging-ios' and not maintenance_mode and minimum_version='0.1.0' and latest_version='0.1.0' and force_after is null)<>1
 or exists(select * from public.app_release_policy except select * from pg_temp.qa_ios_staging_policy where platform is distinct from 'ios')
 or exists(select * from pg_temp.qa_ios_staging_policy where platform is distinct from 'ios' except select * from public.app_release_policy)
 then raise exception 'staging_ios_additive_fixture_failed'; end if;
 -- Channel PK prevents a duplicate staging-ios key, but not a second ios
 -- platform on another channel: explicit client and server reject ambiguity.
 begin
 insert into pg_temp.qa_ios_staging_policy(channel,platform,minimum_version,latest_version) values ('staging-ios','ios','0.1.0','0.1.0');
 raise exception 'duplicate_channel_accepted';
 exception when unique_violation then null;
 end;
 insert into pg_temp.qa_ios_staging_policy(channel,platform,minimum_version,latest_version) values ('qa-duplicate-ios','ios','0.1.0','0.1.0');
 if (select count(*) from pg_temp.qa_ios_staging_policy where platform='ios')<>2 then raise exception 'duplicate_platform_fixture_failed'; end if;
 delete from pg_temp.qa_ios_staging_policy where channel='qa-duplicate-ios';
end $$;
rollback;
select 'additive staging policy fixture passed' as result,
 to_regclass('pg_temp.qa_ios_staging_policy') is null as temporary_table_removed,
 (select count(*) from public.app_release_policy) as live_row_count,
 (select count(*) from public.app_release_policy where platform='ios') as live_ios_count;
