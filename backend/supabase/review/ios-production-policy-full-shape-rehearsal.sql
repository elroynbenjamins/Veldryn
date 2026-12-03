-- REVIEW ONLY: run against staging or disposable PostgreSQL, never deploy.
-- Exact nine-column production shape observed 2026-12-03; synthetic rows.
-- All writes are pg_temp; rollback even on success. No public object changes.
begin;
create temporary table qa_ios_policy_full (
 platform text primary key,
 latest_version text not null default '0.1.0',
 minimum_version text not null default '0.1.0',
 force_after timestamptz,
 title text not null default 'VELDRYN has been updated',
 message text not null default 'This version is no longer supported. Update to continue your adventure.',
 maintenance_mode boolean not null default false,
 maintenance_message text not null default 'VELDRYN is temporarily unavailable while maintenance is completed.',
 updated_at timestamptz not null default now(),
 constraint qa_ios_platform_check check(platform in ('android','other'))
) on commit drop;
alter table pg_temp.qa_ios_policy_full enable row level security;
create policy qa_ios_public_read on pg_temp.qa_ios_policy_full for select to anon,authenticated using (true);
revoke all on pg_temp.qa_ios_policy_full from public,anon,authenticated,service_role;
grant select on pg_temp.qa_ios_policy_full to anon,authenticated;
insert into pg_temp.qa_ios_policy_full(platform,latest_version,minimum_version,title,message,updated_at)
values ('android','1.0.13','1.0.13','VELDRYN 1.0.13 update','Update to VELDRYN 1.0.13 to continue your adventure.','2026-11-27T20:37:34.966831+00:00'),
 ('other','1.0.10','1.0.10','VELDRYN has been updated','This version is no longer supported. Update to VELDRYN 1.0.10 to continue your adventure.','2026-11-25T17:00:40.349866+00:00');
create temporary table qa_ios_policy_before on commit drop as select * from pg_temp.qa_ios_policy_full;
do $$ begin
 begin
  insert into pg_temp.qa_ios_policy_full(platform) values('ios');
  raise exception 'old_constraint_accepted_ios';
 exception when check_violation then null;
 end;
end $$;
-- Minimal proposed schema change: keep platform PK, all columns and privileges.
-- No staging channel-key conversion or blanket service-role grants.
alter table pg_temp.qa_ios_policy_full drop constraint qa_ios_platform_check;
alter table pg_temp.qa_ios_policy_full add constraint qa_ios_platform_check check(platform in ('android','other','ios'));
-- Synthetic held lane: maintenance true prevents explicit iOS gameplay when
-- paired with the independent server gate. Not a production release decision.
insert into pg_temp.qa_ios_policy_full(platform,latest_version,minimum_version,title,message,maintenance_mode)
values('ios','1.2.0','1.2.0','VELDRYN iOS','iOS release is not yet available.',true);
do $$
declare r text; p text;
begin
 if (select count(*) from pg_temp.qa_ios_policy_full)<>3 or
    (select count(*) from pg_temp.qa_ios_policy_full where platform='ios' and maintenance_mode and minimum_version='1.2.0')<>1 then
   raise exception 'invalid_lane_inventory'; end if;
 if exists(select * from pg_temp.qa_ios_policy_before except select * from pg_temp.qa_ios_policy_full where platform<>'ios')
 or exists(select * from pg_temp.qa_ios_policy_full where platform<>'ios' except select * from pg_temp.qa_ios_policy_before) then
   raise exception 'legacy_policy_changed'; end if;
 begin
  insert into pg_temp.qa_ios_policy_full(platform) values('ios');
  raise exception 'duplicate_ios_accepted';
 exception when unique_violation then null;
 end;
 begin
  insert into pg_temp.qa_ios_policy_full(platform) values('unknown');
  raise exception 'unknown_platform_accepted';
 exception when check_violation then null;
 end;
 begin
  insert into pg_temp.qa_ios_policy_full(platform) values(null);
  raise exception 'null_platform_accepted';
 exception when not_null_violation then null;
 end;
 foreach r in array array['anon','authenticated','service_role'] loop
  if has_table_privilege(r,'pg_temp.qa_ios_policy_full','SELECT') is distinct from (r<>'service_role') then
   raise exception 'unexpected_select_privilege: %',r; end if;
  foreach p in array array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
   if has_table_privilege(r,'pg_temp.qa_ios_policy_full',p) then raise exception 'unexpected_privilege: % %',r,p; end if;
  end loop;
 end loop;
 if not (select relrowsecurity and not relforcerowsecurity from pg_class where oid='pg_temp.qa_ios_policy_full'::regclass) or
    (select count(*) from pg_policy where polrelid='pg_temp.qa_ios_policy_full'::regclass and polcmd='r' and pg_get_expr(polqual,polrelid)='true' and polwithcheck is null and polroles @> array[(select oid from pg_roles where rolname='anon'),(select oid from pg_roles where rolname='authenticated')])<>1 or
    (select count(*) from pg_policy where polrelid='pg_temp.qa_ios_policy_full'::regclass)<>1 then
  raise exception 'rls_contract_changed'; end if;
 -- Mutating only the proposed lane must leave every legacy field untouched.
 update pg_temp.qa_ios_policy_full set maintenance_mode=false,minimum_version='1.2.1',latest_version='1.2.1' where platform='ios';
 if exists(select * from pg_temp.qa_ios_policy_before except select * from pg_temp.qa_ios_policy_full where platform<>'ios')
 or exists(select * from pg_temp.qa_ios_policy_full where platform<>'ios' except select * from pg_temp.qa_ios_policy_before) then
   raise exception 'ios_update_changed_legacy'; end if;
end $$;
rollback;
select 'full production shape fixture passed' as result,
 to_regclass('pg_temp.qa_ios_policy_full') is null and to_regclass('pg_temp.qa_ios_policy_before') is null as temporary_tables_removed;
