-- Managed rollback-only. Simulate prior proof and absent Auth identity;
-- no external Auth or Storage mutation.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000164'; b uuid:='d38e0000-1212-4c33-9abc-000000000165'; r uuid:=gen_random_uuid(); rb uuid:=gen_random_uuid(); j jsonb; e jsonb; denied boolean:=false; v bigint; t uuid;
begin
 if exists(select 1 from auth.users where id in(a,b)) then raise exception 'TEST_COLLISION';end if;
 insert into auth.users(id,is_anonymous) values(a,false);
 insert into private.account_erasure_write_fence_candidate(account_id,fenced) values(a,true);
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values(a,r,gen_random_uuid(),5,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 e:=jsonb_build_object('serverVerified',true,'fenceStillActive',true,'noBlockingDependencies',true,'settlementVerified',true,'operationKey',j->>'operationKey','revision',v);
 begin create table private.squad_erasure_probe_candidate(id integer);
 perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 exception when raise_exception then denied:=sqlerrm='ERASURE_SQUAD_SCHEMA_REVIEW';end;
 if not denied or not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=5 and state='leased') then raise exception 'SQUAD_STAGE_BYPASS';end if;
 perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=6 and state='ready') then raise exception 'STAGE_FIVE_ADVANCE';end if;
 -- Prevent the earlier job being selected; only the synthetic final-stage job
 -- is claimed. No Auth deletion is executed.
 update private.account_erasure_jobs_candidate set state='blocked' where account_id=a;
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values(b,rb,gen_random_uuid(),7,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 e:=jsonb_build_object('serverVerified',true,'authAccountAbsent',true,'residualOwnershipAbsent',true,'otherPlayerRecordsPreserved',true,'operationKey',j->>'operationKey','revision',v);
 denied:=false;
 begin create table private.squad_erasure_probe_candidate(id integer);
 perform private.erasure_record_candidate(b,rb,v,t,'verified',gen_random_uuid(),e);
 exception when raise_exception then denied:=sqlerrm='ERASURE_SQUAD_SCHEMA_REVIEW';end;
 if not denied or not exists(select 1 from private.account_erasure_jobs_candidate where account_id=b and step_index=7 and state='leased') then raise exception 'FINAL_STAGE_BYPASS';end if;
 perform private.erasure_record_candidate(b,rb,v,t,'verified',gen_random_uuid(),e);
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=b and state='completed') then raise exception 'FINAL_ADVANCE';end if;
end $test$;
select true as assertions_passed;
