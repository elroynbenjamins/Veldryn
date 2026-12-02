-- Rollback-only regression; run after the review helper in the same transaction.
do $$
declare v record; n int:=0;
begin
 for v in select * from (values ('Amsterdam winter','Europe/Amsterdam',6::smallint,10::smallint,0::smallint,'2026-01-10 09:00:00+00'::timestamptz,true),
('Amsterdam summer','Europe/Amsterdam',6::smallint,10::smallint,0::smallint,'2026-07-11 08:00:00+00'::timestamptz,true),
('spring gap shifted','Europe/Amsterdam',7::smallint,2::smallint,30::smallint,'2026-03-29 01:30:00+00'::timestamptz,true),
('spring gap early','Europe/Amsterdam',7::smallint,2::smallint,30::smallint,'2026-03-29 01:15:00+00'::timestamptz,false),
('fall first occurrence','Europe/Amsterdam',7::smallint,2::smallint,30::smallint,'2026-10-25 00:30:00+00'::timestamptz,false),
('fall second occurrence','Europe/Amsterdam',7::smallint,2::smallint,30::smallint,'2026-10-25 01:30:00+00'::timestamptz,true),
('Nepal quarter offset','Asia/Kathmandu',6::smallint,10::smallint,0::smallint,'2026-07-11 04:15:00+00'::timestamptz,true),
('New York summer','America/New_York',6::smallint,10::smallint,0::smallint,'2026-07-11 14:00:00+00'::timestamptz,true),
('catchup 29m','Europe/Amsterdam',6::smallint,10::smallint,0::smallint,'2026-07-11 08:29:59+00'::timestamptz,true),
('catchup cutoff','Europe/Amsterdam',6::smallint,10::smallint,0::smallint,'2026-07-11 08:30:00+00'::timestamptz,false),
('too early','Europe/Amsterdam',6::smallint,10::smallint,0::smallint,'2026-07-11 07:59:59+00'::timestamptz,false),
('local midnight','Europe/Amsterdam',6::smallint,23::smallint,45::smallint,'2026-07-11 22:05:00+00'::timestamptz,true),
('UTC reset fence','UTC',7::smallint,23::smallint,45::smallint,'2026-07-13 00:00:00+00'::timestamptz,false),
('UTC before reset','UTC',7::smallint,23::smallint,45::smallint,'2026-07-12 23:59:59+00'::timestamptz,true),
('wrong weekday','UTC',6::smallint,10::smallint,0::smallint,'2026-07-12 10:00:00+00'::timestamptz,false),
('invalid timezone','Not/AZone',6::smallint,10::smallint,0::smallint,'2026-07-11 10:00:00+00'::timestamptz,false)) as f(label,zone,weekday,hour,minute,at,expected) loop
 if private.dungeon_reminder_slot_due_v2(v.zone,v.weekday,v.hour,v.minute,v.at) is distinct from v.expected then raise exception 'slot_fixture_failed: %',v.label;end if;
 n:=n+1;
 end loop;
 if n<>16 then raise exception 'fixture_count';end if;
 if private.notification_quiet_now_v1('Europe/Amsterdam',true,'2026-07-11 21:00+00'::timestamptz) is distinct from true
 or private.notification_quiet_now_v1('Europe/Amsterdam',true,'2026-07-11 06:00+00'::timestamptz) is distinct from false
 or private.notification_quiet_now_v1('Europe/Amsterdam',true,'2026-07-11 05:59:59+00'::timestamptz) is distinct from true
 or private.notification_quiet_now_v1('Europe/Amsterdam',false,'2026-07-11 21:00+00'::timestamptz) is distinct from false then raise exception 'quiet_hours_failed';end if;
end $$;
