do $$declare a uuid:='00000000-0000-4000-8000-000000025621'; b uuid:='00000000-0000-4000-8000-000000025622'; r uuid:='00000000-0000-4000-8000-000000025623'; t timestamptz:=clock_timestamp();n bigint;begin
 perform private.backfill_remembrance_dungeon_2026();
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,t,'{}'),(b,t,'{}');
 insert into public.expedition_runs(id,expedition_id,tier,content_version,seed_hash,status,phase,created_by,controller_account_id,coop_mode,created_at,completed_at)
 values(r,'EXP_001',1,'chronicle-test','fixture','completed','completed',a,a,'qmode',t-interval '2 minutes',t);
 insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage,period_date_key,period_week_key,reward_json)
 values(r,a,'participant','final',t::date,date_trunc('week',t)::date,'{}'),(r,b,'echo_assistance','final',t::date,date_trunc('week',t)::date,'{}');
 insert into public.coop_run_private_state(run_id,state_json) values(r,'{"run":{"phase":"completed","lastResolution":{"nodeId":"boss"}}}');
 insert into public.coop_node_results(run_id,node_id,fencing_generation,success,start_state_hash,result_json,end_state_json,committed_at)
 values(r,'boss',1,true,'fixture','{"kind":"combat","reason":"victory"}','{}',t);
 set constraints all immediate;
 if (select count(*) from private.remembrance_2026_dungeon_runs where run_id=r)<>1 or not exists(select 1 from private.remembrance_2026_dungeon_runs where run_id=r and account_id=a) then raise exception 'completed capture missing or echo counted';end if;
 if private.backfill_remembrance_dungeon_2026()<>0 then raise exception 'duplicate capture';end if;
 update public.expedition_runs set status='failed',phase='failed' where id=r;
 if exists(select 1 from private.remembrance_dungeon_candidates_2026(r)) then raise exception 'failure included';end if;
 if exists(select 1 from private.remembrance_2026_dungeon_errors) then raise exception 'dungeon diagnostics';end if;
 if has_table_privilege('authenticated','private.remembrance_2026_dungeon_runs','SELECT') then raise exception 'ACL leak';end if;
end$$;
rollback;