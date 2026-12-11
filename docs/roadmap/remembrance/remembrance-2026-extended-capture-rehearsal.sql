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
 if b<>0 then raise exception 'receipt backfill not idempotent';end if;
 if not exists(select 1 from private.remembrance_2026_extended_meta where singleton and backfilled_at is not null) then raise exception 'missing backfill completion';end if;
end$$;
rollback;
