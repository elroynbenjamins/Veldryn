-- REVIEW-ONLY catalog inventory. No player data or mutations.
-- Run before preparing an erasure migration; a catalog match does not prove
-- that a row can be deleted, that shared rewards are settled, or that a
-- retention policy is lawful. Inspect non-FK references and storage separately.
with recursive direct_fk as (
 select k.oid, k.conrelid, n.nspname as schema_name, c.relname as table_name,
        k.conname as constraint_name, k.confdeltype,
        pg_catalog.pg_get_constraintdef(k.oid) as definition,
        k.convalidated as validated
 from pg_catalog.pg_constraint k
 join pg_catalog.pg_class c on c.oid=k.conrelid
 join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where k.contype='f' and k.confrelid='auth.users'::regclass
), cascade_edges as (
 select distinct k.confrelid as parent, k.conrelid as child
 from pg_catalog.pg_constraint k
 where k.contype='f' and k.confdeltype='c'
), reachable(root_oid,relation_oid) as (
 select oid,conrelid from direct_fk where confdeltype='c'
 union
 select r.root_oid,e.child
 from reachable r join cascade_edges e on e.parent=r.relation_oid
), inventory as (
 select d.schema_name,d.table_name,d.constraint_name,d.definition,d.validated,
 case d.confdeltype when 'c' then 'cascade' when 'n' then 'set_null'
 when 'd' then 'set_default' when 'r' then 'restrict' when 'a' then 'no_action'
 else 'unknown' end as delete_action,
 case
  when d.schema_name='private' and d.table_name='google_play_purchases_v1'
   then 'financial_retention_and_replay_review'
  when d.schema_name='public' and d.table_name='expedition_runs'
   then 'shared_dungeon_retention_review'
  when d.confdeltype in ('a','r') then 'blocking_dependency_review'
  else 'unclassified_review_required'
 end as review_hint,
 (select count(*) from reachable r where r.root_oid=d.oid and r.relation_oid<>d.conrelid) as downstream_cascade_relations
 from direct_fk d
)
select pg_catalog.jsonb_build_object(
 'direct_constraint_count',(select count(*) from inventory),
 'action_counts',(select coalesce(jsonb_object_agg(delete_action,n),'{}'::jsonb) from (select delete_action,count(*) n from inventory group by delete_action) x),
 'inventory',(select coalesce(jsonb_agg(to_jsonb(i) order by schema_name,table_name,constraint_name),'[]'::jsonb) from inventory i)
) as erasure_dependency_inventory;
