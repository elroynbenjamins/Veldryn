-- Staging rollback only; install cutover and legacy fence candidates first.
do $test$
declare a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); st jsonb; dup jsonb; active jsonb; claimed jsonb; persisted jsonb;
begin
 st:=jsonb_build_object('character',jsonb_build_object('id',c,'gold',100,'activityQueue',jsonb_build_array(jsonb_build_object('kind','exploration','targetId','SCOUT_GREENFIELDS'))),'account',jsonb_build_object('companionAssignments',jsonb_build_array(jsonb_build_object('assignmentId','legacy_001','missionId','MISSION_SCOUT_2H','companionIds',jsonb_build_array('UNIT_001'),'status','completed','startedAt','2026-12-09T01:00:00Z','endsAt','2026-12-09T03:00:00Z','seed','qa-frozen','missionVersion',1))));
 dup:=jsonb_set(st,'{character,activityQueue}',(st#>'{character,activityQueue}')||(st#>'{character,activityQueue}'));
 begin perform private.scouting_assert_legacy_drain_v1(st,dup,'drain');raise exception 'pure queue duplicate allowed';exception when raise_exception then if sqlerrm<>'LEGACY_EXPLORATION_QUEUE_CLOSED' then raise;end if;end;
 active:=jsonb_set(jsonb_set(st,'{character,activityQueue}','[]'),'{activity}','{"kind":"exploration","targetId":"SCOUT_GREENFIELDS","startedAtMs":10,"queueManaged":true}');
 claimed:=jsonb_set(jsonb_set(active,'{activity}','null'),'{account,companionAssignments,0,status}','"claimed"');
 begin perform private.scouting_assert_legacy_drain_v1(st,jsonb_set(st,'{account,companionAssignments,0,endsAt}','"2026-12-09T01:01:00Z"'),'drain');raise exception 'changed end allowed';exception when raise_exception then if sqlerrm<>'LEGACY_COMPANION_DISPATCH_CLOSED' then raise;end if;end;
 perform private.scouting_assert_legacy_drain_v1(st,active,'drain');
 perform private.scouting_assert_legacy_drain_v1(active,claimed,'drain');
 begin perform private.scouting_assert_legacy_drain_v1(st,jsonb_set(st,'{activity}','{"kind":"exploration","targetId":"SCOUT_GREENFIELDS","startedAtMs":10}'),'drain');raise exception 'fresh activity allowed';exception when raise_exception then if sqlerrm<>'LEGACY_EXPLORATION_DISPATCH_CLOSED' then raise;end if;end;
 begin perform private.scouting_assert_legacy_drain_v1(st,jsonb_set(st,'{account,companionAssignments,0,assignmentId}','"legacy_002"'),'drain');raise exception 'fresh mission allowed';exception when raise_exception then if sqlerrm<>'LEGACY_COMPANION_DISPATCH_CLOSED' then raise;end if;end;
 insert into auth.users(id,aud,role,created_at,updated_at) values(a,'authenticated','authenticated',now(),now());
 insert into public.characters(id,account_id,name,class_id,level,gold) values(c,a,'Drain QA','BASTION',10,100);
 insert into public.online_game_states(account_id,character_id,state,revision) values(a,c,st,0) on conflict(account_id) do update set character_id=excluded.character_id,state=excluded.state,revision=0;
 select state into strict persisted from public.online_game_states where account_id=a;
 if persisted#>'{character,activityQueue}' is distinct from st#>'{character,activityQueue}' then raise exception 'fixture queue projection changed';end if;
 update private.scouting_hosted_cutover_v1 set phase='drain' where singleton;
 set local role service_role;
 if public.scouting_cutover_phase_server_v1()<>'drain' then raise exception 'phase mismatch';end if;
 begin update public.online_game_states set state=dup where account_id=a; if not found then raise exception 'fixture invisible';end if;raise exception 'trigger queue duplicate allowed';exception when raise_exception then if sqlerrm<>'LEGACY_EXPLORATION_QUEUE_CLOSED' then raise;end if;end;
 update public.online_game_states set state=active where account_id=a;
 update public.online_game_states set state=jsonb_set(active,'{activity,lastClaimAtMs}','20') where account_id=a;
 update public.online_game_states set state=claimed where account_id=a;
 reset role;
 update private.scouting_hosted_cutover_v1 set phase='scouting',gates_passed=true where singleton;
 set local role service_role;
 update public.online_game_states set state=claimed where account_id=a;
 begin update public.online_game_states set state=active where account_id=a;raise exception 'legacy revived';exception when raise_exception then if sqlerrm<>'LEGACY_EXPLORATION_DISPATCH_CLOSED' then raise;end if;end;
 reset role;
 if has_function_privilege('authenticated','public.scouting_cutover_phase_server_v1()','EXECUTE') or has_function_privilege('anon','public.scouting_cutover_phase_server_v1()','EXECUTE') then raise exception 'phase exposed';end if;
end $test$;
