-- Rollback-only rehearsal. Restrict the existing pruner to a fixture account
-- in its temporary definition so no other source rows are even temporarily deleted.
do $$declare a uuid:='00000000-0000-4000-8000-000000025651'; t timestamptz:=clock_timestamp()-interval '8 days';d text;n integer;begin
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,clock_timestamp(),'{}');
 insert into public.server_action_receipts(account_id,action,idempotency_key,response,created_at) values(a,'online_game_v1','protected','{}',t),(a,'online_game_v1','normal','{}',t);
 insert into private.chronicle_online_pending_v1(account_id,receipt_id,settled_at,reason) values(a,'protected',t,'fixture');
 if not private.chronicle_online_source_protected_v1(a,'protected',t) or private.chronicle_online_source_protected_v1(a,'normal',t) then raise exception 'retention predicate mismatch';end if;
 d:=pg_get_functiondef('private.prune_online_game_receipts_v1(interval,integer)'::regprocedure);
 execute replace(d,'where r.action=',format('where r.account_id=%L::uuid and r.action=',a));
 n:=private.prune_online_game_receipts_v1(interval '7 days',5000);
 if n<>1 or not exists(select 1 from public.server_action_receipts where account_id=a and idempotency_key='protected') then raise exception 'protected source lost';end if;
 if (select pending from private.chronicle_online_reconciliation_health_v1())<>1 or (select missing_source from private.chronicle_online_reconciliation_health_v1())<>0 then raise exception 'health mismatch';end if;
 update private.chronicle_online_pending_v1 set resolved_at=clock_timestamp(),resolution='fixture resolved' where account_id=a;
 n:=private.prune_online_game_receipts_v1(interval '7 days',5000);
 if n<>1 or exists(select 1 from public.server_action_receipts where account_id=a) then raise exception 'resolved receipt not prunable';end if;
 if has_function_privilege('authenticated','private.chronicle_online_reconciliation_health_v1()','EXECUTE') then raise exception 'permission leak';end if;
end$$;
rollback;