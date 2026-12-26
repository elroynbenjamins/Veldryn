-- New private versioned event opt-in. No rows enabled, no event or history rewritten.
begin;
create table if not exists private.party_event_formation_settings_v1(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
create table if not exists private.party_event_formation_strategy_v1(
 event_id uuid primary key references private.party_weekly_event_instances_v2(id) on delete cascade,
 formation_version text not null check(formation_version='party-event-formation-v1'),
 formation_seed bigint not null check(formation_seed between 0 and 9007199254740991),
 target_order text not null default 'healers_first' check(target_order in ('healers_first','buffers_first','damage_first','boss_first')),
 revision integer not null default 1 check(revision>=1),
 locked_at timestamptz
);
create table if not exists private.party_event_formation_intel_v1(
 event_id uuid not null references private.party_event_formation_strategy_v1(event_id) on delete cascade,
 day smallint not null check(day between 1 and 6),
 source text not null check(source in ('contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite','encounter_won','encounter_lost','elite_won','elite_lost')),
 primary key(event_id,day)
);
alter table private.party_event_formation_settings_v1 enable row level security;
alter table private.party_event_formation_strategy_v1 enable row level security;
alter table private.party_event_formation_intel_v1 enable row level security;
revoke all on private.party_event_formation_settings_v1,private.party_event_formation_strategy_v1,private.party_event_formation_intel_v1 from public,anon,authenticated,service_role;

-- Formation B is allowed only for explicitly selected testers and only after the owner independently
-- opts in. A deployment with the default legacy service cannot request this version.
create or replace function private.party_event_formation_available_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select private.party_event_open_for_v1(p_account_id) and private.party_event_testing_for_v1(p_account_id)
 and exists(select 1 from private.party_event_formation_settings_v1 where singleton and enabled)
$$;

create or replace function public.party_event_start_formation_server_v1(
 p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb,p_family text,p_formation_version text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_created jsonb;v_id uuid;
begin
 if p_formation_version is distinct from 'party-event-formation-v1' or not private.party_event_formation_available_v1(p_account_id)
 then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
 v_created:=public.party_event_start_server_v1(p_account_id,p_difficulty,p_seed,p_orders,p_family);
 v_id:=(v_created->>'eventId')::uuid;
 if v_id is null then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
 if v_created->>'alreadyCreated'='true' then
  if not exists(select 1 from private.party_event_formation_strategy_v1 where event_id=v_id and formation_version=p_formation_version)
  then raise exception 'PARTY_EVENT_FORMATION_ALREADY_LEGACY';end if;
 else
  insert into private.party_event_formation_strategy_v1(event_id,formation_version,formation_seed)
  select id,p_formation_version,seed from private.party_weekly_event_instances_v2 where id=v_id;
 end if;
 return v_created||jsonb_build_object('formationVersion',p_formation_version);
end $$;

-- Snapshot only the first actual resolution of a day's choice. Test replays, repeated votes,
-- and failed -> later won test reruns cannot manufacture additional intel. The original
-- reward, supply, preparation and replay rules stay in the existing path functions.
create or replace function private.party_event_formation_record_intel_v1()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_source text;
begin
 if new.status<>'resolved' or not exists(select 1 from private.party_event_formation_strategy_v1 where event_id=new.event_id) then return new;end if;
 if new.node in ('encounter','elite') then
  if new.outcome->>'pending'='true' then return new;end if;
  if new.outcome->>'fought'='true' then
   v_source:=new.node||case when new.outcome->>'won'='true' then '_won' else '_lost' end;
  else v_source:=new.node;end if;
 else v_source:=new.node;end if;
 insert into private.party_event_formation_intel_v1(event_id,day,source) values(new.event_id,new.day,v_source) on conflict do nothing;
 return new;
end $$;
drop trigger if exists party_event_formation_record_intel_v1 on private.party_event_path_forks_v1;
create trigger party_event_formation_record_intel_v1 after insert or update of status,node,outcome on private.party_event_path_forks_v1
 for each row execute function private.party_event_formation_record_intel_v1();

-- This response is service-role only. It contains the private seed for the canonical
-- server formation mapper; the HTTP controller projects knownEnemies and never sends it.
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
   'decidedPath',(select coalesce(jsonb_agg(i.source order by i.day),'[]'::jsonb) from private.party_event_formation_intel_v1 i where i.event_id=p_event_id)));
end $$;

create or replace function public.party_event_strategy_save_server_v1(
 p_account_id uuid,p_event_id uuid,p_target_order text,p_expected_revision integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_event private.party_weekly_event_instances_v2%rowtype;v_strategy private.party_event_formation_strategy_v1%rowtype;
begin
 if not private.party_event_formation_available_v1(p_account_id) then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
 if p_target_order is null or p_target_order not in ('healers_first','buffers_first','damage_first','boss_first')
   or p_expected_revision is null or p_expected_revision<1 then raise exception 'PARTY_EVENT_FORMATION_INVALID_STRATEGY';end if;
 select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
 if not found or v_event.status<>'active' or now()>=v_event.ends_at then raise exception 'PARTY_EVENT_STRATEGY_LOCKED';end if;
 if not exists(select 1 from private.party_weekly_event_members_v2 where event_id=p_event_id and account_id=p_account_id)
 then raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;
 perform 1 from public.parties p join public.party_members m on m.party_id=p.id
 where p.id=v_event.party_id and p.leader_account_id=p_account_id and m.account_id=p_account_id and m.left_at is null for share of p,m;
 if not found then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
 select * into v_strategy from private.party_event_formation_strategy_v1 where event_id=p_event_id for update;
 if not found then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
 if v_strategy.locked_at is not null then raise exception 'PARTY_EVENT_STRATEGY_LOCKED';end if;
 if v_strategy.target_order=p_target_order then return jsonb_build_object('changed',false,'revision',v_strategy.revision);end if;
 if v_strategy.revision<>p_expected_revision then raise exception 'stale_state';end if;
 update private.party_event_formation_strategy_v1 set target_order=p_target_order,revision=revision+1 where event_id=p_event_id returning * into v_strategy;
 return jsonb_build_object('changed',true,'revision',v_strategy.revision);
end $$;

create or replace function public.party_event_read_selected_build_server_v2(p_account_id uuid,p_character_id uuid,p_expected_version bigint,p_slot integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; slot integer:=p_slot;
begin
 if p_slot is not null and p_slot not in (0,1) then raise exception 'PARTY_EVENT_INVALID_SELECTION';end if;
 if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
 if slot is null then
  select coalesce((b.state#>>'{builds,selectedSlot}')::integer,0) into slot from private.combat_v2_choice_loadouts_review_v1 b
  where b.account_id=p_account_id and b.character_id=p_character_id;
  if slot is null or slot not in (0,1) then slot:=0;end if;
 end if;
 select jsonb_build_object('accountId',g.account_id,'characterId',c.id,'gameRevision',g.revision,'buildRevision',b.revision,
  'buildSlot',slot,'classId',c.class_id,'characterLevel',c.level,'policyVersion',b.state->>'policyVersion',
  'skills',case when (b.state#>'{builds,presets}') -> slot is not null and (b.state#>'{builds,presets}') -> slot <> 'null'::jsonb
    then ((b.state#>'{builds,presets}') -> slot -> 'selected') - 'equipment' else null end,
  'slotEmpty',coalesce((b.state#>'{builds,presets}') -> slot is null and (b.state#>'{trees}') -> slot is null,false),
  'nodes',case when b.revision is null then null
    when (b.state#>'{builds,presets}') -> slot is null then 'false'::jsonb
    when (b.state#>'{builds,presets}') -> slot = 'null'::jsonb and (b.state#>'{trees}') -> slot is null then null
    else (b.state#>'{trees}') -> slot end)
 into result from public.online_game_states g join public.characters c on c.account_id=g.account_id and c.id=p_character_id
 left join private.combat_v2_choice_loadouts_review_v1 b on b.character_id=c.id and b.account_id=c.account_id
 where g.account_id=p_account_id and g.revision=p_expected_version
  and (g.state#>>'{character,id}'=p_character_id::text and g.state#>>'{character,classId}'=c.class_id
   or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(g.state->'otherCharacters')='array'
    then g.state->'otherCharacters' else '[]'::jsonb end) e where e#>>'{character,id}'=p_character_id::text and e#>>'{character,classId}'=c.class_id));
 if result is null then raise exception 'stale_state';end if;
 return result;
end $$;

-- Only the real compiled B lane may accept a saved actor. A genuine absent custom skill
-- selection uses the authoritative default kit; a chosen skill build may never be silently
-- downgraded to the legacy class kit. The V2 save RPC already verifies game/build revision.
create or replace function private.party_event_formation_guard_loadout_v1()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_selection jsonb:=new.snapshot_json->'selection';v_build jsonb;v_slot integer;
begin
 if not exists(select 1 from private.party_event_formation_strategy_v1 where event_id=new.event_id) then return new;end if;
 if not(v_selection ? 'buildRevision' and v_selection ? 'buildSlot') or jsonb_typeof(v_selection->'buildSlot') is distinct from 'number'
  or (v_selection->>'buildSlot')::integer not in (0,1)
  or coalesce(v_selection->>'skillMode','') not in ('selected','default') then raise exception 'PARTY_EVENT_SELECTED_SKILLS_REQUIRED';end if;
 v_slot:=(v_selection->>'buildSlot')::integer;
 select state into v_build from private.combat_v2_choice_loadouts_review_v1
 where account_id=new.account_id and character_id=new.character_id;
 if v_selection->>'skillMode'='selected' then
  if jsonb_typeof(new.snapshot_json#>'{actor,combatV2}') is distinct from 'object' then raise exception 'PARTY_EVENT_SELECTED_SKILLS_REQUIRED';end if;
 elsif jsonb_typeof(new.snapshot_json#>'{actor,combatV2}')='object'
  or ((v_build#>'{builds,presets}') -> v_slot -> 'selected') is not null and ((v_build#>'{builds,presets}') -> v_slot -> 'selected')<>'null'::jsonb
 then raise exception 'PARTY_EVENT_SELECTED_SKILLS_REQUIRED';end if;
 return new;
end $$;
drop trigger if exists party_event_formation_guard_loadout_v1 on private.party_event_boss_loadouts_v2;
create trigger party_event_formation_guard_loadout_v1 before insert or update of snapshot_json on private.party_event_boss_loadouts_v2
 for each row execute function private.party_event_formation_guard_loadout_v1();

-- Final lock and order are one transaction under the event row. The original seed
-- is stored separately so a test rerun changes combat RNG, never hidden formation.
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
 update private.party_event_formation_strategy_v1 set locked_at=coalesce(locked_at,now()) where event_id=p_event_id;
 return v_locked||jsonb_build_object('formationStrategy',jsonb_build_object('formationVersion',v_strategy.formation_version,
  'targetOrder',v_strategy.target_order,'formationSeed',v_strategy.formation_seed));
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
  then raise exception 'PARTY_EVENT_FORMATION_INVALID_STRATEGY';end if;
 elsif p_result ? 'formationStrategy' then raise exception 'PARTY_EVENT_FORMATION_INVALID_STRATEGY';end if;
 return public.party_event_finale_record_server_v2(p_event_id,p_lineup_attempt,p_result);
end $$;

-- Keep old RPC callers from ever settling a versioned formation under the single-boss runtime.
revoke execute on function public.party_event_finale_lock_server_v2(uuid),public.party_event_finale_record_server_v2(uuid,integer,jsonb) from service_role;
revoke all on function private.party_event_formation_available_v1(uuid),private.party_event_formation_record_intel_v1(),
 private.party_event_formation_guard_loadout_v1(),public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text),
 public.party_event_formation_status_server_v1(uuid,uuid),public.party_event_strategy_save_server_v1(uuid,uuid,text,integer),
 public.party_event_finale_lock_server_v3(uuid),public.party_event_finale_record_server_v3(uuid,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text),
 public.party_event_formation_status_server_v1(uuid,uuid),public.party_event_strategy_save_server_v1(uuid,uuid,text,integer),
 public.party_event_finale_lock_server_v3(uuid),public.party_event_finale_record_server_v3(uuid,integer,jsonb) to service_role;
commit;
