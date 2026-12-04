-- Managed rollback-only fixture. No actual Auth deletion: use an absent
-- synthetic identity to model an external delete and an existing one to
-- prove the worker refuses false completion.
create table private.erasure_residual_probe_candidate(account_id uuid primary key);
create table private.erasure_residual_fk_probe_candidate(account_id uuid primary key references auth.users(id));
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000121'; b uuid:='d38e0000-1212-4c33-9abc-000000000122';
 r uuid:=gen_random_uuid(); rb uuid:=gen_random_uuid(); j jsonb; e jsonb; inventory jsonb; v bigint; t uuid; denied boolean:=false;
begin
 if exists(select 1 from auth.users where id in(a,b)) then raise exception 'TEST_ID_COLLISION';end if;
 insert into auth.users(id,is_anonymous) values(b,false);
 insert into private.erasure_residual_fk_probe_candidate values(b);
 insert into private.erasure_residual_probe_candidate values(a),(b);
 inventory:=private.erasure_residual_inventory_candidate(b);
 if inventory->'authPresent' is distinct from 'true'::jsonb or not exists(select 1 from jsonb_array_elements(inventory->'matches') x where x->>'table'='erasure_residual_fk_probe_candidate' and x->>'kind'='auth_fk' and x->>'count'='1') then raise exception 'DIRECT_FK_SCAN';end if;
 -- Simulated previous stages, not evidence that real effects were performed.
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values(b,rb,gen_random_uuid(),6,'ready');
 j:=private.erasure_claim_candidate(); v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 e:=jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'operationKey',j->>'operationKey','revision',v);
 begin perform private.erasure_record_candidate(b,rb,v,t,'verified',gen_random_uuid(),e);exception when raise_exception then denied:=sqlerrm='AUTH_STILL_PRESENT';end;
 if not denied then raise exception 'AUTH_PRESENCE_BYPASS';end if;
 -- Absent identity models external Auth deletion, with a stale non-FK row.
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values(a,r,gen_random_uuid(),6,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 if j->>'step'<>'delete_auth' then raise exception 'STAGE_SIX';end if;
 perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'operationKey',j->>'operationKey','revision',v));
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 if j->>'step'<>'verify_erasure' then raise exception 'STAGE_SEVEN';end if;
 e:=jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'residualOwnershipAbsent',true,'otherPlayerRecordsPreserved',true,'operationKey',j->>'operationKey','revision',v);
 denied:=false;
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);exception when raise_exception then denied:=sqlerrm='ERASURE_RESIDUAL_OWNERSHIP';end;
 if not denied then raise exception 'RESIDUAL_BYPASS';end if;
 inventory:=private.erasure_residual_inventory_candidate(a);
 if not exists(select 1 from jsonb_array_elements(inventory->'matches') x where x->>'table'='erasure_residual_probe_candidate' and x->>'kind'='named_uuid' and x->>'count'='1') then raise exception 'NON_FK_SCAN';end if;
 delete from private.erasure_residual_probe_candidate where account_id=a;
 perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=8 and state='completed') or not exists(select 1 from private.erasure_residual_probe_candidate where account_id=b) or not exists(select 1 from auth.users where id=b) then raise exception 'FINAL_STATE_OR_OTHER_ACCOUNT';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'private.erasure_residual_inventory_candidate(uuid)','EXECUTE') or has_function_privilege(x,'private.erasure_require_residual_clear_candidate(uuid)','EXECUTE')) then raise exception 'RESIDUAL_ACL';end if;
end $test$;
select true as assertions_passed,(select state from private.account_erasure_jobs_candidate where account_id='d38e0000-1212-4c33-9abc-000000000121') as final_state,private.erasure_residual_inventory_candidate('d38e0000-1212-4c33-9abc-000000000121')->>'scannedColumns' as scanned_columns;
