-- Party Events: the owner's switches for testing and release, and what a tester can do to a test event.
--
-- Everything stays closed after this file: it only adds functions. The owner's functions are private
-- and run from the SQL editor (see docs/operations/party-events-tester-runbook.md):
--   private.party_event_tester_add_v1(who, note)     who is a character name or an account id
--   private.party_event_tester_remove_v1(who)
--   private.party_event_testing_start_v1(days, goal_speed, paid_runs)   and   private.party_event_testing_stop_v1()
--   private.party_event_test_reset_v1(who)           gives up the party's test event
--   private.party_event_testing_overview_v1()        what is on, for how long, for how many
--   private.party_event_release_v1() / private.party_event_close_v1()
-- A tester starts and restarts the event in the app; the server sizes its supplies there.
begin;
set local lock_timeout='5s';

do $check$ begin
  if to_regprocedure('private.party_event_testing_for_v1(uuid)') is null or to_regprocedure('private.party_event_create_v3(uuid,text,bigint,jsonb,text)') is null
  then raise exception 'party_events_live_service_v1_missing';end if;
end $check$;

-- An account, from its id or from the exact name of one of its characters.
create or replace function private.party_event_find_account_v1(p_who text)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare v_ids uuid[];
begin
  if p_who is null or btrim(p_who)='' then raise exception 'TESTER_NAME_REQUIRED';end if;
  if btrim(p_who) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select array_agg(u.id) into v_ids from auth.users u where u.id=btrim(p_who)::uuid;
  else
    select array_agg(distinct c.account_id) into v_ids from public.characters c where lower(c.name)=lower(btrim(p_who));
  end if;
  if v_ids is null then raise exception 'TESTER_NOT_FOUND: %',p_who;end if;
  if cardinality(v_ids)>1 then raise exception 'TESTER_NAME_NOT_UNIQUE: use the account id instead of %',p_who;end if;
  return v_ids[1];
end $$;

create or replace function private.party_event_tester_add_v1(p_who text,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_account uuid:=private.party_event_find_account_v1(p_who);
begin
  insert into private.party_event_testers_v1(account_id,note) values(v_account,p_note)
  on conflict(account_id) do update set note=coalesce(excluded.note,private.party_event_testers_v1.note);
  return jsonb_build_object('added',v_account,'testers',(select count(*) from private.party_event_testers_v1));
end $$;
create or replace function private.party_event_tester_remove_v1(p_who text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_account uuid:=private.party_event_find_account_v1(p_who);
begin
  delete from private.party_event_testers_v1 where account_id=v_account;
  return jsonb_build_object('removed',v_account,'testers',(select count(*) from private.party_event_testers_v1));
end $$;

create or replace function private.party_event_switches_v1(p_open boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  update private.party_weekly_event_gate_v2 set enabled=p_open,updated_at=now() where id=1;
  update private.party_event_leaderboard_gate_v2 set enabled=p_open,updated_at=now() where id=1;
  update public.party_sigil_shop_settings_v1 set enabled=p_open,updated_at=now() where singleton;
end $$;

-- Opens Party Events to the listed testers, as test events. Runs out by itself after p_days.
create or replace function private.party_event_testing_start_v1(p_days integer,p_goal_speed integer default 60,p_paid_runs_per_week integer default 2)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if p_days is null or p_days not between 1 and 14 then raise exception 'TESTING_LASTS_1_TO_14_DAYS';end if;
  if p_goal_speed is null or p_goal_speed not between 1 and 240 then raise exception 'GOAL_SPEED_IS_1_TO_240';end if;
  if p_paid_runs_per_week is null or p_paid_runs_per_week not between 0 and 10 then raise exception 'PAID_RUNS_ARE_0_TO_10';end if;
  if exists(select 1 from private.party_event_audience_v1 where id=1 and everyone) then raise exception 'PARTY_EVENTS_ARE_OPEN_TO_EVERYONE';end if;
  if not exists(select 1 from private.party_event_testers_v1) then raise exception 'ADD_A_TESTER_FIRST';end if;
  update private.party_event_testing_v1 set enabled=true,expires_at=now()+make_interval(days=>p_days),goal_speed=p_goal_speed,
    paid_runs_per_week=p_paid_runs_per_week,updated_at=now() where id=1;
  perform private.party_event_switches_v1(true);
  return private.party_event_testing_overview_v1();
end $$;
-- Ends testing. Every test event is closed; what testers already collected stays theirs. Party
-- Events close again for everybody, unless they are already open to all.
create or replace function private.party_event_testing_stop_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  update private.party_event_testing_v1 set enabled=false,updated_at=now() where id=1;
  update private.party_weekly_event_instances_v2 set status='cancelled' where is_test and status<>'cancelled';
  if not exists(select 1 from private.party_event_audience_v1 where id=1 and everyone) then perform private.party_event_switches_v1(false);end if;
  return private.party_event_testing_overview_v1();
end $$;
-- Gives up the test event of the party this tester is in. The next one starts clean, in the app.
create or replace function private.party_event_test_reset_v1(p_who text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_account uuid:=private.party_event_find_account_v1(p_who);v_count integer;
begin
  update private.party_weekly_event_instances_v2 i set status='cancelled' where i.is_test and i.status<>'cancelled'
    and exists(select 1 from private.party_weekly_event_members_v2 m where m.event_id=i.id and m.account_id=v_account);
  get diagnostics v_count=row_count;
  return jsonb_build_object('reset',v_count);
end $$;
create or replace function private.party_event_testing_overview_v1()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('openToEveryone',(select everyone from private.party_event_audience_v1 where id=1),
    'partyEventsOn',(select enabled from private.party_weekly_event_gate_v2 where id=1),
    'rankingsOn',(select enabled from private.party_event_leaderboard_gate_v2 where id=1),
    'sigilShopOn',(select enabled from public.party_sigil_shop_settings_v1 where singleton),
    'testingOn',private.party_event_testing_on_v1(),'testingUntil',s.expires_at,'goalSpeed',s.goal_speed,'paidRunsPerWeek',s.paid_runs_per_week,
    'testers',(select count(*) from private.party_event_testers_v1),
    'runningTestEvents',(select count(*) from private.party_weekly_event_instances_v2 where is_test and status='active'),
    'runningRealEvents',(select count(*) from private.party_weekly_event_instances_v2 where not is_test and status='active'))
  from private.party_event_testing_v1 s where s.id=1;
$$;
-- The real release: testing ends first, then the event opens to all players.
create or replace function private.party_event_release_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform private.party_event_testing_stop_v1();
  update private.party_event_audience_v1 set everyone=true,updated_at=now() where id=1;
  perform private.party_event_switches_v1(true);
  return private.party_event_testing_overview_v1();
end $$;
-- Closes everything for everyone. Events, rewards and Sigils are kept and continue when it reopens.
create or replace function private.party_event_close_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  update private.party_event_audience_v1 set everyone=false,updated_at=now() where id=1;
  return private.party_event_testing_stop_v1();
end $$;
-- Clears finished test events and their rankings. The list of paid test runs is kept.
create or replace function private.party_event_test_purge_v1()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_ids uuid[];
begin
  if private.party_event_testing_on_v1() then raise exception 'TURN_TESTING_OFF_FIRST';end if;
  select coalesce(array_agg(id),'{}') into v_ids from private.party_weekly_event_instances_v2 where is_test;
  delete from private.party_event_boss_leaderboard_entries_v2 where event_id=any(v_ids);
  delete from private.party_weekly_event_reward_entitlements_v2 where event_id=any(v_ids);
  delete from private.party_event_boss_results_v2 where event_id=any(v_ids);
  delete from private.party_event_boss_loadouts_v2 where event_id=any(v_ids);
  delete from private.party_weekly_event_activity_receipts_v2 where event_id=any(v_ids);
  delete from private.party_weekly_event_supply_receipts_v2 where event_id=any(v_ids);
  delete from private.party_weekly_event_instances_v2 where id=any(v_ids);
  return jsonb_build_object('removed',cardinality(v_ids));
end $$;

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
  select * into v_event from private.party_weekly_event_instances_v2 where id=p_event_id for update;
  if not found or not v_event.is_test or v_event.status='cancelled'
    or not exists(select 1 from private.party_weekly_event_members_v2 where event_id=p_event_id and account_id=p_account_id)
  then raise exception 'PARTY_EVENT_MEMBER_NOT_ENROLLED';end if;

  if p_action='reset' then
    update private.party_weekly_event_instances_v2 set status='cancelled' where id=p_event_id;
    return jsonb_build_object('action',p_action,'eventId',p_event_id);
  end if;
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

revoke all on function private.party_event_find_account_v1(text),private.party_event_tester_add_v1(text,text),private.party_event_tester_remove_v1(text),
  private.party_event_switches_v1(boolean),private.party_event_testing_start_v1(integer,integer,integer),private.party_event_testing_stop_v1(),
  private.party_event_test_reset_v1(text),private.party_event_testing_overview_v1(),private.party_event_release_v1(),private.party_event_close_v1(),
  private.party_event_test_purge_v1(),private.party_event_test_shift_v1(uuid,interval) from public,anon,authenticated,service_role;
revoke all on function public.party_event_test_action_server_v1(uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.party_event_test_action_server_v1(uuid,uuid,text,integer) to service_role;
commit;
