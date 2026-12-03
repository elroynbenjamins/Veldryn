-- DISPOSABLE CI ONLY. No real Auth, provider, gameplay or erasure adapters.
create schema erasure_jobs_fixture;
revoke all on schema erasure_jobs_fixture from public;
create role fixture_intake nologin;
create role fixture_executor nologin;
grant usage on schema erasure_jobs_fixture to fixture_intake,fixture_executor;
create table erasure_jobs_fixture.approvals(
 account_id uuid not null,request_id uuid not null,
 fresh_verified boolean not null, approved boolean not null,
 primary key(account_id,request_id)
);
create table erasure_jobs_fixture.jobs(
 account_id uuid not null,request_id uuid not null,
 step integer not null default 0 check(step between 0 and 8),
 revision bigint not null default 0 check(revision>=0),
 state text not null default 'ready' check(state in ('ready','leased','reconcile','blocked','completed')),
 lease_token uuid,lease_until timestamptz,
 retry_at timestamptz not null default '-infinity',
 primary key(account_id,request_id),
 check((state='leased')=(lease_token is not null and lease_until is not null)),
 check((lease_token is null)=(lease_until is null)),
 check((state='completed')=(step=8))
);
-- A completed job is retained in this fixture; the production receipt must
-- have a separate reviewed retention policy, not an Auth cascading FK.
create unique index one_job_per_account on erasure_jobs_fixture.jobs(account_id);
create table erasure_jobs_fixture.attempts(
 account_id uuid not null,request_id uuid not null,step integer not null,
 revision bigint not null,token uuid not null unique,
 outcome text not null check(outcome in ('leased','expired','verified','retry','blocked','ambiguous')),
 primary key(account_id,request_id,revision),
 foreign key(account_id,request_id) references erasure_jobs_fixture.jobs(account_id,request_id)
);
revoke all on all tables in schema erasure_jobs_fixture from public,fixture_intake,fixture_executor;

create function erasure_jobs_fixture.enqueue(a uuid,r uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from erasure_jobs_fixture.approvals where account_id=a and request_id=r and fresh_verified and approved for update;
 if not found then raise exception 'APPROVAL_REQUIRED';end if;
 insert into erasure_jobs_fixture.jobs(account_id,request_id) values(a,r)
 on conflict(account_id,request_id) do nothing;
end $$;

-- Lease acquisition is a single locked transaction. A lost lease is not
-- evidence that the side effect failed; never automatically redispatch it.
create function erasure_jobs_fixture.claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare j erasure_jobs_fixture.jobs%rowtype;
begin
 select * into j from erasure_jobs_fixture.jobs
 where state='ready' and retry_at<=pg_catalog.clock_timestamp()
 order by retry_at,account_id for update skip locked limit 1;
 if not found then return null;end if;
 update erasure_jobs_fixture.jobs set state='leased',revision=revision+1,
 lease_token=pg_catalog.gen_random_uuid(),lease_until=pg_catalog.clock_timestamp()+interval '60 seconds'
 where account_id=j.account_id and request_id=j.request_id returning * into j;
 insert into erasure_jobs_fixture.attempts values(j.account_id,j.request_id,j.step,j.revision,j.lease_token,'leased');
 return pg_catalog.jsonb_build_object('accountId',j.account_id,'requestId',j.request_id,
 'step',j.step,'revision',j.revision,'token',j.lease_token,
 'operationKey',j.account_id::text||':'||j.request_id::text||':'||j.step::text);
end $$;

create function erasure_jobs_fixture.expire_leases() returns integer
language plpgsql security definer set search_path='' as $$
declare j erasure_jobs_fixture.jobs%rowtype;n integer:=0;
begin
 for j in select * from erasure_jobs_fixture.jobs where state='leased'
 and lease_until<=pg_catalog.clock_timestamp() for update skip locked loop
  update erasure_jobs_fixture.attempts set outcome='expired' where token=j.lease_token and outcome='leased';
  if not found then raise exception 'ATTEMPT_MISSING';end if;
  update erasure_jobs_fixture.jobs set state='reconcile',revision=revision+1,lease_token=null,lease_until=null
  where account_id=j.account_id and request_id=j.request_id;
  n:=n+1;
 end loop;
 return n;
end $$;

-- Evidence flags model trusted, independently checked adapter results.
-- They are NOT client input or a replacement for the pass-13 proof contract.
create function erasure_jobs_fixture.finish(a uuid,r uuid,v bigint,t uuid,result text,proof boolean)
returns void language plpgsql security definer set search_path='' as $$
declare j erasure_jobs_fixture.jobs%rowtype;
begin
 select * into j from erasure_jobs_fixture.jobs where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.revision is distinct from v or
 j.lease_token is distinct from t or j.lease_until<=pg_catalog.clock_timestamp()
 then raise exception 'STALE_LEASE';end if;
 if proof is distinct from true or result is null or result not in ('verified','retry','blocked','ambiguous')
 then raise exception 'UNVERIFIED_OUTCOME';end if;
 -- retry means verified NO effect, never an unknown timeout.
 update erasure_jobs_fixture.attempts set outcome=result where token=t and outcome='leased';
 if not found then raise exception 'ATTEMPT_MISSING';end if;
 update erasure_jobs_fixture.jobs set revision=revision+1,lease_token=null,lease_until=null,
 step=step+case when result='verified' then 1 else 0 end,
 state=case when result='verified' and step=7 then 'completed'
  when result='blocked' then 'blocked' when result='ambiguous' then 'reconcile' else 'ready' end,
 retry_at=case when result='retry' then pg_catalog.clock_timestamp()+interval '30 seconds' else '-infinity'::timestamptz end
 where account_id=a and request_id=r;
end $$;

-- Reconciliation requires a new trusted observation of the original effect.
-- 'verified_no_effect' is valid only if an old executor cannot still mutate
-- the external system; an expired database lease alone is not that proof.
create function erasure_jobs_fixture.reconcile(a uuid,r uuid,v bigint,result text,proof boolean)
returns void language plpgsql security definer set search_path='' as $$
declare j erasure_jobs_fixture.jobs%rowtype;
begin
 select * into j from erasure_jobs_fixture.jobs where account_id=a and request_id=r for update;
 if not found or j.state<>'reconcile' or j.revision is distinct from v then raise exception 'STALE_RECONCILIATION';end if;
 if proof is distinct from true or result is null or result not in ('verified_effect','verified_no_effect','blocked')
 then raise exception 'UNVERIFIED_RECONCILIATION';end if;
 update erasure_jobs_fixture.jobs set revision=revision+1,
 step=step+case when result='verified_effect' then 1 else 0 end,
 state=case when result='verified_effect' and step=7 then 'completed'
 when result='blocked' then 'blocked' else 'ready' end,retry_at='-infinity'
 where account_id=a and request_id=r;
end $$;
revoke all on all functions in schema erasure_jobs_fixture from public,fixture_intake,fixture_executor;
grant execute on function erasure_jobs_fixture.enqueue(uuid,uuid) to fixture_intake;
grant execute on function erasure_jobs_fixture.claim(),erasure_jobs_fixture.expire_leases(),
 erasure_jobs_fixture.finish(uuid,uuid,bigint,uuid,text,boolean),
 erasure_jobs_fixture.reconcile(uuid,uuid,bigint,text,boolean) to fixture_executor;
