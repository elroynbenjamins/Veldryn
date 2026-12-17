-- SYNTHETIC FIXTURE ONLY. Caller must wrap candidate and this file in a
-- transaction which always rolls back on hosted staging. Never run on production.
-- A disposable database may use the same assertions.
do $$begin
 if exists(select 1 from private.remembrance_chronicle_snapshots) then raise exception 'fixture_requires_empty_snapshot_table';end if;
 if exists(select 1 from auth.users where id in ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000011','f1260000-0000-4000-8000-000000000012')) then raise exception 'fixture_identity_already_exists';end if;
end $$;
insert into auth.users(id,created_at,raw_app_meta_data) values
 ('f1260000-0000-4000-8000-000000000001','2026-12-01 00:00+00','{}'),
 ('f1260000-0000-4000-8000-000000000011','2026-12-31 00:00+00','{}'),
 ('f1260000-0000-4000-8000-000000000012','2026-12-01 00:00+00','{"admin_qa":true}');
-- Four distinct UTC active dates, longest consecutive run of three.
-- The cutoff date and pre-account date must not count.
insert into public.player_activity_daily(account_id,activity_date,first_seen_at,last_seen_at) values
 ('f1260000-0000-4000-8000-000000000001','2026-11-30','2026-11-30 20:00+00','2026-11-30 20:00+00'),
 ('f1260000-0000-4000-8000-000000000001','2026-12-20','2026-12-20 23:59+00','2026-12-20 23:59+00'),
 ('f1260000-0000-4000-8000-000000000001','2026-12-21','2026-12-21 00:01+00','2026-12-21 00:01+00'),
 ('f1260000-0000-4000-8000-000000000001','2026-12-22','2026-12-22 12:00+00','2026-12-22 12:00+00'),
 ('f1260000-0000-4000-8000-000000000001','2026-12-30','2026-12-30 23:59+00','2026-12-30 23:59+00'),
 ('f1260000-0000-4000-8000-000000000001','2026-12-31','2026-12-31 00:00+00','2026-12-31 00:00+00');
insert into private.remembrance_2026_extended_receipts(account_id,receipt_id,settled_at,durations_ms,crafting_actions) values
 ('f1260000-0000-4000-8000-000000000001','chronicle-fixture-1','2026-12-20 12:00+00','{"combat":3599500,"mining":120000}',4),
 ('f1260000-0000-4000-8000-000000000001','chronicle-fixture-2','2026-12-21 12:00+00','{"combat":2500}',3);
insert into private.remembrance_2026_extended_progress(account_id,revision,observed_at,metrics) values
 ('f1260000-0000-4000-8000-000000000001',1,'2026-12-30 23:59+00','{"highestCombatLevel":32,"companionsOwned":0,"charactersOwned":2}');
insert into private.remembrance_2026_skill_observations(account_id,revision,observed_at,metrics) values
 ('f1260000-0000-4000-8000-000000000001',1,'2026-12-30 23:59+00','{"highestSkillLevel":55,"totalSkillLevels":245}');
insert into private.remembrance_2026_scouting_claims(account_id,assignment_id,kind,settled_at) values
 ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000002','route','2026-12-20 12:00+00'),
 ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000006','survey','2026-12-20 12:00+00'),
 ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000007','camp','2026-12-20 12:00+00'),
 ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000008','practice','2026-12-20 12:00+00');
insert into private.remembrance_2026_dungeon_runs(account_id,run_id,completed_at) values
 ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000003','2026-12-20 12:00+00'),
 ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000004','2026-12-10 12:00+00');
-- Retry cannot manufacture another completion.
insert into private.remembrance_2026_dungeon_runs(account_id,run_id,completed_at) values
 ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000004','2026-12-10 12:00+00') on conflict do nothing;
do $$declare definition text;begin
 begin insert into private.remembrance_2026_extended_receipts(account_id,receipt_id,settled_at,durations_ms,crafting_actions) values ('f1260000-0000-4000-8000-000000000001','chronicle-fixture-future','2026-12-31 00:00+00','{"combat":90000000}',99);raise exception 'cutoff receipt accepted';exception when check_violation then null;end;
 begin insert into private.remembrance_2026_dungeon_runs(account_id,run_id,completed_at) values ('f1260000-0000-4000-8000-000000000001','f1260000-0000-4000-8000-000000000005','2026-12-31 00:00+00');raise exception 'cutoff dungeon accepted';exception when check_violation then null;end;
 if clock_timestamp()<timestamptz '2026-12-31 00:00+00' then
  begin perform private.finalize_remembrance_chronicle_2026();raise exception 'unexpected early finalize';
  exception when others then if sqlerrm<>'chronicle_before_cutoff' then raise;end if;end;
 end if;
 if obj_description(to_regprocedure('private.finalize_remembrance_chronicle_2026()'),'pg_proc') is distinct from 'remembrance-2026-extended-v3-recorded-days' then raise exception 'wrong candidate';end if;
 definition:=pg_get_functiondef('private.finalize_remembrance_chronicle_2026()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2026-12-31 00:01:00+00'')');
end $$;
do $$declare m jsonb; before_count bigint;begin
 before_count:=private.finalize_remembrance_chronicle_2026();
 if before_count<>(select count(*) from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'snapshot_count';end if;
 select metrics into strict m from private.remembrance_chronicle_snapshots where account_id='f1260000-0000-4000-8000-000000000001';
 if not m @> '[{"key":"duration_combat","value":3602,"coverage":"partial"},{"key":"duration_mining","value":120,"coverage":"partial"},{"key":"activitySeconds","value":3722,"coverage":"partial"},{"key":"craftingActions","value":7,"coverage":"partial"},{"key":"scoutingClaims","value":4,"coverage":"partial"},{"key":"explorationRoutesCompleted","value":1,"coverage":"partial"},{"key":"explorationSurveysCompleted","value":1,"coverage":"partial"},{"key":"companionMissionsCompleted","value":1,"coverage":"partial"},{"key":"companionTrainingCompleted","value":1,"coverage":"partial"},{"key":"dungeonCompletions","value":2,"coverage":"partial"},{"key":"highestSkillLevel","value":55,"coverage":"snapshot"},{"key":"highestCombatLevel","value":32,"coverage":"snapshot"},{"key":"companionsOwned","value":0,"coverage":"snapshot"}]'::jsonb then raise exception 'extended fixture missing metric: %',m;end if;
 if not m @> '[{"key":"recordedActiveDays","value":4,"coverage":"partial"},{"key":"longestActiveStreak","value":3,"coverage":"partial"}]'::jsonb then raise exception 'active day/streak mismatch: %',m;end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where account_id in ('f1260000-0000-4000-8000-000000000011','f1260000-0000-4000-8000-000000000012')) then raise exception 'ineligible snapshot';end if;
 if private.finalize_remembrance_chronicle_2026()<>0 then raise exception 'retry wrote snapshot';end if;
 if (select metrics from private.remembrance_chronicle_snapshots where account_id='f1260000-0000-4000-8000-000000000001') is distinct from m then raise exception 'immutable retry changed values';end if;
 if has_function_privilege('authenticated','private.finalize_remembrance_chronicle_2026()','EXECUTE') or has_function_privilege('service_role','private.finalize_remembrance_chronicle_2026()','EXECUTE') or has_function_privilege('anon','private.finalize_remembrance_chronicle_2026()','EXECUTE') then raise exception 'acl';end if;
end $$;
