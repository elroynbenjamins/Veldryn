-- Optional immutable selected-party trial scope. No production identities or
-- activation. The guarded operator freezes actual IDs before opening access.
begin;
create table if not exists private.party_event_selected_party_scope_v1 (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false
);
insert into private.party_event_selected_party_scope_v1(singleton) values(true) on conflict do nothing;
create table if not exists private.party_event_selected_party_members_v1 (
 party_id uuid not null, account_id uuid primary key
);
alter table private.party_event_selected_party_scope_v1 enable row level security;
alter table private.party_event_selected_party_members_v1 enable row level security;
revoke all on private.party_event_selected_party_scope_v1,private.party_event_selected_party_members_v1 from public,anon,authenticated,service_role;
-- No foreign key on the frozen party ID: disband/delete/recreate never transfers approval.
create or replace function private.party_event_trial_party_member_allowed_v1(p_party_id uuid,p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select case when private.party_event_access_v1()<>'accounts' then true
 when not coalesce((select enabled from private.party_event_selected_party_scope_v1 where singleton),true) then true
 else exists(select 1 from private.party_event_selected_party_members_v1 m where m.party_id=p_party_id and m.account_id=p_account_id) end;
$$;
create or replace function private.party_event_trial_current_party_allowed_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select case when private.party_event_access_v1()<>'accounts' or not coalesce((select enabled from private.party_event_selected_party_scope_v1 where singleton),true) then true
 else exists(select 1 from public.party_members m join public.parties p on p.id=m.party_id
 where m.account_id=p_account_id and m.left_at is null and p.status='active' and private.party_event_trial_party_member_allowed_v1(p.id,p_account_id)) end;
$$;
-- Separate disclosure/settlement from *admission*. An existing enrolment or
-- owned entitlement remains readable/payable under the original account gate.
-- This exception never authorizes fresh creation, planning or enrolment.
create or replace function private.party_event_trial_earned_history_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.party_weekly_event_members_v2 m join private.party_weekly_event_instances_v2 e on e.id=m.event_id
 where m.account_id=p_account_id and e.status<>'cancelled')
 or exists(select 1 from private.party_weekly_event_reward_entitlements_v2 r where r.account_id=p_account_id)
 or exists(select 1 from public.party_sigil_wallets_v1 w where w.account_id=p_account_id and w.balance>0);
$$;
revoke all on function private.party_event_trial_party_member_allowed_v1(uuid,uuid),private.party_event_trial_current_party_allowed_v1(uuid),private.party_event_trial_earned_history_v1(uuid) from public,anon,authenticated,service_role;
create or replace function private.party_event_open_for_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select case when not exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) then false
    when not private.live_mode_allows_v1('party_events',p_account_id) then false
    -- Once testing has run past its end date the testers are outside again too, at that very moment.
    when exists(select 1 from private.party_event_testing_v1 where id=1 and enabled and expires_at<=now()) then private.party_event_access_v1()='all'
    else private.party_event_trial_current_party_allowed_v1(p_account_id) or private.party_event_trial_earned_history_v1(p_account_id) end;
$$;

create or replace function private.party_event_eligible_members_v1(p_party_id uuid)
returns table(account_id uuid) language sql stable security definer set search_path='' as $$
  select pm.account_id from public.party_members pm
  where pm.party_id=p_party_id and pm.left_at is null and private.party_event_open_for_v1(pm.account_id) and private.party_event_trial_party_member_allowed_v1(p_party_id,pm.account_id);
$$;

create or replace function public.party_event_status_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_enabled boolean:=false;
  v_boards boolean:=false;
  v_cadence record;
  v_party public.parties%rowtype;
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_current private.party_weekly_event_instances_v2%rowtype;
  v_result private.party_event_boss_results_v2%rowtype;
  v_reward private.party_weekly_event_reward_entitlements_v2%rowtype;
  v_out jsonb;
  v_balance bigint;
  v_testing boolean:=false;
  v_paid boolean;
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  -- Open for this account: the gate is on and the shared list lets the account in (testers, or everyone).
  v_enabled:=private.party_event_open_for_v1(p_account_id);
  select enabled into v_boards from private.party_event_leaderboard_gate_v2 where id=1;
  v_boards:=coalesce(v_boards,false) and v_enabled and private.party_event_trial_current_party_allowed_v1(p_account_id);
  v_testing:=v_enabled and private.party_event_testing_for_v1(p_account_id);
  select * into v_cadence from private.party_event_cadence_v2(now());
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' and private.party_event_trial_party_member_allowed_v1(p.id,p_account_id) limit 1;
  v_out:=jsonb_build_object('released',coalesce(v_enabled,false),'rankingsReleased',coalesce(v_boards,false),
    'serverNow',now(),'sigils',coalesce(v_balance,0),
    'cadence',jsonb_build_object('active',v_cadence.active,'eventStart',v_cadence.event_start,'eventEnd',v_cadence.event_end,
      'nextEventStart',v_cadence.next_event_start,'family',v_cadence.family),
    'party',case when v_party.id is null then null else jsonb_build_object('partyId',v_party.id,
      'isLeader',v_party.leader_account_id=p_account_id,
      -- The members who can take part. Until the event is open to everyone, the others are not counted.
      'memberCount',case when v_enabled then (select count(*) from private.party_event_eligible_members_v1(v_party.id))
        else (select count(*) from public.party_members where party_id=v_party.id and left_at is null) end,
      'partySize',(select count(*) from public.party_members where party_id=v_party.id and left_at is null)) end,
    -- Only a listed tester sees this, and only while testing is on.
    'test',case when v_testing then (select jsonb_build_object('until',s.expires_at,'goalSpeed',s.goal_speed,
      'paidRunsPerWeek',s.paid_runs_per_week,'paidRunsLeft',private.party_event_test_paid_left_v1(p_account_id),
      -- True: what the test gives and takes is undone afterwards, and it pays no XP.
      'refundable',not private.party_event_pays_xp_v1(p_account_id))
      from private.party_event_testing_v1 s where s.id=1) end);
  if not coalesce(v_enabled,false) then return v_out||jsonb_build_object('event',null);end if;

  -- The event this account is bound to: this week's if there is one, else its latest (for the
  -- finale result and an unclaimed reward during the rest weeks). Test events exist only for a
  -- tester, and only while testing is on.
  select i.* into v_event from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=p_account_id and i.status<>'cancelled' and (v_testing or not i.is_test)
  order by m.joined_at desc,i.starts_at desc limit 1;
  if v_testing and v_event.id is null and v_party.id is not null then
    select * into v_event from private.party_weekly_event_instances_v2
    where party_id=v_party.id and is_test and status='active' order by created_at desc limit 1;
  end if;
  if v_cadence.active and v_party.id is not null
    and (v_event.id is null or (not v_event.is_test and v_event.starts_at<>v_cadence.event_start)) then
    -- Not enrolled this week: show the party's event, when it has one, so a member can join it.
    -- Otherwise the last event stays on screen until its reward is collected.
    select * into v_current from private.party_weekly_event_instances_v2
    where party_id=v_party.id and starts_at=v_cadence.event_start and status<>'cancelled';
    if v_current.id is not null then v_event:=v_current;end if;
  end if;
  if v_event.id is null then return v_out||jsonb_build_object('event',null);end if;
  select * into v_result from private.party_event_boss_results_v2 where event_id=v_event.id;
  select * into v_reward from private.party_weekly_event_reward_entitlements_v2 where event_id=v_event.id and account_id=p_account_id;
  select paid into v_paid from private.party_event_test_payouts_v1 where event_id=v_event.id and account_id=p_account_id;
  return v_out||jsonb_build_object('event',jsonb_build_object(
    'isTest',v_event.is_test,'attempt',v_event.attempt,
    'eventId',v_event.id,'partyId',v_event.party_id,'startsAt',v_event.starts_at,'endsAt',v_event.ends_at,
    'family',v_event.family,'variation',v_event.variation,'difficulty',v_event.difficulty,'memberCount',v_event.member_count,
    'stage',v_event.stage,'eventPoints',v_event.event_points,'targetPoints',v_event.target_points,'status',v_event.status,
    'enrolled',exists(select 1 from private.party_weekly_event_members_v2 where event_id=v_event.id and account_id=p_account_id),
    'members',(select coalesce(jsonb_agg(jsonb_build_object('accountId',m.account_id,'name',coalesce(c.name,'Adventurer'),
        'activityPoints',m.activity_points,'specialPoints',m.special_points,
        'loadoutSaved',exists(select 1 from private.party_event_boss_loadouts_v2 l where l.event_id=m.event_id and l.account_id=m.account_id))
        order by m.joined_at,m.account_id),'[]'::jsonb)
      from private.party_weekly_event_members_v2 m
      left join public.online_game_states s on s.account_id=m.account_id
      left join public.characters c on c.id=s.character_id
      where m.event_id=v_event.id),
    'supplyOrders',(select coalesce(jsonb_agg(jsonb_build_object('orderId',o.id,'stage',o.stage,'kind',o.kind,'preparation',o.preparation,
        'itemId',o.item_id,'category',o.category,'tier',o.tier,'targetQuantity',o.target_quantity,'donatedQuantity',o.donated_quantity)
        order by o.stage,o.kind desc,o.item_id),'[]'::jsonb)
      from private.party_weekly_event_supply_orders_v2 o where o.event_id=v_event.id),
    'contracts',(select coalesce(jsonb_agg(jsonb_build_object('stage',c.stage,'slot',c.slot,'kind',c.kind,
        'targetSeconds',c.target_seconds,'progressSeconds',floor(c.progress_seconds),'completed',c.completed_at is not null,
        'ownSeconds',coalesce(floor(s.seconds),0),'ownPoints',coalesce(s.awarded_points,0)) order by c.stage,c.slot),'[]'::jsonb)
      from private.party_event_contracts_v1 c
      left join private.party_event_contract_shares_v1 s on s.event_id=c.event_id and s.stage=c.stage and s.slot=c.slot and s.account_id=p_account_id
      where c.event_id=v_event.id),
    -- The party path. A node is only named once its fork is decided; an open fork shows signs.
    'path',jsonb_build_object('day',least(7,greatest(1,floor(extract(epoch from now()-v_event.starts_at)/86400)::integer+1)),
      'forks',(select coalesce(jsonb_agg(jsonb_build_object('day',f.day,'status',f.status,'closesAt',f.closes_at,
          'chosenSlot',f.chosen_slot,'node',f.node,'outcome',f.outcome,
          'ownSlot',(select b.slot from private.party_event_path_ballots_v1 b where b.event_id=f.event_id and b.day=f.day and b.account_id=p_account_id),
          'options',(select coalesce(jsonb_agg(jsonb_build_object('slot',o.slot,'sign',o.sign,
              'votes',(select count(*) from private.party_event_path_ballots_v1 b where b.event_id=o.event_id and b.day=o.day and b.slot=o.slot)) order by o.slot),'[]'::jsonb)
            from private.party_event_path_options_v1 o where o.event_id=f.event_id and o.day=f.day)) order by f.day),'[]'::jsonb)
        from private.party_event_path_forks_v1 f where f.event_id=v_event.id)),
    'finale',case when v_result.event_id is null then null else jsonb_build_object('resolvedAt',v_result.resolved_at,
      'tiersCleared',v_result.tiers_cleared,'highestTier',v_result.highest_tier,'rewardBand',v_result.reward_band,
      'bossDamage',v_result.boss_damage,'contributions',v_result.result_json->'contributions',
      -- Every tier fought (time, health left, how it ended) and the beats of the fights worth watching.
      'tiers',v_result.result_json->'tiers','replay',v_result.result_json->'replay'->'tiers') end,
    'finaleDue',v_event.status='active' and v_result.event_id is null and now()>=v_event.ends_at+interval '1 hour',
    'reward',case when v_reward.id is null then null else jsonb_build_object('status',v_reward.status,
      'participationOnly',v_reward.participation_only,'choice',v_reward.choice,'bundle',v_reward.reward_payload,
      -- False only for a test run beyond the week's paid ones: it pays nothing.
      'pays',not v_event.is_test or coalesce(v_paid,private.party_event_test_paid_left_v1(p_account_id)>0),
      'rewardBand',v_reward.boss_reward_band,'personalPoints',v_reward.member_event_points,'sigilsGranted',v_reward.sigils_granted,
      'sigils',private.party_event_reward_sigils_v1(v_event.difficulty,v_reward.boss_reward_band,v_reward.participation_only)) end));
end $$;

create or replace function public.party_event_planning_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_party public.parties%rowtype;
begin
  if not private.party_event_open_for_v1(p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  select p.* into v_party from public.party_members pm join public.parties p on p.id=pm.party_id
  where pm.account_id=p_account_id and pm.left_at is null and p.status='active' limit 1;
  if v_party.id is null then raise exception 'PARTY_EVENT_PARTY_REQUIRED';end if;
  if not private.party_event_trial_party_member_allowed_v1(v_party.id,p_account_id) then raise exception 'PARTY_WEEKLY_EVENTS_DISABLED';end if;
  if v_party.leader_account_id is distinct from p_account_id then raise exception 'PARTY_EVENT_LEADER_REQUIRED';end if;
  return jsonb_build_object('partyId',v_party.id,'test',private.party_event_testing_for_v1(p_account_id),'participants',(
    select coalesce(jsonb_agg(jsonb_build_object('accountId',pm.account_id,'levels',jsonb_build_object(
      'woodcutting',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='woodcutting' limit 1),1),
      'mining',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='mining' limit 1),1),
      'herbalism',coalesce((select (e->>'level')::integer from jsonb_array_elements(case when jsonb_typeof(s.state->'skills')='array' then s.state->'skills' else '[]'::jsonb end) e where e->>'skillId'='herbalism' limit 1),1)
    )) order by pm.account_id),'[]'::jsonb)
    from private.party_event_eligible_members_v1(v_party.id) pm left join public.online_game_states s on s.account_id=pm.account_id));
end $$;

create or replace function public.party_event_formation_status_server_v1(p_account_id uuid,p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_event private.party_weekly_event_instances_v2%rowtype;
 v_strategy private.party_event_formation_strategy_v1%rowtype;
 v_available boolean:=private.party_event_formation_available_v1(p_account_id) and private.party_event_trial_current_party_allowed_v1(p_account_id);
begin
 if not private.party_event_open_for_v1(p_account_id) then return jsonb_build_object('formationAvailable',false,'strategy',null);end if;
 if p_event_id is null then return jsonb_build_object('formationAvailable',v_available,'strategy',null);end if;
 select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id;
 if not found or not (exists(select 1 from private.party_weekly_event_members_v2 where event_id=p_event_id and account_id=p_account_id)
   or exists(select 1 from public.party_members where party_id=v_event.party_id and account_id=p_account_id and left_at is null and private.party_event_trial_party_member_allowed_v1(v_event.party_id,p_account_id)))
 then raise exception 'PARTY_EVENT_MEMBER_NOT_IN_PARTY';end if;
 select * into v_strategy from private.party_event_formation_strategy_v1 where event_id=p_event_id;
 if not found then return jsonb_build_object('formationAvailable',v_available,'strategy',null);end if;
 return jsonb_build_object('formationAvailable',v_available,'strategy',jsonb_build_object(
   'version',v_strategy.formation_version,'targetOrder',v_strategy.target_order,'revision',v_strategy.revision,
   'family',v_event.family,'seed',v_strategy.formation_seed,
   'canEdit',private.party_event_formation_available_v1(p_account_id) and v_event.status='active' and now()<v_event.ends_at and v_strategy.locked_at is null
    and exists(select 1 from public.parties p join public.party_members m on m.party_id=p.id
      where p.id=v_event.party_id and p.leader_account_id=p_account_id and m.account_id=p_account_id and m.left_at is null)
    and exists(select 1 from private.party_weekly_event_members_v2 where event_id=p_event_id and account_id=p_account_id),
   'decidedPath',(select coalesce(jsonb_agg(i.source order by i.day),'[]'::jsonb) from private.party_event_formation_intel_v1 i where i.event_id=p_event_id))
   ||case when v_strategy.mitigation_policy is null then '{}'::jsonb else jsonb_build_object('mitigationPolicy',v_strategy.mitigation_policy) end);
end $$;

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
  -- The party row and actual membership are locked above. Historical replay
  -- returned above; no new event may be created by an unapproved party/member.
  if not private.party_event_trial_party_member_allowed_v1(v_party.id,p_account_id) then raise exception 'PARTY_EVENT_FORMATION_UNAVAILABLE';end if;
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

CREATE OR REPLACE FUNCTION private.party_weekly_event_enroll_v2(
  p_event_id uuid, p_account_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $enroll$
DECLARE
  v_event private.party_weekly_event_instances_v2%ROWTYPE;
  v_count integer;
BEGIN
  IF NOT EXISTS(
    SELECT 1 FROM private.party_weekly_event_gate_v2
    WHERE id=1 AND enabled
  ) THEN RAISE EXCEPTION 'PARTY_WEEKLY_EVENTS_DISABLED'; END IF;
  IF p_event_id IS NULL OR p_account_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_PARTY_WEEKLY_ENROLLMENT';
  END IF;
  SELECT * INTO v_event FROM private.party_weekly_event_instances_v2
    WHERE id=p_event_id FOR UPDATE;
  IF NOT FOUND OR v_event.status<>'active'
    OR now()<v_event.starts_at OR now()>=v_event.ends_at THEN
    RAISE EXCEPTION 'PARTY_EVENT_ENROLLMENT_CLOSED';
  END IF;
  -- A party event is only valid for an eligible real persistent party.
  IF NOT EXISTS (
    SELECT 1 FROM public.party_members
    WHERE party_id=v_event.party_id AND account_id=p_account_id AND left_at IS NULL
  ) THEN RAISE EXCEPTION 'PARTY_EVENT_MEMBER_NOT_IN_PARTY'; END IF;
  IF NOT private.party_event_trial_party_member_allowed_v1(v_event.party_id,p_account_id) AND NOT EXISTS(
    SELECT 1 FROM private.party_weekly_event_members_v2 WHERE event_id=p_event_id AND account_id=p_account_id
  ) THEN RAISE EXCEPTION 'PARTY_EVENT_MEMBER_NOT_IN_PARTY'; END IF;
  SELECT COUNT(*) INTO v_count FROM private.party_weekly_event_members_v2
    WHERE event_id=p_event_id;
  IF v_count>=v_event.member_count AND NOT EXISTS(
    SELECT 1 FROM private.party_weekly_event_members_v2
    WHERE event_id=p_event_id AND account_id=p_account_id
  ) THEN RAISE EXCEPTION 'PARTY_EVENT_ROSTER_FULL'; END IF;

  INSERT INTO private.party_weekly_event_members_v2(event_id,account_id,week_start)
  VALUES(p_event_id,p_account_id,v_event.starts_at)
  ON CONFLICT (event_id,account_id) DO NOTHING;
  RETURN jsonb_build_object('eventId',p_event_id,'accountId',p_account_id,
    'weekStart',v_event.starts_at);
END $enroll$;
create or replace function public.party_event_rankings_server_v1(
  p_account_id uuid,p_event_starts_at timestamptz,p_difficulty text,p_metric text,p_party_size smallint,p_limit integer
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_start timestamptz:=p_event_starts_at;
  v_party uuid;
  v_test boolean:=private.party_event_testing_for_v1(p_account_id);
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  if not private.party_event_open_for_v1(p_account_id) or not private.party_event_trial_current_party_allowed_v1(p_account_id) then raise exception 'PARTY_EVENT_LEADERBOARDS_DISABLED';end if;
  -- No week given: the latest week that has any recorded finale.
  if v_start is null then
    select max(event_starts_at) into v_start from private.party_event_boss_leaderboard_entries_v2 where is_test=v_test;
  end if;
  if v_start is null then
    return jsonb_build_object('test',v_test,'eventStartsAt',null,'rows','[]'::jsonb,'ownPartyId',null,'weeks','[]'::jsonb);
  end if;
  select i.party_id into v_party from private.party_weekly_event_members_v2 m
  join private.party_weekly_event_instances_v2 i on i.id=m.event_id
  where m.account_id=p_account_id and i.is_test=v_test and (v_test or m.week_start=v_start) order by m.joined_at desc limit 1;
  return jsonb_build_object('test',v_test,'eventStartsAt',v_start,'ownPartyId',v_party,
    'weeks',(select coalesce(jsonb_agg(w.s order by w.s desc),'[]'::jsonb) from (
      select distinct event_starts_at s from private.party_event_boss_leaderboard_entries_v2 where is_test=v_test order by 1 desc limit 12) w),
    'rows',(select coalesce(jsonb_agg(jsonb_build_object('rank',r.rank,'partyId',r.party_id,'partyName',r.party_name,
        'family',r.family,'partySize',r.party_size,'tiersCleared',r.tiers_cleared,'bossDamage',r.boss_damage,
        'teamSupport',r.team_support,'teamAbsorbed',r.team_absorbed,'teamInterrupts',r.team_interrupts,'score',r.score)
        order by r.rank,r.tiers_cleared desc,r.boss_damage desc),'[]'::jsonb)
      from private.party_event_boss_rankings_v3(v_start,p_difficulty,p_metric,p_party_size,p_limit,v_test) r));
end $$;
commit;
