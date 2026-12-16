-- REVIEW ONLY. Install after worker, grant vault, challenge/rate guard and
-- receipt-bound provider proof candidates. No client/public/service grants.
-- Commit the existing provider proof and remove temporary nonce and rate
-- rows atomically. Keep the acknowledged vault row for the existing receipt
-- minimization stage; its ciphertext was already purged before this step.
create function private.apple_erasure_commit_capture_proof_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
begin
 perform private.apple_erasure_commit_proof_candidate(a,r,v,t,receipt);
 delete from private.apple_erasure_challenges_candidate where account_id=a and request_id=r;
 delete from private.apple_erasure_attempts_candidate where account_id=a;
end $$;

-- Read-only committed evidence for the exact provider acknowledgment. A
-- worker losing its SQL response may check this instead of repeating Apple
-- revocation. No caller-supplied evidence becomes an authorization decision.
create function private.apple_erasure_capture_proof_committed_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
  select 1 from private.account_erasure_evidence_candidate e
  join private.account_erasure_jobs_candidate j on j.account_id=e.account_id and j.request_id=e.request_id
  join private.account_erasure_attempts_candidate p on p.account_id=e.account_id and p.request_id=e.request_id and p.revision=e.revision
  where e.account_id=a and e.request_id=r and e.revision=v and e.step_index=3
   and e.decision='verified' and e.evidence_id=receipt
   and p.token=t and p.step_index=3 and p.outcome='verified'
   and j.step_index>=4 and j.revision>v
 )
 and not exists(select 1 from private.apple_erasure_challenges_candidate where account_id=a and request_id=r)
 and not exists(select 1 from private.apple_erasure_attempts_candidate where account_id=a)
$$;
revoke all on function private.apple_erasure_commit_capture_proof_candidate(uuid,uuid,bigint,uuid,uuid),
 private.apple_erasure_capture_proof_committed_candidate(uuid,uuid,bigint,uuid,uuid)
 from public,anon,authenticated,service_role;
