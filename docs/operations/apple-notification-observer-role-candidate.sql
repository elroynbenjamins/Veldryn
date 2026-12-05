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

revoke all on function private.apple_accept_notification_candidate(
 uuid,text,bigint,text,text,uuid,text,text),
 private.apple_notification_claim_candidate(),
 private.apple_notification_claim_kind_candidate(text),
 private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text),
 private.apple_notification_recover_receipt_candidate(uuid)
 from veldryn_apple_notification_observer;
