-- REVIEWED PLAN ONLY. Arm access Monday, never create or impersonate a leader's
-- event. Edit the attestation marker only after signed normal production Android app,
-- exact hosted dedicated capability/Auth/readback, migration/lock proof and
-- selected/nonselected smoke are independently verified. Not deployment approval.
begin;
set local lock_timeout='8s';
set local veldryn.monday_party_attestation='NOT_VERIFIED';
-- Fill privately with the independently approved exact six party/account pairs,
-- sorted by partyId then accountId; never commit production identifiers.
set local veldryn.monday_party_approved_members='NOT_VERIFIED';
do $launch$
declare
 g public.ops_remote_config%rowtype; t private.party_event_testing_v1%rowtype; p public.parties%rowtype;
 v_party_ids uuid[]; v_roster_count integer; v_distinct_count integer; v_approved jsonb; v_actual jsonb;
 v_monday timestamptz:='2026-12-28T00:00:00Z';v_now timestamptz:=now();
 v_enabled boolean;v_mitigation boolean;
begin
 if current_setting('veldryn.monday_party_attestation',true) is distinct from 'HOSTED_SIGNED_SELECTED_PREFLIGHT_VERIFIED' then raise exception 'PARTY_MONDAY_PREFLIGHT_NOT_ATTESTED';end if;
 if to_regprocedure('private.party_event_start_admitted_v1(uuid,text,bigint,jsonb,text,text)') is null or to_regprocedure('public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text)') is null
   or to_regclass('private.party_event_formation_settings_v1') is null or to_regclass('private.party_event_selected_party_members_v1') is null or to_regclass('private.party_event_selected_party_scope_v1') is null then raise exception 'PARTY_START_ADMISSION_MISSING';end if;
 if has_function_privilege('authenticated','public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text)','execute') or has_function_privilege('service_role','private.party_event_start_admitted_v1(uuid,text,bigint,jsonb,text,text)','execute') then raise exception 'PARTY_START_ADMISSION_GRANT_INCORRECT';end if;
 select * into g from public.ops_remote_config where config_key='feature.party_events_weekly.live' for update;
 if not found or g.enabled is distinct from true or g.exposure<>'server_only' or g.value_type<>'json' or g.rollout_percent<>100
   or g.active_from is not null or g.active_until is not null or g.current_value->>'mode' is distinct from 'accounts'
   or jsonb_typeof(g.current_value->'accounts') is distinct from 'array' or g.current_value#>'{testing,refundable}' is distinct from 'true'::jsonb then raise exception 'PARTY_SELECTED_POLICY_CHANGED';end if;
 if jsonb_array_length(g.current_value->'accounts')<>6 or (select count(*) from private.live_mode_testers_v1 where mode='party_events' and settled_at is null)<>6
   or exists(select 1 from private.live_mode_testers_v1 l where l.mode='party_events' and l.settled_at is null and not (g.current_value->'accounts' ? l.account_id::text)) then raise exception 'PARTY_SELECTED_COHORT_CHANGED';end if;
 -- Same tester serialization as both start lanes. No party action is made.
 perform private.party_event_one_at_a_time_v1();
 -- Both current approved parties must be exact, disjoint and complete.
 -- Lock the parent rows in stable ID order, as ordinary join/leave writers do.
 select array_agg(x.id order by x.id) into v_party_ids from (
  select id from public.parties where short_name in ('FROST','PUSH') and status='active' order by id for update
 ) x;
 if coalesce(cardinality(v_party_ids),0)<>2
   or (select count(*) from public.parties where id=any(v_party_ids) and short_name='FROST')<>1
   or (select count(*) from public.parties where id=any(v_party_ids) and short_name='PUSH')<>1
 then raise exception 'PARTY_SELECTED_PARTIES_CHANGED';end if;
 for p in select * from public.parties where id=any(v_party_ids) order by id loop
  if not (g.current_value->'accounts' ? p.leader_account_id::text)
   or (select count(*) from public.party_members where party_id=p.id and left_at is null)<>(case p.short_name when 'FROST' then 4 when 'PUSH' then 2 end)
   or exists(select 1 from public.party_members m where m.party_id=p.id and m.left_at is null and (not (g.current_value->'accounts' ? m.account_id::text) or not exists(select 1 from public.online_game_states s where s.account_id=m.account_id)))
   or not exists(select 1 from public.party_members m where m.party_id=p.id and m.account_id=p.leader_account_id and m.left_at is null)
  then raise exception 'PARTY_SELECTED_ROSTER_CHANGED';end if;
 end loop;
 select count(*),count(distinct account_id) into v_roster_count,v_distinct_count from public.party_members
 where party_id=any(v_party_ids) and left_at is null;
 if v_roster_count<>6 or v_distinct_count<>6 then raise exception 'PARTY_SELECTED_ROSTER_OVERLAP';end if;
 -- Names and a six-account union alone do not prove the independently
 -- approved party IDs or the original assignment of each tester.
 begin v_approved:=current_setting('veldryn.monday_party_approved_members',true)::jsonb;
 exception when others then raise exception 'PARTY_SELECTED_IMMUTABLE_SCOPE_NOT_ATTESTED';end;
 select jsonb_agg(jsonb_build_object('partyId',party_id,'accountId',account_id) order by party_id,account_id) into v_actual
 from public.party_members where party_id=any(v_party_ids) and left_at is null;
 if v_actual is distinct from v_approved then raise exception 'PARTY_SELECTED_IMMUTABLE_SCOPE_CHANGED';end if;
 -- Lock the scope singleton; configure the exact initial frozen membership only
 -- on first admission. A re-run cannot replace an approved UUID or member.
 perform 1 from private.party_event_selected_party_scope_v1 where singleton for update;
 if not found then raise exception 'PARTY_SELECTED_SCOPE_MISSING';end if;
 if exists(select 1 from private.party_event_selected_party_scope_v1 where singleton and enabled) then
   if (select count(*) from private.party_event_selected_party_members_v1)<>6
      or exists(select 1 from private.party_event_selected_party_members_v1 s where not exists(select 1 from public.party_members m where m.party_id=s.party_id and m.account_id=s.account_id and m.left_at is null and m.party_id=any(v_party_ids)))
   then raise exception 'PARTY_SELECTED_IMMUTABLE_SCOPE_CHANGED';end if;
 else
   if exists(select 1 from private.party_event_testing_v1 where id=1 and enabled) then raise exception 'PARTY_SELECTED_IMMUTABLE_SCOPE_CHANGED';end if;
   if exists(select 1 from private.party_event_selected_party_members_v1) then raise exception 'PARTY_SELECTED_IMMUTABLE_SCOPE_CHANGED';end if;
   insert into private.party_event_selected_party_members_v1(party_id,account_id) select party_id,account_id from public.party_members where party_id=any(v_party_ids) and left_at is null;
   update private.party_event_selected_party_scope_v1 set enabled=true where singleton;
 end if;
 if v_now<v_monday then raise exception 'PARTY_MONDAY_ADMISSION_OUTSIDE_DAY';end if;
 select * into t from private.party_event_testing_v1 where id=1 for update;
 if not found or not exists(select 1 from private.party_weekly_event_gate_v2 where id=1) or not exists(select 1 from private.party_event_leaderboard_gate_v2 where id=1) or not exists(select 1 from public.party_sigil_shop_settings_v1 where singleton) then raise exception 'PARTY_GATE_SINGLETON_MISSING';end if;
 select enabled,mitigation_enabled into v_enabled,v_mitigation from private.party_event_formation_settings_v1 where singleton for update;
 if t.enabled then
  if t.goal_speed=1 and t.paid_runs_per_week=1 and t.expires_at>=v_monday+interval '14 days' and t.expires_at<v_monday+interval '15 days'
   and t.expires_at>v_now and v_enabled and v_mitigation and g.current_value#>'{testing,unlimitedAttempts}'='false'::jsonb
   and exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled) and exists(select 1 from private.party_event_leaderboard_gate_v2 where id=1 and enabled)
   and exists(select 1 from public.party_sigil_shop_settings_v1 where singleton and enabled) then return;end if;
  raise exception 'PARTY_EXISTING_TEST_DIFFERS';
 end if;
 if v_now<v_monday or v_now>=v_monday+interval '1 day' then raise exception 'PARTY_MONDAY_ADMISSION_OUTSIDE_DAY';end if;
 if coalesce(v_enabled,false) or coalesce(v_mitigation,false) or exists(select 1 from private.party_weekly_event_instances_v2)
   or exists(select 1 from private.party_event_test_payouts_v1)
   or exists(select 1 from private.live_mode_test_ledger_v1 where mode='party_events' and settlement_id is null)
   or exists(select 1 from private.party_weekly_event_gate_v2 where id=1 and enabled)
 then raise exception 'PARTY_FIRST_EVENT_HISTORY_OR_GATE_PRESENT';end if;
 if g.current_value#>'{testing,unlimitedAttempts}' not in ('true'::jsonb,'false'::jsonb) or g.current_value#>'{testing,unlimitedAttempts}' is null then raise exception 'PARTY_TEST_ATTEMPT_POLICY_CHANGED';end if;
 update public.ops_remote_config set current_value=jsonb_set(g.current_value,'{testing,unlimitedAttempts}','false'::jsonb),updated_at=now() where config_key=g.config_key;
 -- Normal speed, one paid refundable test run/week, real seven-day timer from
 -- each selected leader's authenticated start. The 14-day access window allows
 -- completion and a claim/drain buffer; never leave an active B to expire.
 perform private.party_event_testing_start_v1(14,1,1);
 insert into private.party_event_formation_settings_v1(singleton,enabled,mitigation_enabled) values(true,true,true)
 on conflict(singleton) do update set enabled=true,mitigation_enabled=true;
end
$launch$;
select private.party_event_testing_overview_v1() as selected_test_status;
select enabled,mitigation_enabled from private.party_event_formation_settings_v1 where singleton;
commit;
