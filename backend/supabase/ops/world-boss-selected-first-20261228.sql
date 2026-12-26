-- REVIEWED PLAN ONLY. Owner approved these selected-test parameters, NOT an
-- immediate deployment. Replace the unverified marker only after exact hosted
-- artifact/auth, signed client, secret, release migrations and selected/nonselected
-- smoke evidence has been independently verified by the operator. This marker
-- is an acknowledgement, NOT evidence or a substitute for the runbook.
-- First V116 normal-cadence Hollowroot, refundable cohort; never public.
begin;
set local lock_timeout='8s';
set local veldryn.monday_wb_attestation='NOT_VERIFIED';
do $launch$
declare
 g public.ops_remote_config%rowtype;e world_boss_v110.events%rowtype;
 v_start bigint:=1798416000000; -- 2026-12-28T00:00:00Z
 v_end bigint:=1799625600000; -- 2027-01-11T00:00:00Z
 v_id text:='WB_20261228_HOLLOWROOT';v_season text:='WB_SEASON_20261228';
 v_hp bigint:=1480000;v_goals jsonb:='{"tier1At":2,"tier2At":4}';
begin
 if current_setting('veldryn.monday_wb_attestation',true) is distinct from 'HOSTED_SIGNED_SELECTED_PREFLIGHT_VERIFIED' then raise exception 'WB_MONDAY_PREFLIGHT_NOT_ATTESTED';end if;
 -- Same advisory key as the V116 DB guard; no race between two operator runs.
 perform pg_advisory_xact_lock(hashtext('world_boss_v116_event_schedule'));
 if not exists(select 1 from pg_trigger where tgrelid=to_regclass('world_boss_v110.events') and tgname='world_boss_flexible_event_schedule_v116' and tgenabled='O') then raise exception 'WORLD_BOSS_FLEXIBLE_POLICY_MISSING';end if;
 select * into g from public.ops_remote_config where config_key='feature.world_boss.live' for update;
 if not found or g.enabled is distinct from true or g.exposure<>'server_only' or g.value_type<>'json' or g.rollout_percent<>100
   or g.active_from is not null or g.active_until is not null or g.current_value->>'mode' is distinct from 'accounts'
   or jsonb_typeof(g.current_value->'accounts') is distinct from 'array' or g.current_value#>'{testing,refundable}' is distinct from 'true'::jsonb then raise exception 'WB_SELECTED_POLICY_CHANGED';end if;
 if jsonb_array_length(g.current_value->'accounts')<>5 or (select count(*) from private.live_mode_testers_v1 where mode='world_boss' and settled_at is null)<>5
    or exists(select 1 from private.live_mode_testers_v1 t where t.mode='world_boss' and t.settled_at is null and not (g.current_value->'accounts' ? t.account_id::text)) then raise exception 'WB_SELECTED_COHORT_CHANGED';end if;
 select * into e from world_boss_v110.events where event_id=v_id;
 if found then
  if e.boss_id<>'hollowroot' or e.season_id is distinct from v_season or e.starts_at_ms<>v_start or e.ends_at_ms<>v_end or e.shop_closes_at_ms<>v_end
    or e.world_max_hp<>v_hp or e.camp_goals is distinct from v_goals or e.schedule_policy<>'flexible_v116' or g.current_value#>'{testing,unlimitedAttempts}' is distinct from 'false'::jsonb
  then raise exception 'WB_EXISTING_EVENT_DIFFERS';end if;
  -- Exact readback, including after play: never reset HP, camp, receipts or clock.
  return;
 end if;
 if clock_timestamp()>=to_timestamp(v_start/1000.0) then raise exception 'WB_MONDAY_WINDOW_MISSED_DO_NOT_BACKDATE';end if;
 if exists(select 1 from world_boss_v110.events) or exists(select 1 from world_boss_v110.accounts) or exists(select 1 from world_boss_v110.grants)
   or exists(select 1 from world_boss_v110.rankings) or exists(select 1 from world_boss_v110.wallets) or exists(select 1 from world_boss_v110.rosters)
   or exists(select 1 from world_boss_v110.replays) or exists(select 1 from private.live_mode_test_ledger_v1 where mode='world_boss' and settlement_id is null)
 then raise exception 'WB_FIRST_EVENT_HISTORY_PRESENT';end if;
 if g.current_value#>'{testing,unlimitedAttempts}' not in ('true'::jsonb,'false'::jsonb) or g.current_value#>'{testing,unlimitedAttempts}' is null then raise exception 'WB_TEST_ATTEMPT_POLICY_CHANGED';end if;
 -- Existing tester ledger and refundable policy are retained, only attempts
 -- become normal three/event. No cleanup or refund is run at admission.
 update public.ops_remote_config set current_value=jsonb_set(g.current_value,'{testing,unlimitedAttempts}','false'::jsonb),updated_at=now() where config_key=g.config_key;
 insert into world_boss_v110.events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,revision,season_id,camp_goals)
 values(v_id,'hollowroot',v_start,v_end,v_end,v_hp,v_hp,1,v_season,v_goals);
end
$launch$;
select event_id,boss_id,to_timestamp(starts_at_ms/1000.0) starts_utc,to_timestamp(ends_at_ms/1000.0) ends_utc,
 to_timestamp(shop_closes_at_ms/1000.0) shop_utc,world_max_hp,remaining_hp,revision,camp_goals,schedule_policy
 from world_boss_v110.events where event_id='WB_20261228_HOLLOWROOT';
commit;
