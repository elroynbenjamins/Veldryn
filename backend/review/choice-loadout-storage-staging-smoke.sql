-- Staging verification, not a migration. Always roll back temporary records.
-- Refuse databases that already contain choice allocations.
do $choice_smoke$
declare a uuid; c uuid; cl text; n bigint;
begin
 if exists(select 1 from private.combat_v2_choice_loadouts_review_v1) or exists(select 1 from private.combat_v2_choice_loadout_receipts_review_v1) then raise exception 'expected empty staging store';end if;
 select g.account_id,g.character_id,ch.class_id into a,c,cl from public.online_game_states g join public.characters ch on ch.id=g.character_id and ch.account_id=g.account_id where g.character_id is not null and not exists(select 1 from private.combat_v2_choice_loadouts_review_v1 b where b.character_id=g.character_id) limit 1;
 if c is null then raise exception 'no unused staging character'; end if;
 begin
  insert into private.combat_v2_choice_loadouts_review_v1(character_id,account_id,revision,state)
  values(c,a,1,jsonb_build_object('schema','choice-loadout-review-v1','accountId',a::text,'classId',cl,'policyVersion','stat-constellation-v2-20261209','builds',jsonb_build_object('characterId',c::text,'revision',1,'schemaVersion',1,'selectedSlot',null,'presets',jsonb_build_array(null,null)),'trees',jsonb_build_array(null,null)));
  insert into private.combat_v2_choice_loadout_receipts_review_v1(character_id,account_id,request_id,fingerprint,revision)
  values(c,a,'staging-rollback-smoke',repeat('a',64),1);
  select count(*) into n from private.combat_v2_choice_loadout_receipts_review_v1 where character_id=c and account_id=a and request_id='staging-rollback-smoke';
  if n<>1 then raise exception 'receipt readback failed';end if;
  begin
   insert into private.combat_v2_choice_loadout_receipts_review_v1(character_id,account_id,request_id,fingerprint,revision)
   values(c,a,'staging-rollback-smoke',repeat('b',64),1);
   raise exception 'duplicate accepted';
  exception when unique_violation then null;end;
  begin
   update private.combat_v2_choice_loadouts_review_v1 set state='{}'::jsonb where character_id=c;
   raise exception 'malformed state accepted';
  exception when check_violation then null;end;
  raise exception using errcode='ZX001',message='deliberate staging smoke rollback';
 exception when sqlstate 'ZX001' then null;
 end;
 if exists(select 1 from private.combat_v2_choice_loadouts_review_v1 where character_id=c) or exists(select 1 from private.combat_v2_choice_loadout_receipts_review_v1 where character_id=c) then raise exception 'rollback failed';end if;
end $choice_smoke$;
