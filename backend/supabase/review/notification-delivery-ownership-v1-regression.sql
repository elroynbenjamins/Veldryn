-- Staging-only rollback rehearsal. Uses two existing account identities only to satisfy the account FK; all reservation rows are synthetic and rolled back. No inbox or provider calls.
begin;
set local statement_timeout='15s';
do $$ begin
 if to_regclass('private.notification_delivery_claims_v1') is not null or to_regprocedure('private.reserve_notification_delivery_v1(uuid,text,date,uuid,bigint,text,uuid)') is not null then raise exception 'candidate_already_exists';end if;
 perform set_config('qa.delivery_account_a',(select id::text from auth.users order by id limit 1),true);
 perform set_config('qa.delivery_account_b',(select id::text from auth.users order by id offset 1 limit 1),true);
 if current_setting('qa.delivery_account_a',true) is null or current_setting('qa.delivery_account_b',true) is null or current_setting('qa.delivery_account_a')=current_setting('qa.delivery_account_b') then raise exception 'two_fixture_accounts_required';end if;
end $$;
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

do $$
begin
 if not (select relrowsecurity from pg_class where oid='private.notification_delivery_claims_v1'::regclass) then raise exception 'rls_missing';end if;
 if has_table_privilege('authenticated','private.notification_delivery_claims_v1','select,insert,update,delete') or has_table_privilege('anon','private.notification_delivery_claims_v1','select,insert,update,delete') or has_function_privilege('authenticated','private.reserve_notification_delivery_v1(uuid,text,date,uuid,bigint,text,uuid)','execute') or has_function_privilege('anon','private.reserve_notification_delivery_v1(uuid,text,date,uuid,bigint,text,uuid)','execute') then raise exception 'client_grant';end if;
 if has_table_privilege('service_role','private.notification_delivery_claims_v1','update,delete,truncate') then raise exception 'excess_service_grant';end if;
end $$;
set local role service_role;
do $$
declare a uuid:=current_setting('qa.delivery_account_a')::uuid; b uuid:=current_setting('qa.delivery_account_b')::uuid; c uuid:='00000000-0000-4000-8000-000000000001'; d uuid:='00000000-0000-4000-8000-000000000002'; i uuid:='00000000-0000-4000-8000-000000000003'; j uuid:='00000000-0000-4000-8000-000000000004'; w date:=date_trunc('week',now() at time zone 'UTC')::date; t bigint:=1796000000000;
begin
 if not private.reserve_notification_delivery_v1(a,'dungeon',w,null,null,'in_app',null) then raise exception 'first_dungeon';end if;
 if private.reserve_notification_delivery_v1(a,'dungeon',w,null,null,'native_push',i) then raise exception 'cross_channel_duplicate';end if;
 if private.reserve_notification_delivery_v1(a,'dungeon',w,null,null,'in_app',null) then raise exception 'same_channel_duplicate';end if;
 if not private.reserve_notification_delivery_v1(b,'dungeon',w,null,null,'native_push',i) then raise exception 'separate_account';end if;
 if private.reserve_notification_delivery_v1(b,'dungeon',w,null,null,'native_push',j) then raise exception 'second_installation';end if;
 if private.reserve_notification_delivery_v1(b,'dungeon',w,null,null,'in_app',null) then raise exception 'reverse_cross_channel';end if;
 if not private.reserve_notification_delivery_v1(a,'dungeon',w+7,null,null,'native_push',i) then raise exception 'new_week';end if;
 if not private.reserve_notification_delivery_v1(a,'afk',null,c,t,'native_push',i) then raise exception 'first_afk';end if;
 if private.reserve_notification_delivery_v1(a,'afk',null,c,t,'in_app',null) then raise exception 'duplicate_afk';end if;
 if not private.reserve_notification_delivery_v1(a,'afk',null,d,t,'in_app',null) then raise exception 'separate_character';end if;
 if not private.reserve_notification_delivery_v1(a,'afk',null,c,t+1000,'in_app',null) then raise exception 'new_claim_cycle';end if;
 begin perform private.reserve_notification_delivery_v1(a,'dungeon',w+1,null,null,'in_app',null);raise exception 'invalid_week_accepted';exception when invalid_parameter_value then null;end;
 begin perform private.reserve_notification_delivery_v1(a,'afk',null,c,null,'in_app',null);raise exception 'missing_cycle_accepted';exception when invalid_parameter_value then null;end;
 begin perform private.reserve_notification_delivery_v1(a,'dungeon',w,null,null,'native_push',null);raise exception 'missing_installation_accepted';exception when invalid_parameter_value then null;end;
 begin perform private.reserve_notification_delivery_v1(a,'dungeon',w,null,null,'in_app',i);raise exception 'unexpected_installation_accepted';exception when invalid_parameter_value then null;end;
 if (select count(*) from private.notification_delivery_claims_v1)<>6 then raise exception 'unexpected_ledger_count';end if;
end $$;
reset role;
rollback;
select 'PASS: 15 reservation scenarios; 6 unique logical reminders; protected grants and RLS' as result,to_regclass('private.notification_delivery_claims_v1') is null and to_regprocedure('private.reserve_notification_delivery_v1(uuid,text,date,uuid,bigint,text,uuid)') is null as rehearsal_removed;
