-- REVIEW ONLY. Compose after session/self bootstrap. Returning-account fast
-- path has no INSERT or UPDATE statements. READ COMMITTED is required.
-- Retain shared gate -> fence -> session locks to the end of the RPC.
-- No lock upgrade: if a row disappears after the initial existence test,
-- deny this call instead of taking the provisioning path under shared locks.
create or replace function private.erasure_bootstrap_session_candidate(a uuid,s uuid)
returns boolean language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare closed boolean;
begin
 if a is null or s is null then return false;end if;
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'ERASURE_BOOTSTRAP_ISOLATION_REQUIRED';end if;
 if exists(select 1 from private.account_erasure_serial_gate_candidate where account_id=a)
 and exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a) then
  perform 1 from private.account_erasure_serial_gate_candidate where account_id=a and lock_slot=0 for share;
  if not found then return false;end if;
  select fenced into closed from private.account_erasure_write_fence_candidate where account_id=a for share;
  if not found or closed is distinct from false
  or not exists(select 1 from auth.users where id=a)
  or exists(select 1 from private.account_erasure_handoff_candidate where account_id=a)
  or exists(select 1 from private.account_erasure_jobs_candidate where account_id=a)
  or exists(select 1 from private.online_account_deletion_requests_v1 where account_id=a and status in ('reviewing','erasure_blocked'))
  then return false;end if;
  return private.apple_auth_lock_session_candidate(a,s);
 end if;
 -- Preserve exclusive provisioning for first use or missing control rows.
 begin
  perform private.erasure_provision_account_candidate(a);
  if not private.apple_auth_lock_session_candidate(a,s) then raise exception 'ERASURE_BOOTSTRAP_SESSION_DENIED';end if;
 exception when raise_exception then
  if sqlerrm in ('ACCOUNT_REQUIRED','ACCOUNT_WRITE_FENCED','ERASURE_HANDOFF_FENCED','ERASURE_BOOTSTRAP_SESSION_DENIED','ERASURE_SERIAL_ACCOUNT_REQUIRED') then return false;end if;
  raise;
 end;
 return true;
end $$;
revoke all on function private.erasure_bootstrap_session_candidate(uuid,uuid) from public,anon,authenticated,service_role;
