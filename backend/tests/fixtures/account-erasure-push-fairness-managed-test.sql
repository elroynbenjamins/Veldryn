-- Outer rollback transaction: install background notification candidate then fairness candidate, run background fixture then this test.
-- Run after the existing isolated background notification fixture.
-- 150 older fenced rows must not exhaust the 100-row dispatch batch.
insert into erasure_push_fixture.dungeon_push_outbox_v1(id,account_id,installation_id,week_key,next_attempt_at)
 select i,'d38e0000-1212-4c33-9abc-000000000231','a','2026-11-30','2026-12-03' from generate_series(10,159) i;
insert into erasure_push_fixture.dungeon_push_outbox_v1(id,account_id,installation_id,week_key,next_attempt_at)
 values(1000,'d38e0000-1212-4c33-9abc-000000000232','b','2026-11-30','2026-12-03T11:00:00Z');
do $test$
begin
 if erasure_push_fixture.dispatch_saturday_dungeon_push_v1('2026-12-03T12:00:00Z')<>1 then raise exception 'BLOCKED_BATCH_STARVATION';end if;
 if (select count(*) from erasure_push_fixture.sent)<>2 or not exists(select 1 from erasure_push_fixture.dungeon_push_outbox_v1 where id=1000 and status='submitted') then raise exception 'ELIGIBLE_ROW_NOT_SENT';end if;
 if (select count(*) from erasure_push_fixture.dungeon_push_outbox_v1 where id between 10 and 159 and status='pending' and attempt_count=0)<>150 then raise exception 'BLOCKED_ROWS_MUTATED';end if;
 if erasure_push_fixture.dispatch_saturday_dungeon_push_v1('2026-12-03T12:00:00Z')<>0 then raise exception 'DUPLICATE_DISPATCH';end if;
end $test$;
select true as assertions_passed,150 as blocked_rows_bypassed,2 as total_simulated_sends;
