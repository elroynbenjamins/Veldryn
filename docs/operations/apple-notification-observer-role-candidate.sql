-- REVIEW-ONLY. A read-only, NOLOGIN notification monitoring role.
-- NOT a settlement-worker credential, production migration or Data API role.
-- Never grant this role to anon/authenticated/service_role or to a user.
-- CI uses a disposable PostgreSQL16 service. Production role design must
-- be independently audited (including membership grants and inherited roles).
create role veldryn_apple_notification_observer
 nologin noinherit nobypassrls;

grant usage on schema private to veldryn_apple_notification_observer;
grant select on private.apple_notification_inbox_candidate,
 private.apple_notification_tasks_candidate,
 private.apple_notification_receipts_candidate
 to veldryn_apple_notification_observer;

-- These three private tables have RLS enabled in their canonical candidates.
-- The read-only observer can inspect pending/failed work, but cannot update
-- rows, insert receipts, erase accounts or invoke any processing function.
create policy apple_inbox_observer_read_candidate
 on private.apple_notification_inbox_candidate
 for select to veldryn_apple_notification_observer using (true);
create policy apple_task_observer_read_candidate
 on private.apple_notification_tasks_candidate
 for select to veldryn_apple_notification_observer using (true);
create policy apple_receipt_observer_read_candidate
 on private.apple_notification_receipts_candidate
 for select to veldryn_apple_notification_observer using (true);

-- The function owners have already revoked PUBLIC/client access. Assert the
-- effective privilege instead of attempting a REVOKE as a non-owner after
-- the managed migration administrator transferred function ownership.
-- Fail closed if any current or future Apple candidate entrypoint is exposed.
do $observer_acl$
begin
 if exists (
  select 1 from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname like 'apple_%_candidate'
    and pg_catalog.has_function_privilege('veldryn_apple_notification_observer',p.oid,'EXECUTE')
 ) then raise exception 'OBSERVER_CAN_EXECUTE_APPLE_FUNCTION';end if;
end $observer_acl$;
