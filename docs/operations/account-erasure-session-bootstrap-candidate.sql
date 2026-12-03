-- REVIEW ONLY. Trusted session-bound bootstrap in a separate committed
-- transaction before gameplay request dispatch. No public RPC or Auth trigger.
-- Invoke from a dedicated trusted DB connection only after verified Auth.
create function private.erasure_bootstrap_session_candidate(a uuid,s uuid)
returns boolean language plpgsql volatile security invoker set search_path='' set row_security=off as $$
begin
 if a is null or s is null then return false;end if;
 -- Use the same gate -> fence -> session order as erasure. Invalid
 -- sessions must roll back any newly provisioned rows, including the gate.
 begin
  perform private.erasure_provision_account_candidate(a);
  if not private.apple_auth_lock_session_candidate(a,s) then raise exception 'ERASURE_BOOTSTRAP_SESSION_DENIED';end if;
 exception when raise_exception then
  if sqlerrm in ('ACCOUNT_REQUIRED','ACCOUNT_WRITE_FENCED','ERASURE_HANDOFF_FENCED','ERASURE_BOOTSTRAP_SESSION_DENIED') then return false;end if;
  raise;
 end;
 return true;
end $$;
revoke all on function private.erasure_bootstrap_session_candidate(uuid,uuid) from public,anon,authenticated,service_role;
