-- Run on the disposable fixture (tools/leaderboard-scores-db-fixture.sql) after
-- the leaderboard migration. Every expected number is worked out by hand from
-- the rows inserted here.
create function pg_temp.id(n integer) returns uuid language sql immutable as
  $$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function pg_temp.ok(passed boolean,label text) returns void language plpgsql as
  $$begin if passed is not true then raise exception 'LEADERBOARD_TEST_FAILED: %',label; end if; end$$;
create function pg_temp.board(n integer,b text,sc text default null) returns jsonb language sql as
  $$select public.rankings_board_server_v3(pg_temp.id(n),b,50,0,sc)$$;
-- "name:rank:value/secondary" for every row sent, in the order it was sent.
create function pg_temp.rows(b jsonb) returns text language sql as
  $$select string_agg(concat(e->>'displayName',':',e->>'rank',':',e->>'value','/',e->>'secondaryValue'),' ' order by o)
    from jsonb_array_elements(b->'entries') with ordinality x(e,o)$$;
create function pg_temp.refuses(q text,expected text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm=expected then return; end if;
    raise exception 'LEADERBOARD_TEST_FAILED: % gave %, expected %',q,sqlerrm,expected;
  end;
  raise exception 'LEADERBOARD_TEST_FAILED: % was accepted',q;
end$$;

-- Accounts 1-5; characters are account*10+slot.
insert into auth.users select pg_temp.id(n) from generate_series(1,5) n;
insert into public.characters select pg_temp.id(c),pg_temp.id(c/10) from unnest(array[10,11,20,30,40,50]) c;
insert into public.player_profiles select pg_temp.id(n),(array['Ann','Bob','Cat','Dan','Eve'])[n],'public' from generate_series(1,5) n;
insert into public.online_game_states(account_id,character_id,state) values
-- Ann: a main and an owned alt, a stale duplicate of the main, a character she
-- does not own, a duplicate skill record, and fractional XP.
(pg_temp.id(1),pg_temp.id(10),jsonb_build_object(
  'character','{"level":40,"xp":500,"gold":1000.6}'::jsonb,
  'skills','[{"skillId":"mining","level":60,"xp":110.5},{"skillId":"mining","level":59,"xp":999},{"skillId":"fishing","level":5,"xp":1},{"skillId":"cheating","level":99,"xp":1}]'::jsonb,
  'defeatedBossIds','["a","b","a"]'::jsonb,'bank','{"gold":5000}'::jsonb,
  'account',jsonb_build_object('longTermMetrics','{"combat.total_kills":77}'::jsonb,'journalState',
    jsonb_build_object('schemaVersion',42,'accountId',pg_temp.id(1),'unlockedAchievements',
      '{"combatant_novice":1700000000000,"artisan_grandmaster":1700000000000,"delver_master":9999999999999,"made_up_master":1700000000000}'::jsonb)),
  'otherCharacters',jsonb_build_array(
    jsonb_build_object('character',jsonb_build_object('id',pg_temp.id(11),'level',12,'xp',80,'gold',250),
      'skills','[{"skillId":"mining","level":55,"xp":300}]'::jsonb,'defeatedBossIds','["b","c"]'::jsonb),
    jsonb_build_object('character',jsonb_build_object('id',pg_temp.id(10),'level',39,'xp',9,'gold',99999)),
    jsonb_build_object('character',jsonb_build_object('id',pg_temp.id(20),'level',99,'xp',9,'gold',99999))))),
-- Bob ties Ann at Mining on level and XP, and has fewer professions.
(pg_temp.id(2),pg_temp.id(20),'{"character":{"level":10,"xp":1,"gold":10},"skills":[{"skillId":"mining","level":60,"xp":110.5}]}'),
-- Cat ties Bob completely.
(pg_temp.id(3),pg_temp.id(30),'{"character":{"level":20,"xp":1,"gold":10},"skills":[{"skillId":"mining","level":60,"xp":110.5}]}'),
-- Bob is exactly on the floor, Dan one level below it. Eve has a save that is not an object.
(pg_temp.id(4),pg_temp.id(40),'{"character":{"level":9,"xp":1,"gold":10},"skills":[{"skillId":"mining","level":98,"xp":5}]}'),
(pg_temp.id(5),pg_temp.id(50),'[]');

insert into public.guilds(id,name,tag,level,xp) values
  (pg_temp.id(901),'North','N',2,900),(pg_temp.id(902),'South','S',3,10);
insert into public.guild_members values
  (pg_temp.id(901),pg_temp.id(1)),(pg_temp.id(902),pg_temp.id(1)),
  (pg_temp.id(902),pg_temp.id(2)),(pg_temp.id(902),pg_temp.id(4));
insert into public.echo_profiles(character_id,profile_version,loadout_snapshot) values
  (pg_temp.id(10),1,'{"combatPower":9000}'),(pg_temp.id(10),2,'{"combatPower":100.6}'),
  (pg_temp.id(11),1,'{"combatPower":50.6}'),(pg_temp.id(20),1,'{"combatPower":300}');
insert into public.expedition_runs
select pg_temp.id(800+n),e,t,st,'2026-01-01T00:00Z',timestamptz '2026-01-01T00:00Z'+took from (values
  (1,'EXP_001',1,'completed',interval '10 minutes'),(2,'EXP_001',1,'completed',interval '7 minutes 12 seconds'),
  (3,'EXP_001',2,'completed',interval '20 minutes'),(4,'EXP_001',1,'completed',interval '13 hours'),
  (5,'EXP_001',3,'failed',interval '1 minute')) r(n,e,t,st,took);
insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage)
select pg_temp.id(800+r),pg_temp.id(a),'participant','final' from (values (1,1),(2,2),(3,1),(4,3),(5,3)) v(r,a);
insert into public.coop_reward_entitlements(run_id,recipient_account_id,entitlement_kind,reward_stage)
values (pg_temp.id(803),pg_temp.id(2),'helper','final');

-- Nothing is ranked until the first refresh, and that is said out loud.
select pg_temp.refuses($$select pg_temp.board(1,'mining')$$,'RANKINGS_NOT_READY');
select pg_temp.ok(private.ranking_refresh_v1()->>'rescored'='5','the first run scores every account');

do $boards$ begin
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'mining'))='Ann:1:60/110.5 Bob:2:60/110.5 Cat:2:60/110.5',
    'one coherent level and XP, breadth splits equals, full ties share a rank, the floor hides Dan');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'profession_total'))='Ann:1:120/411.5 Bob:2:60/110.5 Cat:2:60/110.5','profession total sums characters');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'character_level_total'))='Ann:1:52/580 Cat:2:20/1 Bob:3:10/1','stale and unowned characters add nothing');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'character_level_best'))='Ann:1:40/500 Cat:2:20/1 Bob:3:10/1','best character');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'gold'))='Ann:1:6250/5000 Bob:2:10/0 Cat:2:10/0','carried gold plus one bank');
  perform pg_temp.ok(pg_temp.board(1,'monster_kills')->'self'->>'value'='77','lifetime kills');
  perform pg_temp.ok(pg_temp.board(1,'boss_kills')->'self'->>'value'='3','distinct bosses across characters');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'achievement_score'))='Ann:1:210/2','novice 10 plus grandmaster 200; future and unknown milestones ignored');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'combat_power'))='Bob:1:300/1 Ann:2:151/2','newest profile per character, summed');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'dungeon_tier'))='Ann:1:2/1 Bob:2:1/1 Cat:2:1/1','highest completed tier; failed runs and helpers ignored');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'dungeon_clears'))='Ann:1:2/2 Bob:2:1/1 Cat:2:1/1','clears');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'dungeon_speed','EXP_001:1'))='Bob:1:432/1 Ann:2:600/1','fastest first, overnight runs ignored');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'guild'))='South:1:3/10 North:2:2/900','guild level before guild XP');
  -- Dan counts for his guild although he is below the personal floor.
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'guild_profession_levels'))='South:1:278/3 North:2:120/1','guild profession levels');
  perform pg_temp.ok(pg_temp.rows(pg_temp.board(1,'guild_combat_power'))='South:1:451/2 North:2:151/1','guild combat power');
end $boards$;

do $shape$ declare b jsonb:=pg_temp.board(2,'gold'); d jsonb:=pg_temp.board(4,'mining'); begin
  perform pg_temp.ok(b->>'totalRanked'='3' and b->'self'->>'rank'='2' and b->'self'->>'topPercent'='67','rank, population and percentile');
  perform pg_temp.ok(jsonb_array_length(b->'nearby')=3,'neighbours');
  perform pg_temp.ok((b->>'generatedAtMs')::bigint=(select floor(extract(epoch from refreshed_at)*1000)::bigint from private.ranking_refresh_state),'the time shown is when scores were computed');
  -- Ann is in two guilds and still has exactly one row and one tag.
  perform pg_temp.ok(b->'entries'->0->>'guildTag'='N','one guild tag per player');
  perform pg_temp.ok(d->'self'->>'listed'='false' and d->'self'->>'reason'='Reach Level 10 to appear on the Leaderboards.' and d->'self'->>'topPercent' is null,'below the floor is explained');
  perform pg_temp.ok(pg_temp.board(4,'guild')->'self'->>'rank'='1','a guild rank needs no personal floor');
end $shape$;

-- Requests the function must refuse, by name.
do $refuse$ declare b text; begin
  foreach b in array array['event_points','events_joined','world_boss_impact','world_boss_takedowns',
    'guild_standing','guild_contribution','guild_character_levels','guild_event_points','guild_world_boss_impact','combat_level'] loop
    perform pg_temp.refuses(format('select pg_temp.board(1,%L)',b),'INVALID_RANKING_BOARD');
  end loop;
  foreach b in array array['EXP_001','EXP_001:0','EXP_001:6','exp_001:1'] loop
    perform pg_temp.refuses(format('select pg_temp.board(1,%L,%L)','dungeon_speed',b),'INVALID_RANKING_SCOPE');
  end loop;
  perform pg_temp.refuses($$select pg_temp.board(1,'dungeon_speed')$$,'INVALID_RANKING_SCOPE');
  perform pg_temp.refuses($$select public.rankings_board_server_v3(pg_temp.id(1),'mining',101,0)$$,'INVALID_RANKING_REQUEST');
  perform pg_temp.ok(pg_temp.board(1,'arena_rating')->>'board'='arena_rating','Arena still goes to v2');
end $refuse$;

-- Privacy is applied when the board is read, not when it is scored.
insert into public.player_blocks values(pg_temp.id(1),pg_temp.id(3));
select pg_temp.ok(pg_temp.rows(pg_temp.board(3,'gold'))='Bob:2:10/0 Cat:2:10/0','a block hides the row both ways and moves no rank');
select pg_temp.ok(pg_temp.board(3,'gold')->>'totalRanked'='3','blocking cannot improve a percentile');
delete from public.player_blocks;
update public.player_profiles set profile_visibility='private' where account_id=pg_temp.id(1);
select pg_temp.ok(pg_temp.rows(pg_temp.board(2,'gold'))='Bob:1:10/0 Cat:1:10/0','a private profile leaves at once');
select pg_temp.ok(pg_temp.board(1,'gold')->'self'->>'reason'='This account is not visible on the public ranking.','and is told why');
update public.player_profiles set profile_visibility='public' where account_id=pg_temp.id(1);

-- Refresh: only what changed, including scores that disappear.
select pg_temp.ok(private.ranking_refresh_v1()->>'rescored'='0','an unchanged game rescores nobody');
update public.online_game_states set revision=revision+1,
  state='{"character":{"level":21,"xp":1,"gold":7},"skills":[]}' where account_id=pg_temp.id(3);
select pg_temp.ok(private.ranking_refresh_v1()->>'rescored'='1','one save, one account');
select pg_temp.ok(pg_temp.rows(pg_temp.board(1,'mining'))='Ann:1:60/110.5 Bob:2:60/110.5' and pg_temp.board(3,'gold')->'self'->>'value'='7','a score that is gone is removed, the rest is updated');
-- A profile and a run are picked up without any save being written.
insert into public.echo_profiles(character_id,profile_version,loadout_snapshot) values(pg_temp.id(30),1,'{"combatPower":500}');
delete from public.coop_reward_entitlements where run_id=pg_temp.id(801);
select private.ranking_refresh_v1();
select pg_temp.ok(pg_temp.board(3,'combat_power')->'self'->>'rank'='1','new co-op profile');
select pg_temp.ok(pg_temp.rows(pg_temp.board(1,'dungeon_speed','EXP_001:1'))='Bob:1:432/1','a withdrawn clear stops counting');
-- Drift that is not a save write is repaired by the full run.
delete from public.echo_profiles where character_id=pg_temp.id(11);
delete from public.characters where id=pg_temp.id(11);
select private.ranking_refresh_v1(true);
select pg_temp.ok(pg_temp.board(1,'character_level_total')->'self'->>'value'='40','a deleted character stops counting');
-- Staff and test accounts are not scored, whichever way they are marked.
-- What a player writes in their own metadata marks nobody.
create function pg_temp.scored() returns text language sql as $$
  select string_agg(n::text,'' order by n) from generate_series(1,5) n
  where exists(select 1 from private.ranking_scores where account_id=pg_temp.id(n)) $$;
select pg_temp.ok(pg_temp.scored()='1234','starts scored: '||pg_temp.scored());
update auth.users set raw_app_meta_data='{"admin_qa":true}' where id=pg_temp.id(1);
update auth.users set raw_app_meta_data='{"scouting_qa":false}',raw_user_meta_data='{"admin_qa":true}' where id=pg_temp.id(2);
update auth.users set raw_app_meta_data='{"roles":["admin_qa"]}' where id=pg_temp.id(3);
insert into private.staff_stub values(pg_temp.id(4));
select private.ranking_refresh_v1();
select pg_temp.ok(pg_temp.scored()='2','staff and test accounts are removed: '||pg_temp.scored());
select pg_temp.ok(pg_temp.board(1,'gold')->'self'->>'listed'='false','a test account is unlisted, not an error');
select private.ranking_refresh_v1(true);
select pg_temp.ok(pg_temp.scored()='2','and a full run does not bring them back');
update auth.users set raw_app_meta_data=null; truncate private.staff_stub;
select private.ranking_refresh_v1();
select pg_temp.ok(pg_temp.scored()='1234','an account that is no longer marked is scored again');
-- Deleting the player deletes every score.
delete from public.echo_profiles where character_id=pg_temp.id(20);
delete from public.online_game_states where account_id=pg_temp.id(2);
delete from auth.users where id=pg_temp.id(2);
select pg_temp.ok(not exists(select 1 from private.ranking_scores where account_id=pg_temp.id(2)),'erased accounts keep no scores');

do $access$ declare f regprocedure; begin
  foreach f in array array['public.rankings_board_server_v3(uuid,text,integer,integer,text)','private.ranking_refresh_v1(boolean)',
    'private.ranking_save_scores_v1(uuid[])','private.ranking_excluded_accounts_v1()','private.ranking_activity_scores_v1()']::regprocedure[] loop
    perform pg_temp.ok(not has_function_privilege('anon',f,'execute') and not has_function_privilege('authenticated',f,'execute'),'clients cannot call '||f);
  end loop;
  perform pg_temp.ok(has_function_privilege('service_role','public.rankings_board_server_v3(uuid,text,integer,integer,text)','execute'),'the server can read boards');
  perform pg_temp.ok(not has_table_privilege('authenticated','private.ranking_scores','select') and not has_table_privilege('service_role','private.ranking_scores','insert'),'scores are written only by the refresh');
  perform pg_temp.ok((select string_agg(schedule,'|' order by jobname)='7 * * * *|37 4 * * *' from cron.job where jobname like 'veldryn-ranking-refresh%'),'an hourly refresh and a daily full one');
end $access$;
\echo 'leaderboard scores PASS'
