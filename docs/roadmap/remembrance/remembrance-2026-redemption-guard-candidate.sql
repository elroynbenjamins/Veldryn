-- REVIEW CANDIDATE. Install only after explicit release approval.
-- Unchanged/absent 2026 ledger is a no-op; no reward or event activation.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
create function private.remembrance_receipt_kind_2026(p_id text)
returns text language sql immutable set search_path='' as $$
 select case
 when p_id in ('EVT_PET_013','EVT_PET_014','EVT_PET_015','EVT_PET_017') then 'pet'
 when p_id in ('EVT_UNIT_007','EVT_UNIT_008','EVT_UNIT_011','EVT_UNIT_009','EVT_UNIT_012','EVT_UNIT_013') then 'companion'
 when p_id in ('emote_lantern_watch','emote_laughing_crow','emote_veil_salute','emote_candle_circle','emote_sleeping_scarecrow','emote_snowbell_ring','emote_frostfall_wave','emote_aurora_chime','emote_cozy_hearth','emote_snowball_attack') then 'emote'
 end
$$;
create function private.remembrance_receipt_source_2026(p_id text)
returns text language sql immutable set search_path='' as $$
 select case
 when p_id in ('EVT_PET_013','EVT_PET_014','EVT_UNIT_007','EVT_UNIT_008','EVT_UNIT_011','emote_lantern_watch','emote_laughing_crow','emote_veil_salute','emote_candle_circle','emote_sleeping_scarecrow') then 'EVT_ANNUAL_010_2026'
 when p_id in ('EVT_PET_015','EVT_PET_017','EVT_UNIT_009','EVT_UNIT_012','EVT_UNIT_013','emote_snowbell_ring','emote_frostfall_wave','emote_aurora_chime','emote_cozy_hearth','emote_snowball_attack') then 'EVT_ANNUAL_012_2026'
 end
$$;
create function private.guard_remembrance_redemption_2026()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 before_rows jsonb:='[]'::jsonb; after_rows jsonb;
 added jsonb; reward_id text; reward_kind text; source_id text; owned_key text;
 receipt_at timestamptz; at_time timestamptz; used integer; max_count integer; n integer;
begin
 if tg_op='UPDATE' then
  before_rows:=coalesce(old.state#>'{account,remembranceRedemptionsByYear,2026}','[]'::jsonb);
 end if;
 after_rows:=coalesce(new.state#>'{account,remembranceRedemptionsByYear,2026}','[]'::jsonb);
 if before_rows=after_rows then return new;end if;
 -- Fail closed on tampering, deletion, rewriting, malformed or multi-grant saves.
 if jsonb_typeof(before_rows)<>'array' or jsonb_typeof(after_rows)<>'array' then raise exception 'remembrance_invalid_ledger';end if;
 n:=jsonb_array_length(after_rows);
 if n<1 or n>4 or n<>jsonb_array_length(before_rows)+1
  or (after_rows-(n-1)) is distinct from before_rows then raise exception 'remembrance_invalid_ledger';end if;
 added:=after_rows->(n-1);
 if jsonb_typeof(added)<>'object' then raise exception 'remembrance_invalid_ledger';end if;
 if (select count(*) from jsonb_object_keys(added))<>2
  or jsonb_typeof(added->'rewardId') is distinct from 'string'
  or jsonb_typeof(added->'redeemedAtMs') is distinct from 'number'
  or coalesce(added->>'redeemedAtMs','') !~ '^[0-9]{1,16}$'
 then raise exception 'remembrance_invalid_ledger';end if;
 reward_id:=added->>'rewardId';
 reward_kind:=private.remembrance_receipt_kind_2026(reward_id);
 source_id:=private.remembrance_receipt_source_2026(reward_id);
 if reward_kind is null or source_id is null then raise exception 'remembrance_ineligible_reward';end if;
 if exists(select 1 from jsonb_array_elements(before_rows) a where a->>'rewardId'=reward_id) then raise exception 'remembrance_invalid_ledger';end if;
 select count(*) into used from jsonb_array_elements(before_rows) a where private.remembrance_receipt_kind_2026(a->>'rewardId')=reward_kind;
 max_count:=case when reward_kind='emote' then 2 else 1 end;
 if used>=max_count then raise exception 'remembrance_spent';end if;
 -- Serialize with the operator close/disable row. NOWAIT prevents waiting on
 -- unrelated work and a stale event projection is never enough to grant.
 perform 1 from public.live_events where event_id='EVT_ANNUAL_001_2026'
  and enabled and starts_at='2026-12-29 00:00+00'::timestamptz
  and ends_at='2027-01-05 00:00+00'::timestamptz
  and grace_ends_at='2027-01-08 00:00+00'::timestamptz for share nowait;
 if not found then raise exception 'remembrance_closed';end if;
 at_time:=clock_timestamp();
 if at_time<'2026-12-29 00:00+00'::timestamptz or at_time>='2027-01-08 00:00+00'::timestamptz then raise exception 'remembrance_closed';end if;
 if (added->>'redeemedAtMs')::numeric<extract(epoch from timestamptz '2026-12-29 00:00+00')*1000
  or (added->>'redeemedAtMs')::numeric>=extract(epoch from timestamptz '2027-01-08 00:00+00')*1000
  or (added->>'redeemedAtMs')::numeric>floor(extract(epoch from at_time)*1000)
 then raise exception 'remembrance_invalid_ledger';end if;
 receipt_at:=to_timestamp((added->>'redeemedAtMs')::numeric/1000);
 if not exists(select 1 from auth.users u where u.id=new.account_id and u.created_at<timestamptz '2027-01-01 00:00+00'
  and u.created_at<=receipt_at and private.remembrance_eligible_receipt_account_2026(u.id)) then raise exception 'remembrance_ineligible';end if;
 if not exists(select 1 from private.remembrance_release_attestations_2026 a
  where a.event_id='EVT_ANNUAL_001_2026' and a.actual_release_at>=timestamptz '2026-12-29 00:00+00'
  and a.actual_release_at<timestamptz '2027-01-05 00:00+00'
  and a.actual_release_at<=receipt_at and a.verified_at<=at_time)
 or not exists(select 1 from private.remembrance_release_attestations_2026 a
  where a.event_id=source_id and a.actual_release_at<=receipt_at and a.verified_at<=at_time
  and ((source_id='EVT_ANNUAL_010_2026' and a.actual_release_at>=timestamptz '2026-10-10 00:00+00' and a.actual_release_at<timestamptz '2026-11-03 00:00+00')
   or (source_id='EVT_ANNUAL_012_2026' and a.actual_release_at>=timestamptz '2026-12-03 00:00+00' and a.actual_release_at<timestamptz '2026-12-27 00:00+00')))
 then raise exception 'remembrance_unavailable';end if;
 owned_key:=case reward_kind when 'pet' then 'unlockedCosmeticPetIds' when 'companion' then 'unlockedCombatCompanionIds' else 'unlockedEmoteIds' end;
 if not coalesce((new.state#>array['account',owned_key]) ? reward_id,false) then raise exception 'remembrance_grant_failed';end if;
 if tg_op='UPDATE' and coalesce((old.state#>array['account',owned_key]) ? reward_id,false) then raise exception 'remembrance_owned';end if;
 return new;
end $$;
revoke all on function private.remembrance_receipt_kind_2026(text),private.remembrance_receipt_source_2026(text),private.guard_remembrance_redemption_2026() from public,anon,authenticated,service_role;
create trigger remembrance_redemption_2026_guard before insert or update of state on public.online_game_states
 for each row execute function private.guard_remembrance_redemption_2026();
comment on function private.guard_remembrance_redemption_2026() is 'remembrance-2026-append-only-voucher-guard-v1';
commit;
