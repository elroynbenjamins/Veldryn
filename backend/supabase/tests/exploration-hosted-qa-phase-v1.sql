-- Staging rollback only, scope must be empty and global flags closed.
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); st jsonb; other_st jsonb; active jsonb;
begin
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now()),(b,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'Scope Phase QA','BASTION',10,100),(d,b,'Other Phase QA','BASTION',10,100);
 st:=jsonb_build_object('character',jsonb_build_object('id',c,'gold',100),'account',jsonb_build_object('unlockedCombatCompanionIds',jsonb_build_array('UNIT_001')));
 other_st:=jsonb_set(st,'{character,id}',to_jsonb(d));
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,st,0),(b,d,other_st,0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 insert into private.scouting_hosted_qa_scope_v1(account_id,phase) values(a,'drain');
 set local role service_role;
 if public.scouting_cutover_phase_server_v1(a)<>'drain' or public.scouting_cutover_phase_server_v1(b)<>'legacy' then raise exception 'phase isolation';end if;
 active:='{"kind":"exploration","targetId":"SCOUT_GREENFIELDS","startedAtMs":10}';
 begin update public.online_game_states set state=jsonb_set(st,'{activity}',active) where account_id=a;raise exception 'QA fresh dispatch allowed';exception when raise_exception then if sqlerrm<>'LEGACY_EXPLORATION_DISPATCH_CLOSED' then raise;end if;end;
 update public.online_game_states set state=jsonb_set(other_st,'{activity}',active) where account_id=b;
 reset role;
 update private.scouting_hosted_qa_scope_v1 set phase='scouting' where singleton;
 insert into public.scouting_assignments_v1(account_id,assignment_id,request_id,character_id,kind,mission_id,companion_ids,started_at,ends_at,status,policy_version) values(a,'phase_qa_001','phase_qa_001',c,'camp','MISSION_SCOUT_2H',array['UNIT_001'],now()-interval '2 hours',now()-interval '1 minute','active','full-scouting-transaction-review-v1');
 set local role service_role;
 begin update public.online_game_states set state=jsonb_set(st,'{character,equippedCombatCompanionId}','"UNIT_001"') where account_id=a;raise exception 'QA reserved companion equip allowed';exception when raise_exception then if sqlerrm<>'SCOUTING_COMPANION_RESERVED' then raise;end if;end;
 update public.online_game_states set state=jsonb_set(other_st,'{character,equippedCombatCompanionId}','"UNIT_001"') where account_id=b;
 update public.scouting_assignments_v1 set status='claimed',claimed_at=now() where account_id=a;
 update public.online_game_states set state=jsonb_set(st,'{character,equippedCombatCompanionId}','"UNIT_001"') where account_id=a;
 reset role;
 if (select released from public.scouting_runtime_config_v1 where singleton) or (select phase from private.scouting_hosted_cutover_v1 where singleton)<>'legacy' then raise exception 'global change';end if;
 if has_function_privilege('authenticated','public.scouting_cutover_phase_server_v1(uuid)','EXECUTE') or has_function_privilege('anon','public.scouting_cutover_phase_server_v1(uuid)','EXECUTE') then raise exception 'client exposure';end if;
end $test$;
