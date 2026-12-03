-- REVIEW ONLY. Compose after session-revocation-store. No login, membership,
-- credentials, public RPC, proof issuer, claim gateway or Auth provider dispatch.
-- The narrowly scoped definer gateways are necessary to access owner-only
-- proof/attempt tables without granting the executor any direct table rights.
-- A trusted scheduler must supply a current bound lease out of band.
create role veldryn_erasure_session_executor_candidate nologin noinherit nocreatedb nocreaterole nosuperuser noreplication nobypassrls;
grant usage on schema private to veldryn_erasure_session_executor_candidate;

create function private.erasure_session_worker_observe_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language sql volatile security definer set search_path='' as $$
 select private.erasure_session_observe_candidate(a,r,v,t)
$$;
create function private.erasure_session_worker_reserve_candidate(a uuid,r uuid,v bigint,t uuid,s uuid)
returns jsonb language sql volatile security definer set search_path='' as $$
 select private.erasure_session_reserve_candidate(a,r,v,t,s)
$$;
create function private.erasure_session_worker_record_candidate(a uuid,r uuid,v bigint,t uuid,eid uuid)
returns boolean language sql volatile security definer set search_path='' as $$
 select private.erasure_session_record_candidate(a,r,v,t,eid)
$$;
revoke all on function private.erasure_session_worker_observe_candidate(uuid,uuid,bigint,uuid),
 private.erasure_session_worker_reserve_candidate(uuid,uuid,bigint,uuid,uuid),
 private.erasure_session_worker_record_candidate(uuid,uuid,bigint,uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function private.erasure_session_worker_observe_candidate(uuid,uuid,bigint,uuid),
 private.erasure_session_worker_reserve_candidate(uuid,uuid,bigint,uuid,uuid),
 private.erasure_session_worker_record_candidate(uuid,uuid,bigint,uuid,uuid)
 to veldryn_erasure_session_executor_candidate;

-- Fail closed on effective permissions, including implicit PUBLIC grants.
-- Do not revoke unrelated application privileges automatically.
do $acl$
declare ex oid:='veldryn_erasure_session_executor_candidate'::regrole;
 allowed oid[]:=array[
 'private.erasure_session_worker_observe_candidate(uuid,uuid,bigint,uuid)'::regprocedure::oid,
 'private.erasure_session_worker_reserve_candidate(uuid,uuid,bigint,uuid,uuid)'::regprocedure::oid,
 'private.erasure_session_worker_record_candidate(uuid,uuid,bigint,uuid,uuid)'::regprocedure::oid];
begin
 if exists(select 1 from pg_auth_members where member=ex or roleid=ex) then raise exception 'SESSION_EXECUTOR_MEMBERSHIP';end if;
 if exists(select 1 from pg_namespace n where n.nspname not like 'pg_%' and n.nspname<>'information_schema' and has_schema_privilege(ex,n.oid,'CREATE')) then raise exception 'SESSION_EXECUTOR_SCHEMA_CREATE';end if;
 if has_database_privilege(ex,current_database(),'CREATE') then raise exception 'SESSION_EXECUTOR_DATABASE_CREATE';end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname not like 'pg_%' and n.nspname<>'information_schema'
 and has_schema_privilege(ex,n.oid,'USAGE') and has_function_privilege(ex,p.oid,'EXECUTE')
 and not(p.oid=any(allowed))) then raise exception 'SESSION_EXECUTOR_EXTRA_FUNCTION';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname not like 'pg_%' and n.nspname<>'information_schema'
 and has_schema_privilege(ex,n.oid,'USAGE') and
 ((c.relkind in ('r','p','v','m','f') and
 (has_table_privilege(ex,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege(ex,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
 or (c.relkind='S' and has_sequence_privilege(ex,c.oid,'USAGE,SELECT,UPDATE'))))
 then raise exception 'SESSION_EXECUTOR_EXTRA_RELATION';end if;
 if exists(select 1 from unnest(allowed) f where not has_function_privilege(ex,f,'EXECUTE') or
 exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,f,'EXECUTE')))
 then raise exception 'SESSION_EXECUTOR_GATEWAY_ACL';end if;
end $acl$;
-- Before any login membership is assigned, repeat the effective permission
-- audit against the actual login, including TEMP, connection transport,
-- extensions and inherited privileges. No runtime is enabled by this file.
