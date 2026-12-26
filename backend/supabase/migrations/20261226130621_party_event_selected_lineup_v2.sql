-- Private service-only selection. No live flags, event windows, historical rows or reward records are changed.
begin;

-- Companion identity comes from the actual assist installed on the engine actor. Old snapshots
-- have the same canonical companion tag even if they lack the new selection metadata.
create or replace function private.party_event_snapshot_companion_v2(p_snapshot jsonb)
returns text language sql immutable set search_path='' as $$
 select substring(t from 11) from jsonb_array_elements_text(
  case when jsonb_typeof(p_snapshot#>'{actor,tags}')='array' then p_snapshot#>'{actor,tags}' else '[]'::jsonb end) t
 where t like 'companion:%' order by t limit 1
$$;

create or replace function public.party_event_loadout_source_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_game public.online_game_states%rowtype;
 v_event private.party_weekly_event_instances_v2%rowtype;
 v_saved private.party_event_boss_loadouts_v2%rowtype;
 v_current boolean;
begin
 if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED'; end if;
 select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id and status='active';
 if not found or not exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=p_event_id and m.account_id=p_account_id)
 then raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;
 select exists(select 1 from public.party_members m where m.party_id=v_event.party_id and m.account_id=p_account_id and m.left_at is null) into v_current;
 select * into v_game from public.online_game_states where account_id=p_account_id;
 if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
 select * into v_saved from private.party_event_boss_loadouts_v2 where event_id=p_event_id and account_id=p_account_id;
 return jsonb_build_object('state',v_game.state,'revision',v_game.revision,'characterId',v_game.character_id,
  'ownedCharacterIds',(select coalesce(jsonb_agg(c.id order by c.id),'[]'::jsonb) from public.characters c where c.account_id=p_account_id),
  'savedHash',v_saved.snapshot_hash,'snapshot',v_saved.snapshot_json,'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,'currentMember',v_current,
  'locked',not v_current or now()<v_event.starts_at or exists(select 1 from private.party_event_boss_loadouts_v2 l where l.event_id=p_event_id and l.frozen_at is not null) or
   (not v_event.is_test and now()>=v_event.ends_at and v_saved.event_id is not null));
end $$;

-- Only the co-op service calls this projection. The controller returns display metadata, not
-- these raw frozen actors. Membership is durable for historical claims even after leaving.
create or replace function public.party_event_lineup_server_v2(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_event private.party_weekly_event_instances_v2%rowtype;
begin
 if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
 select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
 if not found or not (exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=p_event_id and m.account_id=p_account_id)
  or exists(select 1 from public.party_members m where m.party_id=v_event.party_id and m.account_id=p_account_id and m.left_at is null))
 then raise exception 'PARTY_EVENT_MEMBER_NOT_IN_PARTY';end if;
 return jsonb_build_object('locked',v_event.status<>'active' or now()>=v_event.ends_at,
  'members',(select coalesce(jsonb_agg(jsonb_build_object('accountId',m.account_id,'snapshot',l.snapshot_json) order by m.account_id),'[]'::jsonb)
   from private.party_weekly_event_members_v2 m left join private.party_event_boss_loadouts_v2 l
   on l.event_id=m.event_id and l.account_id=m.account_id where m.event_id=p_event_id));
end $$;

-- Serialized with supply writes and the finale lock. The account game row is locked before the
-- event; a second editor must see the latest saved selection or fail CAS, and different accounts
-- competing for one canonical companion can never both commit. No game state is written here.
create or replace function public.party_event_loadout_save_server_v2(
 p_event_id uuid,p_account_id uuid,p_character_id uuid,p_loadout_id text,p_revision integer,
 p_snapshot_hash text,p_snapshot jsonb,p_expected_snapshot_hash text,p_explicit boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_game public.online_game_states%rowtype;
 v_event private.party_weekly_event_instances_v2%rowtype;
 v_saved private.party_event_boss_loadouts_v2%rowtype;
 v_selection jsonb:=p_snapshot->'selection';
 v_companion text;
 v_class text;
 v_character jsonb;
 v_result jsonb;
 v_build_revision bigint;
begin
 if p_explicit is null or not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
 select * into v_game from public.online_game_states where account_id=p_account_id for update;
 if not found or v_game.revision<>p_revision then raise exception 'stale_state';end if;
 select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
 if not found or v_event.status<>'active' or now()<v_event.starts_at then raise exception 'PARTY_EVENT_LOADOUT_SAVE_CLOSED';end if;
 if not exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=p_event_id and m.account_id=p_account_id)
 then raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;
 perform 1 from public.party_members m where m.party_id=v_event.party_id and m.account_id=p_account_id and m.left_at is null for share;
 if not found then raise exception 'PARTY_EVENT_MEMBER_NOT_IN_PARTY';end if;
 select * into v_saved from private.party_event_boss_loadouts_v2 where event_id=p_event_id and account_id=p_account_id for update;
 if exists(select 1 from private.party_event_boss_loadouts_v2 l where l.event_id=p_event_id and l.frozen_at is not null) then raise exception 'PARTY_EVENT_LOADOUT_FROZEN';end if;
 if now()>=v_event.ends_at and not v_event.is_test and (p_explicit or v_saved.event_id is not null)
 then raise exception 'PARTY_EVENT_LOADOUT_SAVE_CLOSED';end if;
 select c.class_id into v_class from public.characters c where c.id=p_character_id and c.account_id=p_account_id;
 if not found then raise exception 'PARTY_EVENT_LOADOUT_NOT_OWNED';end if;
 select c into v_character from (
  select v_game.state->'character' c union all
  select e->'character' from jsonb_array_elements(case when jsonb_typeof(v_game.state->'otherCharacters')='array'
   then v_game.state->'otherCharacters' else '[]'::jsonb end) e
 ) chars where c->>'id'=p_character_id::text;
 if v_character is null or v_character->>'classId' is distinct from v_class then raise exception 'PARTY_EVENT_LOADOUT_NOT_OWNED';end if;
 if jsonb_typeof(v_selection) is distinct from 'object' or v_selection->>'characterId' is distinct from p_character_id::text
  or v_selection->>'classId' is distinct from v_class or v_selection->>'name' is distinct from p_snapshot#>>'{actor,name}'
  or v_selection->>'level' is distinct from p_snapshot#>>'{actor,level}'
  or coalesce(v_selection->>'loadoutId','current') is distinct from p_loadout_id
  or not(v_selection ? 'loadoutId' and v_selection ? 'companionId')
  or v_selection->>'role' is distinct from (case when v_class in ('IRONWARDEN','BASTION','DREADGUARD') then 'tank'
    when v_class in ('DAWNKEEPER','STONECALLER') then 'support' when v_class in ('WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER') then 'damage' end)
  or v_selection->>'role' is distinct from p_snapshot#>>'{actor,role}'
  or p_snapshot->>'classId' is distinct from v_class or p_snapshot#>>'{actor,classId}' is distinct from v_class
 then raise exception 'PARTY_EVENT_INVALID_FROZEN_SNAPSHOT';end if;
 if v_selection ? 'buildRevision' then
  select b.revision into v_build_revision from private.combat_v2_choice_loadouts_review_v1 b
  where b.account_id=p_account_id and b.character_id=p_character_id for share;
  if v_build_revision::text is distinct from v_selection->>'buildRevision' then raise exception 'stale_state';end if;
 end if;
 v_companion:=private.party_event_snapshot_companion_v2(p_snapshot);
 if v_companion is distinct from v_selection->>'companionId'
  or (select count(*) from jsonb_array_elements_text(case when jsonb_typeof(p_snapshot#>'{actor,tags}')='array'
     then p_snapshot#>'{actor,tags}' else '[]'::jsonb end) t where t like 'companion:%')>1
  or (v_companion is not null and (v_companion !~ '^[A-Z0-9_]{1,80}$' or
    not coalesce(v_game.state#>'{account,unlockedCombatCompanionIds}' ? v_companion,false)))
 then raise exception 'PARTY_EVENT_INVALID_FROZEN_SNAPSHOT';end if;
 if v_companion is not null and exists(select 1 from private.party_event_boss_loadouts_v2 l
  where l.event_id=p_event_id and l.account_id<>p_account_id and private.party_event_snapshot_companion_v2(l.snapshot_json)=v_companion)
 then raise exception 'PARTY_EVENT_COMPANION_ALREADY_SELECTED';end if;
 -- A retry with the exact same derived snapshot is a no-op, even when savedAtMs changes.
 if v_saved.event_id is not null and v_saved.revision=p_revision and
   (v_saved.snapshot_json-'savedAtMs'-'snapshotHash')=(p_snapshot-'savedAtMs'-'snapshotHash')
 then return jsonb_build_object('changed',false,'snapshotHash',v_saved.snapshot_hash);end if;
 if v_saved.snapshot_hash is distinct from p_expected_snapshot_hash then raise exception 'stale_state';end if;
 v_result:=private.party_event_boss_save_loadout_v2(p_event_id,p_account_id,p_character_id,p_loadout_id,p_revision,p_snapshot_hash,p_snapshot);
 return v_result||jsonb_build_object('changed',true);
end $$;

-- The old app still uses the same HTTP route, but an obsolete service bundle must not bypass
-- the transactional V2 authority. Existing historical fixture and reward reads stay unchanged.
revoke execute on function public.party_event_loadout_save_server_v1(uuid,uuid,uuid,text,integer,text,jsonb) from service_role;
revoke execute on function private.party_event_boss_save_loadout_v2(uuid,uuid,uuid,text,integer,text,jsonb) from service_role;
revoke all on function private.party_event_snapshot_companion_v2(jsonb),
 public.party_event_lineup_server_v2(uuid,uuid),
 public.party_event_loadout_save_server_v2(uuid,uuid,uuid,text,integer,text,jsonb,text,boolean)
 from public,anon,authenticated;
grant execute on function public.party_event_lineup_server_v2(uuid,uuid),
 public.party_event_loadout_save_server_v2(uuid,uuid,uuid,text,integer,text,jsonb,text,boolean) to service_role;

-- Read the selected character, even when its ordinary activity is gathering or another character
-- is active. The server build slot is keyed by the saved preset index, not its name or client stats.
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
  'classId',c.class_id,'characterLevel',c.level,'policyVersion',b.state->>'policyVersion',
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
revoke all on function public.party_event_read_selected_build_server_v2(uuid,uuid,bigint,integer) from public,anon,authenticated;
grant execute on function public.party_event_read_selected_build_server_v2(uuid,uuid,bigint,integer) to service_role;

-- A trail fight reserves the exact lineup for this fork and its tester attempt. A later
-- selection edit cannot alter a retry's actors, and a delayed worker cannot record over a rerun.
create table if not exists private.party_event_path_lineup_reservations_v2(
 event_id uuid not null references private.party_weekly_event_instances_v2(id) on delete cascade,
 day integer not null check(day between 1 and 6),
 attempt integer not null check(attempt>=0),
 source jsonb not null,
 primary key(event_id,day,attempt)
);
alter table private.party_event_path_lineup_reservations_v2 enable row level security;
revoke all on private.party_event_path_lineup_reservations_v2 from public,anon,authenticated,service_role;

-- Account deletion/test refund removes the saved actor; invalidate any pending copied roster
-- that mentions it. Already recorded reserves contain no actor data. No old rows are rewritten.
create or replace function private.party_event_prune_lineup_reservations_v2()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from private.party_event_path_lineup_reservations_v2 r where r.event_id=old.event_id
  and exists(select 1 from jsonb_array_elements(coalesce(r.source->'roster','[]'::jsonb)) m where m->>'accountId'=old.account_id::text);
 return old;
end $$;
revoke all on function private.party_event_prune_lineup_reservations_v2() from public,anon,authenticated,service_role;
drop trigger if exists party_event_prune_lineup_reservations_v2 on private.party_event_boss_loadouts_v2;
create trigger party_event_prune_lineup_reservations_v2 after delete on private.party_event_boss_loadouts_v2
 for each row execute function private.party_event_prune_lineup_reservations_v2();

create or replace function public.party_event_path_encounter_source_server_v2(p_event_id uuid,p_day integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_source jsonb;v_attempt integer;v_reserved jsonb;
begin
 perform 1 from private.party_weekly_event_instances_v2 where id=p_event_id for update;
 v_source:=public.party_event_path_encounter_source_server_v1(p_event_id,p_day);
 if v_source->>'pending' is distinct from 'true' then return v_source;end if;
 select coalesce((outcome->>'attempt')::integer,0) into v_attempt from private.party_event_path_forks_v1
 where event_id=p_event_id and day=p_day;
 select source into v_reserved from private.party_event_path_lineup_reservations_v2
 where event_id=p_event_id and day=p_day and attempt=v_attempt;
 if found then return v_reserved;end if;
 if exists(select 1 from jsonb_array_elements(v_source->'roster') r
  where private.party_event_snapshot_companion_v2(r) is not null
  group by private.party_event_snapshot_companion_v2(r) having count(*)>1)
  and exists(select 1 from jsonb_array_elements(v_source->'roster') r where r ? 'selection')
 then raise exception 'PARTY_EVENT_COMPANION_ALREADY_SELECTED';end if;
 v_source:=v_source||jsonb_build_object('lineupAttempt',v_attempt);
 insert into private.party_event_path_lineup_reservations_v2 values(p_event_id,p_day,v_attempt,v_source);
 return v_source;
end $$;

create or replace function public.party_event_path_encounter_record_server_v2(p_event_id uuid,p_day integer,p_lineup_attempt integer,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_attempt integer;v_result jsonb;
begin
 perform 1 from private.party_weekly_event_instances_v2 where id=p_event_id for update;
 select coalesce((outcome->>'attempt')::integer,0) into v_attempt from private.party_event_path_forks_v1
 where event_id=p_event_id and day=p_day;
 if v_attempt is distinct from p_lineup_attempt or not exists(select 1 from private.party_event_path_lineup_reservations_v2
  where event_id=p_event_id and day=p_day and attempt=p_lineup_attempt)
 then raise exception 'stale_state';end if;
 v_result:=public.party_event_path_encounter_record_server_v1(p_event_id,p_day,p_result);
 -- The stored replay is now authoritative; retain only a small idempotency marker.
 update private.party_event_path_lineup_reservations_v2 set source='{"pending":false}'::jsonb
 where event_id=p_event_id and day=p_day and attempt=p_lineup_attempt;
 return v_result;
end $$;

create or replace function public.party_event_finale_lock_server_v2(p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_locked jsonb;v_attempt integer;
begin
 v_locked:=public.party_event_finale_lock_server_v1(p_event_id);
 select attempt into v_attempt from private.party_weekly_event_instances_v2 where id=p_event_id;
 if exists(select 1 from jsonb_array_elements(v_locked->'roster') r
  where private.party_event_snapshot_companion_v2(r) is not null
  group by private.party_event_snapshot_companion_v2(r) having count(*)>1)
  and exists(select 1 from jsonb_array_elements(v_locked->'roster') r where r ? 'selection')
 then raise exception 'PARTY_EVENT_COMPANION_ALREADY_SELECTED';end if;
 return v_locked||jsonb_build_object('lineupAttempt',v_attempt);
end $$;

create or replace function public.party_event_finale_record_server_v2(p_event_id uuid,p_lineup_attempt integer,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_attempt integer;
begin
 select attempt into v_attempt from private.party_weekly_event_instances_v2 where id=p_event_id for update;
 if not found or v_attempt is distinct from p_lineup_attempt then raise exception 'stale_state';end if;
 return public.party_event_finale_record_server_v1(p_event_id,p_result);
end $$;
revoke execute on function public.party_event_path_encounter_source_server_v1(uuid,integer),
 public.party_event_path_encounter_record_server_v1(uuid,integer,jsonb),public.party_event_finale_lock_server_v1(uuid),
 public.party_event_finale_record_server_v1(uuid,jsonb) from service_role;
revoke all on function public.party_event_path_encounter_source_server_v2(uuid,integer),
 public.party_event_path_encounter_record_server_v2(uuid,integer,integer,jsonb),public.party_event_finale_lock_server_v2(uuid),
 public.party_event_finale_record_server_v2(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.party_event_path_encounter_source_server_v2(uuid,integer),
 public.party_event_path_encounter_record_server_v2(uuid,integer,integer,jsonb),public.party_event_finale_lock_server_v2(uuid),
 public.party_event_finale_record_server_v2(uuid,integer,jsonb) to service_role;

-- Consistent with existing honours: tiers, damage, earliest recorded result, stable ID.
create or replace function private.party_event_boss_rankings_v3(
  p_event_starts_at timestamptz,p_difficulty text,p_metric text,p_party_size smallint,p_limit integer,p_test boolean
) returns table(
  rank bigint,event_id uuid,party_id uuid,party_name text,family text,party_size smallint,tiers_cleared smallint,
  boss_damage numeric,team_support numeric,team_absorbed numeric,team_interrupts integer,score numeric
) language plpgsql stable security definer set search_path='' as $rankings$
begin
  if not exists(select 1 from private.party_event_leaderboard_gate_v2 where id=1 and enabled) then raise exception 'PARTY_EVENT_LEADERBOARDS_DISABLED';end if;
  if p_event_starts_at is null or p_difficulty is null or p_difficulty not in ('standard','veteran','heroic')
    or p_metric is null or p_metric not in ('damage','depth','support','shielding','mechanics')
    or (p_party_size is not null and p_party_size not between 2 and 4) or p_limit is null or p_limit not between 1 and 100 or p_test is null
  then raise exception 'PARTY_LEADERBOARD_INVALID_QUERY';end if;
  return query with scored as (
    select e.*,case p_metric when 'damage' then e.boss_damage when 'depth' then e.tiers_cleared::numeric
      when 'support' then e.team_healing+e.team_shielding when 'shielding' then e.team_shielding+e.team_absorbed
      else e.team_interrupts::numeric end as metric_score
    from private.party_event_boss_leaderboard_entries_v2 e
    where e.event_starts_at=p_event_starts_at and e.difficulty=p_difficulty and e.is_test=p_test
      and (p_party_size is null or e.party_size=p_party_size)
  ),ranked as (select s.*,row_number() over(order by s.tiers_cleared desc,s.boss_damage desc,s.recorded_at asc,s.event_id asc) as score_rank from scored s)
  select r.score_rank,r.event_id,r.party_id,r.party_name,r.family,r.party_size,r.tiers_cleared,r.boss_damage,
    r.team_healing+r.team_shielding,r.team_absorbed,r.team_interrupts,r.metric_score
  from ranked r order by r.score_rank limit p_limit;
end $rankings$;

commit;
