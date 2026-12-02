\set ON_ERROR_STOP on
-- Disposable PostgreSQL only. No actual Auth records, credentials or grants.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
create schema auth;
create table auth.sessions(user_id uuid not null);
create table private.account_erasure_jobs_candidate(
 account_id uuid primary key,request_id uuid not null,state text not null,
 step_index integer not null,revision bigint not null,lease_token uuid,lease_until timestamptz);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
\i docs/operations/account-erasure-apple-grant-vault-candidate.sql

insert into private.account_erasure_jobs_candidate(account_id,request_id,state,step_index,revision)
values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','blocked',0,0);
insert into private.account_erasure_write_fence_candidate values('00000000-0000-4000-8000-000000000001',true);
select private.apple_erasure_capture_grant_candidate(
 '00000000-0000-4000-8000-000000000001',
 '00000000-0000-4000-8000-000000000002',
 'apple-fixture',
 '{"version":1,"keyId":"fixture","nonce":"aaaaaaaaaaaaaaaa","ciphertext":"aaaaaaaaaaaaaaaaaaaaaaaa"}'::jsonb);
do $test$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 r uuid:='00000000-0000-4000-8000-000000000002';
 t uuid:='00000000-0000-4000-8000-000000000003';
 receipt uuid:='00000000-0000-4000-8000-000000000004';
 reserved jsonb;ack jsonb;caught boolean;
begin
 if exists(select 1 from pg_class where oid='private.account_erasure_apple_grants_candidate'::regclass and not relrowsecurity) then raise exception 'RLS_DISABLED';end if;
 if has_table_privilege('authenticated','private.account_erasure_apple_grants_candidate','SELECT')
   or has_table_privilege('service_role','private.account_erasure_apple_grants_candidate','SELECT')
   or has_function_privilege('anon','private.apple_erasure_capture_grant_candidate(uuid,uuid,text,jsonb)','EXECUTE')
   or has_function_privilege('authenticated','private.apple_erasure_reserve_candidate(uuid,uuid,bigint,uuid,text)','EXECUTE')
   or has_function_privilege('service_role','private.apple_erasure_read_ack_candidate(uuid,uuid)','EXECUTE')
 then raise exception 'CLIENT_GRANT_LEAK';end if;
 caught:=false;
 begin
  perform private.apple_erasure_capture_grant_candidate(a,r,'apple-fixture',
   '{"version":1,"keyId":"fixture","nonce":"aaaaaaaaaaaaaaaa","ciphertext":"aaaaaaaaaaaaaaaaaaaaaaaa"}'::jsonb);
 exception when others then caught:=true;end;
 if not caught then raise exception 'DUPLICATE_CAPTURE';end if;
 update private.account_erasure_jobs_candidate set state='leased',step_index=3,revision=7,
  lease_token=t,lease_until=clock_timestamp()+interval '60 minutes' where account_id=a;
 caught:=false;
 begin perform private.apple_erasure_reserve_candidate(a,r,8,t,'apple-fixture');
 exception when others then caught:=true;end;
 if not caught then raise exception 'STALE_REVISION_ACCEPTED';end if;
 reserved:=private.apple_erasure_reserve_candidate(a,r,7,t,'wrong-apple-subject');
 if reserved->>'reserved' is distinct from 'false' then raise exception 'WRONG_IDENTITY_RESERVED';end if;
 reserved:=private.apple_erasure_reserve_candidate(a,r,7,t,'apple-fixture');
 if reserved->>'reserved' is distinct from 'true' then raise exception 'RESERVE_FAILED';end if;
 reserved:=private.apple_erasure_reserve_candidate(a,r,7,t,'apple-fixture');
 if reserved->>'reserved' is distinct from 'false' then raise exception 'DUPLICATE_RESERVATION';end if;
 caught:=false;
 begin perform private.apple_erasure_record_ack_candidate(a,r,7,'00000000-0000-4000-8000-000000000098',receipt);
 exception when others then caught:=true;end;
 if not caught then raise exception 'WRONG_TOKEN_ACKED';end if;
 perform private.apple_erasure_record_ack_candidate(a,r,7,t,receipt);
 ack:=private.apple_erasure_read_ack_candidate(a,r);
 if ack->>'durable' is distinct from 'true' or ack->>'receiptId' is distinct from receipt::text then raise exception 'ACK_NOT_DURABLE';end if;
 caught:=false;
 begin perform private.apple_erasure_purge_candidate(a,r,7,t,'00000000-0000-4000-8000-000000000098');
 exception when others then caught:=true;end;
 if not caught then raise exception 'WRONG_RECEIPT_PURGED';end if;
 if private.apple_erasure_read_grant_candidate(a,r) is null then raise exception 'GRANT_CLEARED_BEFORE_VALID_RECEIPT';end if;
 perform private.apple_erasure_purge_candidate(a,r,7,t,receipt);
 perform private.apple_erasure_purge_candidate(a,r,7,t,receipt);
 if private.apple_erasure_read_grant_candidate(a,r) is not null then raise exception 'GRANT_NOT_PURGED';end if;
 if private.apple_erasure_read_ack_candidate(a,r) is null then raise exception 'ACK_LOST';end if;
end $test$;
rollback;
