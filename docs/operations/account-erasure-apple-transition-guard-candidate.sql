-- Review candidate: prevent the generic worker from bypassing the Apple
-- credential capture or durable revocation proof. Install after the worker,
-- vault, approval, challenge and proof candidates; no worker activation.
-- This guard is installed on the private job registry, not the Auth schema.
-- Worker transitions take the job lock before reading these observations.
-- Capture/proof writers already lock the same job; do not acquire a second
-- fence lock here (would invert the existing fence -> job lock order).
create function private.apple_erasure_require_transition_candidate()
returns trigger language plpgsql volatile security invoker set search_path='' as $$
declare apple_linked boolean; apple_count integer; subject text;
begin
 -- Do not affect retries, claims, expiry, or other ordinary bookkeeping.
 if not ((old.step_index=0 and (new.step_index>0 or (old.state='blocked' and new.state<>'blocked')))
       or (old.step_index=3 and new.step_index>3)) then return new;end if;
 -- Use server-owned identity rows; a durable grant also prevents bypass
 -- if identity linkage unexpectedly disappears between capture and proof.
 select count(*),min(provider_id) into apple_count,subject from auth.identities
 where user_id=old.account_id and provider='apple';
 apple_linked:=apple_count>0 or exists(select 1 from private.account_erasure_apple_grants_candidate where account_id=old.account_id);
 if not apple_linked then return new;end if;
 if old.step_index=0 then
  if apple_count<>1 or not exists(
   select 1 from private.account_erasure_apple_grants_candidate g
    join private.apple_erasure_challenges_candidate c on c.account_id=g.account_id and c.request_id=g.request_id
    where g.account_id=old.account_id and g.request_id=old.request_id
    and g.status='sealed' and g.envelope is not null and g.apple_subject=subject
    and c.apple_subject=subject and c.captured_at is not null
    and c.consumed_at is not null
    and c.revision<=old.revision
  ) then raise exception 'APPLE_GRANT_CAPTURE_REQUIRED';end if;
 end if;
 if old.step_index=3 then
  -- The generic record function inserts the journal observation before the
  -- job UPDATE in the SAME transaction. Require its exact durable receipt,
  -- current lease/revision, ciphertext purge and provider subject. No
  -- caller-provided not_linked or unavailable_documented shortcut.
  if old.state<>'leased' or old.lease_token is null or old.lease_until<=clock_timestamp()
   or not exists(
    select 1 from private.account_erasure_apple_grants_candidate g
    join private.account_erasure_evidence_candidate e on e.account_id=g.account_id and e.request_id=g.request_id
     and e.evidence_id=g.receipt_id and e.revision=old.revision
     and e.step_index=3 and e.decision='verified'
    where g.account_id=old.account_id and g.request_id=old.request_id
     and g.status='acknowledged' and g.envelope is null
     and g.receipt_id is not null and g.reservation_revision=old.revision and g.reservation_token=old.lease_token
     and (apple_count=0 or (apple_count=1 and g.apple_subject=subject))
   ) then raise exception 'APPLE_REVOCATION_PROOF_REQUIRED';end if;
 end if;
 return new;
end $$;
revoke all on function private.apple_erasure_require_transition_candidate() from public,anon,authenticated,service_role;
create trigger apple_erasure_require_transition_candidate
 before update of state,step_index on private.account_erasure_jobs_candidate
 for each row execute function private.apple_erasure_require_transition_candidate();
