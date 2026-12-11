do $$declare a bigint;b bigint;expected bigint;begin
 select count(*) into expected from public.scouting_assignments_v1 a join public.scouting_claims_v1 c on c.account_id=a.account_id and c.assignment_id=a.assignment_id and c.character_id=a.character_id where a.status='claimed' and a.claimed_at=c.created_at and a.kind in ('route','survey','camp','practice') and c.created_at>=timestamptz '2026-01-01 00:00+00' and c.created_at<clock_timestamp() and private.remembrance_eligible_receipt_account_2026(a.account_id);
 a:=private.backfill_remembrance_scouting_2026();b:=private.backfill_remembrance_scouting_2026();
 if a<>expected or b<>0 then raise exception 'scouting recovery mismatch';end if;
 if has_table_privilege('authenticated','private.remembrance_2026_scouting_claims','SELECT') then raise exception 'scouting ACL leak';end if;
end$$;rollback;