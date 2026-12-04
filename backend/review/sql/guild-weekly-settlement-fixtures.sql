\set ON_ERROR_STOP on
set search_path=guild_weekly_review,pg_catalog;
insert into boss(encounter_id,guild_id,week_key,max_hp,remaining_hp) values
 ('shared','guild','week',1000,100),('other','otherguild','week',1000,1000),
 ('next','guild','nextweek',1000,1000);
insert into eligible values ('shared','a'),('shared','b'),('other','a'),('other','b'),('other','legacy'),('other','pending'),('other','zero'),('next','legacy');
insert into account_week values('legacy','week'),('pending','week');
insert into legacy_attempt select 'legacy-'||n,'legacy','week',false from generate_series(1,7) n;
insert into legacy_attempt values('pending-1','pending','week',true);
do $$ begin
 if used('legacy','week')<>7 then raise exception 'LEGACY_COUNT'; end if;
 begin perform reserve('legacy','week','legacyreq','other',repeat('c',64)); raise exception 'EXPECTED_CAP'; exception when others then if sqlerrm<>'CAP' then raise; end if; end;
 begin perform reserve('pending','week','pendingreq','other',repeat('d',64)); raise exception 'EXPECTED_PENDING'; exception when others then if sqlerrm<>'IN_PROGRESS' then raise; end if; end;
 perform reserve('legacy','nextweek','fresh','next',repeat('e',64));
 if used('legacy','nextweek')<>1 then raise exception 'WEEK_SCOPE'; end if;
 perform reserve('zero','week','zero','other',repeat('f',64));
 begin perform settle('zero','week','zero'); raise exception 'EXPECTED_EVIDENCE'; exception when others then if sqlerrm<>'UNVERIFIED_OUTCOME' then raise; end if; end;
 insert into outcome values('zero','week','zero',repeat('f',64),repeat('1',64),1000,1000);
 perform settle('zero','week','zero');
 if used('zero','week')<>1 or (select state from attempt where account_id='zero')<>'settled' then raise exception 'ZERO_DAMAGE_CONSUMPTION'; end if;
 begin update outcome set boss_final_hp=0 where account_id='zero'; raise exception 'EXPECTED_IMMUTABLE'; exception when others then if sqlerrm<>'IMMUTABLE_REVIEW_ROW' then raise; end if; end;
end $$;
