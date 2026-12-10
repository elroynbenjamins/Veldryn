-- Solo progression pacing: protect the existing rapid deterministic settlement
-- without waiting for the entire simulated encounter before revealing its replay.
begin;

create table private.solo_dungeon_progression_gate_v1 (
 account_id uuid primary key references auth.users(id) on delete cascade,
 next_choice_at timestamptz not null
);
alter table private.solo_dungeon_progression_gate_v1 enable row level security;
revoke all on private.solo_dungeon_progression_gate_v1 from public, anon, authenticated, service_role;

-- A conservative minimum independent of the client, replay speed, and reduced
-- motion. This is NOT a second full-duration battle timer. The approved fastest
-- normal replay has a 130ms minimum per cue at 2x; cap the raw cue count at the
-- public projection's 48-cue limit. Short/missing-cue encounters still wait 3s.
create function private.solo_dungeon_minimum_pause_ms_v1(p_result jsonb)
returns integer language sql immutable set search_path = pg_catalog as $$
 select greatest(3000, 500 + 130 * greatest(0,
  case when jsonb_typeof(p_result->'replayCues')='array'
   then least(48,jsonb_array_length(p_result->'replayCues')) else 0 end - 1))
$$;
revoke all on function private.solo_dungeon_minimum_pause_ms_v1(jsonb) from public, anon, authenticated, service_role;

-- Existing progression transactions lock the run before reaching these
-- triggers. Serialize the account deadline as well, including across runs.
create function private.assert_solo_dungeon_progression_due_v1(p_account uuid, p_run uuid)
returns void language plpgsql security definer set search_path = pg_catalog as $$
declare v_due timestamptz;
begin
 if p_account is null then raise exception 'invalid_solo_dungeon_controller'; end if;
 insert into private.solo_dungeon_progression_gate_v1(account_id,next_choice_at)
 values(p_account,'-infinity') on conflict(account_id) do nothing;
 select next_choice_at into v_due from private.solo_dungeon_progression_gate_v1
  where account_id=p_account for update;
 if v_due>clock_timestamp() then
  -- PostgreSQL logs survive the rejected transaction; do not write an audit
  -- row that would roll back along with the unauthorized progression.
  raise log 'solo_dungeon_progression_early run=% remaining_ms=%',
   p_run,ceil(extract(epoch from (v_due-clock_timestamp()))*1000);
  raise exception 'node_resolving' using errcode='P0001';
 end if;
end $$;
revoke all on function private.assert_solo_dungeon_progression_due_v1(uuid,uuid) from public, anon, authenticated, service_role;

-- Q-Mode queues one durable job for the next node in the same transaction
-- as its versioned transition and request receipt. A rejected job insertion
-- rolls back all three, and never starts or awards a new encounter.
create function private.guard_solo_dungeon_due_job_v1()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare v_account uuid;
begin
 if new.job_kind <> 'qmode_node' then return new; end if;
 select controller_account_id into v_account from public.expedition_runs
  where id=new.resource_id::uuid and coop_mode='qmode';
 if not found then raise exception 'invalid_solo_dungeon_run'; end if;
 perform private.assert_solo_dungeon_progression_due_v1(v_account,new.resource_id::uuid);
 return new;
end $$;
revoke all on function private.guard_solo_dungeon_due_job_v1() from public, anon, authenticated, service_role;
create trigger guard_solo_dungeon_due_job_v1
 before insert on public.coop_due_jobs for each row
 when (new.job_kind='qmode_node') execute function private.guard_solo_dungeon_due_job_v1();

-- Event dungeons resolve synchronously, so guard their next node before its
-- result is inserted. Q-Mode was already checked when its durable job queued;
-- do not block its own worker, retries of the existing receipt or utility rooms.
-- The gate is advanced atomically with every new combat result (even a terminal
-- victory/defeat), and follows the account into a newly started dungeon.
create function private.guard_solo_dungeon_node_result_v1()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare v_mode text; v_account uuid; v_due timestamptz;
begin
 select coop_mode,controller_account_id into v_mode,v_account
 from public.expedition_runs where id=new.run_id;
 if v_mode is null or v_mode not in ('qmode','event') then return new; end if;
 if v_account is null then raise exception 'invalid_solo_dungeon_controller'; end if;
 if v_mode='event' then
  perform private.assert_solo_dungeon_progression_due_v1(v_account,new.run_id);
 end if;
 if new.result_json->>'kind'='combat' then
  v_due:=clock_timestamp() + private.solo_dungeon_minimum_pause_ms_v1(new.result_json)*interval '1 millisecond';
  insert into private.solo_dungeon_progression_gate_v1(account_id,next_choice_at)
   values(v_account,v_due)
   on conflict(account_id) do update set next_choice_at=greatest(
    solo_dungeon_progression_gate_v1.next_choice_at,excluded.next_choice_at);
 end if;
 return new;
end $$;
revoke all on function private.guard_solo_dungeon_node_result_v1() from public, anon, authenticated, service_role;
create trigger guard_solo_dungeon_node_result_v1
 before insert on public.coop_node_results for each row
 execute function private.guard_solo_dungeon_node_result_v1();

commit;
