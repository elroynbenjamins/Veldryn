-- REVIEW ONLY: separate worker candidate; no cron changes.
-- Requires slot helper v2 and reviewed current reward budget parity.
-- Existing inbox uniqueness remains authoritative. Quiet hours defer display,
-- not enqueueing; current-week inbox read revalidates real reward budget.
create or replace function private.enqueue_dungeon_reminders_v2(p_at timestamptz default now())
returns integer language plpgsql security definer set search_path='' as $$
declare v_count integer;
begin
 if p_at is null then raise exception 'invalid_timestamp';end if;
 with eligible as (
   select pref.account_id,b.week_key,b.weekly_used,
    least(3,b.charges+case when b.next_charge_at is not null and b.charges<3
      and p_at>=b.next_charge_at
      then floor(extract(epoch from(p_at-b.next_charge_at))/28800)::integer+1
      else 0 end)::smallint as effective_charges,
    (date_trunc('week',p_at at time zone 'UTC'))::date as current_week
   from public.dungeon_reminder_preferences_v1 pref
   join public.coop_reward_charge_balances b on b.account_id=pref.account_id
   where pref.enabled and pref.notifications_enabled
     and private.dungeon_reminder_slot_due_v2(pref.time_zone,pref.dungeon_weekday,pref.dungeon_hour,pref.dungeon_minute,p_at)
 ), candidates as (
  select account_id,current_week,effective_charges,
    (12-case when week_key=current_week then weekly_used else 0 end)::smallint as weekly_remaining
  from eligible
 )
 insert into public.dungeon_reminder_inbox_v1(
  account_id,week_key,charges_at_send,weekly_remaining_at_send,created_at)
 select account_id,current_week,effective_charges,weekly_remaining,p_at from candidates
 where effective_charges>0 and weekly_remaining>0
 on conflict(account_id,week_key,kind) do nothing;
 get diagnostics v_count=row_count;
 return v_count;
end $$;
revoke all on function private.enqueue_dungeon_reminders_v2(timestamptz) from public,anon,authenticated;
grant execute on function private.enqueue_dungeon_reminders_v2(timestamptz) to service_role;

