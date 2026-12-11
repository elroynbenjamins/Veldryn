-- REVIEW ONLY: install together with approved permanent ingestion.
-- Keep original online receipt pruning semantics; skip unresolved exception identities.
-- Resolved exceptions are prunable again. Do not blanket-extend all source retention.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create function private.chronicle_online_source_protected_v1(p_account uuid,p_receipt text,p_settled_at timestamptz)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from private.chronicle_online_pending_v1 q
 where q.account_id=p_account and q.receipt_id=p_receipt and q.settled_at=p_settled_at and q.resolved_at is null);
$$;
revoke all on function private.chronicle_online_source_protected_v1(uuid,text,timestamptz) from public,anon,authenticated,service_role;

-- Preserve the existing signature, grants and bounds. Preflight compare with
-- the currently deployed function before applying (do not overwrite newer fixes).
create or replace function private.prune_online_game_receipts_v1(p_keep interval,p_batch_size integer default 5000)
returns integer language plpgsql security definer set search_path to 'pg_catalog','public','private' as $$
declare v_deleted integer:=0;
begin
 if p_keep is null or p_keep<interval '1 day' or p_keep>interval '365 days' then raise exception 'invalid_receipt_retention';end if;
 if p_batch_size is null or p_batch_size<1 or p_batch_size>50000 then raise exception 'invalid_receipt_batch_size';end if;
 with doomed as (
  select r.ctid from public.server_action_receipts r
  where r.action='online_game_v1' and r.created_at<now()-p_keep
   and not private.chronicle_online_source_protected_v1(r.account_id,r.idempotency_key,r.created_at)
  order by r.created_at limit p_batch_size
 )
 delete from public.server_action_receipts r using doomed
 where r.ctid=doomed.ctid and r.action='online_game_v1' and r.created_at<now()-p_keep
  and not private.chronicle_online_source_protected_v1(r.account_id,r.idempotency_key,r.created_at);
 get diagnostics v_deleted=row_count;
 return v_deleted;
end$$;

-- Private aggregate operational readback; no player identifiers/payloads.
create function private.chronicle_online_reconciliation_health_v1()
returns table(pending bigint,missing_source bigint,oldest_pending timestamptz)
language sql stable set search_path='' as $$
 select count(*),count(*) filter(where not exists(select 1 from public.server_action_receipts r
 where r.action='online_game_v1' and r.account_id=q.account_id and r.idempotency_key=q.receipt_id and r.created_at=q.settled_at)),
 min(q.detected_at) from private.chronicle_online_pending_v1 q where q.resolved_at is null;
$$;
revoke all on function private.chronicle_online_reconciliation_health_v1() from public,anon,authenticated,service_role;
commit;
