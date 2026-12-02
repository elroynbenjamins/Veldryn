-- REVIEW ONLY: no automatic migration or activation.
-- At-most-once presentation: the first successful claimant receives true.
-- A lost response or crash after settlement may suppress a reminder; never
-- retry with a different token or claim successful delivery without a receipt.
-- Existing v1/v2 void acknowledgments remain for compatibility, but the
-- custom client must use this new boolean contract exclusively.
create or replace function public.afk_reminder_claim_v3(
 p_expected_account_id uuid,p_character_id uuid,p_last_claim_at_ms bigint
) returns boolean language plpgsql security definer set search_path='' as $$
declare
 v_account uuid:=auth.uid();
 v_at timestamptz:=clock_timestamp();
 v_now_ms bigint:=floor(extract(epoch from v_at)*1000)::bigint;
 v_count integer;
begin
 if v_account is null then raise exception 'authentication_required'; end if;
 if p_expected_account_id is distinct from v_account then raise exception 'notification_account_mismatch' using errcode='42501';end if;
 if p_character_id is null or p_last_claim_at_ms is null or p_last_claim_at_ms<=0 then raise exception 'invalid_request' using errcode='22023';end if;
 -- The inbox row's conditional update is the single winner. PostgreSQL
 -- rechecks acknowledged_at after waiting on another claimant's row lock.
 update private.afk_reminder_inbox_v1 i set acknowledged_at=v_at
 where i.account_id=v_account and i.character_id=p_character_id
  and i.last_claim_at_ms=p_last_claim_at_ms and i.acknowledged_at is null
  and i.created_at>v_at-interval '36 hours'
  and exists (
   select 1 from public.dungeon_reminder_preferences_v1 p
   join private.afk_reminder_cap_snapshots_v1 c on c.account_id=p.account_id and c.character_id=i.character_id
   join public.online_game_states s on s.account_id=p.account_id and s.character_id=i.character_id
   where p.account_id=i.account_id and p.notifications_enabled and p.afk_enabled
    and not private.notification_quiet_now_v1(p.time_zone,p.quiet_enabled,v_at)
    and c.cap_hours=i.cap_hours
    and s.state->'character'->>'id'=i.character_id::text
    and pg_catalog.jsonb_typeof(s.state->'activity')='object'
    and case when (s.state->'activity'->>'lastClaimAtMs') ~ '^[0-9]{13}$'
      then (s.state->'activity'->>'lastClaimAtMs')::bigint=i.last_claim_at_ms else false end
    and v_now_ms>=i.last_claim_at_ms+i.cap_hours::bigint*3600000-p.afk_lead_minutes::bigint*60000
  );
 get diagnostics v_count=row_count;
 return v_count=1;
end $$;
revoke all on function public.afk_reminder_claim_v3(uuid,uuid,bigint) from public,anon,service_role;
grant execute on function public.afk_reminder_claim_v3(uuid,uuid,bigint) to authenticated;
