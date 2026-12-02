-- REVIEW ONLY. No automatic migration or worker activation.
-- Resolve one weekly local-wall-clock appointment to an instant. PostgreSQL
-- chooses the post-transition offset for repeated hours and the pre-transition
-- offset for nonexistent hours (shift forward by the DST gap).
-- Catch up for 30 minutes, but never carry an appointment across a UTC reward week.
create or replace function private.dungeon_reminder_slot_due_v2(
 p_time_zone text,p_weekday smallint,p_hour smallint,p_minute smallint,p_at timestamptz
) returns boolean language plpgsql stable set search_path='' as $$
declare v_day date; v_slot timestamptz;
begin
 if p_at is null or p_time_zone is null or p_weekday is null or p_weekday not between 1 and 7
 or p_hour is null or p_hour not between 0 and 23 or p_minute is null or p_minute not in (0,15,30,45) then return false;end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_time_zone) then return false;end if;
 v_day:=(p_at at time zone p_time_zone)::date;
 -- Previous local date handles catch-up over local midnight.
 for v_offset in 0..1 loop
  if extract(isodow from v_day-v_offset)=p_weekday then
   v_slot:=((v_day-v_offset)::timestamp+pg_catalog.make_interval(hours=>p_hour::integer,mins=>p_minute::integer)) at time zone p_time_zone;
   if p_at>=v_slot and p_at<v_slot+interval '30 minutes'
    and date_trunc('week',p_at at time zone 'UTC')=date_trunc('week',v_slot at time zone 'UTC') then return true;end if;
  end if;
 end loop;
 return false;
end $$;
revoke all on function private.dungeon_reminder_slot_due_v2(text,smallint,smallint,smallint,timestamptz) from public,anon,authenticated;
grant execute on function private.dungeon_reminder_slot_due_v2(text,smallint,smallint,smallint,timestamptz) to service_role;
