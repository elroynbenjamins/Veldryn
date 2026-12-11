-- Run on disposable/staging DB ONLY in the same transaction as the candidate
-- with its final COMMIT removed. This test assumes the deployed base eligibility
-- and realm extractor dependencies. It does not activate the festival.
do $$declare t jsonb; d jsonb; n bigint; a bigint; b bigint;
 ts timestamptz:='2026-12-10 12:00:00+00'; start_ms bigint;
begin
 start_ms:=extract(epoch from ts-interval '60 seconds')::bigint*1000;
 select durations_ms,crafting_actions into d,n from private.remembrance_extended_extract_2026(jsonb_build_object('result',jsonb_build_object('activity',jsonb_build_object('kind','processing','lastClaimAtMs',start_ms,'processing',jsonb_build_object('skillId','smithing')),'reward',jsonb_build_object('elapsedSeconds',60,'qualifyingActivitySeconds',30,'craftingActions',4))),ts);
 if d<>'{"smithing":30000}'::jsonb or n<>4 then raise exception 'duration/crafting assertion: %, %',d,n;end if;
 select durations_ms,crafting_actions into d,n from private.remembrance_extended_extract_2026(jsonb_build_object('result',jsonb_build_object('activity',jsonb_build_object('kind','processing','lastClaimAtMs',start_ms),'reward',jsonb_build_object('elapsedSeconds',60,'craftingActions',99,'activityResults',jsonb_build_array(jsonb_build_object('activity',jsonb_build_object('kind','mining','lastClaimAtMs',start_ms),'reward',jsonb_build_object('elapsedSeconds',60)))))),ts);
 if d<>'{"mining":60000}'::jsonb or n<>0 then raise exception 'nested precedence assertion: %, %',d,n;end if;
 t:=private.remembrance_extended_progress_2026('{"character":{"id":"a","level":20,"ownedPetIds":["p1","p2"]},"unlockedMonsterIds":["m1","m2"],"defeatedBossIds":["b1"],"otherCharacters":[{"character":{"id":"b","level":42,"ownedPetIds":["p2","p3"]},"unlockedMonsterIds":["m2","m3"],"defeatedBossIds":["b1","b2"]}],"account":{"unlockedCosmeticPetIds":["p1","p4"],"unlockedCombatCompanionIds":["c1","c1","c2"]}}');
 if t<>'{"charactersOwned":2,"highestCombatLevel":42,"petsOwned":4,"companionsOwned":2,"uniqueBossesDefeated":2,"uniqueMonstersUnlocked":3}'::jsonb then raise exception 'progress assertion: %',t;end if;
 if has_table_privilege('authenticated','private.remembrance_2026_extended_progress','SELECT') or has_table_privilege('anon','private.remembrance_2026_extended_receipts','SELECT') or has_table_privilege('service_role','private.remembrance_2026_extended_receipts','SELECT') then raise exception 'private table ACL';end if;
 a:=private.backfill_remembrance_extended_2026();
 b:=private.backfill_remembrance_extended_2026();
 perform private.seed_remembrance_extended_progress_2026();
 if b<>0 then raise exception 'receipt backfill not idempotent';end if;
 if not exists(select 1 from private.remembrance_2026_extended_meta where singleton and backfilled_at is not null and progress_seeded_at is not null) then raise exception 'missing backfill completion';end if;
end$$;
-- Hosted staging only: exercise actual table triggers with synthetic accounts.
do $$declare a uuid:='00000000-0000-4000-8000-000000025561'; q uuid:='00000000-0000-4000-8000-000000025562'; t timestamptz:=clock_timestamp(); s jsonb:='{"account":{"unlockedCombatCompanionIds":["c1"]},"character":{"id":"a","level":20,"ownedPetIds":["p1"]},"otherCharacters":[],"defeatedBossIds":[],"unlockedMonsterIds":["m1"]}'; reward jsonb;begin
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,t,'{}'),(q,t,'{"admin_qa":true}');
 insert into public.online_game_states(account_id,state,revision) values(a,s,7),(q,s,7);
 if (select metrics->>'highestCombatLevel' from private.remembrance_2026_extended_progress where account_id=a) is distinct from '20' then raise exception 'actual state insert failed';end if;
 update public.online_game_states set state=jsonb_set(s,'{character,level}','21'),revision=1 where account_id=a;
 if (select metrics->>'highestCombatLevel' from private.remembrance_2026_extended_progress where account_id=a) is distinct from '21' then raise exception 'revision reset ignored';end if;
 reward:=jsonb_build_object('result',jsonb_build_object('activity',jsonb_build_object('kind','mining','lastClaimAtMs',floor(extract(epoch from t-interval '60 seconds')*1000)::bigint),'reward',jsonb_build_object('elapsedSeconds',60,'items',jsonb_build_array(jsonb_build_object('itemId','COPPER_ORE','quantity',1)))));
 insert into public.server_action_receipts(account_id,action,idempotency_key,response,created_at) values(a,'online_game_v1','chronicle-2556-test',reward,t),(q,'online_game_v1','chronicle-2556-test',reward,t);
 if (select durations_ms->>'mining' from private.remembrance_2026_extended_receipts where account_id=a and receipt_id='chronicle-2556-test') is distinct from '60000' then raise exception 'actual receipt insert failed';end if;
 if exists(select 1 from private.remembrance_2026_extended_receipts where account_id=q) or exists(select 1 from private.remembrance_2026_extended_progress where account_id=q) then raise exception 'QA leaked';end if;
 if private.remembrance_extended_progress_2026('{}')<>'{}'::jsonb then raise exception 'missing state fabricated metrics';end if;
 if exists(select 1 from private.remembrance_2026_extended_errors) then raise exception 'unexpected capture diagnostic';end if;
 perform private.backfill_remembrance_extended_2026();
 perform private.seed_remembrance_extended_progress_2026();
 if (select count(*) from private.remembrance_2026_extended_receipts where account_id=a)<>1 then raise exception 'duplicate capture';end if;
 if (select metrics->>'highestCombatLevel' from private.remembrance_2026_extended_progress where account_id=a) is distinct from '21' then raise exception 'backfill overwrote new state';end if;
end$$;
rollback;