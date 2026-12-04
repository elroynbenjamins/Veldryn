-- Outer rollback transaction; compose preceding 51 SQL candidates then fast path.
-- Managed rollback-only. Actual gate/fence/session rows and zero-arg RPC.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000321',false),('d38e0000-1212-4c33-9abc-000000000322',true),('d38e0000-1212-4c33-9abc-000000000323',false),('d38e0000-1212-4c33-9abc-000000000324',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000325','d38e0000-1212-4c33-9abc-000000000321',null),('d38e0000-1212-4c33-9abc-000000000326','d38e0000-1212-4c33-9abc-000000000322',null),('d38e0000-1212-4c33-9abc-000000000327','d38e0000-1212-4c33-9abc-000000000323',now()-interval '1 minute'),('d38e0000-1212-4c33-9abc-000000000328','d38e0000-1212-4c33-9abc-000000000324',null);
do $test$
begin
 if not private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000321','d38e0000-1212-4c33-9abc-000000000325') or not private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000322','d38e0000-1212-4c33-9abc-000000000326') then raise exception 'INITIAL_PROVISIONING';end if;
 if private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000323','d38e0000-1212-4c33-9abc-000000000327') or private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000324','d38e0000-1212-4c33-9abc-000000000325') then raise exception 'INVALID_COLD_SESSION';end if;
 if exists(select 1 from private.account_erasure_serial_gate_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000323','d38e0000-1212-4c33-9abc-000000000324')) or exists(select 1 from private.account_erasure_write_fence_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000323','d38e0000-1212-4c33-9abc-000000000324')) then raise exception 'INVALID_COLD_PROVISIONING';end if;
end $test$;
-- Replace provisioning with a tripwire within a rollback-only subtransaction.
-- Returning accounts MUST succeed without invoking it. Restore automatically.
do $test$
declare i int; g timestamp with time zone; f tid;
begin
 select created_at into g from private.account_erasure_serial_gate_candidate where account_id='d38e0000-1212-4c33-9abc-000000000321';
 select ctid into f from private.account_erasure_write_fence_candidate where account_id='d38e0000-1212-4c33-9abc-000000000321';
 begin
  execute $trip$create or replace function private.erasure_provision_account_candidate(a uuid) returns jsonb language plpgsql volatile security invoker set search_path='' set row_security=off as 'begin raise exception ''UNEXPECTED_PROVISIONING_CALL'';end'$trip$;
  for i in 1..100 loop
   if not private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000321','d38e0000-1212-4c33-9abc-000000000325') or not private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000322','d38e0000-1212-4c33-9abc-000000000326') then raise exception 'WARM_SESSION_DENIED';end if;
  end loop;
  if private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000321','d38e0000-1212-4c33-9abc-000000000326') then raise exception 'FOREIGN_WARM_SESSION';end if;
  raise exception 'TEST_RESTORE_TRIPWIRE';
 exception when raise_exception then
  if sqlerrm<>'TEST_RESTORE_TRIPWIRE' then raise;end if;
 end;
 if (select created_at from private.account_erasure_serial_gate_candidate where account_id='d38e0000-1212-4c33-9abc-000000000321') is distinct from g or (select ctid from private.account_erasure_write_fence_candidate where account_id='d38e0000-1212-4c33-9abc-000000000321') is distinct from f then raise exception 'WARM_WRITE';end if;
end $test$;
insert into private.online_account_deletion_requests_v1(account_id,request_id,status) values('d38e0000-1212-4c33-9abc-000000000321',gen_random_uuid(),'reviewing');
do $test$ begin
 if private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000321','d38e0000-1212-4c33-9abc-000000000325') then raise exception 'WARM_REVIEW_BYPASS';end if;
end $test$;
update private.account_erasure_write_fence_candidate set fenced=true where account_id='d38e0000-1212-4c33-9abc-000000000322';
do $test$ begin
 if private.erasure_bootstrap_session_candidate('d38e0000-1212-4c33-9abc-000000000322','d38e0000-1212-4c33-9abc-000000000326') then raise exception 'WARM_FENCE_BYPASS';end if;
end $test$;
-- Test synthetic revocation independently of the fence/review checks.
delete from private.online_account_deletion_requests_v1 where account_id='d38e0000-1212-4c33-9abc-000000000321';
delete from auth.sessions where id='d38e0000-1212-4c33-9abc-000000000325';
set local role authenticated;
do $test$ begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000321',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000321','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000325')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'WARM_REVOKED_SESSION';end if;
end $test$;
reset role;
select true as assertions_passed,52 as composed_candidates,200 as successful_warm_calls_without_provisioning;
