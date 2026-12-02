-- Review-only rollback rehearsal. Sessions are synthetic, account FK identities are from staging. No real device tokens, auth session writes or push traffic.
begin;
set local statement_timeout='15s';
do $$ begin
 if to_regclass('private.notification_push_devices_v2') is not null then raise exception 'candidate_exists';end if;
 perform set_config('qa.push_a',(select id::text from auth.users order by id limit 1),true);
 perform set_config('qa.push_b',(select id::text from auth.users order by id offset 1 limit 1),true);
 if current_setting('qa.push_a',true) is null or current_setting('qa.push_b',true) is null or current_setting('qa.push_a')=current_setting('qa.push_b') then raise exception 'two_accounts_required';end if;
end $$;
create temporary table qa_push_sessions(id uuid primary key,user_id uuid not null,not_after timestamptz) on commit drop;
insert into pg_temp.qa_push_sessions values
('00000000-0000-4000-8000-000000000001',current_setting('qa.push_a')::uuid,null),
('00000000-0000-4000-8000-000000000002',current_setting('qa.push_b')::uuid,null),
('00000000-0000-4000-8000-000000000003',current_setting('qa.push_a')::uuid,now()-interval '1 hour');
-- REVIEW ONLY: trusted-server device binding primitive, not a public registration API.
-- Native permission/installation proof and authenticated request handling must precede
-- calls. A token or installation UUID by itself is not proof of device ownership.
create table private.notification_push_devices_v2 (
 installation_id uuid primary key,
 account_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null,
 binding_version uuid not null default gen_random_uuid(),
 expo_push_token text unique,
 platform text not null check(platform in ('android','ios')),
 language text not null check(language in ('en','de','es','nl','it','fr','ru','tr')),
 active boolean not null default true,
 updated_at timestamptz not null default now(),
 check ((active and expo_push_token is not null) or (not active and expo_push_token is null)),
 check (expo_push_token is null or (length(expo_push_token)<=200 and expo_push_token ~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$'))
);
alter table private.notification_push_devices_v2 enable row level security;
revoke all on private.notification_push_devices_v2 from public,anon,authenticated,service_role;
-- A narrow service read is needed for dispatch; all writes use fenced functions.
grant select on private.notification_push_devices_v2 to service_role;
create index notification_push_active_account_v2 on private.notification_push_devices_v2(account_id) where active;

create function private.bind_notification_push_device_v2(
 p_account_id uuid,p_session_id uuid,p_installation_id uuid,p_expected_version uuid,
 p_token text,p_platform text,p_language text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_version uuid;
begin
 if p_account_id is null or p_session_id is null or p_installation_id is null
 or p_token is null or length(p_token)>200 or p_token !~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$'
 or p_platform is null or p_platform not in ('android','ios')
 or p_language is null or p_language not in ('en','de','es','nl','it','fr','ru','tr')
 then raise exception 'invalid_device_binding' using errcode='22023';end if;
 -- Live session ownership is verified at mutation time. Session is retained as
 -- an identifier even after logout so the inactive binding remains a fence.
 if not exists(select 1 from pg_temp.qa_push_sessions s where s.id=p_session_id and s.user_id=p_account_id and (s.not_after is null or s.not_after>now()))
 then raise exception 'device_session_invalid' using errcode='42501';end if;
 if p_expected_version is null then
  insert into private.notification_push_devices_v2(installation_id,account_id,session_id,expo_push_token,platform,language)
  values(p_installation_id,p_account_id,p_session_id,p_token,p_platform,p_language)
  on conflict(installation_id) do nothing returning binding_version into v_version;
 else
  update private.notification_push_devices_v2 d
  set account_id=p_account_id,session_id=p_session_id,binding_version=gen_random_uuid(),
   expo_push_token=p_token,platform=p_platform,language=p_language,active=true,updated_at=now()
  where d.installation_id=p_installation_id and d.binding_version=p_expected_version
   and (not d.active or (d.account_id=p_account_id and d.session_id=p_session_id))
  returning binding_version into v_version;
 end if;
 if v_version is null then raise exception 'device_binding_conflict' using errcode='40001';end if;
 return v_version;
end $$;
revoke all on function private.bind_notification_push_device_v2(uuid,uuid,uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function private.bind_notification_push_device_v2(uuid,uuid,uuid,uuid,text,text,text) to service_role;

-- Exact binding invalidation works after session revocation and cannot disable
-- a replacement registration. A separate verified logout/token-receipt handler
-- must supply the original binding identity, never an arbitrary client target.
create function private.retire_notification_push_device_v2(
 p_account_id uuid,p_session_id uuid,p_installation_id uuid,p_expected_version uuid
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_version uuid;
begin
 if p_account_id is null or p_session_id is null or p_installation_id is null or p_expected_version is null
 then raise exception 'invalid_device_retirement' using errcode='22023';end if;
 update private.notification_push_devices_v2 d set active=false,expo_push_token=null,binding_version=gen_random_uuid(),updated_at=now()
 where d.account_id=p_account_id and d.session_id=p_session_id and d.installation_id=p_installation_id
 and d.binding_version=p_expected_version and d.active returning binding_version into v_version;
 return v_version;
end $$;
revoke all on function private.retire_notification_push_device_v2(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.retire_notification_push_device_v2(uuid,uuid,uuid,uuid) to service_role;

do $$ begin
 if not (select relrowsecurity from pg_class where oid='private.notification_push_devices_v2'::regclass)
 or has_table_privilege('authenticated','private.notification_push_devices_v2','select,insert,update,delete')
 or has_table_privilege('anon','private.notification_push_devices_v2','select,insert,update,delete')
 or has_table_privilege('service_role','private.notification_push_devices_v2','insert,update,delete')
 or has_function_privilege('authenticated','private.bind_notification_push_device_v2(uuid,uuid,uuid,uuid,text,text,text)','execute')
 or has_function_privilege('anon','private.retire_notification_push_device_v2(uuid,uuid,uuid,uuid)','execute')
 then raise exception 'grant_fence_failed';end if;
end $$;
set local role service_role;
do $$
declare a uuid:=current_setting('qa.push_a')::uuid;b uuid:=current_setting('qa.push_b')::uuid;
 sa uuid:='00000000-0000-4000-8000-000000000001';sb uuid:='00000000-0000-4000-8000-000000000002'; sx uuid:='00000000-0000-4000-8000-000000000003';
 i uuid:='00000000-0000-4000-8000-000000000010';j uuid:='00000000-0000-4000-8000-000000000011';
 v1 uuid;v2 uuid;v3 uuid;v4 uuid;
begin
 v1:=private.bind_notification_push_device_v2(a,sa,i,null,'ExpoPushToken[qa_fixture_a]','ios','en');
 if v1 is null then raise exception 'new_binding';end if;
 begin perform private.bind_notification_push_device_v2(a,sb,j,null,'ExpoPushToken[qa_wrong]','ios','en');raise exception 'wrong_session_accepted';exception when insufficient_privilege then null;end;
 begin perform private.bind_notification_push_device_v2(a,sx,j,null,'ExpoPushToken[qa_expired]','ios','en');raise exception 'expired_session_accepted';exception when insufficient_privilege then null;end;
 begin perform private.bind_notification_push_device_v2(a,sa,i,null,'ExpoPushToken[qa_duplicate]','ios','en');raise exception 'duplicate_install_accepted';exception when serialization_failure then null;end;
 begin perform private.bind_notification_push_device_v2(b,sb,i,v1,'ExpoPushToken[qa_other]','android','nl');raise exception 'active_transfer_accepted';exception when serialization_failure then null;end;
 begin perform private.bind_notification_push_device_v2(b,sb,j,null,'ExpoPushToken[qa_fixture_a]','android','nl');raise exception 'token_collision_accepted';exception when unique_violation then null;end;
 v2:=private.bind_notification_push_device_v2(a,sa,i,v1,'ExpoPushToken[qa_fixture_b]','ios','en');
 if v2=v1 or v2 is null then raise exception 'rotation_failed';end if;
 if private.retire_notification_push_device_v2(a,sa,i,v1) is not null then raise exception 'stale_receipt_retired_new_token';end if;
 begin perform private.bind_notification_push_device_v2(a,sa,i,v1,'ExpoPushToken[qa_stale]','ios','en');raise exception 'stale_refresh_accepted';exception when serialization_failure then null;end;
 v3:=private.retire_notification_push_device_v2(a,sa,i,v2);
 if v3 is null or exists(select 1 from private.notification_push_devices_v2 where installation_id=i and (active or expo_push_token is not null)) then raise exception 'retirement_failed';end if;
 v4:=private.bind_notification_push_device_v2(b,sb,i,v3,'ExpoPushToken[qa_fixture_c]','android','nl');
 if v4 is null or v4=v3 then raise exception 'explicit_transfer_failed';end if;
 if private.retire_notification_push_device_v2(a,sa,i,v4) is not null then raise exception 'old_account_retired_new_binding';end if;
 if private.retire_notification_push_device_v2(a,sa,i,v2) is not null then raise exception 'old_version_retired_new_binding';end if;
 if not exists(select 1 from private.notification_push_devices_v2 where installation_id=i and account_id=b and session_id=sb and binding_version=v4 and active) then raise exception 'replacement_missing';end if;
 begin perform private.bind_notification_push_device_v2(b,sb,j,null,'not-a-token','android','nl');raise exception 'invalid_token_accepted';exception when invalid_parameter_value then null;end;
end $$;
reset role;
rollback;
select 'PASS: binding, rotation, stale retirement, explicit transfer, invalid session, duplicate token and privilege checks' as result,to_regclass('private.notification_push_devices_v2') is null and to_regprocedure('private.bind_notification_push_device_v2(uuid,uuid,uuid,uuid,text,text,text)') is null as rehearsal_removed;
