-- Rollback-only staging fixture.
do $$declare a uuid:='00000000-0000-4000-8000-000000025591'; t timestamptz:=clock_timestamp(); payload jsonb; d text;begin
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,t,'{}');
 insert into public.online_game_states(account_id,state,revision) values(a,'{}',8);
 payload:=jsonb_build_object('result',jsonb_build_object('version',8,'activity',jsonb_build_object('kind','mining','lastClaimAtMs',floor(extract(epoch from t-interval '60 seconds')*1000)::bigint),'reward',jsonb_build_object('elapsedSeconds',60,'items',jsonb_build_array(jsonb_build_object('itemId','COPPER_ORE','quantity',2)))));
 if private.chronicle_online_metrics_v1(payload,t) is distinct from '{"oreMined":2,"durationMs.mining":60000}'::jsonb then raise exception 'extractor mismatch';end if;
 d:=pg_get_functiondef('private.chronicle_online_capture_v1()'::regprocedure);
 execute replace(d,'2027-01-01 00:00+00','2026-01-01 00:00+00');
 execute 'create trigger chronicle_online_capture_v1 after insert on public.server_action_receipts for each row when(new.action=''online_game_v1'') execute function private.chronicle_online_capture_v1()';
 insert into public.server_action_receipts(account_id,action,idempotency_key,response,created_at) values(a,'online_game_v1','rollup-fixture-1',payload,t);
 if (select count(*) from private.chronicle_stats_raw_v1 where account_id=a)<>1 then raise exception 'capture missing';end if;
 insert into public.server_action_receipts(account_id,action,idempotency_key,response,created_at) values(a,'online_game_v1','rollup-fixture-replay',payload,t);
 if (select count(*) from private.chronicle_stats_raw_v1 where account_id=a)<>1 then raise exception 'replay counted';end if;
 if not exists(select 1 from private.chronicle_online_capture_errors_v1 where reason='revision_replay_or_reset') then raise exception 'replay not diagnosed';end if;
end$$;
rollback;