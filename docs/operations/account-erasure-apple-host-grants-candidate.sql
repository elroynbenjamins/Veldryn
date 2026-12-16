-- REVIEW ONLY. Apply after private begin, worker, grant vault, challenge and
-- approval candidates. No LOGIN/password/role membership for the Edge roles,
-- no client or service-role execution. Existing Auth administrator provides
-- a narrow locked identity read; the two non-login execution owners never
-- receive Auth schema access or destructive account/job capabilities.
-- Role-name collisions fail rather than reusing an existing privileged role.
create role veldryn_apple_erasure_capture nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_erasure_approval nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_erasure_capture_owner nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_erasure_approval_owner nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant usage on schema private to veldryn_apple_erasure_capture,veldryn_apple_erasure_approval,veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;

create function private.apple_erasure_locked_subject_candidate(a uuid,s uuid)
returns text language plpgsql volatile security definer set search_path='' as $$
declare sub text;
begin
 if a is null or s is null then return null;end if;
 perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then return null;end if;
 begin
  select provider_id into strict sub from auth.identities where user_id=a and provider='apple' for share;
 exception when no_data_found or too_many_rows then return null;end;
 if sub is null or length(sub) not between 1 and 512 or sub ~ '[[:space:][:cntrl:]]' then return null;end if;
 return sub;
end $$;
revoke all on function private.apple_erasure_locked_subject_candidate(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_locked_subject_candidate(uuid,uuid) to veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;

-- Preserve the existing context checks and lock order. Replace only the
-- managed Auth read with the private locked-subject bridge. Abort on drift.
do $bridge$
declare p regprocedure; def text; anchor text; variable text;
begin
 foreach p in array array['private.apple_erasure_challenge_context_candidate(uuid,uuid)'::regprocedure,'private.apple_erasure_approval_context_candidate(uuid,uuid,uuid)'::regprocedure] loop
  variable:=case when p='private.apple_erasure_challenge_context_candidate(uuid,uuid)'::regprocedure then 'subject' else 'sub' end;
  def:=pg_get_functiondef(p);
  anchor:='perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;'||chr(10)||
   ' if not found then return null;end if;'||chr(10)||' begin'||chr(10)||
   '  select provider_id into strict '||variable||' from auth.identities where user_id=a and provider=''apple'' for share;'||chr(10)||
   ' exception when no_data_found or too_many_rows then return null;end;';
  if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'APPLE_ERASURE_CONTEXT_DRIFT';end if;
  execute replace(def,anchor,variable||':=private.apple_erasure_locked_subject_candidate(a,s);');
 end loop;
end $bridge$;

-- Lock-only UPDATE is necessary for SELECT FOR UPDATE/SHARE. RLS allows
-- selecting/locking existing rows but rejects actual UPDATEs. Only owners
-- get these permissions; the credential-bearing gateway roles get functions.
grant select on private.account_erasure_jobs_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_jobs_read on private.account_erasure_jobs_candidate for select to veldryn_apple_erasure_capture_owner using(true);
grant update(revision) on private.account_erasure_jobs_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_jobs_lock on private.account_erasure_jobs_candidate for update to veldryn_apple_erasure_capture_owner using(true) with check(false);
grant select on private.account_erasure_write_fence_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_write_fence_read on private.account_erasure_write_fence_candidate for select to veldryn_apple_erasure_capture_owner using(true);
grant update(fenced) on private.account_erasure_write_fence_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_write_fence_lock on private.account_erasure_write_fence_candidate for update to veldryn_apple_erasure_capture_owner using(true) with check(false);
grant select on private.account_erasure_approval_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_approval_read on private.account_erasure_approval_candidate for select to veldryn_apple_erasure_capture_owner using(true);
grant update(consumed_at) on private.account_erasure_approval_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_approval_lock on private.account_erasure_approval_candidate for update to veldryn_apple_erasure_capture_owner using(true) with check(false);
grant select on private.online_account_deletion_requests_v1 to veldryn_apple_erasure_approval_owner;
create policy ae_app_intake_read on private.online_account_deletion_requests_v1 for select to veldryn_apple_erasure_approval_owner using(true);
grant update(status) on private.online_account_deletion_requests_v1 to veldryn_apple_erasure_approval_owner;
create policy ae_app_intake_lock on private.online_account_deletion_requests_v1 for update to veldryn_apple_erasure_approval_owner using(true) with check(false);
grant select on private.account_erasure_jobs_candidate to veldryn_apple_erasure_approval_owner;
create policy ae_app_jobs_read on private.account_erasure_jobs_candidate for select to veldryn_apple_erasure_approval_owner using(true);

-- Only new temporary challenge/rate data and encrypted grant insertion can
-- be mutated by the capture owner. No ability to overwrite/purge a vault.
grant select,insert,delete,update(consumed_at,captured_at)
 on private.apple_erasure_challenges_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_challenge on private.apple_erasure_challenges_candidate to veldryn_apple_erasure_capture_owner using(true) with check(true);
grant select,insert,update(window_start,attempts) on private.apple_erasure_attempts_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_rate on private.apple_erasure_attempts_candidate to veldryn_apple_erasure_capture_owner using(true) with check(true);
grant select(account_id,request_id,apple_subject,status,envelope),insert(account_id,request_id,apple_subject,envelope)
 on private.account_erasure_apple_grants_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_vault_read on private.account_erasure_apple_grants_candidate for select to veldryn_apple_erasure_capture_owner using(true);
create policy ae_cap_vault_insert on private.account_erasure_apple_grants_candidate for insert to veldryn_apple_erasure_capture_owner with check(status='sealed');
grant execute on function private.apple_erasure_challenge_context_candidate(uuid,uuid),
 private.apple_erasure_capture_grant_candidate(uuid,uuid,text,jsonb) to veldryn_apple_erasure_capture_owner;

-- Approval owner can read/consume a challenge issued by an operator and
-- insert one approval, not issue a challenge or consume approval for begin.
grant select,delete,update(consumed_at) on private.apple_erasure_approval_challenges_candidate to veldryn_apple_erasure_approval_owner;
create policy ae_app_challenge on private.apple_erasure_approval_challenges_candidate to veldryn_apple_erasure_approval_owner using(true) with check(true);
grant select,insert(approval_id,account_id,request_id,session_id,verified_at,expires_at)
 on private.account_erasure_approval_candidate to veldryn_apple_erasure_approval_owner;
create policy ae_app_approval_read on private.account_erasure_approval_candidate for select to veldryn_apple_erasure_approval_owner using(true);
create policy ae_app_approval_insert on private.account_erasure_approval_candidate for insert to veldryn_apple_erasure_approval_owner with check(consumed_at is null);
grant execute on function private.apple_erasure_approval_context_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_approval_owner;

-- As in the existing Apple commerce grants, PostgreSQL 16+ managed owner
-- transfers need SET-only admin membership. Do not grant owners to logins.
do $owner$
declare r text;
begin
 foreach r in array array['veldryn_apple_erasure_capture_owner','veldryn_apple_erasure_approval_owner'] loop
  if not pg_has_role(current_user,r,'SET') then
   execute format('grant %I to %I with inherit false,set true',r,current_user);
  end if;
 end loop;
end $owner$;
grant create on schema private to veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;
alter function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) security definer;
revoke all on function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) security definer;
revoke all on function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) security definer;
revoke all on function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) security definer;
revoke all on function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) security definer;
revoke all on function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) security definer;
revoke all on function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) to veldryn_apple_erasure_approval;
alter function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) owner to veldryn_apple_erasure_approval_owner;
alter function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) security definer;
revoke all on function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_approval;
alter function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) owner to veldryn_apple_erasure_approval_owner;
alter function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) security definer;
revoke all on function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) to veldryn_apple_erasure_approval;
alter function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) owner to veldryn_apple_erasure_approval_owner;
revoke create on schema private from veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;
-- The gateway roles are still NOLOGIN. Operator-only issue/reset, begin,
-- worker lease, read grant, provider acknowledgment and erasure functions
-- have deliberately NOT been granted to either gateway.
