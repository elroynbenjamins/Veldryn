do $test$
declare r record; target regprocedure;
begin
 for r in select * from (values ('public.load_online_game_server_v1(uuid)','ab836cb9808b9dba8fbc5cbc4ff38c05'),
('public.commit_online_game_server_v1(uuid,bigint,bigint,text,text,jsonb,jsonb)','4929398c1139e391d0b0005fb7208e74'),
('public.commit_online_game_server_v2(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','bfb68e243e6bee231f9e56e5b1878c7f'),
('public.commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)','d477b90e0d033079e126a16e651ef8a6'),
('public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid)','adfedc4fcb5b2595720f559d23c24783'),
('public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','879c30050f367deec17955fdfdbc93bf'),
('public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)','02e822ce53a27feb31ecbcfb92798df9'),
('public.reserve_regional_combat_server_v1(uuid,uuid,text,text,uuid,text,text,text,text,text,jsonb)','b564d8bcd1c0f8f320069a2c6aee1ab8'),
('public.commit_regional_combat_result_server_v1(uuid,uuid,jsonb)','63b9dca961653207f6d27b8c568428f6'),
('public.record_player_activity_server_v1(uuid,text)','2633e73affbf97d0186be10d01bef1da')) as reviewed(signature,definition_md5) loop
  target:=to_regprocedure(r.signature);
  if position('perform private.assert_account_write_open_candidate(p_account_id);' in pg_get_functiondef(target))=0 or has_function_privilege('authenticated',target,'execute') or has_function_privilege('anon',target,'execute') or not has_function_privilege('service_role',target,'execute') then raise exception 'PATCH_OR_GRANT_FAILED %',r.signature;end if;
 end loop;
 if has_table_privilege('authenticated','private.account_erasure_write_fence_candidate','INSERT') or has_table_privilege('service_role','private.account_erasure_write_fence_candidate','UPDATE') or has_function_privilege('authenticated','private.assert_account_write_open_candidate(uuid)','EXECUTE') or not (select relrowsecurity from pg_class where oid='private.account_erasure_write_fence_candidate'::regclass) then raise exception 'UNSAFE_FENCE_GRANTS';end if;
end $test$;
set local role service_role;
do $test$
begin
 begin
 perform public.load_online_game_server_v1('00000000-0000-4000-8000-000000000001');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_REQUIRED' then raise;end if;end;
 begin
 perform public.commit_online_game_server_v1('00000000-0000-4000-8000-000000000001',0,0,'invalid','invalid','{}','[]');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_REQUIRED' then raise;end if;end;
 begin
 perform public.record_player_activity_server_v1('00000000-0000-4000-8000-000000000001','heartbeat');
 raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'ACCOUNT_REQUIRED' then raise;end if;end;
end $test$;
reset role;