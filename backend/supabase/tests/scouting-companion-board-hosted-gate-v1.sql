-- Run after installing the candidate in a disposable transaction.
do $test$
declare p jsonb:='{"character":{"id":"fixture","activityQueue":[]},"account":{"unlockedCombatCompanionIds":["UNIT_001","UNIT_002"],"companionAssignments":[]}}';
 n jsonb; a jsonb; b jsonb; t timestamptz:='2026-12-17T00:00:00Z';
begin
 a:='{"assignmentId":"CA_test","missionId":"MISSION_SCOUT_2H","companionIds":["UNIT_001"],"status":"active","startedAt":"2026-12-17T00:00:00Z","endsAt":"2026-12-17T02:00:00Z","seed":"frozen","missionVersion":1}';
 n:=jsonb_set(p,'{account,companionAssignments}',jsonb_build_array(a));
 if private.scouting_assert_companion_board_v1(p,n,true,t)<>1 then raise exception 'start not accepted';end if;
 if private.scouting_assert_companion_board_v1(n,n,false,t)<>0 then raise exception 'preserve not accepted';end if;
 begin perform private.scouting_assert_companion_board_v1(p,n,false,t);raise exception 'untrusted accepted';exception when raise_exception then if sqlerrm<>'SCOUTING_BOARD_UNTRUSTED_START' then raise;end if;end;
 begin perform private.scouting_assert_companion_board_v1(n,p,true,t);raise exception 'deletion accepted';exception when raise_exception then if sqlerrm<>'SCOUTING_BOARD_ASSIGNMENT_REMOVED' then raise;end if;end;
 b:=jsonb_set(n,'{account,companionAssignments,0,endsAt}','"2026-12-17T01:00:00Z"');
 begin perform private.scouting_assert_companion_board_v1(n,b,true,t);raise exception 'changed deadline accepted';exception when raise_exception then if sqlerrm<>'SCOUTING_BOARD_ASSIGNMENT_MUTATED' then raise;end if;end;
 b:=jsonb_set(n,'{account,companionAssignments,0,status}','"claimed"');
 begin perform private.scouting_assert_companion_board_v1(n,b,true,t);raise exception 'early claim accepted';exception when raise_exception then if sqlerrm<>'SCOUTING_BOARD_ASSIGNMENT_MUTATED' then raise;end if;end;
 if private.scouting_assert_companion_board_v1(n,b,true,t+interval '2 hours')<>0 then raise exception 'claim not accepted';end if;
 b:=jsonb_set(p,'{character,equippedCombatCompanionId}','"UNIT_001"');
 begin perform private.scouting_assert_companion_board_v1(b,n,true,t);raise exception 'busy companion accepted';exception when raise_exception then if sqlerrm<>'SCOUTING_BOARD_COMPANION_BUSY' then raise;end if;end;
 b:=jsonb_set(n,'{activity}','{"kind":"exploration","targetId":"SCOUT_GREENFIELDS"}');
 begin perform private.scouting_assert_companion_board_v1(p,b,true,t);raise exception 'foreground accepted';exception when raise_exception then if sqlerrm<>'LEGACY_EXPLORATION_DISPATCH_CLOSED' then raise;end if;end;
 b:=jsonb_set(n,'{character,activityQueue}','[{"kind":"exploration","targetId":"SCOUT_GREENFIELDS"}]');
 begin perform private.scouting_assert_companion_board_v1(p,b,true,t);raise exception 'queue accepted';exception when raise_exception then if sqlerrm<>'LEGACY_EXPLORATION_QUEUE_CLOSED' then raise;end if;end;
end $test$;
