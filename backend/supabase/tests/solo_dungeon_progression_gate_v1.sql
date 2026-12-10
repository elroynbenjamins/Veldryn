-- Staging/test only. Synthetic records are rolled back, including account gate.
do $test$
declare actor uuid; q uuid:=gen_random_uuid(); e uuid:=gen_random_uuid();
 v_due timestamptz; v_count integer; cue_summary jsonb;
begin
 select id into actor from auth.users order by created_at limit 1;
 if actor is null then raise exception 'regression_no_staging_user'; end if;
 begin
  delete from private.solo_dungeon_progression_gate_v1 where account_id=actor;
  if private.solo_dungeon_minimum_pause_ms_v1('{}')<>3000 then
   raise exception 'minimum_missing_replay_failed';
  end if;
  select jsonb_build_object('kind','combat','replayCues',jsonb_agg('{}'::jsonb))
   into cue_summary from generate_series(1,70);
  if private.solo_dungeon_minimum_pause_ms_v1(cue_summary)<>6610 then
   raise exception 'maximum_replay_bound_failed';
  end if;
  insert into public.expedition_runs
   (id,expedition_id,tier,content_version,seed_hash,created_by,coop_mode,
    controller_account_id,route_graph_json,phase,current_node_id,cleared_pre_boss_count,state_version)
  values
   (q,'EXP_001',1,'test','test-seed',actor,'qmode',actor,'{"preBossNodeCount":42}'::jsonb,'awaiting_choice','d1-c0',1,2),
   (e,'EVENT_FROSTFALL_AURORA_HOLLOW',1,'test','test-seed',actor,'event',actor,'{"preBossNodeCount":42}'::jsonb,'awaiting_choice','d1-c0',1,2);
  -- First node has no cooldown. Settling the combat creates a durable deadline.
  insert into public.coop_due_jobs(semantic_key,job_kind,resource_id,due_at,payload)
   values('test-solo:'||q||':first','qmode_node',q::text,clock_timestamp(),'{}');
  insert into public.coop_node_results(run_id,node_id,fencing_generation,success,start_state_hash,result_json,end_state_json,event_cursor_from,event_cursor_to)
   values(q,'d1-c0',2,true,'test',cue_summary,'{}',2,3);
  select next_choice_at into v_due from private.solo_dungeon_progression_gate_v1 where account_id=actor;
  if v_due<=clock_timestamp() then raise exception 'deadline_missing'; end if;
  -- Each repeated request must fail before inserting any next job.
  for i in 1..20 loop
   begin
    insert into public.coop_due_jobs(semantic_key,job_kind,resource_id,due_at,payload)
     values('test-solo:'||q||':next:'||i,'qmode_node',q::text,clock_timestamp(),'{}');
    raise exception 'premature_qmode_queue_accepted';
   exception when raise_exception then
    if sqlerrm<>'node_resolving' then raise; end if;
   end;
  end loop;
  -- Switching to an event run cannot bypass an outstanding account deadline.
  begin
   insert into public.coop_node_results(run_id,node_id,fencing_generation,success,start_state_hash,result_json,end_state_json,event_cursor_from,event_cursor_to)
    values(e,'d1-c0',2,true,'test','{"kind":"combat"}','{}',2,3);
   raise exception 'premature_event_node_accepted';
  exception when raise_exception then
   if sqlerrm<>'node_resolving' then raise; end if;
  end;
  select count(*) into v_count from public.coop_due_jobs where resource_id=q::text;
  if v_count<>1 or exists(select 1 from public.coop_node_results where run_id=e) then
   raise exception 'rejected_progression_mutated_rows';
  end if;
  -- Advance the test clock explicitly, never sleep or weaken production rules.
  update private.solo_dungeon_progression_gate_v1 set next_choice_at=clock_timestamp()-interval '1 second' where account_id=actor;
  insert into public.coop_node_results(run_id,node_id,fencing_generation,success,start_state_hash,result_json,end_state_json,event_cursor_from,event_cursor_to)
   values(e,'d1-c0',2,true,'test','{"kind":"combat"}','{}',2,3);
  if not exists(select 1 from private.solo_dungeon_progression_gate_v1 where account_id=actor and next_choice_at>clock_timestamp()) then
   raise exception 'event_deadline_missing';
  end if;
  update private.solo_dungeon_progression_gate_v1 set next_choice_at=clock_timestamp()-interval '1 second' where account_id=actor;
  insert into public.coop_due_jobs(semantic_key,job_kind,resource_id,due_at,payload)
   values('test-solo:'||q||':allowed','qmode_node',q::text,clock_timestamp(),'{}');
  raise exception 'solo_gate_test_rollback';
 exception when others then
  if sqlerrm<>'solo_gate_test_rollback' then raise; end if;
 end;
end $test$;
