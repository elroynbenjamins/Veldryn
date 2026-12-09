-- Staging rollback only; install candidate in same transaction first.
do $test$
declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); st jsonb; 
begin
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'Custody QA','BASTION',10,100);
 st:=jsonb_build_object('character',jsonb_build_object('id',c,'gold',100),'account',jsonb_build_object('unlockedCombatCompanionIds',jsonb_build_array('UNIT_001','UNIT_002')));
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,st,0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 insert into public.scouting_assignments_v1(account_id,assignment_id,request_id,character_id,kind,mission_id,companion_ids,started_at,ends_at,status,policy_version) values(a,'custody_qa_001','custody_qa_001',c,'camp','MISSION_SCOUT_2H',array['UNIT_001'],now()-interval '2 hours',now()-interval '1 minute','completed','full-scouting-transaction-review-v1');
 -- Hidden flag leaves normal saves alone.
 update public.online_game_states set state=st where account_id=a;
 update public.scouting_runtime_config_v1 set released=true where singleton;
 set local role service_role;
 begin update public.online_game_states set state=jsonb_set(st,'{character,equippedCombatCompanionId}','"UNIT_001"') where account_id=a;raise exception 'equip allowed';exception when raise_exception then if sqlerrm<>'SCOUTING_COMPANION_RESERVED' then raise;end if;end;
 begin update public.online_game_states set state=jsonb_set(st,'{account,unlockedCombatCompanionIds}','["UNIT_002"]') where account_id=a;raise exception 'ownership removal allowed';exception when raise_exception then if sqlerrm<>'SCOUTING_COMPANION_OWNERSHIP_RESERVED' then raise;end if;end;
 begin update public.online_game_states set state=st-'character' where account_id=a;raise exception 'character removal allowed';exception when raise_exception then if sqlerrm<>'SCOUTING_CHARACTER_RESERVED' then raise;end if;end;
 begin update public.online_game_states set state=jsonb_set(st,'{account,companionAssignments}','[{"status":"active","companionIds":["UNIT_001"]}]') where account_id=a;raise exception 'legacy overlap allowed';exception when raise_exception then if sqlerrm<>'SCOUTING_COMPANION_RESERVED' then raise;end if;end;
 update public.online_game_states set state=jsonb_set(st,'{character,equippedCombatCompanionId}','"UNIT_002"') where account_id=a;
 update public.scouting_assignments_v1 set status='claimed',claimed_at=now() where account_id=a;
 update public.online_game_states set state=jsonb_set(st,'{character,equippedCombatCompanionId}','"UNIT_001"') where account_id=a;
 reset role;
 if has_function_privilege('authenticated','private.scouting_reserved_ids_v1(uuid)','EXECUTE') or has_function_privilege('anon','private.scouting_reserved_ids_v1(uuid)','EXECUTE') then raise exception 'reservation exposure';end if;
end $test$;
