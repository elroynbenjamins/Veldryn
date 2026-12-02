-- REVIEW ONLY: shared delivery ownership foundation, not a dispatcher.
-- Caller must validate session/eligibility and reserve in the same transaction
-- as the channel-specific claim/outbox insertion. Never expose this primitive
-- to player clients. Reservation means ownership, not actual delivery.
create table private.notification_delivery_claims_v1 (
 account_id uuid not null references auth.users(id) on delete cascade,
 kind text not null,
 week_key date,
 character_id uuid,
 last_claim_at_ms bigint,
 channel text not null,
 installation_id uuid,
 reserved_at timestamptz not null default now(),
 constraint notification_claim_identity_v1 check (
  (kind='dungeon' and week_key is not null and extract(isodow from week_key)=1
   and character_id is null and last_claim_at_ms is null)
  or
  (kind='afk' and week_key is null and character_id is not null
   and last_claim_at_ms is not null and last_claim_at_ms between 1500000000000 and 9999999999999)
 ),
 constraint notification_claim_channel_v1 check (
  (channel='in_app' and installation_id is null)
  or (channel='native_push' and installation_id is not null)
 ),
 unique nulls not distinct(account_id,kind,week_key,character_id,last_claim_at_ms)
);
alter table private.notification_delivery_claims_v1 enable row level security;
revoke all on private.notification_delivery_claims_v1 from public,anon,authenticated,service_role;
grant insert,select on private.notification_delivery_claims_v1 to service_role;
create index notification_claim_reserved_at_v1 on private.notification_delivery_claims_v1(reserved_at);
create function private.reserve_notification_delivery_v1(
 p_account_id uuid,p_kind text,p_week_key date,p_character_id uuid,
 p_last_claim_at_ms bigint,p_channel text,p_installation_id uuid
) returns boolean language plpgsql security invoker set search_path='' as $$
declare v_count integer;
begin
 -- Explicitly reject malformed requests even when their logical key exists.
 if p_account_id is null or p_kind is null or p_channel is null
 or not coalesce(
  (p_kind='dungeon' and p_week_key is not null and extract(isodow from p_week_key)=1 and p_character_id is null and p_last_claim_at_ms is null)
  or (p_kind='afk' and p_week_key is null and p_character_id is not null and p_last_claim_at_ms between 1500000000000 and 9999999999999),false)
 or not ((p_channel='in_app' and p_installation_id is null) or (p_channel='native_push' and p_installation_id is not null))
 then raise exception 'invalid_notification_delivery_identity' using errcode='22023';end if;
 insert into private.notification_delivery_claims_v1(account_id,kind,week_key,character_id,last_claim_at_ms,channel,installation_id)
 values(p_account_id,p_kind,p_week_key,p_character_id,p_last_claim_at_ms,p_channel,p_installation_id)
 on conflict(account_id,kind,week_key,character_id,last_claim_at_ms) do nothing;
 get diagnostics v_count=row_count;
 return v_count=1;
end $$;
revoke all on function private.reserve_notification_delivery_v1(uuid,text,date,uuid,bigint,text,uuid) from public,anon,authenticated,service_role;
grant execute on function private.reserve_notification_delivery_v1(uuid,text,date,uuid,bigint,text,uuid) to service_role;
