-- Staging/test only. Synthetic records are rolled back, including account gate.
do $test$
declare actor uuid; q uuid:=gen_random_uuid(); e uuid:=gen_random_uuid();
 v_due timestamptz; v_count integer; cue_summary jsonb;
 q_state jsonb; q_pending jsonb; q_projection jsonb; q_reply jsonb;
 req text:='test-solo-'||gen_random_uuid();
begin
 select id into actor from auth.users order by created_at limit 1;
 if actor is null then raise exception 'regression_no_staging_user'; end if;
 begin
  delete from private.solo_dungeon_progression_gate_v1 where account_id=actor;
  -- 2.0.4 removed the between-room pause entirely; the helper must report no
  -- wait for a missing replay and for a full-length one alike.
  if private.solo_dungeon_minimum_pause_ms_v1('{}')<>0 then
   raise exception 'missing_replay_pause_not_zero';
  end if;
  select jsonb_build_object('kind','combat','replayCues',jsonb_agg('{}'::jsonb))
   into cue_summary from generate_series(1,70);
  if private.solo_dungeon_minimum_pause_ms_v1(cue_summary)<>0 then
   raise exception 'full_replay_pause_not_zero';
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
  if v_due is null then raise exception 'gate_row_missing'; end if;
  if v_due>clock_timestamp() then raise exception 'settled_combat_still_blocks_next_room'; end if;
  -- Enforcement itself is unchanged and must stay covered, so set a deadline
  -- explicitly, exactly as an operator restoring pacing would.
  update private.solo_dungeon_progression_gate_v1 set next_choice_at=clock_timestamp()+interval '30 seconds' where account_id=actor;
  -- Exercise the real versioned choose RPC, not only the trigger. Its
  -- snapshot and outbox writes precede job insertion and must roll back.
  q_state:=jsonb_build_object('seed','test','run',jsonb_build_object('phase','awaiting_choice',
   'currentNodeId','d1-c0','persistentState','{"visitedNodeIds":["d1-c0"]}'::jsonb));
  q_pending:=q_state||jsonb_build_object('pending',jsonb_build_object('run',
   jsonb_build_object('currentNodeId','d2-c0'),'resolvesAtMs',extract(epoch from clock_timestamp())*1000+1000));
  q_projection:='{"stateVersion":3,"phase":"resolving_node"}';
  insert into public.coop_run_access_memberships(run_id,account_id,membership_kind)
   values(q,actor,'controller');
  insert into public.coop_run_private_state(run_id,state_json) values(q,q_state);
  insert into public.coop_run_client_snapshots(run_id,state_version,event_cursor,projection_json)
   values(q,2,2,'{"stateVersion":2,"phase":"awaiting_choice"}');
  begin
   perform public.queue_online_qmode_node_server_v1(actor,q,2,req,repeat('a',64),q_pending,q_projection);
   raise exception 'premature_qmode_rpc_accepted';
  exception when raise_exception then
   if sqlerrm<>'node_resolving' then raise; end if;
  end;
  if (select state_version from public.expedition_runs where id=q)<>2
   or (select state_json from public.coop_run_private_state where run_id=q) is distinct from q_state
   or (select state_version from public.coop_run_client_snapshots where run_id=q)<>2
   or exists(select 1 from public.coop_outbox where run_id=q)
   or exists(select 1 from public.coop_idempotency_receipts where caller_account_id=actor and request_id=req)
   or exists(select 1 from public.coop_reward_entitlements where run_id=q)
  then raise exception 'premature_rpc_side_effect'; end if;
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
  q_pending:=jsonb_set(q_pending,'{pending,resolvesAtMs}',to_jsonb(extract(epoch from clock_timestamp())*1000+1000));
  q_reply:=public.queue_online_qmode_node_server_v1(actor,q,2,req,repeat('a',64),q_pending,q_projection);
  if q_reply is distinct from q_projection then raise exception 'accepted_rpc_projection_mismatch'; end if;
  -- The exact old request is a replay even when the account is now gated.
  update private.solo_dungeon_progression_gate_v1 set next_choice_at=clock_timestamp()+interval '30 seconds' where account_id=actor;
  q_reply:=public.queue_online_qmode_node_server_v1(actor,q,2,req,repeat('a',64),q_pending,q_projection);
  if q_reply is distinct from q_projection
   or (select state_version from public.expedition_runs where id=q)<>3
   or (select count(*) from public.coop_idempotency_receipts where caller_account_id=actor and request_id=req)<>1
   or (select count(*) from public.coop_outbox where run_id=q)<>1
   or (select count(*) from public.coop_due_jobs where resource_id=q::text)<>2
  then raise exception 'idempotent_replay_mutated_rows'; end if;
  raise exception 'solo_gate_test_rollback';
 exception when others then
  if sqlerrm<>'solo_gate_test_rollback' then raise; end if;
 end;
end $test$;
