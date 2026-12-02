-- REVIEW ONLY: custom in-app dungeon claim; never deploy automatically.
-- Requires custom-dungeon-afk-reminders-v1-review.sql first.
-- Reuse the canonical pending reader and lock the exact current-week inbox row
-- before revalidating. An absent/retired row or ambiguous result cannot present.
-- Native delivery and old-client coexistence require separate release acceptance.
create or replace function public.dungeon_reminder_claim_v2(p_expected_account_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_account uuid:=auth.uid();
 v_week date:=(date_trunc('week',now() at time zone 'UTC'))::date;
 v_pending jsonb;
 v_count integer;
begin
 if v_account is null then raise exception 'authentication_required';end if;
 if p_expected_account_id is distinct from v_account then raise exception 'notification_account_mismatch' using errcode='42501';end if;
 -- Lock only this authenticated account's pending logical reminder.
 perform 1 from public.dungeon_reminder_inbox_v1
 where account_id=v_account and week_key=v_week and kind='weekly_dungeon_charges' and acknowledged_at is null
 for update;
 if not found then return null;end if;
 -- The custom pending reader rechecks preferences, quiet hours, current week
 -- and the canonical live reward budget after the row has been locked.
 v_pending:=public.dungeon_reminder_pending_v1();
 if v_pending is null or v_pending->>'weekKey' is distinct from v_week::text
  or not coalesce((v_pending->>'charges')::integer between 1 and 3,false)
  or not coalesce((v_pending->>'weeklyRemaining')::integer between 1 and 12,false)
 then return null;end if;
 update public.dungeon_reminder_inbox_v1 set acknowledged_at=now()
 where account_id=v_account and week_key=v_week and kind='weekly_dungeon_charges' and acknowledged_at is null;
 get diagnostics v_count=row_count;
 if v_count<>1 then return null;end if;
 return v_pending;
end $$;
revoke all on function public.dungeon_reminder_claim_v2(uuid) from public,anon,service_role;
grant execute on function public.dungeon_reminder_claim_v2(uuid) to authenticated;
