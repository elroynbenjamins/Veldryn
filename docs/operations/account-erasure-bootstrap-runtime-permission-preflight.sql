-- READ ONLY. Run only after candidate role exists. Effective privileges,
-- not merely explicit ACL entries. No credentials or player data returned.
with ns as (
 select oid,nspname,
 has_schema_privilege('veldryn_erasure_bootstrap_executor_candidate',oid,'USAGE') usable,
 has_schema_privilege('veldryn_erasure_bootstrap_executor_candidate',oid,'CREATE') can_create
 from pg_namespace where nspname not like 'pg_%' and nspname<>'information_schema'
), inventory as (
 select nspname,usable,can_create,
 (select count(*) from pg_proc p where p.pronamespace=ns.oid and usable and has_function_privilege('veldryn_erasure_bootstrap_executor_candidate',p.oid,'EXECUTE')) executable_functions,
 (select count(*) from pg_proc p where p.pronamespace=ns.oid and usable and p.prosecdef and has_function_privilege('veldryn_erasure_bootstrap_executor_candidate',p.oid,'EXECUTE')) executable_definers,
 (select count(*) from pg_class c where c.relnamespace=ns.oid and usable and c.relkind in ('r','p','v','m','f') and (has_table_privilege('veldryn_erasure_bootstrap_executor_candidate',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_any_column_privilege('veldryn_erasure_bootstrap_executor_candidate',c.oid,'SELECT,INSERT,UPDATE'))) accessible_relations
 from ns
)
select jsonb_build_object(
 'databaseCreate',has_database_privilege('veldryn_erasure_bootstrap_executor_candidate',current_database(),'CREATE'),
 'databaseTemp',has_database_privilege('veldryn_erasure_bootstrap_executor_candidate',current_database(),'TEMP'),
 'unexpectedExtensionAccess',exists(select 1 from inventory where nspname not in ('private','public') and usable),
 'unexpectedRelationAccess',exists(select 1 from inventory where accessible_relations<>0),
 'unexpectedDefinerAccess',exists(select 1 from inventory where (nspname<>'private' and executable_definers<>0) or (nspname='private' and executable_definers<>1)),
 'privateGatewayOnly',exists(select 1 from inventory where nspname='private' and executable_functions=1 and executable_definers=1 and accessible_relations=0),
 'schemas',(select jsonb_agg(to_jsonb(inventory) order by nspname) from inventory)
) as permission_review;
-- A false unexpected-* result is not sufficient for activation: audit the
-- actual runtime login, PUBLIC/inherited grants, invoker code and transport.
