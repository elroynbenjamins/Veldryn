-- REVIEW ONLY. Apple Sandbox receipt recovery, separate from settlement and queue.
-- Apply after the shared gate, both atomic writers and permanent writer lock slots.
-- No raw table access for the gateway; no ledger or entitlement mutation for owner.
create role veldryn_apple_notification_recovery_owner_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_recovery_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_notification_recovery_login
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_notification_recovery_candidate
 to veldryn_apple_notification_recovery_login with inherit false,set true;
grant usage on schema private to veldryn_apple_notification_recovery_candidate;
grant usage on schema private,auth to veldryn_apple_notification_recovery_owner_candidate;

grant select(id,is_anonymous) on auth.users to veldryn_apple_notification_recovery_owner_candidate;
create policy apple_recovery_owner_auth_read_candidate on auth.users
 for select to veldryn_apple_notification_recovery_owner_candidate using(true);
grant select(account_id,lock_slot),update(lock_slot) on private.account_erasure_serial_gate_candidate
 to veldryn_apple_notification_recovery_owner_candidate;
grant select(account_id,fenced) on private.account_erasure_write_fence_candidate
 to veldryn_apple_notification_recovery_owner_candidate;
create policy apple_recovery_owner_gate_read_candidate on private.account_erasure_serial_gate_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate using(true);
create policy apple_recovery_owner_gate_lock_candidate on private.account_erasure_serial_gate_candidate
 for update to veldryn_apple_notification_recovery_owner_candidate using(true) with check(lock_slot=0);
create policy apple_recovery_owner_fence_read_candidate on private.account_erasure_write_fence_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate using(true);
grant execute on function private.apple_settlement_account_guard_candidate(uuid)
 to veldryn_apple_notification_recovery_owner_candidate;

grant select on private.apple_notification_inbox_candidate,
 private.apple_notification_tasks_candidate,private.apple_notification_receipts_candidate
 to veldryn_apple_notification_recovery_owner_candidate;
grant update(state,revision,lease_token,lease_until,last_error_code)
 on private.apple_notification_tasks_candidate to veldryn_apple_notification_recovery_owner_candidate;
grant select(account_id,app_account_token,writer_lock_slot),update(writer_lock_slot)
 on private.apple_account_bindings_candidate to veldryn_apple_notification_recovery_owner_candidate;
grant select(account_id,app_account_token,original_transaction_id,transaction_id,product_id)
 on private.apple_transactions_candidate to veldryn_apple_notification_recovery_owner_candidate;
grant select(notification_id,account_id,app_account_token,original_transaction_id,session_id)
 on private.apple_subscription_requests_candidate to veldryn_apple_notification_recovery_owner_candidate;
create policy apple_recovery_owner_inbox_read_candidate on private.apple_notification_inbox_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate
 using(state='queued' and task_kind in ('reconcile_transaction','reconcile_subscription'));
create policy apple_recovery_owner_task_read_candidate on private.apple_notification_tasks_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate
 using(state in ('review','reconcile','done') and exists(
 select 1 from private.apple_notification_inbox_candidate e
 where e.notification_id=apple_notification_tasks_candidate.notification_id));
create policy apple_recovery_owner_task_finish_candidate on private.apple_notification_tasks_candidate
 for update to veldryn_apple_notification_recovery_owner_candidate
 using(state in ('review','reconcile','done') and exists(
 select 1 from private.apple_notification_inbox_candidate e
 where e.notification_id=apple_notification_tasks_candidate.notification_id))
 with check(state='done' and lease_token is null and lease_until is null and last_error_code is null);
create policy apple_recovery_owner_receipt_read_candidate on private.apple_notification_receipts_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate using(exists(
 select 1 from private.apple_notification_inbox_candidate e
 where e.notification_id=apple_notification_receipts_candidate.notification_id));
create policy apple_recovery_owner_binding_read_candidate on private.apple_account_bindings_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate using(true);
create policy apple_recovery_owner_binding_lock_candidate on private.apple_account_bindings_candidate
 for update to veldryn_apple_notification_recovery_owner_candidate using(true) with check(writer_lock_slot=0);
create policy apple_recovery_owner_ledger_read_candidate on private.apple_transactions_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate using(product_id in ('vip','vipplus','Supporter'));
create policy apple_recovery_owner_request_read_candidate on private.apple_subscription_requests_candidate
 for select to veldryn_apple_notification_recovery_owner_candidate
 using(session_id is null and notification_id is not null);

-- Bounded, cursor-based scan returns IDs only. No raw receipt or lease data.
-- Skip currently fenced/unregistered/anonymous accounts; explicit recovery
-- independently checks all gates, ledger evidence and task state under lock.
-- A malformed receipt still needs manual review. A cursor prevents it from
-- blocking all later IDs; callers can resume explicitly after the failed ID.
create function private.apple_notification_recovery_scan_candidate(p_after uuid)
 returns table(notification_id text) language sql stable security definer set search_path='' as $$
 select t.notification_id::text
 from private.apple_notification_tasks_candidate t
 join private.apple_notification_inbox_candidate e on e.notification_id=t.notification_id
 join private.account_erasure_serial_gate_candidate g on g.account_id=e.account_id
 join private.account_erasure_write_fence_candidate f on f.account_id=e.account_id
 join auth.users u on u.id=e.account_id
 where t.state in ('review','reconcile') and f.fenced=false and u.is_anonymous=false
  and (p_after is null or t.notification_id>p_after)
  and exists(select 1 from private.apple_notification_receipts_candidate r
   where r.notification_id=t.notification_id)
 order by t.notification_id limit 1
$$;
grant create on schema private to veldryn_apple_notification_recovery_owner_candidate;
alter function private.apple_notification_recover_receipt_candidate(uuid) security definer;
alter function private.apple_notification_recover_receipt_candidate(uuid)
 owner to veldryn_apple_notification_recovery_owner_candidate;
alter function private.apple_notification_recovery_scan_candidate(uuid)
 owner to veldryn_apple_notification_recovery_owner_candidate;
revoke create on schema private from veldryn_apple_notification_recovery_owner_candidate;
revoke all on function private.apple_notification_recover_receipt_candidate(uuid),
 private.apple_notification_recovery_scan_candidate(uuid)
 from public,anon,authenticated,service_role;
grant execute on function private.apple_notification_recover_receipt_candidate(uuid),
 private.apple_notification_recovery_scan_candidate(uuid)
 to veldryn_apple_notification_recovery_candidate;
