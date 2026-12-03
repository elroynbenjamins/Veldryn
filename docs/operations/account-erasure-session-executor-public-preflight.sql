-- READ ONLY. Baseline for a future NOLOGIN role with no memberships.
-- No player records, credentials, role creation or permission changes.
-- PUBLIC privileges cannot be denied by revoking a grant from one role.
-- This is a necessary preflight, not a sufficient effective ACL proof.
with schemas as (
 select n.oid,n.nspname,
 exists(select 1 from aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where a.grantee=0 and a.privilege_type='USAGE') as usable,
 exists(select 1 from aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a where a.grantee=0 and a.privilege_type='CREATE') as creatable
 from pg_namespace n where n.nspname not like 'pg_%' and n.nspname<>'information_schema'
), public_functions as (
 select s.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as args,p.prosecdef
 from schemas s join pg_proc p on p.pronamespace=s.oid where s.usable and
 exists(select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE')
), public_relations as (
 select distinct s.nspname,c.relname,c.relkind
 from schemas s join pg_class c on c.relnamespace=s.oid where s.usable and c.relkind in ('r','p','v','m','f','S')
 and (exists(select 1 from aclexplode(coalesce(c.relacl,acldefault(case when c.relkind='S' then 's'::"char" else 'r'::"char" end,c.relowner))) a
 where a.grantee=0)
 or exists(select 1 from pg_attribute at cross join lateral aclexplode(at.attacl) a where at.attrelid=c.oid and at.attnum>0 and not at.attisdropped and a.grantee=0))
), db as (
 select exists(select 1 from pg_database d cross join lateral aclexplode(coalesce(d.datacl,acldefault('d',d.datdba))) a where d.datname=current_database() and a.grantee=0 and a.privilege_type='CREATE') as creatable,
 exists(select 1 from pg_database d cross join lateral aclexplode(coalesce(d.datacl,acldefault('d',d.datdba))) a where d.datname=current_database() and a.grantee=0 and a.privilege_type='TEMPORARY') as temporary
)
select jsonb_build_object(
 'publicBaselinePass',not db.creatable and not exists(select 1 from schemas where creatable) and not exists(select 1 from public_functions) and not exists(select 1 from public_relations),
 'databaseCreate',db.creatable,'databaseTemp',db.temporary,
 'schemaCreate',coalesce((select jsonb_agg(nspname order by nspname) from schemas where creatable),'[]'::jsonb),
 'functionCount',(select count(*) from public_functions),
 'functionsBySchema',coalesce((select jsonb_agg(to_jsonb(g) order by nspname) from (select nspname,count(*) as function_count,count(*) filter(where prosecdef) as definer_count from public_functions group by nspname) g),'[]'::jsonb),
 'functions',coalesce((select jsonb_agg(to_jsonb(f) order by nspname,proname,args) from public_functions f),'[]'::jsonb),
 'relations',coalesce((select jsonb_agg(to_jsonb(r) order by nspname,relname) from public_relations r),'[]'::jsonb),
 'candidateRoleExists',exists(select 1 from pg_roles where rolname='veldryn_erasure_session_executor_candidate')
) as permission_preflight from db;
-- Do not revoke PUBLIC wholesale. Review dependencies and preserve existing
-- application and managed-service callers before any separately approved ACL
-- change. Re-audit actual runtime login, role membership, TEMP, transport,
-- extensions and exact private gateways after provisioning.
