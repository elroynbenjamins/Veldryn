-- REVIEW ONLY. Apple Sandbox queue; no deployed migration or login.
-- Both product workers use a queue capability, never a settlement principal.
-- Only typed claims and receipt-backed done / review are exposed.
-- Uncertain work cannot be retried by asserting a caller-supplied boolean.
create role veldryn_apple_notification_queue_owner_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_queue_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_queue_login
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_notification_queue_candidate
 to veldryn_apple_notification_queue_login with inherit false,set true;
grant usage on schema private to veldryn_apple_notification_queue_owner_candidate,
 veldryn_apple_notification_queue_candidate;

grant select on private.apple_notification_inbox_candidate,
 private.apple_notification_tasks_candidate
 to veldryn_apple_notification_queue_owner_candidate;
grant update(state,revision,attempts,lease_token,lease_until,next_attempt_at,last_error_code)
 on private.apple_notification_tasks_candidate to veldryn_apple_notification_queue_owner_candidate;
grant select(notification_id,revision,receipt_id,account_id,original_transaction_id,transaction_id)
 on private.apple_notification_receipts_candidate to veldryn_apple_notification_queue_owner_candidate;
create policy apple_queue_owner_inbox_read_candidate on private.apple_notification_inbox_candidate
 for select to veldryn_apple_notification_queue_owner_candidate
 using(state='queued' and task_kind in ('reconcile_transaction','reconcile_subscription'));
create policy apple_queue_owner_task_read_candidate on private.apple_notification_tasks_candidate
 for select to veldryn_apple_notification_queue_owner_candidate
 using(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_tasks_candidate.notification_id));
create policy apple_queue_owner_task_update_candidate on private.apple_notification_tasks_candidate
 for update to veldryn_apple_notification_queue_owner_candidate
 using(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_tasks_candidate.notification_id))
 with check(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_tasks_candidate.notification_id));
create policy apple_queue_owner_receipt_read_candidate on private.apple_notification_receipts_candidate
 for select to veldryn_apple_notification_queue_owner_candidate
 using(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_receipts_candidate.notification_id));

grant execute on function private.apple_notification_claim_kind_candidate(text),
 private.apple_notification_quarantine_expired_candidate(),
 private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)
 to veldryn_apple_notification_queue_owner_candidate;

create function private.apple_notification_queue_claim_candidate(p_kind text)
 returns jsonb language plpgsql volatile security definer set search_path='' as $$
begin
 if p_kind is null or p_kind not in ('reconcile_transaction','reconcile_subscription')
 then raise exception 'INVALID_WORK_KIND';end if;
 return private.apple_notification_claim_kind_candidate(p_kind);
end $$;

create function private.apple_notification_queue_finish_candidate(
 p_id uuid,p_revision bigint,p_token uuid,p_outcome text,p_receipt uuid,
 p_no_effect_verified boolean,p_error_code text
) returns text language plpgsql volatile security definer set search_path='' as $$
begin
 -- Do not let the queue caller manufacture independent no-effect evidence.
 -- Existing internal retry primitive is NOT exposed by this capability.
 if p_outcome is null or p_outcome not in ('done','review')
  or p_no_effect_verified is distinct from false
 then raise exception 'QUEUE_RETRY_NOT_AUTHORIZED';end if;
 return private.apple_notification_finish_candidate(
  p_id,p_revision,p_token,p_outcome,p_receipt,false,p_error_code);
end $$;

-- Managed PostgreSQL 16+: CREATEROLE alone does not imply SET ROLE.
-- The trusted migration administrator receives SET-only membership in the
-- newly created execution owner, not inherited privileges. Never grant
-- this owner role to any gateway/login. Set ACLs BEFORE transferring ownership.
do $owner_transfer$
begin
 if not pg_catalog.pg_has_role(current_user,'veldryn_apple_notification_queue_owner_candidate','SET') then
  execute pg_catalog.format('grant %I to %I with inherit false,set true',
   'veldryn_apple_notification_queue_owner_candidate',current_user);
 end if;
end $owner_transfer$;
grant create on schema private to veldryn_apple_notification_queue_owner_candidate;
revoke all on function private.apple_notification_queue_claim_candidate(text),
 private.apple_notification_queue_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)
 from public,anon,authenticated,service_role;
grant execute on function private.apple_notification_queue_claim_candidate(text),
 private.apple_notification_queue_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)
 to veldryn_apple_notification_queue_candidate;
alter function private.apple_notification_queue_claim_candidate(text)
 owner to veldryn_apple_notification_queue_owner_candidate;
alter function private.apple_notification_queue_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)
 owner to veldryn_apple_notification_queue_owner_candidate;
revoke create on schema private from veldryn_apple_notification_queue_owner_candidate;
-- No inbox writes, receipt minting, ledger, projection, Auth, fence or recovery
-- rights. Receipt recovery and trusted ingress remain separate capabilities.
