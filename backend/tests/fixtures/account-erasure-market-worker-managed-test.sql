-- Managed rollback-only worker composition. No real market mutations.
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000154'; r uuid:=gen_random_uuid(); j jsonb; e jsonb; denied boolean:=false; v bigint; t uuid;
begin
 if exists(select 1 from auth.users where id=a) then raise exception 'TEST_COLLISION';end if;
 insert into auth.users(id,is_anonymous) values(a,false);
 insert into private.account_erasure_write_fence_candidate(account_id,fenced) values(a,true);
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,step_index,state) values(a,r,gen_random_uuid(),5,'ready');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 e:=jsonb_build_object('serverVerified',true,'fenceStillActive',true,'noBlockingDependencies',true,'settlementVerified',true,'operationKey',j->>'operationKey','revision',v);
 -- Schema drift must block a verified transition even if the caller claims clear.
 begin create table private.market_erasure_probe_candidate(id integer);
 perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 exception when raise_exception then denied:=sqlerrm='ERASURE_MARKET_SCHEMA_REVIEW';end;
 if not denied or not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=5 and state='leased') then raise exception 'MARKET_STAGE_BYPASS';end if;
 perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=6 and state='ready') then raise exception 'MARKET_STAGE_ADVANCE';end if;
end $test$;
select true as assertions_passed;
