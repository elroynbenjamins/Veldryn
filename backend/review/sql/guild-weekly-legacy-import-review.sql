-- Offline import rehearsal only, after installing the disposable review schema.
-- Source rows match the historical composite attempt key. The operator must
-- export from one consistent snapshot and supply explicit approved week mapping.
begin;
do $$ begin
 if current_database()<>'veldryn_guild_review' then raise exception 'DISPOSABLE_REVIEW_DATABASE_REQUIRED'; end if;
end $$;
set local search_path=guild_weekly_review,pg_catalog;
create table legacy_export (
 encounter_id text not null,account_id text not null,request_id text not null,
 created_at timestamptz not null,resolved_at timestamptz,
 primary key(encounter_id,account_id,request_id),
 check(resolved_at is null or resolved_at>=created_at)
);
create table legacy_week_mapping (
 encounter_id text primary key,week_key text not null,
 starts_at timestamptz not null,ends_at timestamptz not null,
 check(ends_at>starts_at)
);
create function import_legacy_review() returns bigint language plpgsql
set search_path=guild_weekly_review,pg_catalog as $$
declare imported bigint;
begin
 -- Offline only: exclusive freeze against new reservations/settlements.
 lock table account_week,boss,attempt,legacy_attempt,legacy_export,legacy_week_mapping in access exclusive mode;
 if exists(select 1 from attempt) then raise exception 'IMPORT_AFTER_CUTOVER'; end if;
 if exists(select 1 from legacy_export e left join legacy_week_mapping w using(encounter_id)
 where w.encounter_id is null or e.created_at<w.starts_at or e.created_at>=w.ends_at) then raise exception 'LEGACY_WEEK_MAPPING_REQUIRED'; end if;
 -- Canonical JSON-array identity avoids ambiguous concatenation; no hash collision.
 if exists(select 1 from legacy_export e join legacy_week_mapping w using(encounter_id)
 join legacy_attempt a on a.source_id=jsonb_build_array(e.encounter_id,e.account_id,e.request_id)::text
 where (a.account_id,a.week_key,a.pending) is distinct from (e.account_id,w.week_key,e.resolved_at is null))
 then raise exception 'LEGACY_IMPORT_CONFLICT'; end if;
 insert into account_week(account_id,week_key)
 select distinct e.account_id,w.week_key from legacy_export e join legacy_week_mapping w using(encounter_id)
 on conflict do nothing;
 insert into legacy_attempt(source_id,account_id,week_key,pending)
 select jsonb_build_array(e.encounter_id,e.account_id,e.request_id)::text,e.account_id,w.week_key,e.resolved_at is null
 from legacy_export e join legacy_week_mapping w using(encounter_id)
 on conflict(source_id) do nothing;
 get diagnostics imported=row_count;
 return imported;
end $$;
revoke all on legacy_export,legacy_week_mapping from public;
revoke all on function import_legacy_review() from public;
commit;
