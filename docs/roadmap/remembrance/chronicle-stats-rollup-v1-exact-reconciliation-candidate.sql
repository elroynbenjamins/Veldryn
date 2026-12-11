-- Review candidate: resolve only an exact already-counted source receipt.
-- An ambiguous revision reset, changed identity or missing metrics must stay queued.
begin;
create function private.chronicle_resolve_exact_duplicate_v1(p_account uuid,p_receipt text,p_settled_at timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare q private.chronicle_online_pending_v1%rowtype;
begin
 perform 1 from private.chronicle_stats_rollup_meta_v1 where singleton for share;
 select * into q from private.chronicle_online_pending_v1
 where account_id=p_account and receipt_id=p_receipt and settled_at=p_settled_at for update;
 if not found or q.resolved_at is not null or q.metrics is null then return false;end if;
 -- All identifying fields and additive values must match the retained raw row.
 -- A revision alone is insufficient proof after a reset.
 if not exists(select 1 from private.chronicle_stats_raw_v1 r where r.account_id=q.account_id
 and r.source='online_game_v1' and r.receipt_id=q.receipt_id and r.settled_at=q.settled_at
 and r.metrics=q.metrics) then return false;end if;
 update private.chronicle_online_pending_v1 set resolved_at=clock_timestamp(),resolution='exact retained receipt already counted'
 where account_id=p_account and receipt_id=p_receipt and settled_at=p_settled_at;
 return true;
end$$;
revoke all on function private.chronicle_resolve_exact_duplicate_v1(uuid,text,timestamptz) from public,anon,authenticated,service_role;
commit;
