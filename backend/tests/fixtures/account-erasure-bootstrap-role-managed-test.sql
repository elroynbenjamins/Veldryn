-- Outer rollback transaction; same ordered composition as full composition fixture then bootstrap role candidate.
-- Managed rollback-only. Test membership exists solely in this transaction.
grant veldryn_erasure_bootstrap_executor_candidate to postgres with inherit false, set true;
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000281',true),('d38e0000-1212-4c33-9abc-000000000282',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000283','d38e0000-1212-4c33-9abc-000000000281',null);
set local role veldryn_erasure_bootstrap_executor_candidate;
do $test$
begin
 if not private.erasure_bootstrap_gateway_candidate('d38e0000-1212-4c33-9abc-000000000281','d38e0000-1212-4c33-9abc-000000000283') or private.erasure_bootstrap_gateway_candidate('d38e0000-1212-4c33-9abc-000000000282','d38e0000-1212-4c33-9abc-000000000283') then raise exception 'BOOTSTRAP_GATEWAY_BINDING';end if;
end $test$;
reset role;
do $test$
begin
 if not exists(select 1 from private.account_erasure_serial_gate_candidate where account_id='d38e0000-1212-4c33-9abc-000000000281') or exists(select 1 from private.account_erasure_serial_gate_candidate where account_id='d38e0000-1212-4c33-9abc-000000000282') then raise exception 'BOOTSTRAP_GATEWAY_STATE';end if;
 if exists(select 1 from pg_roles where rolname='veldryn_erasure_bootstrap_executor_candidate' and (rolcanlogin or rolbypassrls or rolsuper or rolcreaterole or rolcreatedb)) then raise exception 'BOOTSTRAP_ROLE_ATTR';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.erasure_bootstrap_gateway_candidate(uuid,uuid)','EXECUTE')) then raise exception 'BOOTSTRAP_GATEWAY_ACL';end if;
end $test$;
select true as assertions_passed,48 as composed_candidates;
