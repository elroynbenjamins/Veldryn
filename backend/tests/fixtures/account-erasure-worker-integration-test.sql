-- DISPOSABLE CI ONLY. No real Auth accounts or external calls.
\set ON_ERROR_STOP on
\ir account-erasure-begin-test.sql
\ir ../../../docs/operations/account-erasure-worker-candidate.sql
do $$
declare a uuid:='00000000-0000-4000-8000-000000000002'; r uuid:='00000000-0000-4000-8000-000000000022';
 j jsonb; e jsonb; v bigint; t uuid; k text; rev bigint;
begin
 if private.erasure_claim_candidate() is not null then raise exception 'blocked job dispatched';end if;
 begin perform private.erasure_resume_candidate(a,r,0,gen_random_uuid(),'{"serverVerified":true,"trustedApproval":true,"reviewResolved":true}');raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'FENCE_UNVERIFIED' then raise;end if;end;
 perform private.erasure_resume_candidate(a,r,0,gen_random_uuid(),'{"serverVerified":true,"trustedApproval":true,"reviewResolved":true,"allWriterPathsFenced":true}');
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;k:=j->>'operationKey';
 if j->>'step'<>'fence_writes' or private.erasure_claim_candidate() is not null then raise exception 'claim';end if;
 e:=jsonb_build_object('serverVerified',true,'revision',v,'operationKey',k);
 -- A proof from another operation/revision, or a stale lease token, must not advance.
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e||jsonb_build_object('allWriterPathsFenced',true,'operationKey',k||':other'));raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'EVIDENCE_BINDING' then raise;end if;end;
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e||jsonb_build_object('allWriterPathsFenced',true,'revision',v+1));raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'EVIDENCE_BINDING' then raise;end if;end;
 begin perform private.erasure_record_candidate(a,r,v,null,'verified',gen_random_uuid(),e||'{"allWriterPathsFenced":true}'::jsonb);raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'STALE_LEASE' then raise;end if;end;
 if exists(select 1 from private.account_erasure_evidence_candidate where account_id=a and revision=v) then raise exception 'REJECTED_PROOF_PERSISTED';end if;
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'INCOMPLETE_PROOF' then raise;end if;end;
 perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e||'{"allWriterPathsFenced":true}'::jsonb);
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;k:=j->>'operationKey';
 if j->>'step'<>'revoke_sessions' then raise exception 'stage order';end if;
 e:=jsonb_build_object('serverVerified',true,'revision',v,'operationKey',k,'sessionsRevoked',true,'staleJwtWritesDenied',true);
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'SESSIONS_STILL_PRESENT' then raise;end if;end;
 update private.account_erasure_jobs_candidate set lease_until=clock_timestamp()-interval '1 second' where account_id=a;
 if private.erasure_expire_candidate()<>1 or private.erasure_claim_candidate() is not null then raise exception 'expired lease redispatched';end if;
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'STALE_JOB' then raise;end if;end;
 select revision into rev from private.account_erasure_jobs_candidate where account_id=a;
 e:=jsonb_build_object('serverVerified',true,'revision',rev,'operationKey',k,'noEffectVerified',true);
 begin perform private.erasure_record_candidate(a,r,rev,null,'verified_no_effect',gen_random_uuid(),e);raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'INCOMPLETE_PROOF' then raise;end if;end;
 perform private.erasure_record_candidate(a,r,rev,null,'verified_no_effect',gen_random_uuid(),e||'{"previousExecutorCannotMutate":true}'::jsonb);
 j:=private.erasure_claim_candidate();
 if j->>'operationKey'<>k or (j->>'token')::uuid=t then raise exception 'retry operation identity';end if;
 -- Leave the synthetic job blocked, with no external action performed.
 perform private.erasure_record_candidate(a,r,(j->>'revision')::bigint,(j->>'token')::uuid,'blocked',gen_random_uuid(),jsonb_build_object('serverVerified',true,'revision',(j->>'revision')::bigint,'operationKey',k,'reviewRequired',true));
 if private.erasure_claim_candidate() is not null then raise exception 'blocked job dispatched';end if;
end $$;
do $$begin
 if has_function_privilege('authenticated','private.erasure_claim_candidate()','execute') or has_function_privilege('service_role','private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)','execute') or has_table_privilege('service_role','private.account_erasure_evidence_candidate','insert') or not (select relrowsecurity from pg_class where oid='private.account_erasure_attempts_candidate'::regclass) then raise exception 'UNSAFE_GRANTS';end if;
 if private.erasure_claim_candidate() is not null or private.erasure_expire_candidate()<>0 then raise exception 'UNEXPECTED_JOB';end if;
 if private.erasure_stage_candidate(0)<>'fence_writes' or private.erasure_stage_candidate(7)<>'verify_erasure' then raise exception 'STAGE_DRIFT';end if;
 begin perform private.erasure_require_evidence_candidate(3,'verified','{"serverVerified":true,"providerDispositionVerified":true}');raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'INVALID_PROVIDER_DISPOSITION' then raise;end if;end;
end $$;
