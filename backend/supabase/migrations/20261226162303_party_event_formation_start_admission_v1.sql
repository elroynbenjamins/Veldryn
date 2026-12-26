-- Restricted B rollout: preserve existing legacy behavior except that an
-- authenticated old client cannot use generic Start to replace/introduce a B
-- party event. No gate or existing event data is changed by this migration.
begin;
-- Repeat the audited v3 body from 20261224180000 unchanged except the B history
-- guard and cancellation predicate. No broad cancellation of completed B rows.
CREATE OR REPLACE FUNCTION private.party_event_create_v3(
  p_party_id uuid, p_difficulty text, p_seed bigint, p_orders jsonb, p_test_family text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $create$
DECLARE
  v_cadence record;
  v_party public.parties%ROWTYPE;
  v_existing private.party_weekly_event_instances_v2%ROWTYPE;
  v_members integer;
  v_target integer;
  v_unit_low integer;
  v_unit_high integer;
  v_required_quantity bigint:=0;
  v_required_count integer:=0;
  v_optional_count integer:=0;
  v_variants text[];
  v_variant text;
  v_row jsonb;
  v_item private.party_event_supply_item_policy_v2%ROWTYPE;
  v_item_id text;
  v_category text;
  v_tier text;
  v_kind text;
  v_preparation text;
  v_stage integer;
  v_quantity integer;
  v_estimated numeric;
  v_expected numeric;
  v_required_seconds numeric:=0;
  v_optional_seconds numeric:=0;
  v_stage_counts integer[]:=ARRAY[0,0,0];
  v_test boolean:=p_test_family IS NOT NULL;
  v_speed integer:=1;
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM private.party_weekly_event_gate_v2 WHERE id=1 AND enabled
  ) THEN RAISE EXCEPTION 'PARTY_WEEKLY_EVENTS_DISABLED'; END IF;
  IF p_party_id IS NULL OR p_difficulty NOT IN ('standard','veteran','heroic')
    OR p_difficulty IS NULL OR p_seed IS NULL OR p_seed<0
    OR p_orders IS NULL OR jsonb_typeof(p_orders)<>'array'
    OR jsonb_array_length(p_orders) NOT BETWEEN 6 AND 8
  THEN RAISE EXCEPTION 'PARTY_EVENT_INVALID_CREATION_INPUT'; END IF;
  IF v_test THEN
    IF NOT private.party_event_testing_on_v1() THEN RAISE EXCEPTION 'PARTY_EVENT_TEST_CLOSED'; END IF;
    IF p_test_family NOT IN ('broken_caravan','nightfall_hunt','broken_wards','lost_reliquary') THEN
      RAISE EXCEPTION 'PARTY_EVENT_INVALID_CREATION_INPUT'; END IF;
    SELECT true AS active,now() AS event_start,now()+interval '7 days' AS event_end,p_test_family AS family INTO v_cadence;
    SELECT goal_speed INTO v_speed FROM private.party_event_testing_v1 WHERE id=1;
    -- The party's earlier test events are given up below.
    PERFORM private.party_event_one_at_a_time_v1();
  ELSE
    SELECT * INTO v_cadence FROM private.party_event_cadence_v2(now());
    IF NOT v_cadence.active THEN RAISE EXCEPTION 'PARTY_EVENT_NOT_SCHEDULED'; END IF;
  END IF;

  -- Serialize creation with party mutations and against another creation call.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'party-event-create:'||p_party_id::text||':'||CASE WHEN v_test THEN 'test' ELSE v_cadence.event_start::text END,0
  ));
  SELECT * INTO v_party FROM public.parties WHERE id=p_party_id FOR UPDATE;
  IF NOT FOUND OR v_party.status<>'active' THEN RAISE EXCEPTION 'PARTY_EVENT_PARTY_INACTIVE'; END IF;
  SELECT * INTO v_existing FROM private.party_weekly_event_instances_v2
  WHERE party_id=p_party_id AND starts_at=v_cadence.event_start FOR UPDATE;
  IF FOUND THEN
    IF v_existing.difficulty<>p_difficulty THEN
      RAISE EXCEPTION 'PARTY_EVENT_ALREADY_STARTED_DIFFERENT_DIFFICULTY';
    END IF;
    RETURN jsonb_build_object('alreadyCreated',true,'eventId',v_existing.id,
      'startsAt',v_existing.starts_at,'endsAt',v_existing.ends_at);
  END IF;

  SELECT count(*) INTO v_members FROM private.party_event_eligible_members_v1(p_party_id);
  IF v_members NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'PARTY_EVENT_REQUIRES_TWO_TO_FOUR'; END IF;
  v_target:=CASE v_members WHEN 2 THEN 100 WHEN 3 THEN 135 ELSE 170 END;
  -- Per member: a Tier 3 order is the smallest a required order can be, a Tier 1 order the largest.
  v_unit_low:=CASE p_difficulty WHEN 'standard' THEN 125 WHEN 'veteran' THEN 150 ELSE 175 END;
  v_unit_high:=CASE p_difficulty WHEN 'standard' THEN 175 WHEN 'veteran' THEN 200 ELSE 250 END;
  v_variants:=CASE v_cadence.family
    WHEN 'broken_caravan' THEN ARRAY['bandits_crossing','fogbound_trail','collapsed_crossing']
    WHEN 'nightfall_hunt' THEN ARRAY['moonfang_pack','hollow_stag','ashclaw_behemoth']
    WHEN 'broken_wards' THEN ARRAY['overgrown_runestones','stormward_spires','blighted_roots']
    ELSE ARRAY['sunken_archive','vault_of_echoes','starlit_crypt'] END;
  v_variant:=v_variants[(p_seed%3+1)::integer];

  -- The original tester restart semantics remain for legacy events only. Even
  -- the private creation entry point cannot replace an unsettled B event, and
  -- later legacy starts must not hide a completed B history or its rewards.
  IF EXISTS(SELECT 1 FROM private.party_weekly_event_instances_v2 e
    JOIN private.party_event_formation_strategy_v1 f ON f.event_id=e.id
    WHERE e.party_id=p_party_id AND (e.status='active' OR (e.status='completed' AND e.ends_at>now())))
  THEN RAISE EXCEPTION 'PARTY_EVENT_ALREADY_STARTED'; END IF;
  IF v_test THEN
    UPDATE private.party_weekly_event_instances_v2 e SET status='cancelled'
    WHERE e.party_id=p_party_id AND e.is_test AND e.status<>'cancelled'
      AND NOT EXISTS(SELECT 1 FROM private.party_event_formation_strategy_v1 f WHERE f.event_id=e.id);
  END IF;
  INSERT INTO private.party_weekly_event_instances_v2(
    party_id,starts_at,ends_at,family,variation,difficulty,seed,
    member_count,target_points,is_test,goal_speed
  ) VALUES (
    p_party_id,v_cadence.event_start,v_cadence.event_end,
    v_cadence.family,v_variant,p_difficulty,p_seed,v_members,v_target,v_test,v_speed
  ) RETURNING * INTO v_existing;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_orders) LOOP
    v_item_id:=v_row->>'itemId';
    v_stage:=(v_row->>'stage')::integer;
    v_kind:=v_row->>'kind';
    v_preparation:=nullif(v_row->>'preparation','');
    v_category:=v_row->>'category';
    v_tier:=v_row->>'tier';
    v_quantity:=(v_row->>'quantity')::integer;
    v_estimated:=(v_row->>'estimatedGatherSeconds')::numeric;

    SELECT * INTO v_item FROM private.party_event_supply_item_policy_v2
      WHERE item_id=v_item_id AND enabled;
    IF NOT FOUND OR v_stage NOT BETWEEN 1 AND 3
      OR v_kind NOT IN ('required','optional')
      OR v_quantity IS NULL
      -- Two resources that fell back to the same one share an order, hence twice the largest.
      OR (v_kind='required' AND v_quantity NOT BETWEEN v_members*v_unit_low AND v_members*v_unit_high*2)
      OR (v_kind='optional' AND v_quantity NOT BETWEEN v_members*v_unit_low/2 AND (v_members*v_unit_high+1)/2)
      OR v_category IS DISTINCT FROM v_item.category
      OR v_tier IS DISTINCT FROM v_item.tier
      OR ((v_kind='required') IS DISTINCT FROM (v_preparation IS NULL))
      OR (v_kind='optional' AND (v_preparation NOT IN
        ('reinforced','provisions','specialist') OR v_stage<>2))
    THEN RAISE EXCEPTION 'PARTY_EVENT_INVALID_SUPPLY_ORDER'; END IF;

    v_expected:=v_quantity*v_item.expected_seconds_per_item;
    IF v_estimated IS NULL OR abs(v_expected-v_estimated)>0.1 THEN
      RAISE EXCEPTION 'PARTY_EVENT_INVALID_SUPPLY_VALUATION';
    END IF;

    INSERT INTO private.party_weekly_event_supply_orders_v2(
      event_id,stage,kind,preparation,item_id,category,tier,
      target_quantity,estimated_gather_seconds
    ) VALUES (v_existing.id,v_stage,v_kind,v_preparation,
      v_item_id,v_category,v_tier,ceil(v_quantity::numeric/v_speed)::integer,
      ceil(v_quantity::numeric/v_speed)*v_item.expected_seconds_per_item);
    IF v_kind='required' THEN
      v_required_seconds:=v_required_seconds+v_expected;
      v_required_quantity:=v_required_quantity+v_quantity;
      v_required_count:=v_required_count+1;
      v_stage_counts[v_stage]:=v_stage_counts[v_stage]+1;
    ELSE
      v_optional_seconds:=v_optional_seconds+v_expected;
      v_optional_count:=v_optional_count+1;
    END IF;
  END LOOP;
  -- Five resources' worth of required supplies across all three stages, and three preparations.
  IF 0=ANY(v_stage_counts) OR v_required_count NOT BETWEEN 3 AND 5 OR v_optional_count<>3
    OR v_required_quantity NOT BETWEEN v_members*v_unit_low*5 AND v_members*v_unit_high*5
  THEN RAISE EXCEPTION 'PARTY_EVENT_SUPPLY_BUDGET_MISMATCH'; END IF;

  -- Atomic enrollment: no partial party is created if a member is bound to
  -- another party event this cycle.
  BEGIN
    INSERT INTO private.party_weekly_event_members_v2(event_id,account_id,week_start)
    SELECT v_existing.id,pm.account_id,v_cadence.event_start
    FROM private.party_event_eligible_members_v1(p_party_id) pm;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'PARTY_EVENT_MEMBER_IN_ANOTHER_EVENT';END;
  RETURN jsonb_build_object(
    'alreadyCreated',false,'eventId',v_existing.id,'family',v_existing.family,
    'variation',v_variant,'difficulty',p_difficulty,
    'startsAt',v_cadence.event_start,'endsAt',v_cadence.event_end,
    'enrolledMembers',v_members,'requiredSupplySeconds',v_required_seconds,
    'optionalSupplySeconds',v_optional_seconds
  );
END $create$;

create or replace function private.party_event_start_admitted_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb,p_family text,p_formation_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_party public.parties%rowtype;v_created jsonb;v_party_id uuid;v_event_start timestamptz;
 v_existing private.party_weekly_event_instances_v2%rowtype;v_formation_enabled boolean;v_existing_formation boolean;v_id uuid;
begin
  if p_formation_version is not null and (p_formation_version<>'party-event-formation-v1' or not private.party_event_formation_available_v1(p_account_id))
   then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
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
  -- Canonical and dedicated starts share this exact serialized admission
  -- decision. A generic Start is not a tester reset; never cancel or replace
  -- an active B event, even when the new-event switch is now off. The settings
  -- row share lock keeps an existing switch stable to transaction commit.
  select enabled into v_formation_enabled from private.party_event_formation_settings_v1 where singleton for share;
  if p_formation_version is null then
    if coalesce(v_formation_enabled,false) and private.party_event_access_v1()='accounts' and private.live_mode_allows_v1('party_events',p_account_id) then
      raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
    if exists(select 1 from private.party_weekly_event_instances_v2 e join private.party_event_formation_strategy_v1 f on f.event_id=e.id
      where e.party_id=v_party_id and (e.status='active' or (e.status='completed' and e.ends_at>now()))) then
      raise exception 'PARTY_EVENT_ALREADY_STARTED';end if;
  else
    if not private.party_event_formation_available_v1(p_account_id) then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
    select * into v_existing from private.party_weekly_event_instances_v2 e
      where e.party_id=v_party_id and (e.status='active' or (e.status='completed' and e.ends_at>now()))
      order by e.created_at desc,e.id limit 1 for update;
    if found then
      select exists(select 1 from private.party_event_formation_strategy_v1 where event_id=v_existing.id and formation_version=p_formation_version) into v_existing_formation;
      if not v_existing_formation then raise exception 'PARTY_EVENT_FORMATION_ALREADY_LEGACY';end if;
      if v_existing.family is distinct from p_family or v_existing.difficulty is distinct from p_difficulty then
       raise exception 'PARTY_EVENT_ALREADY_STARTED';end if;
      -- Same story/difficulty after a lost response: read back its original
      -- identity and window. The caller's newly planned seed/orders are not
      -- applied; enrollment, loadouts, strategy, supplies and receipts stay put.
      return jsonb_build_object('alreadyCreated',true,'eventId',v_existing.id,'family',v_existing.family,
       'difficulty',v_existing.difficulty,'variation',v_existing.variation,'startsAt',v_existing.starts_at,'endsAt',v_existing.ends_at,
       'memberIds',(select jsonb_agg(m.account_id order by m.account_id) from private.party_weekly_event_members_v2 m where m.event_id=v_existing.id),
       'formationVersion',p_formation_version);
    end if;
  end if;
  v_created:=private.party_event_create_v3(v_party.id,p_difficulty,p_seed,p_orders,p_family);
  if p_formation_version is not null then
    if not private.party_event_formation_available_v1(p_account_id) then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
    v_id:=(v_created->>'eventId')::uuid;
    if v_id is null or v_created->>'alreadyCreated'='true' then raise exception 'PARTY_EVENT_FORMATION_ALREADY_LEGACY';end if;
    insert into private.party_event_formation_strategy_v1(event_id,formation_version,formation_seed)
      select id,p_formation_version,seed from private.party_weekly_event_instances_v2 where id=v_id;
    v_created:=v_created||jsonb_build_object('formationVersion',p_formation_version);
  end if;
  -- The event's party contracts and its first fork are written with it. (The minute tick also does this, as a backstop.)
  if v_created->>'eventId' is not null then
    perform private.party_event_contracts_ensure_v1((v_created->>'eventId')::uuid);
    perform private.party_event_path_open_v1((v_created->>'eventId')::uuid);
  end if;
  return v_created||jsonb_build_object('memberIds',(select jsonb_agg(m.account_id order by m.account_id)
    from private.party_weekly_event_members_v2 m where m.event_id=(v_created->>'eventId')::uuid));
end $$;
revoke all on function private.party_event_start_admitted_v1(uuid,text,bigint,jsonb,text,text) from public,anon,authenticated,service_role;

create or replace function public.party_event_start_server_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb,p_family text default null)
returns jsonb language sql security definer set search_path='' as $$
 select private.party_event_start_admitted_v1(p_account_id,p_difficulty,p_seed,p_orders,p_family,null);
$$;
revoke all on function public.party_event_start_server_v1(uuid,text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.party_event_start_server_v1(uuid,text,bigint,jsonb,text) to service_role;

create or replace function public.party_event_start_formation_server_v1(p_account_id uuid,p_difficulty text,p_seed bigint,p_orders jsonb,p_family text,p_formation_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_formation_version is distinct from 'party-event-formation-v1' then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
 return private.party_event_start_admitted_v1(p_account_id,p_difficulty,p_seed,p_orders,p_family,p_formation_version);
end $$;
revoke all on function public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text) to service_role;
commit;
