-- REVIEW ONLY: isolated rollback rehearsal; the canonical budget definition was captured from staging for this test and redirected exclusively to temporary fixtures. Re-check against live canonical function before future reuse.
begin;
set local statement_timeout='15s';
do $$ begin if to_regprocedure('private.dungeon_reminder_slot_due_v2(text,smallint,smallint,smallint,timestamptz)') is not null or to_regprocedure('private.enqueue_dungeon_reminders_v2(timestamptz)') is not null then raise exception 'candidate_already_exists';end if;end $$;
create temporary table qa_prefs(account_id uuid primary key,enabled boolean,notifications_enabled boolean,time_zone text,dungeon_weekday smallint,dungeon_hour smallint,dungeon_minute smallint) on commit drop;
create temporary table qa_balances(account_id uuid primary key,charges smallint,weekly_used smallint,next_charge_at timestamptz,week_key date) on commit drop;
create temporary table qa_failures(account_id uuid,week_key date,used smallint) on commit drop;
create temporary table qa_inbox(account_id uuid,week_key date,charges_at_send smallint,weekly_remaining_at_send smallint,created_at timestamptz,kind text default 'weekly_dungeon_charges',unique(account_id,week_key,kind)) on commit drop;
CREATE OR REPLACE FUNCTION pg_temp.qa_budget(p_account_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_now timestamptz:=now();
 v_week date:=(date_trunc('week', now() at time zone 'UTC'))::date;
 v_charges integer:=3;
 v_weekly integer:=0;
 v_next timestamptz;
 v_stored_week date;
 v_restored integer;
 v_failed_weekly integer:=0;
begin
 if p_account_id is null then raise exception 'account_required';end if;
 select charges,weekly_used,next_charge_at,week_key
 into v_charges,v_weekly,v_next,v_stored_week
 from pg_temp.qa_balances where account_id=p_account_id;
 if not found then
  v_charges:=3;v_weekly:=0;v_next:=null;
 else
  if v_stored_week is distinct from v_week then v_weekly:=0;end if;
  if v_next is not null and v_now>=v_next and v_charges<3 then
   v_restored:=floor(extract(epoch from(v_now-v_next))/28800)::integer+1;
   v_charges:=least(3,v_charges+v_restored);
   v_next:=case when v_charges>=3 then null else v_next+v_restored*interval '8 hours' end;
  end if;
 end if;
 select used into v_failed_weekly from pg_temp.qa_failures where account_id=p_account_id and week_key=v_week;
 v_failed_weekly:=coalesce(v_failed_weekly,0);
 return jsonb_build_object(
  'charges',v_charges,'chargeCapacity',3,'weeklyRemaining',greatest(0,12-v_weekly),
  'weeklyCapacity',12,'failureConsolationRemaining',greatest(0,12-v_failed_weekly),'failureConsolationCapacity',12,'nextChargeAtMs',case when v_next is null then null else floor(extract(epoch from v_next)*1000)::bigint end
 );
end $function$;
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

-- REVIEW ONLY: separate worker candidate; no cron changes.
-- Requires local slot helper v2. Read canonical reward budget, not a second
-- implementation of charge refill/weekly reset. Deliberately retain balance
-- existence as a conservative eligibility gate until dungeon unlock parity
-- for accounts with no reward history is approved.
create or replace function private.enqueue_dungeon_reminders_v2(p_at timestamptz default now())
returns integer language plpgsql security definer set search_path='' as $$
declare v_count integer;
begin
 -- The authoritative budget uses transaction now(). Never mix historical or
 -- future scheduling timestamps with a current reward budget.
 if p_at is null or p_at is distinct from now() then raise exception 'current_transaction_time_required';end if;
 with scheduled as materialized (
   select pref.account_id,(date_trunc('week',p_at at time zone 'UTC'))::date as current_week
   from pg_temp.qa_prefs pref
   where pref.enabled and pref.notifications_enabled
     and exists(select 1 from pg_temp.qa_balances b where b.account_id=pref.account_id)
     and private.dungeon_reminder_slot_due_v2(pref.time_zone,pref.dungeon_weekday,pref.dungeon_hour,pref.dungeon_minute,p_at)
 ), budgets as materialized (
   select account_id,current_week,pg_temp.qa_budget(account_id) as budget
   from scheduled
 ), candidates as (
   select account_id,current_week,(budget->>'charges')::smallint as effective_charges,
     (budget->>'weeklyRemaining')::smallint as weekly_remaining
   from budgets
 )
 insert into pg_temp.qa_inbox(
  account_id,week_key,charges_at_send,weekly_remaining_at_send,created_at)
 select account_id,current_week,effective_charges,weekly_remaining,p_at from candidates
 where effective_charges between 1 and 3 and weekly_remaining between 1 and 12
 on conflict(account_id,week_key,kind) do nothing;
 get diagnostics v_count=row_count;
 return v_count;
end $$;
revoke all on function private.enqueue_dungeon_reminders_v2(timestamptz) from public,anon,authenticated;
grant execute on function private.enqueue_dungeon_reminders_v2(timestamptz) to service_role;

do $$
declare a uuid; k int; w date:=date_trunc('week',now() at time zone 'UTC')::date; local_at timestamp:=now() at time zone 'UTC'; d smallint:=extract(isodow from local_at)::smallint; h smallint:=extract(hour from local_at)::smallint;m smallint:=(floor(extract(minute from local_at)/15)*15)::smallint;expected jsonb;
begin
 for k in 1..10 loop
  a:=('00000000-0000-4000-8000-'||lpad(k::text,12,'0'))::uuid;
  insert into pg_temp.qa_prefs values(a,k<>5,k<>6,'UTC',case when k=7 then (d%7+1)::smallint else d end,h,m);
  if k<>8 then
   insert into pg_temp.qa_balances values(a,case when k in (2,4,9) then 0 else 2 end,case when k in (3,10) then 12 else 4 end,
    case when k=2 then now()-interval '16 hours' when k=4 then now()+interval '1 hour' when k=9 then now() else null end,case when k=10 then w-7 else w end);
  end if;
 end loop;
 if private.enqueue_dungeon_reminders_v2()<>4 then raise exception 'first_enqueue_count';end if;
 if private.enqueue_dungeon_reminders_v2()<>0 then raise exception 'duplicate_enqueue';end if;
 if (select count(*) from pg_temp.qa_inbox)<>4 then raise exception 'inbox_count';end if;
 for k in 1..10 loop
  a:=('00000000-0000-4000-8000-'||lpad(k::text,12,'0'))::uuid;
  expected:=pg_temp.qa_budget(a);
  if k in (1,2,9,10) then
   if not exists(select 1 from pg_temp.qa_inbox i where i.account_id=a and i.week_key=w and i.charges_at_send=(expected->>'charges')::smallint and i.weekly_remaining_at_send=(expected->>'weeklyRemaining')::smallint) then raise exception 'budget_parity_%',k;end if;
  elsif exists(select 1 from pg_temp.qa_inbox i where i.account_id=a) then raise exception 'ineligible_%',k;end if;
 end loop;
 begin perform private.enqueue_dungeon_reminders_v2(now()-interval '1 hour');raise exception 'historical_accepted';exception when others then if sqlerrm<>'current_transaction_time_required' then raise;end if;end;
end $$;
rollback;
select 'PASS: 10 worker fixtures; 4 canonical-budget rows; second enqueue zero; historical clock rejected' as result,to_regprocedure('private.enqueue_dungeon_reminders_v2(timestamptz)') is null and to_regclass('pg_temp.qa_inbox') is null as rehearsal_removed;
