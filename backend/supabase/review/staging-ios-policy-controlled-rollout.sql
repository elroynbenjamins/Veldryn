-- REVIEW ONLY. Not an automatic migration. Never run on production.
-- Before enabling: approve canonical preview wording; verify supported clients
-- use platform reads; securely export original rows, constraints and grants;
-- deploy and verify the independent server gate on staging; approve iOS minimum.
-- Default guard refuses all writes. Default transaction rolls back.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';
do $$ begin
  if not false then raise exception 'staging_ios_rollout_review_only'; end if;
end $$;
lock table public.app_release_policy in access exclusive mode;
create temporary table qa_ios_policy_original on commit drop as
 select * from public.app_release_policy;
do $$ begin
 if not exists(select 1 from pg_constraint where conrelid='public.app_release_policy'::regclass
   and contype='p' and pg_get_constraintdef(oid)='PRIMARY KEY (channel)')
 or (select count(*) from pg_temp.qa_ios_policy_original)<>3
 or (select count(*) from pg_temp.qa_ios_policy_original where platform='other' and channel in ('preview','production'))<>2
 or (select count(*) from pg_temp.qa_ios_policy_original where platform='android' and channel='staging')<>1
 or exists(select 1 from pg_temp.qa_ios_policy_original where minimum_version<>'0.1.0' or latest_version<>'0.1.0' or maintenance_mode or force_after is not null)
 or (select count(distinct (to_jsonb(p)-'channel'-'updated_at'-'update_title'-'update_message')) from pg_temp.qa_ios_policy_original p where platform='other')<>1
 then raise exception 'staging_policy_schema_or_rows_changed'; end if;
 if not (select relrowsecurity from pg_class where oid='public.app_release_policy'::regclass)
 or not has_table_privilege('anon','public.app_release_policy','SELECT')
 or not has_table_privilege('authenticated','public.app_release_policy','SELECT')
 or has_table_privilege('anon','public.app_release_policy','INSERT,UPDATE,DELETE')
 or has_table_privilege('authenticated','public.app_release_policy','INSERT,UPDATE,DELETE')
 then raise exception 'release_policy_access_changed'; end if;
 if exists(select 1 from pg_constraint where confrelid='public.app_release_policy'::regclass and contype='f')
 or exists(select 1 from pg_trigger where tgrelid='public.app_release_policy'::regclass and not tgisinternal)
 then raise exception 'unexpected_policy_dependency'; end if;
end $$;
-- Proposed canonical choice is preview. A live rollout requires the
-- original production-channel row to be archived outside this transaction.
delete from public.app_release_policy where platform='other' and channel='production';
alter table public.app_release_policy alter column platform set not null;
alter table public.app_release_policy add constraint staging_release_policy_platform_unique unique(platform);
alter table public.app_release_policy add constraint staging_release_policy_platform_check check(platform in ('android','other','ios'));
insert into public.app_release_policy(channel,platform,minimum_version,latest_version,maintenance_mode,ios_store_url)
values ('staging-ios','ios','0.1.0','0.1.0',false,'https://apps.apple.com/app/id6841435363');
do $$ begin
 if (select count(*) from public.app_release_policy)<>3
 or (select count(*) from public.app_release_policy where platform='android')<>1
 or (select count(*) from public.app_release_policy where platform='other')<>1
 or (select count(*) from public.app_release_policy where platform='ios')<>1
 or exists(select * from pg_temp.qa_ios_policy_original where channel in ('staging','preview')
   except select * from public.app_release_policy where platform<>'ios')
 or exists(select * from public.app_release_policy where platform<>'ios'
   except select * from pg_temp.qa_ios_policy_original where channel in ('staging','preview'))
 then raise exception 'policy_reconciliation_failed'; end if;
end $$;
-- Deliberate rollback. Do not replace with COMMIT without separate
-- release review, exact environment verification, backup and rollback plan.
rollback;
