-- REVIEW ONLY: private, server-owned grant vault for the pass-20 Apple revocation stage.
-- Apply only after reviewed intake, begin and worker candidates. No client,
-- service_role or public execution. No token plaintext is ever stored.
-- Lock order: account write-fence registry, erasure job, then grant vault.
create table private.account_erasure_apple_grants_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null,
 apple_subject text not null check(length(apple_subject) between 1 and 512),
 envelope jsonb,
 status text not null default 'sealed' check(status in ('sealed','reserved','acknowledged')),
 reservation_revision bigint,
 reservation_token uuid,
 reserved_at timestamptz,
 receipt_id uuid unique,
 acknowledged_at timestamptz,
 captured_at timestamptz not null default clock_timestamp(),
 check(
  (status='sealed' and envelope is not null and reservation_revision is null and reservation_token is null and receipt_id is null)
  or (status='reserved' and envelope is not null and reservation_revision is not null and reservation_token is not null and receipt_id is null)
  or (status='acknowledged' and reservation_revision is not null and reservation_token is not null and receipt_id is not null and acknowledged_at is not null)
 )
);
alter table private.account_erasure_apple_grants_candidate enable row level security;
revoke all on private.account_erasure_apple_grants_candidate from public,anon,authenticated,service_role;

create function private.apple_erasure_capture_grant_candidate(a uuid,r uuid,s text,e jsonb)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 -- Capture only during the approved, initially blocked stage zero.
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'blocked' or j.step_index<>0 then raise exception 'GRANT_CAPTURE_CLOSED';end if;
 if s is null or length(s) not between 1 and 512 or jsonb_typeof(e) is distinct from 'object'
  or e->'version' is distinct from '1'::jsonb or coalesce(length(e->>'keyId'),0) not between 1 and 64
  or coalesce(length(e->>'nonce'),0) not between 16 and 16
  or coalesce(length(e->>'ciphertext'),0) not between 24 and 100000 then raise exception 'INVALID_ENVELOPE';end if;
 insert into private.account_erasure_apple_grants_candidate(account_id,request_id,apple_subject,envelope)
 values(a,r,s,e);
 -- A second grant requires explicit operator reconciliation, not overwrite.
end $$;

create function private.apple_erasure_read_grant_candidate(a uuid,r uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case when status in ('sealed','reserved') or (status='acknowledged' and envelope is not null)
 then jsonb_build_object('subject',apple_subject,'envelope',envelope)
 else null end
 from private.account_erasure_apple_grants_candidate
 where account_id=a and request_id=r
$$;

create function private.apple_erasure_reserve_candidate(a uuid,r uuid,v bigint,t uuid,s text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;op text; changed integer;
begin
 op:=a::text||':'||r::text||':revoke_provider';
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3 or j.revision is distinct from v
  or t is null or j.lease_token is distinct from t or j.lease_until<=clock_timestamp()
 then raise exception 'STALE_LEASE';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 update private.account_erasure_apple_grants_candidate
 set status='reserved',reservation_revision=v,reservation_token=t,reserved_at=clock_timestamp()
 where account_id=a and request_id=r and apple_subject=s and status='sealed';
 get diagnostics changed=row_count;
 return jsonb_build_object('reserved',changed=1,'operationKey',op);
end $$;

create function private.apple_erasure_record_ack_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 if receipt is null then raise exception 'ACK_REQUIRED';end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3 or j.revision is distinct from v
  or j.lease_token is distinct from t or j.lease_until<=clock_timestamp() then raise exception 'STALE_LEASE';end if;
 update private.account_erasure_apple_grants_candidate
 set status='acknowledged',receipt_id=receipt,acknowledged_at=clock_timestamp()
 where account_id=a and request_id=r and status='reserved'
  and reservation_revision=v and reservation_token=t;
 if not found then raise exception 'ACK_CONFLICT';end if;
 -- This is a private DB commit receipt, not proof that Apple really responded.
 -- The privileged worker must independently verify provider acknowledgment.
end $$;

create function private.apple_erasure_read_ack_candidate(a uuid,r uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case when status='acknowledged' then
 jsonb_build_object('accountId',account_id,'requestId',request_id,
  'operationKey',account_id::text||':'||request_id::text||':revoke_provider',
  'subject',apple_subject,'receiptId',receipt_id,'durable',true,'disposition','revoked')
 else null end
 from private.account_erasure_apple_grants_candidate where account_id=a and request_id=r
$$;

create function private.apple_erasure_purge_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3 or j.revision is distinct from v
  or j.lease_token is distinct from t or j.lease_until<=clock_timestamp() then raise exception 'STALE_LEASE';end if;
 update private.account_erasure_apple_grants_candidate set envelope=null
 where account_id=a and request_id=r and status='acknowledged' and receipt_id=receipt;
 if not found then raise exception 'ACK_MISSING';end if;
end $$;

revoke all on function private.apple_erasure_capture_grant_candidate(uuid,uuid,text,jsonb),
 private.apple_erasure_read_grant_candidate(uuid,uuid),
 private.apple_erasure_reserve_candidate(uuid,uuid,bigint,uuid,text),
 private.apple_erasure_record_ack_candidate(uuid,uuid,bigint,uuid,uuid),
 private.apple_erasure_read_ack_candidate(uuid,uuid),
 private.apple_erasure_purge_candidate(uuid,uuid,bigint,uuid,uuid)
 from public,anon,authenticated,service_role;
