-- DISPOSABLE TEST FIXTURE ONLY. Not a migration or live endpoint.
-- All caller values must already be derived from cryptographically verified
-- Apple JWS and server-owned account binding, never mobile/request JSON.
create schema apple_notification_draft;
revoke all on schema apple_notification_draft from public,anon,authenticated,service_role;

create table apple_notification_draft.inbox(
 notification_id uuid primary key,
 payload_sha256 text not null check(payload_sha256 ~ '^[0-9a-f]{64}$'),
 signed_at_ms bigint not null check(signed_at_ms>0),
 notification_type text not null check(notification_type ~ '^[A-Z_]{1,80}$'),
 task_kind text not null check(task_kind in ('test','review','reconcile_transaction','reconcile_subscription')),
 account_id uuid,
 original_transaction_id text check(original_transaction_id ~ '^[0-9]{1,32}$'),
 transaction_id text check(transaction_id ~ '^[0-9]{1,32}$'),
 state text not null check(state in ('queued','leased','done','review')),
 attempts integer not null default 0 check(attempts between 0 and 5),
 next_attempt_at timestamptz not null default now(),
 lease_token uuid,
 leased_until timestamptz,
 last_error_code text check(last_error_code in ('provider_unavailable','database_unavailable','owner_mismatch','unprocessable_event')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((state='leased' and lease_token is not null and leased_until is not null)
    or (state<>'leased' and lease_token is null and leased_until is null)),
 check((task_kind in ('reconcile_transaction','reconcile_subscription') and account_id is not null
   and original_transaction_id is not null and transaction_id is not null)
   or task_kind in ('test','review')),
 check((task_kind='test' and state='done')
   or (task_kind='review' and state='review')
   or task_kind in ('reconcile_transaction','reconcile_subscription'))
);
alter table apple_notification_draft.inbox enable row level security;
revoke all on table apple_notification_draft.inbox from public,anon,authenticated,service_role;

-- Unique notification UUID + digest and work item are one atomic insert.
-- No HTTP acknowledgment or entitlement activation is performed here.
create function apple_notification_draft.accept_verified(
 p_id uuid,p_digest text,p_signed_ms bigint,p_type text,p_task text,
 p_account uuid,p_original text,p_tx text
) returns text language plpgsql security invoker set search_path='' as $$
declare v_row apple_notification_draft.inbox%rowtype;
begin
 if p_id is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
   or p_signed_ms is null or p_signed_ms<=0
   or p_type is null or p_type !~ '^[A-Z_]{1,80}$'
   or p_task not in ('test','review','reconcile_transaction','reconcile_subscription') or p_task is null
   or (p_task in ('reconcile_transaction','reconcile_subscription')
    and (p_account is null or p_original is null or p_tx is null
     or p_original !~ '^[0-9]{1,32}$' or p_tx !~ '^[0-9]{1,32}$'))
 then raise exception 'INVALID_NOTIFICATION';end if;
 insert into apple_notification_draft.inbox(
  notification_id,payload_sha256,signed_at_ms,notification_type,task_kind,account_id,
  original_transaction_id,transaction_id,state)
 values(p_id,p_digest,p_signed_ms,p_type,p_task,p_account,p_original,p_tx,
  case when p_task='test' then 'done' when p_task='review' then 'review' else 'queued' end)
 on conflict(notification_id) do nothing;
 if found then return 'inserted';end if;
 select * into v_row from apple_notification_draft.inbox
  where notification_id=p_id for update;
 if not found or v_row.payload_sha256 is distinct from p_digest
  or v_row.signed_at_ms is distinct from p_signed_ms
  or v_row.notification_type is distinct from p_type
  or v_row.task_kind is distinct from p_task
  or v_row.account_id is distinct from p_account
  or v_row.original_transaction_id is distinct from p_original
  or v_row.transaction_id is distinct from p_tx
 then raise exception 'NOTIFICATION_CONFLICT';end if;
 return 'duplicate';
end $$;

-- SELECT FOR UPDATE SKIP LOCKED allows multiple independent internal workers.
-- Recover expired leases; after five unsuccessful attempts quarantine for review.
create function apple_notification_draft.claim_verified()
returns table(notification_id uuid,lease_token uuid,task_kind text,account_id uuid,original_transaction_id text,transaction_id text,attempts integer)
language plpgsql security invoker set search_path='' as $$
begin
 update apple_notification_draft.inbox i set state='review',lease_token=null,
   leased_until=null,updated_at=now(),last_error_code='unprocessable_event'
 where i.state='leased' and i.leased_until<=now() and i.attempts>=5;
 return query
 with picked as (
  select i.notification_id
  from apple_notification_draft.inbox i
  where i.attempts<5 and i.next_attempt_at<=now()
    and (i.state='queued' or (i.state='leased' and i.leased_until<=now()))
  order by i.next_attempt_at,i.notification_id
  for update skip locked
  limit 1
 )
 update apple_notification_draft.inbox i
 set state='leased',lease_token=pg_catalog.gen_random_uuid(),
   leased_until=now()+interval '60 seconds',attempts=i.attempts+1,updated_at=now()
 from picked p
 where i.notification_id=p.notification_id
 returning i.notification_id,i.lease_token,i.task_kind,i.account_id,
  i.original_transaction_id,i.transaction_id,i.attempts;
end $$;

create function apple_notification_draft.finish_verified(
 p_id uuid,p_lease uuid,p_outcome text,p_error text default null
) returns text language plpgsql security invoker set search_path='' as $$
declare v_row apple_notification_draft.inbox%rowtype;v_state text;v_error text;
begin
 if p_outcome not in ('done','retry','review') or p_outcome is null or
  (p_error is not null and p_error not in ('provider_unavailable','database_unavailable','owner_mismatch','unprocessable_event'))
 then raise exception 'INVALID_FINISH';end if;
 select * into v_row from apple_notification_draft.inbox
  where notification_id=p_id for update;
 if not found or v_row.state<>'leased' or v_row.lease_token is distinct from p_lease
  or v_row.leased_until<=now() then raise exception 'LEASE_MISMATCH';end if;
 v_state:=case when p_outcome='retry' and v_row.attempts>=5 then 'review'
   when p_outcome='retry' then 'queued' else p_outcome end;
 v_error:=case when v_state='review' then coalesce(p_error,'unprocessable_event')
   when v_state='queued' then coalesce(p_error,'provider_unavailable') else null end;
 update apple_notification_draft.inbox i set state=v_state,
  lease_token=null,leased_until=null,
  next_attempt_at=case when v_state='queued'
   then now()+make_interval(secs=>least(3600,15*power(2,v_row.attempts)::integer))
   else i.next_attempt_at end,
  last_error_code=v_error,updated_at=now()
 where i.notification_id=p_id;
 return v_state;
end $$;

revoke all on function apple_notification_draft.accept_verified(uuid,text,bigint,text,text,uuid,text,text)
  from public,anon,authenticated,service_role;
revoke all on function apple_notification_draft.claim_verified() from public,anon,authenticated,service_role;
revoke all on function apple_notification_draft.finish_verified(uuid,uuid,text,text)
  from public,anon,authenticated,service_role;
-- Future deployment needs a dedicated least-privilege verifier/worker service
-- role and explicit grant. Even service_role has no execute here.
