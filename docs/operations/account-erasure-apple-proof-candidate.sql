-- REVIEW CANDIDATE. Binds an independently committed and ciphertext-purged
-- Apple grant acknowledgment to the existing eight-stage erasure evidence
-- journal, under the same job lease. This is NOT a provider verifier: only
-- the trusted server may persist an Apple HTTP acknowledgment.
-- Requires pass-18 worker and pass-20 private grant vault candidates.
create function private.apple_erasure_commit_proof_candidate(
 a uuid,r uuid,v bigint,t uuid,receipt uuid
) returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
        g private.account_erasure_apple_grants_candidate%rowtype;
        op text;
begin
 if a is null or r is null or v is null or t is null or receipt is null
 then raise exception 'INVALID_PROOF_ID';end if;
 -- Lock order shared with settlement: fence -> job -> grant.
 perform 1 from private.account_erasure_write_fence_candidate
 where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate
 where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3
  or j.revision is distinct from v or j.lease_token is distinct from t
  or j.lease_until<=pg_catalog.clock_timestamp()
 then raise exception 'STALE_JOB_LEASE';end if;
 if exists(select 1 from auth.sessions where user_id=a)
 then raise exception 'SESSIONS_STILL_PRESENT';end if;
 select * into g from private.account_erasure_apple_grants_candidate
 where account_id=a and request_id=r for update;
 if not found or g.status<>'acknowledged' or g.envelope is not null
  or g.receipt_id is distinct from receipt or g.reservation_revision is distinct from v
  or g.reservation_token is distinct from t or g.apple_subject is null or g.apple_subject=''
 then raise exception 'ACK_PROOF_UNAVAILABLE';end if;
 op:=a::text||':'||r::text||':revoke_provider';
 -- The existing worker function itself verifies this step's lease, operation
 -- key, revision, evidence-specific affirmative fields and journal uniqueness.
 -- Use the unique durable receipt as evidence ID so a lost commit response
 -- can be independently reconciled against this exact provider acknowledgment.
 perform private.erasure_record_candidate(a,r,v,t,'verified',
  receipt,
  pg_catalog.jsonb_build_object('serverVerified',true,
   'providerDispositionVerified',true,'providerDisposition','revoked',
   'operationKey',op,'revision',v));
end $$;
revoke all on function private.apple_erasure_commit_proof_candidate(uuid,uuid,bigint,uuid,uuid)
 from public,anon,authenticated,service_role;
