-- Outer rollback transaction; install reviewed gameplay fence SQL first.
-- Managed rollback-only; no actual player state writes.
insert into auth.users(id,is_anonymous) values('d38e0000-1212-4c33-9abc-000000000191',false);
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values('d38e0000-1212-4c33-9abc-000000000191',true);
set local role service_role;
do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000191'; absent uuid:='d38e0000-1212-4c33-9abc-000000000192'; denied boolean; 
begin
 denied:=false;begin perform public.load_online_game_server_v1(a);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_load_online_game_server_v1';end if;
 denied:=false;begin perform public.load_online_game_server_v1(absent);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_load_online_game_server_v1';end if;
 denied:=false;begin perform public.commit_online_game_server_v1(a,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_commit_online_game_server_v1';end if;
 denied:=false;begin perform public.commit_online_game_server_v1(absent,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_commit_online_game_server_v1';end if;
 denied:=false;begin perform public.commit_online_game_server_v2(a,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb,null::uuid);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_commit_online_game_server_v2';end if;
 denied:=false;begin perform public.commit_online_game_server_v2(absent,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb,null::uuid);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_commit_online_game_server_v2';end if;
 denied:=false;begin perform public.commit_online_game_guild_pve_v1(a,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb,null::uuid);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_commit_online_game_guild_pve_v1';end if;
 denied:=false;begin perform public.commit_online_game_guild_pve_v1(absent,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb,null::uuid);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_commit_online_game_guild_pve_v1';end if;
 denied:=false;begin perform public.commit_online_game_ultra_luxe_v1(a,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb,null::jsonb,null::uuid);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_commit_online_game_ultra_luxe_v1';end if;
 denied:=false;begin perform public.commit_online_game_ultra_luxe_v1(absent,null::bigint,null::bigint,null::text,null::text,null::jsonb,null::jsonb,null::jsonb,null::uuid);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_commit_online_game_ultra_luxe_v1';end if;
 denied:=false;begin perform public.commit_ultra_luxe_full_set_base_v1(a,null::uuid,null::text,null::bigint,null::bigint,null::jsonb,null::text,null::text,null::text,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_commit_ultra_luxe_full_set_base_v1';end if;
 denied:=false;begin perform public.commit_ultra_luxe_full_set_base_v1(absent,null::uuid,null::text,null::bigint,null::bigint,null::jsonb,null::text,null::text,null::text,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_commit_ultra_luxe_full_set_base_v1';end if;
 denied:=false;begin perform public.commit_ultra_luxe_full_set_server_v1(a,null::uuid,null::text,null::bigint,null::bigint,null::jsonb,null::text,null::text,null::text,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_commit_ultra_luxe_full_set_server_v1';end if;
 denied:=false;begin perform public.commit_ultra_luxe_full_set_server_v1(absent,null::uuid,null::text,null::bigint,null::bigint,null::jsonb,null::text,null::text,null::text,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_commit_ultra_luxe_full_set_server_v1';end if;
 denied:=false;begin perform public.reserve_regional_combat_server_v1(a,null::uuid,null::text,null::text,null::uuid,null::text,null::text,null::text,null::text,null::text,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_reserve_regional_combat_server_v1';end if;
 denied:=false;begin perform public.reserve_regional_combat_server_v1(absent,null::uuid,null::text,null::text,null::uuid,null::text,null::text,null::text,null::text,null::text,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_reserve_regional_combat_server_v1';end if;
 denied:=false;begin perform public.commit_regional_combat_result_server_v1(a,null::uuid,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_commit_regional_combat_result_server_v1';end if;
 denied:=false;begin perform public.commit_regional_combat_result_server_v1(absent,null::uuid,null::jsonb);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_commit_regional_combat_result_server_v1';end if;
 denied:=false;begin perform public.record_player_activity_server_v1(a,null::text);exception when raise_exception then denied:=sqlerrm='ACCOUNT_WRITE_FENCED';end;
 if not denied then raise exception 'FENCE_BYPASS_record_player_activity_server_v1';end if;
 denied:=false;begin perform public.record_player_activity_server_v1(absent,null::text);exception when raise_exception then denied:=sqlerrm='ACCOUNT_REQUIRED';end;
 if not denied then raise exception 'ABSENT_BYPASS_record_player_activity_server_v1';end if;
end $test$;
reset role;
do $test$
begin
 if exists(select 1 from public.online_game_states where account_id in ('d38e0000-1212-4c33-9abc-000000000191','d38e0000-1212-4c33-9abc-000000000192')) then raise exception 'STATE_RECREATED';end if;
 if has_function_privilege('authenticated','public.load_online_game_server_v1(uuid)','execute') or has_function_privilege('anon','public.load_online_game_server_v1(uuid)','execute') or not has_function_privilege('service_role','public.load_online_game_server_v1(uuid)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.commit_online_game_server_v1(uuid,bigint,bigint,text,text,jsonb,jsonb)','execute') or has_function_privilege('anon','public.commit_online_game_server_v1(uuid,bigint,bigint,text,text,jsonb,jsonb)','execute') or not has_function_privilege('service_role','public.commit_online_game_server_v1(uuid,bigint,bigint,text,text,jsonb,jsonb)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.commit_online_game_server_v2(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','execute') or has_function_privilege('anon','public.commit_online_game_server_v2(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','execute') or not has_function_privilege('service_role','public.commit_online_game_server_v2(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','execute') or has_function_privilege('anon','public.commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','execute') or not has_function_privilege('service_role','public.commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid)','execute') or has_function_privilege('anon','public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid)','execute') or not has_function_privilege('service_role','public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','execute') or has_function_privilege('anon','public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','execute') or not has_function_privilege('service_role','public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','execute') or has_function_privilege('anon','public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','execute') or not has_function_privilege('service_role','public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.reserve_regional_combat_server_v1(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb)','execute') or has_function_privilege('anon','public.reserve_regional_combat_server_v1(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb)','execute') or not has_function_privilege('service_role','public.reserve_regional_combat_server_v1(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.commit_regional_combat_result_server_v1(uuid,uuid,jsonb)','execute') or has_function_privilege('anon','public.commit_regional_combat_result_server_v1(uuid,uuid,jsonb)','execute') or not has_function_privilege('service_role','public.commit_regional_combat_result_server_v1(uuid,uuid,jsonb)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
 if has_function_privilege('authenticated','public.record_player_activity_server_v1(uuid,text)','execute') or has_function_privilege('anon','public.record_player_activity_server_v1(uuid,text)','execute') or not has_function_privilege('service_role','public.record_player_activity_server_v1(uuid,text)','execute') then raise exception 'RPC_ACL_DRIFT';end if;
end $test$;
select true as assertions_passed,10 as fenced_rpcs,20 as rejected_calls;
