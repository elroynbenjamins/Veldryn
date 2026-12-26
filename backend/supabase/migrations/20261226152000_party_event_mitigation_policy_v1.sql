-- Private, prospective B mitigation policy only; never backfill existing events.
begin;
alter table private.party_event_formation_settings_v1 add column if not exists mitigation_enabled boolean not null default false;
alter table private.party_event_formation_strategy_v1 add column if not exists mitigation_policy text check(mitigation_policy='party-event-mitigation-v1');

-- Only new event creation may reserve this generation. Updating strategy/revision
-- or changing the private option later cannot change a previously started event.
create or replace function private.party_event_reserve_mitigation_policy_v1()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if new.mitigation_policy is distinct from old.mitigation_policy then raise exception 'PARTY_EVENT_MITIGATION_IMMUTABLE';end if;
  return new;
 end if;
 new.mitigation_policy:=case when exists(select 1 from private.party_event_formation_settings_v1 where singleton and enabled and mitigation_enabled) then 'party-event-mitigation-v1' else null end;
 return new;
end $$;
drop trigger if exists party_event_reserve_mitigation_policy_v1 on private.party_event_formation_strategy_v1;
create trigger party_event_reserve_mitigation_policy_v1 before insert or update of mitigation_policy on private.party_event_formation_strategy_v1
 for each row execute function private.party_event_reserve_mitigation_policy_v1();

-- The service freezes canonical finite fractions from the actual selected
-- equipment/tree. This database fence validates structure and policy; the
-- existing revision/custody and snapshot hash are still enforced by the service.
create or replace function private.party_event_valid_mitigation_snapshot_v1(p_snapshot jsonb,p_policy text)
returns boolean language plpgsql immutable set search_path='' as $$
declare v_stats jsonb:=p_snapshot->'partyEventMitigation';
begin
 if p_policy is null then return not (p_snapshot ? 'partyEventMitigation');end if;
 if p_policy is distinct from 'party-event-mitigation-v1' or jsonb_typeof(v_stats) is distinct from 'object'
  or v_stats->>'policy' is distinct from p_policy or (select count(*) from jsonb_object_keys(v_stats))<>3
  or jsonb_typeof(v_stats->'ward') is distinct from 'number' or jsonb_typeof(v_stats->'penetration') is distinct from 'number'
 then return false;end if;
 return (v_stats->>'ward')::numeric between 0 and 1 and (v_stats->>'penetration')::numeric between 0 and 1;
end $$;
create or replace function private.party_event_guard_mitigation_loadout_v1()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_policy text;
begin
 select mitigation_policy into v_policy from private.party_event_formation_strategy_v1 where event_id=new.event_id;
 if not private.party_event_valid_mitigation_snapshot_v1(new.snapshot_json,v_policy) then raise exception 'PARTY_EVENT_INVALID_MITIGATION_SNAPSHOT';end if;
 return new;
end $$;
drop trigger if exists party_event_guard_mitigation_loadout_v1 on private.party_event_boss_loadouts_v2;
create trigger party_event_guard_mitigation_loadout_v1 before insert or update of snapshot_json on private.party_event_boss_loadouts_v2
 for each row execute function private.party_event_guard_mitigation_loadout_v1();

create or replace function public.party_event_formation_status_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_event private.party_weekly_event_instances_v2%rowtype;
 v_strategy private.party_event_formation_strategy_v1%rowtype;
 v_available boolean:=private.party_event_formation_available_v1(p_account_id);
begin
 if not private.party_event_open_for_v1(p_account_id) then return jsonb_build_object('formationAvailable',false,'strategy',null);end if;
 if p_event_id is null then return jsonb_build_object('formationAvailable',v_available,'strategy',null);end if;
 select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
 if not found or not (exists(select 1 from private.party_weekly_event_members_v2 where event_id=p_event_id and account_id=p_account_id)
   or exists(select 1 from public.party_members where party_id=v_event.party_id and account_id=p_account_id and left_at is null))
 then raise exception 'PARTY_EVENT_MEMBER_NOT_IN_PARTY';end if;
 select * into v_strategy from private.party_event_formation_strategy_v1 where event_id=p_event_id;
 if not found then return jsonb_build_object('formationAvailable',v_available,'strategy',null);end if;
 return jsonb_build_object('formationAvailable',v_available,'strategy',jsonb_build_object(
   'version',v_strategy.formation_version,'targetOrder',v_strategy.target_order,'revision',v_strategy.revision,
   'family',v_event.family,'seed',v_strategy.formation_seed,
   'canEdit',v_available and v_event.status='active' and now()<v_event.ends_at and v_strategy.locked_at is null
    and exists(select 1 from public.parties p join public.party_members m on m.party_id=p.id
      where p.id=v_event.party_id and p.leader_account_id=p_account_id and m.account_id=p_account_id and m.left_at is null)
    and exists(select 1 from private.party_weekly_event_members_v2 where event_id=p_event_id and account_id=p_account_id),
   'decidedPath',(select coalesce(jsonb_agg(i.source order by i.day),'[]'::jsonb) from private.party_event_formation_intel_v1 i where i.event_id=p_event_id))
   ||case when v_strategy.mitigation_policy is null then '{}'::jsonb else jsonb_build_object('mitigationPolicy',v_strategy.mitigation_policy) end);
end $$;

create or replace function public.party_event_finale_lock_server_v3(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_locked jsonb;v_strategy private.party_event_formation_strategy_v1%rowtype;
begin
 v_locked:=public.party_event_finale_lock_server_v2(p_event_id);
 select * into v_strategy from private.party_event_formation_strategy_v1 where event_id=p_event_id for update;
 if not found then return v_locked;end if;
 if jsonb_array_length(v_locked->'roster')<>(select count(*) from private.party_weekly_event_members_v2 where event_id=p_event_id)
 then raise exception 'PARTY_EVENT_INSUFFICIENT_SAVED_LOADOUTS';end if;
 if exists(select 1 from jsonb_array_elements(v_locked->'roster') r where coalesce(r#>>'{selection,skillMode}','') not in ('selected','default'))
 then raise exception 'PARTY_EVENT_SELECTED_SKILLS_REQUIRED';end if;
 if exists(select 1 from jsonb_array_elements(v_locked->'roster') r where not private.party_event_valid_mitigation_snapshot_v1(r,v_strategy.mitigation_policy))
 then raise exception 'PARTY_EVENT_INVALID_MITIGATION_SNAPSHOT';end if;
 update private.party_event_formation_strategy_v1 set locked_at=coalesce(locked_at,now()) where event_id=p_event_id;
 return v_locked||jsonb_build_object('formationStrategy',jsonb_build_object('formationVersion',v_strategy.formation_version,
  'targetOrder',v_strategy.target_order,'formationSeed',v_strategy.formation_seed)
   ||case when v_strategy.mitigation_policy is null then '{}'::jsonb else jsonb_build_object('mitigationPolicy',v_strategy.mitigation_policy) end);
end $$;
create or replace function public.party_event_finale_record_server_v3(p_event_id uuid,p_lineup_attempt integer,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_strategy private.party_event_formation_strategy_v1%rowtype;
begin
 perform 1 from private.party_weekly_event_instances_v2 where id=p_event_id for update;
 select * into v_strategy from private.party_event_formation_strategy_v1 where event_id=p_event_id;
 if found then
  if v_strategy.locked_at is null or p_result#>>'{formationStrategy,formationVersion}' is distinct from v_strategy.formation_version
   or p_result#>>'{formationStrategy,targetOrder}' is distinct from v_strategy.target_order
   or (p_result#>'{formationStrategy}') ? 'formationSeed'
   or p_result#>>'{formationStrategy,mitigationPolicy}' is distinct from v_strategy.mitigation_policy
   or (v_strategy.mitigation_policy is null and (p_result#>'{formationStrategy}') ? 'mitigationPolicy')
  then raise exception 'PARTY_EVENT_FORMATION_INVALID_STRATEGY';end if;
 elsif p_result ? 'formationStrategy' then raise exception 'PARTY_EVENT_FORMATION_INVALID_STRATEGY';end if;
 return public.party_event_finale_record_server_v2(p_event_id,p_lineup_attempt,p_result);
end $$;

-- Replaced RPCs retain existing service-only grants; new helpers are private.
revoke all on function private.party_event_reserve_mitigation_policy_v1(),private.party_event_valid_mitigation_snapshot_v1(jsonb,text),private.party_event_guard_mitigation_loadout_v1() from public,anon,authenticated,service_role;
commit;
