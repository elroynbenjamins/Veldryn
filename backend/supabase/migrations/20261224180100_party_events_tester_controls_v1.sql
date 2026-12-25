-- Party Events: the owner's switches for testing and release, and what a tester can do to a test event.
--
-- Everything stays closed after this file: it only adds functions. The owner's functions are private
-- and run from the SQL editor (see docs/operations/party-events-tester-runbook.md).
-- WHO tests is the shared list of all hidden modes, chosen by character or party name
-- (private.live_mode_testers_add_v1 and its family, 20261224165000). Here is only what is special to
-- Party Events:
--   private.party_event_testing_start_v1(days, goal_speed, paid_runs)   and   private.party_event_testing_stop_v1()
--   private.party_event_test_reset_v1(characters, parties)   gives up the test events of these players
--   private.party_event_testing_overview_v1()                what is on, for how long, for how many
--   private.party_event_release_v1() / private.party_event_close_v1()
--   private.live_mode_test_wipe_party_events_v1(accounts)    called by the refund of the shared list, never by hand
-- A tester starts and restarts the event in the app; the server sizes its supplies there.
begin;
set local lock_timeout='5s';

do $check$ begin
  if to_regprocedure('private.party_event_testing_for_v1(uuid)') is null or to_regprocedure('private.party_event_create_v3(uuid,text,bigint,jsonb,text)') is null
  then raise exception 'party_events_live_service_v1_missing';end if;
end $check$;

-- How many accounts the shared list opens Party Events to now.
create or replace function private.party_event_testers_v1()
returns integer language sql stable security definer set search_path='' as $$
  select coalesce((select jsonb_array_length(g->'accounts') from private.live_mode_gate_v1('party_events') g where g->>'mode'='accounts'),0);
$$;
create or replace function private.party_event_switches_v1(p_open boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  update private.party_weekly_event_gate_v2 set enabled=p_open,updated_at=now() where id=1;
  update private.party_event_leaderboard_gate_v2 set enabled=p_open,updated_at=now() where id=1;
  update public.party_sigil_shop_settings_v1 set enabled=p_open,updated_at=now() where singleton;
end $$;

-- Opens Party Events to the listed testers, as test events. Runs out by itself after p_days.
create or replace function private.party_event_testing_start_v1(p_days integer,p_goal_speed integer default 60,p_paid_runs_per_week integer default 10)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if p_days is null or p_days not between 1 and 14 then raise exception 'TESTING_LASTS_1_TO_14_DAYS';end if;
  if p_goal_speed is null or p_goal_speed not between 1 and 240 then raise exception 'GOAL_SPEED_IS_1_TO_240';end if;
  if p_paid_runs_per_week is null or p_paid_runs_per_week not between 0 and 50 then raise exception 'PAID_RUNS_ARE_0_TO_50';end if;
  if private.party_event_access_v1()='all' then raise exception 'PARTY_EVENTS_ARE_OPEN_TO_EVERYONE';end if;
  if private.party_event_testers_v1()=0 then raise exception 'ADD_A_TESTER_FIRST: select * from private.live_mode_testers_add_v1(''Character'','''',''party_events'');';end if;
  update private.party_event_testing_v1 set enabled=true,expires_at=now()+make_interval(days=>p_days),goal_speed=p_goal_speed,
    paid_runs_per_week=p_paid_runs_per_week,updated_at=now() where id=1;
  perform private.party_event_switches_v1(true);
  return private.party_event_testing_overview_v1();
end $$;
-- Ends testing. Every test event is closed. What testers gained and spent is undone by the refund of the
-- shared list, which can run before or after this. Party Events close again for everybody, unless they
-- are already open to all.
create or replace function private.party_event_testing_stop_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform private.party_event_one_at_a_time_v1();
  update private.party_event_testing_v1 set enabled=false,updated_at=now() where id=1;
  update private.party_weekly_event_instances_v2 set status='cancelled' where is_test and status<>'cancelled';
  if private.party_event_access_v1()<>'all' then perform private.party_event_switches_v1(false);end if;
  return private.party_event_testing_overview_v1();
end $$;
-- Gives up the test events these players are in, by character names and party names with commas, as in
-- the shared list. The next one starts clean, in the app. It refunds nothing.
create or replace function private.party_event_test_reset_v1(p_characters text,p_parties text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_accounts uuid[];v_count integer;
begin
  if btrim(coalesce(p_characters,'')||coalesce(p_parties,''))='' then raise exception 'NO_NAMES: give at least one character or party name';end if;
  v_accounts:=private.live_mode_test_pick_v1(p_characters,p_parties,array['party_events']);
  perform private.party_event_one_at_a_time_v1();
  update private.party_weekly_event_instances_v2 i set status='cancelled' where i.is_test and i.status<>'cancelled'
    and exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=i.id and m.account_id=any(v_accounts));
  get diagnostics v_count=row_count;
  return jsonb_build_object('reset',v_count);
end $$;
create or replace function private.party_event_testing_overview_v1()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('openToEveryone',private.party_event_access_v1()='all','access',private.party_event_access_v1(),
    'partyEventsOn',(select enabled from private.party_weekly_event_gate_v2 where id=1),
    'rankingsOn',(select enabled from private.party_event_leaderboard_gate_v2 where id=1),
    'sigilShopOn',(select enabled from public.party_sigil_shop_settings_v1 where singleton),
    'testingOn',private.party_event_testing_on_v1(),'testingUntil',s.expires_at,'goalSpeed',s.goal_speed,'paidRunsPerWeek',s.paid_runs_per_week,
    'testers',private.party_event_testers_v1(),
    'runningTestEvents',(select count(*) from private.party_weekly_event_instances_v2 where is_test and status='active'),
    'runningRealEvents',(select count(*) from private.party_weekly_event_instances_v2 where not is_test and status='active'))
  from private.party_event_testing_v1 s where s.id=1;
$$;
-- The real release. The shared list decides who is in, so it goes first: it refuses until the test is finished
-- and refunded (private.live_mode_test_finish_v1, then private.live_mode_open_for_everyone_v1).
create or replace function private.party_event_release_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if private.party_event_access_v1()<>'all' then
    raise exception 'OPEN_THE_LIST_FIRST: select private.live_mode_open_for_everyone_v1(''party_events'');';end if;
  perform private.party_event_testing_stop_v1();
  perform private.party_event_switches_v1(true);
  return private.party_event_testing_overview_v1();
end $$;
-- Switches everything off for everyone, after the release too. Events, rewards and Sigils are kept and
-- continue when it is opened again with the release or the testing function.
create or replace function private.party_event_close_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform private.party_event_testing_stop_v1();
  perform private.party_event_switches_v1(false);
  return private.party_event_testing_overview_v1();
end $$;

-- Deletes events with everything that belongs to them.
create or replace function private.party_event_delete_events_v1(p_ids uuid[])
returns void language plpgsql security invoker set search_path='' as $$
begin
  delete from private.party_event_boss_leaderboard_entries_v2 where event_id=any(p_ids);
  delete from private.party_weekly_event_reward_entitlements_v2 where event_id=any(p_ids);
  delete from private.party_event_boss_results_v2 where event_id=any(p_ids);
  delete from private.party_event_boss_loadouts_v2 where event_id=any(p_ids);
  delete from private.party_weekly_event_activity_receipts_v2 where event_id=any(p_ids);
  delete from private.party_weekly_event_supply_receipts_v2 where event_id=any(p_ids);
  delete from private.party_weekly_event_instances_v2 where id=any(p_ids);
end $$;
-- Clears finished test events and their rankings. The list of paid test runs is kept.
create or replace function private.party_event_test_purge_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_ids uuid[];
begin
  if private.party_event_testing_on_v1() then raise exception 'TURN_TESTING_OFF_FIRST';end if;
  perform private.party_event_one_at_a_time_v1();
  select coalesce(array_agg(id),'{}') into v_ids from private.party_weekly_event_instances_v2 where is_test;
  perform private.party_event_delete_events_v1(v_ids);
  return jsonb_build_object('removed',cardinality(v_ids));
end $$;

-- The cleanup the refund of a test calls, one account at a time, with that account's saved game locked
-- (see 20261224165000). It removes everything these accounts have in Party Events, and gives back the name
-- style they wore. It never touches a save, a purse or the test ledger: supplies a tester delivered and
-- Sigil shop goods are in the ledger, and the refund itself takes care of them.
-- Before the release every Party Event belongs to testers, so nothing of a player can be in here; once
-- it is open to everyone this refuses, whatever the list says.
create or replace function private.live_mode_test_wipe_party_events_v1(p_accounts uuid[])
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_events uuid[];v_gone uuid[];v_styles integer:=0;v_rows integer;v_sigils bigint;
begin
  if exists(select 1 from public.ops_remote_config where config_key=private.live_mode_key_v1('party_events')
    and private.live_mode_gate_value_v1(current_value)->>'mode'='all') then raise exception 'PARTY_EVENTS_ARE_RELEASED';end if;
  perform private.party_event_one_at_a_time_v1();
  -- An event that is still running cannot go on without them: the others start a new one.
  select coalesce(array_agg(x.id),'{}') into v_events from (select i.id from private.party_weekly_event_instances_v2 i
    where exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=i.id and m.account_id=any(p_accounts)) order by i.id for update) x;
  update private.party_weekly_event_instances_v2 set status='cancelled' where id=any(v_events) and status='active';
  delete from private.party_weekly_event_reward_entitlements_v2 where account_id=any(p_accounts);
  delete from private.party_event_boss_loadouts_v2 where account_id=any(p_accounts);
  delete from private.party_weekly_event_activity_receipts_v2 where account_id=any(p_accounts);
  delete from private.party_weekly_event_supply_receipts_v2 where account_id=any(p_accounts);
  delete from private.party_weekly_event_ballots_v2 where account_id=any(p_accounts);
  delete from private.party_event_contract_shares_v1 where account_id=any(p_accounts);
  delete from private.party_event_contract_receipts_v1 where account_id=any(p_accounts);
  delete from private.party_event_play_coverage_v1 where account_id=any(p_accounts);
  delete from private.party_event_path_ballots_v1 where account_id=any(p_accounts);
  delete from private.party_event_test_payouts_v1 where account_id=any(p_accounts);
  delete from private.party_event_honours_v1 where account_id=any(p_accounts);
  delete from private.party_weekly_event_members_v2 where account_id=any(p_accounts);
  -- The last one out takes the event and its ranking along.
  select coalesce(array_agg(e),'{}') into v_gone from unnest(v_events) e where not exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=e);
  perform private.party_event_delete_events_v1(v_gone);

  select coalesce(sum(balance),0) into v_sigils from public.party_sigil_wallets_v1 where account_id=any(p_accounts);
  delete from public.party_sigil_ledger_v1 where account_id=any(p_accounts);
  delete from public.party_sigil_shop_receipts_v1 where account_id=any(p_accounts);
  delete from public.party_sigil_wallets_v1 where account_id=any(p_accounts);
  -- Ownership goes first: a style being put on right now holds the owned row, and this waits for it.
  delete from public.party_sigil_owned_name_styles_v1 where account_id=any(p_accounts);
  -- A Sigil style that is still worn makes way for the one from before. A style chosen since stays.
  update public.player_name_styles_v1 n set mode=b.style->>'mode',solid_color=b.style->>'solid_color',animation=b.style->>'animation',
    gradient_colors=array(select jsonb_array_elements_text(b.style->'gradient_colors')),updated_at=now()
  from private.party_sigil_name_style_before_v1 b where b.account_id=n.account_id and n.account_id=any(p_accounts) and b.style is not null
    and private.party_sigil_wears_style_v1(n.mode,n.solid_color,n.gradient_colors);
  get diagnostics v_rows=row_count;v_styles:=v_rows;
  delete from public.player_name_styles_v1 n using private.party_sigil_name_style_before_v1 b where b.account_id=n.account_id and n.account_id=any(p_accounts)
    and b.style is null and private.party_sigil_wears_style_v1(n.mode,n.solid_color,n.gradient_colors);
  get diagnostics v_rows=row_count;v_styles:=v_styles+v_rows;
  delete from private.party_sigil_name_style_before_v1 where account_id=any(p_accounts);
  return jsonb_build_object('events',cardinality(v_events),'unspentSigils',v_sigils,'nameStyles',v_styles);
end $$;
-- Is this what one of the Sigil name styles looks like?
create or replace function private.party_sigil_wears_style_v1(p_mode text,p_solid text,p_gradient text[])
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.party_sigil_name_styles_v1 s where s.mode=p_mode and s.colors=case when p_mode='solid' then array[p_solid] else p_gradient end);
$$;

-- Moves a running test event forward through its week by moving its dates back. Nothing else in the
-- event knows about testing time: every rule still compares the same dates with the real clock.
create or replace function private.party_event_test_shift_v1(p_event_id uuid,p_by interval)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_by<=interval '0' then return;end if;
  update private.party_weekly_event_instances_v2 set starts_at=starts_at-p_by,ends_at=ends_at-p_by where id=p_event_id and is_test and status='active';
  if not found then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  update private.party_weekly_event_members_v2 set week_start=week_start-p_by where event_id=p_event_id;
  update private.party_event_path_forks_v1 set opens_at=opens_at-p_by,closes_at=closes_at-p_by where event_id=p_event_id;
end $$;

-- What a tester can do to the test event they are in:
--   next_day         jump to the next day: today's vote is counted, tomorrow's opens
--   finish_stage     fill this stage's supplies and Event Points
--   to_finale        end the week now, so the finale is fought at once
--   finale_again     throw the finale's result away and fight it again, as often as wanted
--   encounter_again  fight a trail encounter again (p_day)
--   reset            give this test event up
create or replace function public.party_event_test_action_server_v1(p_account_id uuid,p_event_id uuid,p_action text,p_day integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_event private.party_weekly_event_instances_v2%rowtype;
  v_fork private.party_event_path_forks_v1%rowtype;
  v_day integer;
begin
  if not private.party_event_testing_for_v1(p_account_id) then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
  if p_action is null or p_action not in ('next_day','finish_stage','to_finale','finale_again','encounter_again','reset') then
    raise exception 'PARTY_EVENT_TEST_INVALID_ACTION';end if;
  perform private.party_event_one_at_a_time_v1();
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or not v_event.is_test or v_event.status='cancelled'
    or not exists(select 1 from private.party_weekly_event_members_v2 where event_id=p_event_id and account_id=p_account_id)
  then raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;

  if p_action='reset' then
    update private.party_weekly_event_instances_v2 set status='cancelled' where id=p_event_id;
    return jsonb_build_object('action',p_action,'eventId',p_event_id);
  end if;
  -- As often as wanted, for as long as the list says that attempts are unlimited.
  if p_action in ('finale_again','encounter_again') and private.live_mode_testing_v1('party_events',p_account_id)->'unlimitedAttempts' is distinct from 'true'::jsonb
  then raise exception 'PARTY_EVENT_TEST_CLOSED';end if;
  if p_action='finale_again' then
    if v_event.status<>'completed' then raise exception 'PARTY_EVENT_TEST_NO_FINALE';end if;
    delete from private.party_event_boss_leaderboard_entries_v2 where event_id=p_event_id;
    -- A reward already collected stays collected: this run can never pay the same account twice.
    delete from private.party_weekly_event_reward_entitlements_v2 where event_id=p_event_id and status='pending';
    delete from private.party_event_boss_results_v2 where event_id=p_event_id;
    update private.party_event_boss_loadouts_v2 set frozen_at=null where event_id=p_event_id;
    update private.party_weekly_event_instances_v2 set status='active',completed_at=null,finale_cleared_at=null,attempt=attempt+1 where id=p_event_id;
    return jsonb_build_object('action',p_action,'eventId',p_event_id,'attempt',v_event.attempt+1);
  end if;

  if v_event.status<>'active' or now()>=v_event.ends_at then raise exception 'PARTY_EVENT_NOT_ACTIVE';end if;
  if p_action='encounter_again' then
    select * into v_fork from private.party_event_path_forks_v1 where event_id=p_event_id and day=p_day for update;
    if not found or v_fork.status<>'resolved' or v_fork.node not in ('encounter','elite') or coalesce(v_fork.outcome->>'pending','')='true'
    then raise exception 'PARTY_EVENT_PATH_INVALID';end if;
    update private.party_event_path_forks_v1 set outcome=jsonb_strip_nulls(jsonb_build_object('pending',true,'tier',v_fork.outcome->'tier',
      'attempt',coalesce((v_fork.outcome->>'attempt')::integer,0)+1,'pointsPaid',v_fork.outcome->'pointsPaid')) where event_id=p_event_id and day=p_day;
    return jsonb_build_object('action',p_action,'eventId',p_event_id);
  end if;
  -- Play that is saved but not counted yet belongs to the time before the jump.
  perform private.party_event_capture_dungeons_v1();
  perform private.party_event_activity_process_v1(500,interval '1 day');
  perform private.party_event_contracts_process_v1(500,interval '1 day');
  if p_action='finish_stage' then
    update private.party_weekly_event_supply_orders_v2 set donated_quantity=target_quantity where event_id=p_event_id and stage=v_event.stage and kind='required';
    update private.party_weekly_event_members_v2 set activity_points=greatest(activity_points,5*v_event.stage) where event_id=p_event_id;
    update private.party_weekly_event_instances_v2 set event_points=greatest(event_points,case v_event.stage
      when 1 then round(target_points*0.25)::integer when 2 then round(target_points*0.25)::integer+round(target_points*0.50)::integer else target_points end)
    where id=p_event_id;
    perform private.party_weekly_event_maybe_advance_v2(p_event_id);
  elsif p_action='next_day' then
    v_day:=floor(extract(epoch from now()-v_event.starts_at)/86400)::integer+1;
    if v_day>=7 then raise exception 'PARTY_EVENT_TEST_LAST_DAY';end if;
    perform private.party_event_test_shift_v1(p_event_id,v_event.starts_at+make_interval(days=>v_day)-now()+interval '1 second');
    perform private.party_event_path_resolve_v1(p_event_id,f.day) from private.party_event_path_forks_v1 f where f.event_id=p_event_id and f.status='open';
    perform private.party_event_path_open_v1(p_event_id);
  else
    perform private.party_event_test_shift_v1(p_event_id,v_event.ends_at-now()+interval '1 hour 1 second');
  end if;
  return jsonb_build_object('action',p_action,'eventId',p_event_id);
end $$;

revoke all on function private.party_event_testers_v1(),private.party_event_delete_events_v1(uuid[]),private.live_mode_test_wipe_party_events_v1(uuid[]),
  private.party_sigil_wears_style_v1(text,text,text[]),private.party_event_switches_v1(boolean),private.party_event_testing_start_v1(integer,integer,integer),private.party_event_testing_stop_v1(),
  private.party_event_test_reset_v1(text,text),private.party_event_testing_overview_v1(),private.party_event_release_v1(),private.party_event_close_v1(),
  private.party_event_test_purge_v1(),private.party_event_test_shift_v1(uuid,interval) from public,anon,authenticated,service_role;
revoke all on function public.party_event_test_action_server_v1(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.party_event_test_action_server_v1(uuid,uuid,text,integer) to service_role;
commit;
