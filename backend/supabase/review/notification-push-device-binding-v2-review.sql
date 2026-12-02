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
 if not exists(select 1 from auth.sessions s where s.id=p_session_id and s.user_id=p_account_id and (s.not_after is null or s.not_after>now()))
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
