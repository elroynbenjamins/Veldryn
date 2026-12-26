-- Prospective lock-order hardening. Real PostgreSQL separate sessions reproduced a departed
-- leader creating an event after leave commits, and a strategy/start deadlock (40P01).
-- Preserve all existing event windows, gates, receipts and function signatures; no data updates.
begin;
create or replace function public.party_event_start_server_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb,p_family text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_party public.parties%rowtype;v_created jsonb;v_party_id uuid;v_event_start timestamptz;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if private.party_event_testing_for_v1(p_account_id) is distinct from (p_family is not null) then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  v_party_id:=v_party.id;
  -- Match the inner creation lock order, including the tester-wide lock. Never
  -- take the party row first and then wait on an advisory lock held by creation.
  if p_family is not null then
    perform private.party_event_one_at_a_time_v1();
  else
    select event_start into v_event_start from private.party_event_cadence_v2(now());
  end if;
  perform pg_advisory_xact_lock(hashtextextended('party-event-create:'||v_party_id::text||':'||
    case when p_family is not null then 'test' else v_event_start::text end,0));
  -- The membership may have changed while we waited. Actual leave/join/leader
  -- mutations take this same party row lock. Re-read committed leadership and
  -- membership under the row lock before reserving any event or supplies.
  select p.* into v_party from public.parties p where p.id=v_party_id and p.status='active' for update;
  if not found or not exists(select 1 from public.party_members m where m.party_id=v_party_id and m.account_id=p_account_id and m.left_at is null)
   then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if private.party_event_testing_for_v1(p_account_id) is distinct from (p_family is not null) then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
  v_created:=private.party_event_create_v3(v_party.id,p_difficulty,p_seed,p_orders,p_family);
  -- The event's party contracts and its first fork are written with it. (The minute tick also does this, as a backstop.)
  if v_created->>'eventId' is not null then
    perform private.party_event_contracts_ensure_v1((v_created->>'eventId')::uuid);
    perform private.party_event_path_open_v1((v_created->>'eventId')::uuid);
  end if;
  return v_created||jsonb_build_object('memberIds',(select jsonb_agg(m.account_id order by m.account_id)
    from private.party_weekly_event_members_v2 m where m.event_id=(v_created->>'eventId')::uuid));
end $$;
revoke all on function public.party_event_start_server_v1(uuid,text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.party_event_start_server_v1(uuid,text,bigint,jsonb,text) to service_role;

create or replace function public.party_event_strategy_save_server_v1(
 p_account_id uuid,p_event_id uuid,p_target_order text,p_expected_revision integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_event private.party_weekly_event_instances_v2%rowtype;v_strategy private.party_event_formation_strategy_v1%rowtype;v_party_id uuid;
begin
 if not private.party_event_formation_available_v1(p_account_id) then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
 if p_target_order is null or p_target_order not in ('healers_first','buffers_first','damage_first','boss_first')
   or p_expected_revision is null or p_expected_revision<1 then raise exception 'PARTY_EVENT_FORMATION_INVALID_STRATEGY';end if;
 -- Start owns advisory -> party -> event. Lock the same party before taking
 -- the event row so a test restart cannot deadlock with a leader strategy edit.
 -- The first read is identity only, not an authorization or mutable decision.
 select party_id into v_party_id from private.party_weekly_event_instances_v2 where id=p_event_id;
 if v_party_id is null then raise exception 'PARTY_EVENT_STRATEGY_LOCKED';end if;
 perform 1 from public.parties where id=v_party_id and status='active' for share;
 if not found then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
 select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
 if not found or v_event.party_id is distinct from v_party_id or v_event.status<>'active' or now()>=v_event.ends_at then raise exception 'PARTY_EVENT_STRATEGY_LOCKED';end if;
 if not private.party_event_formation_available_v1(p_account_id) then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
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
revoke all on function public.party_event_strategy_save_server_v1(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.party_event_strategy_save_server_v1(uuid,uuid,text,integer) to service_role;

-- Recheck the independent B admission gate after any wait on the party lock.
create or replace function public.party_event_start_formation_server_v1(
 p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb,p_family text,p_formation_version text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_created jsonb;v_id uuid;
begin
 if p_formation_version is distinct from 'party-event-formation-v1' or not private.party_event_formation_available_v1(p_account_id)
 then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
 v_created:=public.party_event_start_server_v1(p_account_id,p_difficulty,p_seed,p_orders,p_family);
 if not private.party_event_formation_available_v1(p_account_id) then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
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
revoke all on function public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text) to service_role;
commit;
