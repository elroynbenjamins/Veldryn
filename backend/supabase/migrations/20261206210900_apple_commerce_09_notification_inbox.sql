-- Apple commerce 09/22: notification_inbox
-- Promoted from docs/operations/apple-notification-inbox-candidate.sql (sha256 172cef3df7c69891 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW-ONLY APPLE SANDBOX INBOX CANDIDATE. NOT A DEPLOYABLE MIGRATION.
-- Only a trusted server verifying Apple's signed JWS may invoke this function.
-- Do not expose the private schema or function through PostgREST.
create table private.apple_notification_inbox_candidate (
 notification_id uuid primary key,
 payload_sha256 text not null check(payload_sha256 ~ '^[0-9a-f]{64}$'),
 signed_at_ms bigint not null check(signed_at_ms>0),
 notification_type text not null check(notification_type ~ '^[A-Z_]{1,80}$'),
 task_kind text not null check(task_kind in ('test','review','reconcile_transaction','reconcile_subscription')),
 account_id uuid,
 original_transaction_id text check(original_transaction_id ~ '^[0-9]{1,32}$'),
 transaction_id text check(transaction_id ~ '^[0-9]{1,32}$'),
 state text not null check(state in ('done','review','queued')),
 created_at timestamptz not null default pg_catalog.clock_timestamp(),
 check(
   (task_kind='test' and notification_type='TEST' and state='done' and account_id is null
     and original_transaction_id is null and transaction_id is null)
   or (task_kind='review' and state='review')
   or (task_kind in ('reconcile_transaction','reconcile_subscription') and state='queued'
       and account_id is not null and original_transaction_id is not null and transaction_id is not null)
 )
);
alter table private.apple_notification_inbox_candidate enable row level security;
revoke all on private.apple_notification_inbox_candidate from public,anon,authenticated,service_role;

-- Every queued reconciliation has a durable, individually leased task.
-- No replay after an uncertain worker result or expired lease.
create table private.apple_notification_tasks_candidate (
 notification_id uuid primary key references private.apple_notification_inbox_candidate(notification_id) on delete restrict,
 state text not null default 'ready' check(state in ('ready','leased','reconcile','review','done')),
 revision bigint not null default 0 check(revision>=0),
 attempts integer not null default 0 check(attempts between 0 and 5),
 lease_token uuid,
 lease_until timestamptz,
 next_attempt_at timestamptz not null default pg_catalog.clock_timestamp(),
 last_error_code text check(last_error_code in ('provider_unavailable','database_unavailable','owner_mismatch','unprocessable_event','lease_expired')),
 created_at timestamptz not null default pg_catalog.clock_timestamp(),
 check ((state='leased' and lease_token is not null and lease_until is not null)
   or (state<>'leased' and lease_token is null and lease_until is null))
);
alter table private.apple_notification_tasks_candidate enable row level security;
revoke all on private.apple_notification_tasks_candidate from public,anon,authenticated,service_role;

-- Atomic unique UUID + payload digest + work identity. A notification
-- never grants entitlement: downstream must independently ask Apple for
-- current signed transaction/subscription status and reconcile under lock.
create function private.apple_accept_notification_candidate(
 p_id uuid,p_digest text,p_signed_ms bigint,p_type text,p_task text,
 p_account uuid,p_original text,p_tx text
) returns text language plpgsql volatile security invoker set search_path='' as $$
declare seen private.apple_notification_inbox_candidate%rowtype;
        next_state text;
begin
 if p_id is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
  or p_signed_ms is null or p_signed_ms<=0
  or p_type is null or p_type !~ '^[A-Z_]{1,80}$'
  or p_task not in ('test','review','reconcile_transaction','reconcile_subscription') or p_task is null
  or (p_task='test' and (p_type<>'TEST' or p_account is not null or p_original is not null or p_tx is not null))
  or (p_task in ('reconcile_transaction','reconcile_subscription') and
     (p_account is null or p_original is null or p_tx is null
      or p_original !~ '^[0-9]{1,32}$' or p_tx !~ '^[0-9]{1,32}$'))
  or (p_original is not null and p_original !~ '^[0-9]{1,32}$')
  or (p_tx is not null and p_tx !~ '^[0-9]{1,32}$')
 then raise exception 'INVALID_NOTIFICATION';end if;
 next_state:=case when p_task='test' then 'done' when p_task='review' then 'review' else 'queued' end;
 insert into private.apple_notification_inbox_candidate(
  notification_id,payload_sha256,signed_at_ms,notification_type,task_kind,
  account_id,original_transaction_id,transaction_id,state)
 values(p_id,p_digest,p_signed_ms,p_type,p_task,p_account,p_original,p_tx,next_state)
 on conflict(notification_id) do nothing;
 if found then
  if p_task in ('reconcile_transaction','reconcile_subscription') then
   insert into private.apple_notification_tasks_candidate(notification_id) values(p_id);
  end if;
  return 'inserted';
 end if;
 select * into seen from private.apple_notification_inbox_candidate
 where notification_id=p_id;
 -- The unique INSERT waits for any conflicting uncommitted row; inbox
 -- identity is immutable to workers. Do not grant UPDATE for duplicate reads.
 if not found or seen.payload_sha256 is distinct from p_digest
  or seen.signed_at_ms is distinct from p_signed_ms
  or seen.notification_type is distinct from p_type
  or seen.task_kind is distinct from p_task
  or seen.account_id is distinct from p_account
  or seen.original_transaction_id is distinct from p_original
  or seen.transaction_id is distinct from p_tx
 then raise exception 'NOTIFICATION_ID_CONFLICT';end if;
 return 'duplicate';
end $$;
revoke all on function private.apple_accept_notification_candidate(
 uuid,text,bigint,text,text,uuid,text,text)
 from public,anon,authenticated,service_role;
