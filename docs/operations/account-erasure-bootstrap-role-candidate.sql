-- REVIEW ONLY. No login, password, connection URL, membership or public RPC.
-- The trusted runtime must be separately authenticated and its complete
-- inherited PUBLIC privileges audited before assigning any login membership.
create role veldryn_erasure_bootstrap_executor_candidate nologin noinherit nocreatedb nocreaterole nosuperuser noreplication nobypassrls;
grant usage on schema private to veldryn_erasure_bootstrap_executor_candidate;
create function private.erasure_bootstrap_gateway_candidate(a uuid,s uuid)
returns boolean language sql volatile security definer set search_path='' as $$
 select private.erasure_bootstrap_session_candidate(a,s)
$$;
revoke all on function private.erasure_bootstrap_gateway_candidate(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.erasure_bootstrap_gateway_candidate(uuid,uuid) to veldryn_erasure_bootstrap_executor_candidate;
do $acl$
begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='private' and p.proname like '%candidate' and p.proname<>'erasure_bootstrap_gateway_candidate'
 and has_function_privilege('veldryn_erasure_bootstrap_executor_candidate',p.oid,'EXECUTE')) then raise exception 'ERASURE_BOOTSTRAP_EXTRA_FUNCTION';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='private' and c.relkind in ('r','p') and c.relname like '%candidate'
 and (has_table_privilege('veldryn_erasure_bootstrap_executor_candidate',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_any_column_privilege('veldryn_erasure_bootstrap_executor_candidate',c.oid,'SELECT,INSERT,UPDATE')))
 then raise exception 'ERASURE_BOOTSTRAP_EXTRA_TABLE';end if;
end $acl$;
