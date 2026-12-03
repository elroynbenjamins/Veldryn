\set ON_ERROR_STOP on
-- Disposable PostgreSQL. All account, identity, lease and provider data fake.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.sessions(user_id uuid not null);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
create table private.account_erasure_jobs_candidate(
 account_id uuid primary key,request_id uuid not null,state text not null,
 step_index integer not null,revision bigint not null,lease_token uuid,lease_until timestamptz);
create table private.account_erasure_apple_grants_candidate(
 account_id uuid primary key,request_id uuid not null,status text not null,
 envelope jsonb,receipt_id uuid,reservation_revision bigint,reservation_token uuid,apple_subject text);
create table private.account_erasure_evidence_candidate(
 account_id uuid not null,request_id uuid not null,revision bigint not null,
 receipt_id uuid not null unique,decision jsonb not null);
-- Simulation of the real upstream worker routine, not an authorization API.
create function private.erasure_record_candidate(a uuid,r uuid,v bigint,t uuid,
 decision text,eid uuid,e jsonb)
returns void language plpgsql volatile security invoker set search_path='' as $$
begin
 if decision<>'verified' or e->>'operationKey' is distinct from a::text||':'||r::text||':revoke_provider'
  or e->'revision' is distinct from to_jsonb(v)
  or e->'serverVerified' is distinct from 'true'::jsonb
  or e->'providerDispositionVerified' is distinct from 'true'::jsonb
  or e->>'providerDisposition'<>'revoked' then raise exception 'INVALID_EVIDENCE';end if;
 insert into private.account_erasure_evidence_candidate values(a,r,v,eid,e);
 update private.account_erasure_jobs_candidate set step_index=4,revision=v+1,state='blocked',
  lease_token=null,lease_until=null
 where account_id=a and request_id=r and state='leased' and step_index=3
 and revision=v and lease_token=t and lease_until>clock_timestamp();
 if not found then raise exception 'WRONG_STAGE';end if;
end $$;
revoke all on function private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)
 from public,anon,authenticated,service_role;
\i docs/operations/account-erasure-apple-proof-candidate.sql
insert into private.account_erasure_write_fence_candidate values
 ('00000000-0000-4000-8000-000000000001',true);
insert into private.account_erasure_jobs_candidate values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',
  'leased',3,7,'00000000-0000-4000-8000-000000000003',clock_timestamp()+interval '60 minutes');
insert into private.account_erasure_apple_grants_candidate values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',
  'acknowledged',null,'00000000-0000-4000-8000-000000000004',
  7,'00000000-0000-4000-8000-000000000003','apple-fixture');
do $checks$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 r uuid:='00000000-0000-4000-8000-000000000002';
 t uuid:='00000000-0000-4000-8000-000000000003';
 receipt uuid:='00000000-0000-4000-8000-000000000004';
 wrong uuid:='00000000-0000-4000-8000-000000000099';
 denied boolean;
begin
 if has_function_privilege('anon','private.apple_erasure_commit_proof_candidate(uuid,uuid,bigint,uuid,uuid)','EXECUTE') or
    has_function_privilege('authenticated','private.apple_erasure_commit_proof_candidate(uuid,uuid,bigint,uuid,uuid)','EXECUTE') or
    has_function_privilege('service_role','private.apple_erasure_commit_proof_candidate(uuid,uuid,bigint,uuid,uuid)','EXECUTE')
 then raise exception 'PUBLIC_EXECUTION';end if;
 denied:=false;
 begin perform private.apple_erasure_commit_proof_candidate(a,r,7,t,wrong);
 exception when others then denied:=true;end;
 if not denied then raise exception 'WRONG_RECEIPT_ADVANCED';end if;
 denied:=false;
 begin perform private.apple_erasure_commit_proof_candidate(a,r,7,wrong,receipt);
 exception when others then denied:=true;end;
 if not denied then raise exception 'WRONG_LEASE_ADVANCED';end if;
 denied:=false;
 begin perform private.apple_erasure_commit_proof_candidate(a,r,8,t,receipt);
 exception when others then denied:=true;end;
 if not denied then raise exception 'WRONG_REVISION_ADVANCED';end if;
 update private.account_erasure_apple_grants_candidate set envelope='{}'::jsonb where account_id=a;
 denied:=false;
 begin perform private.apple_erasure_commit_proof_candidate(a,r,7,t,receipt);
 exception when others then denied:=true;end;
 if not denied then raise exception 'UNCLEARED_GRANT_ADVANCED';end if;
 update private.account_erasure_apple_grants_candidate set envelope=null where account_id=a;
 insert into auth.sessions values(a);
 denied:=false;
 begin perform private.apple_erasure_commit_proof_candidate(a,r,7,t,receipt);
 exception when others then denied:=true;end;
 if not denied then raise exception 'SESSION_NOT_REVOKED';end if;
 delete from auth.sessions where user_id=a;
 if exists(select 1 from private.account_erasure_evidence_candidate) or
    (select step_index from private.account_erasure_jobs_candidate where account_id=a)<>3
 then raise exception 'NEGATIVE_PROOF_MUTATED_JOB';end if;
 perform private.apple_erasure_commit_proof_candidate(a,r,7,t,receipt);
 if (select count(*) from private.account_erasure_evidence_candidate)<>1 or
    (select step_index from private.account_erasure_jobs_candidate where account_id=a)<>4
 then raise exception 'VERIFIED_ACK_NOT_JOURNALED';end if;
 denied:=false;
 begin perform private.apple_erasure_commit_proof_candidate(a,r,7,t,receipt);
 exception when others then denied:=true;end;
 if not denied then raise exception 'REPLAY_ADVANCED';end if;
end $checks$;
rollback;
