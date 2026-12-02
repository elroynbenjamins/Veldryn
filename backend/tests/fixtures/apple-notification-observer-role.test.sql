\set ON_ERROR_STOP on
-- Run ONLY against CI's disposable notification database after concurrency
-- setup; this is a NOLOGIN test role, not production credential provisioning.
\i docs/operations/apple-notification-observer-role-candidate.sql

do $checks$
declare role_name text:='veldryn_apple_notification_observer';
        r record;
begin
 select rolcanlogin,rolinherit,rolbypassrls,rolsuper into r
 from pg_roles where rolname=role_name;
 if not found or r.rolcanlogin or r.rolinherit or r.rolbypassrls or r.rolsuper
 then raise exception 'OBSERVER_ROLE_NOT_LOCKED';end if;
 if not has_schema_privilege(role_name,'private','USAGE')
  or has_schema_privilege(role_name,'auth','USAGE')
 then raise exception 'OBSERVER_SCHEMA_SCOPE';end if;
 if not has_table_privilege(role_name,
   'private.apple_notification_inbox_candidate','SELECT')
   or not has_table_privilege(role_name,
   'private.apple_notification_tasks_candidate','SELECT')
   or not has_table_privilege(role_name,
   'private.apple_notification_receipts_candidate','SELECT')
 then raise exception 'OBSERVER_CANNOT_READ_QUEUED_WORK';end if;
 if has_table_privilege(role_name,
   'private.apple_notification_tasks_candidate','UPDATE') or
   has_table_privilege(role_name,
   'private.apple_notification_tasks_candidate','INSERT') or
   has_table_privilege(role_name,
   'private.apple_notification_tasks_candidate','DELETE') or
   has_table_privilege(role_name,
   'private.apple_notification_receipts_candidate','INSERT') or
   has_table_privilege(role_name,
   'private.apple_notification_inbox_candidate','UPDATE') or
   has_table_privilege(role_name,'private.apple_transactions_candidate','SELECT') or
   has_table_privilege(role_name,'auth.users','SELECT')
 then raise exception 'OBSERVER_MAY_MUTATE_OR_READ_UNRELATED_DATA';end if;
 if has_function_privilege(role_name,
   'private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)','EXECUTE') or
   has_function_privilege(role_name,
   'private.apple_notification_claim_candidate()','EXECUTE') or
   has_function_privilege(role_name,
   'private.apple_notification_claim_kind_candidate(text)','EXECUTE') or
   has_function_privilege(role_name,
   'private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)','EXECUTE') or
   has_function_privilege(role_name,
   'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE')
 then raise exception 'OBSERVER_CAN_EXECUTE_WORKER_FUNCTION';end if;
 -- Granting the observer role must not create inheritance or PUBLIC
 -- permissions for the three Supabase Data API roles.
 if exists (
  select 1 from unnest(array['anon','authenticated','service_role']::text[]) as test_role(role_name)
  where has_table_privilege(test_role.role_name,
    'private.apple_notification_inbox_candidate','SELECT') or
   has_table_privilege(test_role.role_name,
    'private.apple_notification_tasks_candidate','SELECT') or
   has_table_privilege(test_role.role_name,
    'private.apple_notification_receipts_candidate','SELECT') or
   has_function_privilege(test_role.role_name,
    'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE') or
   has_function_privilege(test_role.role_name,
    'private.apple_notification_claim_kind_candidate(text)','EXECUTE')
 ) then raise exception 'OBSERVER_PRIVILEGES_LEAKED_TO_CLIENT_ROLES';end if;
 if (select count(*) from pg_policies
  where schemaname='private' and
   policyname in ('apple_inbox_observer_read_candidate',
                  'apple_task_observer_read_candidate',
                  'apple_receipt_observer_read_candidate'))<>3
 then raise exception 'OBSERVER_READ_RLS_MISSING';end if;
end $checks$;

set role veldryn_apple_notification_observer;
-- RLS must allow READ only for this one deliberately selected NOLOGIN role.
select count(*) as visible_tasks from private.apple_notification_tasks_candidate;
select count(*) as visible_receipts from private.apple_notification_receipts_candidate;
select count(*) as visible_inbox from private.apple_notification_inbox_candidate;
reset role;
