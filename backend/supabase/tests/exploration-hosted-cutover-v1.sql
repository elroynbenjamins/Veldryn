-- Staging rollback only; install candidate in same transaction first.
do $test$
begin
 if (select phase from private.scouting_hosted_cutover_v1 where singleton)<>'legacy' then raise exception 'default phase';end if;
 set local role service_role;
 if (select gates_passed from private.scouting_hosted_cutover_v1 where singleton) then raise exception 'enabled by default';end if;
 begin update private.scouting_hosted_cutover_v1 set phase='scouting',gates_passed=true;raise exception 'service gate write allowed';exception when insufficient_privilege then null;end;
 reset role;
 begin update private.scouting_hosted_cutover_v1 set phase='drain',gates_passed=true;raise exception 'invalid phase allowed';exception when check_violation then null;end;
 update private.scouting_hosted_cutover_v1 set phase='drain';
 if not exists(select 1 from pg_locks where pid=pg_backend_pid() and locktype='advisory' and mode='ExclusiveLock' and granted) then raise exception 'transition lock missing';end if;
 if has_table_privilege('authenticated','private.scouting_hosted_cutover_v1','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('anon','private.scouting_hosted_cutover_v1','SELECT,INSERT,UPDATE,DELETE') then raise exception 'client gate access';end if;
end $test$;
