do $$declare a bigint;b bigint;expected bigint;begin
 select count(*) into expected from public.scouting_assignments_v1 a join public.scouting_claims_v1 c on c.account_id=a.account_id and c.assignment_id=a.assignment_id and c.character_id=a.character_id where a.status='claimed' and a.claimed_at=c.created_at and a.kind in ('route','survey','camp','practice') and c.created_at>=timestamptz '2026-01-01 00:00+00' and c.created_at<clock_timestamp() and private.remembrance_eligible_receipt_account_2026(a.account_id);
 a:=private.backfill_remembrance_scouting_2026();b:=private.backfill_remembrance_scouting_2026();
 if a<>expected or b<>0 then raise exception 'scouting recovery mismatch';end if;
 if has_table_privilege('authenticated','private.remembrance_2026_scouting_claims','SELECT') then raise exception 'scouting ACL leak';end if;
end$$;do $$declare a uuid:='00000000-0000-4000-8000-000000025601'; ch uuid:='00000000-0000-4000-8000-000000025602'; t timestamptz:=clock_timestamp();begin
 insert into auth.users(id,created_at,raw_app_meta_data) values(a,t,'{}');
 insert into public.characters(id,account_id,name,class_id,level,gold) values(ch,a,'Chronicle QA','BASTION',10,100);
 insert into public.scouting_assignments_v1(account_id,assignment_id,request_id,character_id,kind,mission_id,companion_ids,started_at,ends_at,status,policy_version)
 values(a,'chronicle_fixture_camp','chronicle_fixture_camp',ch,'camp','MISSION_SCOUT_2H',array['UNIT_001'],t-interval '2 hours',t-interval '1 minute','active','full-scouting-transaction-review-v1');
 if exists(select 1 from private.remembrance_2026_scouting_claims where account_id=a) then raise exception 'unclaimed assignment counted';end if;
 insert into public.scouting_claims_v1(account_id,request_id,assignment_id,character_id,exploration_xp_awarded,reward,created_at) values(a,'chronicle_fixture_claim','chronicle_fixture_camp',ch,24,'{}',t);
 update public.scouting_assignments_v1 set status='claimed',claimed_at=t,reward_snapshot='{}',updated_at=t where account_id=a;
 if (select count(*) from private.remembrance_2026_scouting_claims where account_id=a and kind='camp')<>1 then raise exception 'actual scouting settlement missing';end if;
 if private.backfill_remembrance_scouting_2026()<>0 then raise exception 'scouting claim duplicated';end if;
 if exists(select 1 from private.remembrance_2026_scouting_errors) then raise exception 'unexpected scouting diagnostics';end if;
end$$;
rollback;