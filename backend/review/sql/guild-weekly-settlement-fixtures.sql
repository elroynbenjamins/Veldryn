\set ON_ERROR_STOP on
set search_path=guild_weekly_review,pg_catalog;
insert into boss(encounter_id,guild_id,week_key,max_hp,remaining_hp) values
 ('shared','guild','week',1000,100),('other','otherguild','week',1000,1000),
 ('next','guild','nextweek',1000,1000);
insert into eligible values ('shared','a'),('shared','b'),('other','a'),('other','b'),('other','legacy'),('other','pending'),('other','zero'),('next','legacy');
insert into legacy_week_mapping values('old-event','week','2026-11-30T00:00:00Z','2026-12-07T00:00:00Z');
insert into legacy_week_mapping values('old-event','nextweek','2026-12-07T00:00:00Z','2026-12-14T00:00:00Z');
insert into legacy_export values('old-event','legacy','week-boundary','2026-12-07T00:00:00Z','2026-12-07T00:03:00Z');
insert into legacy_export select 'old-event','legacy','legacy-'||n,'2026-12-01T10:00:00Z','2026-12-01T10:03:00Z' from generate_series(1,7) n;
insert into legacy_export values('old-event','pending','pending-1','2026-12-01T10:00:00Z',null);
do $$ begin
 if import_legacy_review()<>9 then raise exception 'LEGACY_IMPORT_COUNT'; end if;
 if import_legacy_review()<>0 then raise exception 'LEGACY_IMPORT_IDEMPOTENCY'; end if;
 if used('legacy','week')<>7 or used('legacy','nextweek')<>1 then raise exception 'LEGACY_WEEK_SPLIT'; end if;
 begin
  insert into legacy_week_mapping values('old-event','overlap','2026-12-06T00:00:00Z','2026-12-08T00:00:00Z');
  perform import_legacy_review(); raise exception 'EXPECTED_OVERLAP';
 exception when others then if sqlerrm<>'LEGACY_WEEK_OVERLAP' then raise; end if; end;
 begin
  insert into legacy_export values('old-event','legacy','after-end','2026-12-14T00:00:00Z',null);
  perform import_legacy_review(); raise exception 'EXPECTED_END_FENCE';
 exception when others then if sqlerrm<>'LEGACY_WEEK_MAPPING_REQUIRED' then raise; end if; end;
 begin
  insert into legacy_export values('unmapped-event','legacy','unmapped','2026-12-01T10:00:00Z',null);
  perform import_legacy_review(); raise exception 'EXPECTED_MAPPING';
 exception when others then if sqlerrm<>'LEGACY_WEEK_MAPPING_REQUIRED' then raise; end if; end;
 begin
  update legacy_export set resolved_at='2026-12-01T10:03:00Z' where account_id='pending';
  perform import_legacy_review(); raise exception 'EXPECTED_CONFLICT';
 exception when others then if sqlerrm<>'LEGACY_IMPORT_CONFLICT' then raise; end if; end;
end $$;
do $$ begin
 if used('legacy','week')<>7 then raise exception 'LEGACY_COUNT'; end if;
 begin perform reserve('legacy','week','legacyreq','other',repeat('c',64)); raise exception 'EXPECTED_CAP'; exception when others then if sqlerrm<>'CAP' then raise; end if; end;
 begin perform reserve('pending','week','pendingreq','other',repeat('d',64)); raise exception 'EXPECTED_PENDING'; exception when others then if sqlerrm<>'IN_PROGRESS' then raise; end if; end;
 perform reserve('legacy','nextweek','fresh','next',repeat('e',64));
 if used('legacy','nextweek')<>2 then raise exception 'WEEK_SCOPE'; end if;
 perform reserve('zero','week','zero','other',repeat('f',64));
 begin perform settle('zero','week','zero'); raise exception 'EXPECTED_EVIDENCE'; exception when others then if sqlerrm<>'UNVERIFIED_OUTCOME' then raise; end if; end;
 perform record_verified_review_outcome('zero','week','zero',repeat('f',64),repeat('1',64),1000,1000);
 perform record_verified_review_outcome('zero','week','zero',repeat('f',64),repeat('1',64),1000,1000);
 begin perform record_verified_review_outcome('zero','week','zero',repeat('f',64),repeat('2',64),1000,1000); raise exception 'EXPECTED_OUTCOME_CONFLICT'; exception when others then if sqlerrm<>'OUTCOME_CONFLICT' then raise; end if; end;
 perform settle('zero','week','zero');
 if used('zero','week')<>1 or (select state from attempt where account_id='zero')<>'settled' then raise exception 'ZERO_DAMAGE_CONSUMPTION'; end if;
 begin update outcome set boss_final_hp=0 where account_id='zero'; raise exception 'EXPECTED_IMMUTABLE'; exception when others then if sqlerrm<>'IMMUTABLE_REVIEW_ROW' then raise; end if; end;
end $$;
