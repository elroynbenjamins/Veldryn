-- REVIEW CANDIDATE ONLY. Not a migration; do not apply to a connected project.
-- Future migration must be generated and reviewed after all null-owner consumers
-- and settlement/fencing paths are audited. No account data is modified here.
begin;
-- Prevent concurrent schema drift during the reviewed migration transaction.
lock table public.expedition_runs in access exclusive mode;
do $$
begin
 if not exists (
  select 1 from pg_catalog.pg_constraint c
  join pg_catalog.pg_attribute a on a.attrelid=c.conrelid and a.attname='created_by'
  where c.conrelid='public.expedition_runs'::regclass
    and c.conname='expedition_runs_created_by_fkey'
    and c.contype='f' and c.confrelid='auth.users'::regclass
    and c.conkey=array[a.attnum] and c.confdeltype='c' and a.attnotnull
    and c.confkey=array[(select attnum from pg_catalog.pg_attribute where attrelid='auth.users'::regclass and attname='id')]
 ) then raise exception 'unexpected_expedition_creator_schema';end if;
end $$;
alter table public.expedition_runs
 drop constraint expedition_runs_created_by_fkey,
 alter column created_by drop not null,
 add constraint expedition_runs_created_by_fkey foreign key(created_by)
  references auth.users(id) on delete restrict,
 add constraint expedition_runs_detached_creator_terminal_check
  check (created_by is not null or status in ('completed','failed','abandoned'));
-- No automatic SET NULL: the worker must intentionally reconcile and detach
-- each settled run before Auth deletion, preserving legitimate shared records.
-- Active run creators can never be NULL. Terminal status alone is not proof
-- of settled rewards, privacy cleanup, or authority to detach a creator.
commit;
