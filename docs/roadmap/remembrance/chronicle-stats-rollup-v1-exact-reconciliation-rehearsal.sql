do $$declare a uuid:='00000000-0000-4000-8000-000000025641'; t timestamptz:=clock_timestamp();m jsonb:='{"monstersDefeated":7}';begin
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,t,'{}');
 perform private.chronicle_stats_accept_v1(a,'online_game_v1','same',t,m);
 insert into private.chronicle_online_pending_v1(account_id,receipt_id,settled_at,revision,metrics,reason) values(a,'same',t,1,m,'revision_replay_or_reset'),(a,'different',t,1,m,'revision_replay_or_reset');
 if not private.chronicle_resolve_exact_duplicate_v1(a,'same',t) then raise exception 'exact duplicate not resolved';end if;
 if private.chronicle_resolve_exact_duplicate_v1(a,'same',t) then raise exception 'resolved twice';end if;
 if private.chronicle_resolve_exact_duplicate_v1(a,'different',t) then raise exception 'ambiguous revision dismissed';end if;
 if (select count(*) from private.chronicle_stats_raw_v1 where account_id=a)<>1 then raise exception 'duplicate resolution altered totals';end if;
 begin
  perform private.chronicle_online_compact_checked_v1();
  raise exception 'unsafe compaction';
 exception when raise_exception then if sqlerrm<>'chronicle_reconciliation_required' then raise;end if;end;
 if has_function_privilege('authenticated','private.chronicle_resolve_exact_duplicate_v1(uuid,text,timestamp with time zone)','EXECUTE') then raise exception 'permission leak';end if;
end$$;
rollback;