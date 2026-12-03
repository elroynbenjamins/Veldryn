\set ON_ERROR_STOP on
\ir account-erasure-job-persistence.sql
insert into erasure_jobs_fixture.approvals values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',true,true),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011',false,true);
set role fixture_intake;
select erasure_jobs_fixture.enqueue('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011');
select erasure_jobs_fixture.enqueue('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011');
do $$begin
 begin
 perform erasure_jobs_fixture.enqueue('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'APPROVAL_REQUIRED' then raise;end if;end;
 begin
 perform erasure_jobs_fixture.claim();
 raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
set role fixture_executor;
select erasure_jobs_fixture.claim() as first_claim \gset
select set_config('fixture.first_claim',:'first_claim',false);
do $$begin
 if erasure_jobs_fixture.claim() is not null then raise exception 'duplicate claim';end if;
 begin
 update erasure_jobs_fixture.jobs set state='completed';
 raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Simulate elapsed time without waiting a minute.
update erasure_jobs_fixture.jobs set lease_until=clock_timestamp()-interval '1 second';
set role fixture_executor;
do $$declare c jsonb:=current_setting('fixture.first_claim')::jsonb;begin
 begin
 perform erasure_jobs_fixture.finish((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint,(c->>'token')::uuid,'verified',true);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'STALE_LEASE' then raise;end if;end;
 if erasure_jobs_fixture.expire_leases()<>1 then raise exception 'expiry missing';end if;
 if erasure_jobs_fixture.expire_leases()<>0 then raise exception 'expiry not idempotent';end if;
 if erasure_jobs_fixture.claim() is not null then raise exception 'unsafe redispatch';end if;
 begin
 perform erasure_jobs_fixture.reconcile((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint+1,'verified_no_effect',false);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'UNVERIFIED_RECONCILIATION' then raise;end if;end;
 perform erasure_jobs_fixture.reconcile((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint+1,'verified_no_effect',true);
end $$;
do $$declare c jsonb;old jsonb:=current_setting('fixture.first_claim')::jsonb;begin
 c:=erasure_jobs_fixture.claim();
 if c is null or c->>'operationKey' is distinct from old->>'operationKey' or c->>'token'=old->>'token' then raise exception 'bad recovery key';end if;
 begin
 perform erasure_jobs_fixture.finish((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint,(old->>'token')::uuid,'verified',true);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'STALE_LEASE' then raise;end if;end;
 perform erasure_jobs_fixture.finish((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint,(c->>'token')::uuid,'ambiguous',true);
 if erasure_jobs_fixture.claim() is not null then raise exception 'ambiguous effect redispatched';end if;
 perform erasure_jobs_fixture.reconcile((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint+1,'verified_effect',true);
 c:=erasure_jobs_fixture.claim();
 if (c->>'step')::int<>1 then raise exception 'reconciliation did not advance';end if;
 perform erasure_jobs_fixture.finish((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint,(c->>'token')::uuid,'retry',true);
 if erasure_jobs_fixture.claim() is not null then raise exception 'retry ignored backoff';end if;
end $$;
reset role;
update erasure_jobs_fixture.jobs set retry_at=clock_timestamp()-interval '1 second';
set role fixture_executor;
do $$declare c jsonb;begin
 for i in 1..7 loop
 c:=erasure_jobs_fixture.claim();
 if c is null or (c->>'step')::int<>i then raise exception 'unexpected step';end if;
 begin
 perform erasure_jobs_fixture.finish((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint,(c->>'token')::uuid,'verified',false);
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'UNVERIFIED_OUTCOME' then raise;end if;end;
 perform erasure_jobs_fixture.finish((c->>'accountId')::uuid,(c->>'requestId')::uuid,(c->>'revision')::bigint,(c->>'token')::uuid,'verified',true);
 end loop;
 if erasure_jobs_fixture.claim() is not null then raise exception 'completed job redispatched';end if;
end $$;
reset role;
do $$begin
 if (select count(*) from erasure_jobs_fixture.jobs)<>1 or
 not exists(select 1 from erasure_jobs_fixture.jobs where state='completed' and step=8 and lease_token is null) or
 (select count(*) from erasure_jobs_fixture.attempts where outcome='expired')<>1 or
 (select count(*) from erasure_jobs_fixture.attempts where outcome='ambiguous')<>1
 then raise exception 'durable recovery invariant failed';end if;
end $$;
select 'PASS durable lease, stale attempt, ambiguity, retry and completion invariants';
