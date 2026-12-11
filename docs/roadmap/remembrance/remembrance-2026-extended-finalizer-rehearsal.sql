-- Staging only; run inside the uncommitted candidate transaction.
do $$declare a uuid:='00000000-0000-4000-8000-000000025581'; t timestamptz:='2026-12-10 10:00+00'; m jsonb; frozen jsonb; d text;begin
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,t,'{}');
 insert into private.remembrance_2026_receipt_totals values(a,'online_game_v1','test',t,11,7,0,0,0);
 insert into private.remembrance_2026_food_receipts values(a,'online_game_v1','test',t,3);
 insert into private.remembrance_2026_extended_receipts values(a,'test',t,'{"combat":90000,"mining":60000}',4);
 insert into private.remembrance_2026_extended_progress values(a,1,t,'{"charactersOwned":2,"highestCombatLevel":42,"petsOwned":0}');
 insert into private.remembrance_2026_skill_observations values(a,1,t,'{"highestSkillLevel":55,"totalSkillLevels":650}');
 insert into private.remembrance_2026_scouting_claims values(a,'test-route','route',t),(a,'test-camp','camp',t);
 insert into private.remembrance_2026_dungeon_runs values(a,'00000000-0000-4000-8000-000000025624',t);
 begin
  perform private.finalize_remembrance_chronicle_2026();
  raise exception 'early reveal accepted';
 exception when raise_exception then if sqlerrm<>'chronicle_before_cutoff' then raise;end if;end;
 d:=pg_get_functiondef('private.finalize_remembrance_chronicle_2026()'::regprocedure);
 execute replace(d,'clock_timestamp()', '(timestamptz ''2026-12-31 00:00:05+00'')');
 perform private.finalize_remembrance_chronicle_2026();
 select metrics into strict m from private.remembrance_chronicle_snapshots where account_id=a and season_year=2026;
 if not m @> '[{"key":"monstersDefeated","value":11},{"key":"oreMined","value":7},{"key":"foodEaten","value":3},{"key":"activitySeconds","value":150},{"key":"combatSeconds","value":90},{"key":"miningSeconds","value":60},{"key":"craftingActions","value":4},{"key":"charactersOwned","value":2},{"key":"highestCombatLevel","value":42},{"key":"petsOwned","value":0},{"key":"highestSkillLevel","value":55},{"key":"totalSkillLevels","value":650},{"key":"explorationRoutesCompleted","value":1},{"key":"companionMissionsCompleted","value":1},{"key":"dungeonRunsCompleted","value":1}]' then raise exception 'snapshot metrics incorrect: %',m;end if;
 if exists(select 1 from jsonb_array_elements(m) x where x->>'coverage'<>'partial' or (x->>'trackedSinceMs')::bigint<extract(epoch from t)*1000) then raise exception 'invalid coverage';end if;
 frozen:=m;
 update private.remembrance_2026_extended_progress set metrics='{"charactersOwned":99}' where account_id=a;
 if private.finalize_remembrance_chronicle_2026()<>0 then raise exception 'repeat finalization';end if;
 select metrics into strict m from private.remembrance_chronicle_snapshots where account_id=a and season_year=2026;
 if m is distinct from frozen then raise exception 'frozen data mutated';end if;
end$$;
rollback;