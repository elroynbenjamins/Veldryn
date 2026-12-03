-- Outer rollback transaction and ordered review SQL composition required.
-- docs/operations/account-erasure-gameplay-fence-candidate.sql (prefix before do $patch$ ONLY)
-- docs/operations/apple-erasure-serialization-gate-candidate.sql
-- docs/operations/account-erasure-begin-candidate.sql
-- docs/operations/account-erasure-worker-candidate.sql
-- docs/operations/account-erasure-residual-verification-candidate.sql
-- docs/operations/account-erasure-market-settlement-candidate.sql
-- docs/operations/account-erasure-market-worker-gate-candidate.sql
-- docs/operations/account-erasure-squad-storage-candidate.sql
-- docs/operations/account-erasure-squad-storage-worker-gate-candidate.sql
-- docs/operations/account-erasure-auth-handoff-candidate.sql
-- Managed rollback-only. Simulate prior proof and externally absent Auth.
-- The gameplay candidate's guard prefix ONLY is installed for this test,
-- not the pinned RPC patch whose staging definition has drifted.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000181'; b uuid:='d38e0000-1212-4c33-9abc-000000000182'; c uuid:='d38e0000-1212-4c33-9abc-000000000183'; r uuid:=gen_random_uuid(); rb uuid:=gen_random_uuid(); rc uuid:=gen_random_uuid(); j jsonb; e jsonb; v bigint; t uuid; h uuid; ct uuid:=gen_random_uuid(); denied boolean:=false; i integer;
begin
 if exists(select 1 from auth.users where id in(a,b,c)) then raise exception 'TEST_COLLISION';end if;
 insert into auth.users(id,is_anonymous) values(a,false);
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a);
 insert into private.account_erasure_write_fence_candidate(account_id,fenced) values(a,true);
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values(a,r,gen_random_uuid(),6,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 begin perform private.erasure_reserve_auth_handoff_candidate(a,r,v,t);exception when raise_exception then denied:=sqlerrm='ERASURE_PRIOR_PROOF_REQUIRED';end;
 if not denied then raise exception 'PRIOR_PROOF_BYPASS';end if;
 for i in 0..5 loop insert into private.account_erasure_evidence_candidate(account_id,request_id,revision,step_index,decision,evidence_id) values(a,r,100+i,i,'verified',gen_random_uuid());end loop;
 insert into public.account_settings(account_id,settings) values(a,'{}');
 denied:=false;
 begin perform private.erasure_reserve_auth_handoff_candidate(a,r,v,t);exception when raise_exception then denied:=sqlerrm='ERASURE_HANDOFF_DEPENDENCIES_REMAIN';end;
 if not denied or not exists(select 1 from private.account_erasure_serial_gate_candidate where account_id=a) then raise exception 'RESIDUAL_BYPASS';end if;
 delete from public.account_settings where account_id=a;
 j:=private.erasure_reserve_auth_handoff_candidate(a,r,v,t);h:=(j->>'handoffId')::uuid;
 if j->>'reserved'<>'true' or exists(select 1 from private.account_erasure_serial_gate_candidate where account_id=a) or not exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced) then raise exception 'HANDOFF_ATOMICITY';end if;
 j:=private.erasure_reserve_auth_handoff_candidate(a,r,v,t);
 if j->>'reserved'<>'false' or (j->>'handoffId')::uuid is distinct from h then raise exception 'DOUBLE_DISPATCH';end if;
 denied:=false;begin perform private.account_erasure_serial_gate_begin_candidate(a);exception when raise_exception then denied:=sqlerrm='ERASURE_HANDOFF_FENCED';end;
 if not denied then raise exception 'GATE_RECREATED';end if;
 denied:=false;begin perform private.assert_account_write_open_candidate(a);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'GAMEPLAY_REOPENED';end if;
 denied:=false;begin perform private.apple_settlement_account_guard_candidate(a);exception when raise_exception then denied:=sqlerrm='APPLE_SERIAL_GATE_MISSING';end;
 if not denied then raise exception 'APPLE_REOPENED';end if;
 e:=jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'operationKey',a::text||':'||r::text||':delete_auth','revision',v);
 denied:=false;begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);exception when raise_exception then denied:=sqlerrm='AUTH_STILL_PRESENT';end;
 if not denied then raise exception 'FALSE_ABSENCE';end if;
 update private.account_erasure_jobs_candidate set lease_until=clock_timestamp()-interval '1 second' where account_id=a;
 perform private.erasure_expire_candidate();
 select revision into v from private.account_erasure_jobs_candidate where account_id=a;
 e:=jsonb_build_object('serverVerified',true,'noEffectVerified',true,'previousExecutorCannotMutate',true,'operationKey',a::text||':'||r::text||':delete_auth','revision',v);
 denied:=false;begin perform private.erasure_record_candidate(a,r,v,null,'verified_no_effect',gen_random_uuid(),e);exception when raise_exception then denied:=sqlerrm='ERASURE_HANDOFF_RECONCILIATION_REQUIRED';end;
 if not denied then raise exception 'AMBIGUOUS_REDISPATCH';end if;
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values(b,rb,gen_random_uuid(),6,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 e:=jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'operationKey',j->>'operationKey','revision',v);
 denied:=false;begin perform private.erasure_record_candidate(b,rb,v,t,'verified',gen_random_uuid(),e);exception when raise_exception then denied:=sqlerrm='ERASURE_HANDOFF_REQUIRED';end;
 if not denied then raise exception 'NO_HANDOFF_BYPASS';end if;
 -- Separate absent fixture models a lost acknowledgement with recorded attempt.
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state,revision) values(c,rc,gen_random_uuid(),6,'reconcile',3);
 insert into private.account_erasure_attempts_candidate values(c,rc,2,6,ct,'expired');
 insert into private.account_erasure_handoff_candidate(account_id,request_id,reservation_revision,reservation_token) values(c,rc,2,ct);
 e:=jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'operationKey',c::text||':'||rc::text||':delete_auth','revision',3);
 perform private.erasure_record_candidate(c,rc,3,null,'verified_effect',gen_random_uuid(),e);
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 if j->>'accountId'<>c::text or j->>'step'<>'verify_erasure' then raise exception 'RECONCILE_ADVANCE';end if;
 e:=jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'residualOwnershipAbsent',true,'otherPlayerRecordsPreserved',true,'operationKey',j->>'operationKey','revision',v);
 perform private.erasure_record_candidate(c,rc,v,t,'verified',gen_random_uuid(),e);
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=c and state='completed') or not exists(select 1 from private.account_erasure_handoff_candidate where account_id=c and auth_absence_verified_at is not null) then raise exception 'DURABLE_FENCE_LOST';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_table_privilege(x,'private.account_erasure_handoff_candidate','SELECT,INSERT,UPDATE,DELETE') or has_function_privilege(x,'private.erasure_reserve_auth_handoff_candidate(uuid,uuid,bigint,uuid)','EXECUTE')) then raise exception 'HANDOFF_ACL';end if;
end $test$;
select true as assertions_passed,(select count(*) from private.account_erasure_handoff_candidate) as durable_markers,(select count(*) from private.account_erasure_jobs_candidate where state='completed') as synthetic_completed;
