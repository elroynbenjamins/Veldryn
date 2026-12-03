-- Outer rollback transaction; install 50 previously composed candidates then self bootstrap.
-- Managed rollback-only. Simulate gateway-validated claims, not signed JWTs.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000311',false),('d38e0000-1212-4c33-9abc-000000000312',true),('d38e0000-1212-4c33-9abc-000000000313',false),('d38e0000-1212-4c33-9abc-000000000314',false);
insert into auth.sessions(id,user_id,not_after) values('d38e0000-1212-4c33-9abc-000000000315','d38e0000-1212-4c33-9abc-000000000311',null),('d38e0000-1212-4c33-9abc-000000000316','d38e0000-1212-4c33-9abc-000000000312',null),('d38e0000-1212-4c33-9abc-000000000317','d38e0000-1212-4c33-9abc-000000000313',now()-interval '1 minute'),('d38e0000-1212-4c33-9abc-000000000318','d38e0000-1212-4c33-9abc-000000000314',null);
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000314',true);
set local role authenticated;
do $test$
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000313',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000313','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000315')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'FOREIGN_SESSION';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000313',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000313','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000317')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'EXPIRED_SESSION';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000313',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000313','role','authenticated','session_id','bad')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'MALFORMED_SESSION';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000311',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000312','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000315')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'SUBJECT_MISMATCH';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000311',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000311','role','service_role','session_id','d38e0000-1212-4c33-9abc-000000000315')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'CLAIM_ROLE_MISMATCH';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000314',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000314','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000318')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'FENCED_ACCOUNT';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000311',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000311','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000315')::text,true);
 if not public.erasure_bootstrap_self_candidate() or not public.erasure_bootstrap_self_candidate() then raise exception 'LINKED_BOOTSTRAP';end if;
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000312',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000312','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000316')::text,true);
 if not public.erasure_bootstrap_self_candidate() then raise exception 'GUEST_BOOTSTRAP';end if;
end $test$;
reset role;
delete from auth.sessions where id='d38e0000-1212-4c33-9abc-000000000315';
set local role authenticated;
do $test$
begin
 perform set_config('request.jwt.claim.sub','d38e0000-1212-4c33-9abc-000000000311',true);perform set_config('request.jwt.claim','',true);perform set_config('request.jwt.claims',jsonb_build_object('sub','d38e0000-1212-4c33-9abc-000000000311','role','authenticated','session_id','d38e0000-1212-4c33-9abc-000000000315')::text,true);
 if public.erasure_bootstrap_self_candidate() then raise exception 'REVOKED_SESSION';end if;
end $test$;
reset role;
do $test$
begin
 if (select count(*) from private.account_erasure_serial_gate_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000311','d38e0000-1212-4c33-9abc-000000000312'))<>2
 or exists(select 1 from private.account_erasure_serial_gate_candidate where account_id in ('d38e0000-1212-4c33-9abc-000000000313','d38e0000-1212-4c33-9abc-000000000314'))
 or exists(select 1 from private.account_erasure_write_fence_candidate where account_id='d38e0000-1212-4c33-9abc-000000000313')
 then raise exception 'PROVISIONING_SIDE_EFFECT';end if;
 if exists(select 1 from pg_proc where oid='public.erasure_bootstrap_self_candidate()'::regprocedure and prosecdef) then raise exception 'PUBLIC_DEFINER';end if;
end $test$;
select true as assertions_passed,51 as composed_candidates,2 as valid_accounts,7 as invalid_cases;
