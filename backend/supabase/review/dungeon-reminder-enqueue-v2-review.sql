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
   from public.dungeon_reminder_preferences_v1 pref
   where pref.enabled and pref.notifications_enabled
     and exists(select 1 from public.coop_reward_charge_balances b where b.account_id=pref.account_id)
     and private.dungeon_reminder_slot_due_v2(pref.time_zone,pref.dungeon_weekday,pref.dungeon_hour,pref.dungeon_minute,p_at)
 ), budgets as materialized (
   select account_id,current_week,public.online_coop_reward_budget_server_v1(account_id) as budget
   from scheduled
 ), candidates as (
   select account_id,current_week,(budget->>'charges')::smallint as effective_charges,
     (budget->>'weeklyRemaining')::smallint as weekly_remaining
   from budgets
 )
 insert into public.dungeon_reminder_inbox_v1(
  account_id,week_key,charges_at_send,weekly_remaining_at_send,created_at)
 select account_id,current_week,effective_charges,weekly_remaining,p_at from candidates
 where effective_charges between 1 and 3 and weekly_remaining between 1 and 12
 on conflict(account_id,week_key,kind) do nothing;
 get diagnostics v_count=row_count;
 return v_count;
end $$;
revoke all on function private.enqueue_dungeon_reminders_v2(timestamptz) from public,anon,authenticated;
grant execute on function private.enqueue_dungeon_reminders_v2(timestamptz) to service_role;
