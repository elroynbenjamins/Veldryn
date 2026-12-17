-- Also recover six-hour-idle solo runs when an older ordinary activity was settled at least two hours after the last dungeon action. Require Safety AI in both paths.
create or replace function public.recover_abandoned_qmode_runs_server_v1(p_limit integer default 16, p_account_id uuid default null)
returns integer
language plpgsql security invoker
set search_path = pg_catalog, public
as $$
declare
 candidate record;
 r public.expedition_runs%rowtype;
 a uuid;
 g jsonb;
 priv jsonb;
 proj jsonb;
 ec bigint;
 cutoff timestamptz := clock_timestamp() - interval '2 hours';
 recovered integer := 0;
 changed integer;
begin
 if p_limit is null or p_limit not between 1 and 100 then
  raise exception 'invalid_worker_limit';
 end if;
 for candidate in
  select x.id, x.controller_account_id
  from public.expedition_runs x
  join public.coop_account_reservations res
    on res.run_id=x.id and res.account_id=x.controller_account_id and res.reservation_kind='run'
  join public.coop_run_private_state s on s.run_id=x.id
  join public.online_game_states gs on gs.account_id=x.controller_account_id
  where x.coop_mode='qmode' and x.status='active' and x.phase='awaiting_choice'
    and (p_account_id is null or x.controller_account_id=p_account_id)
    and s.updated_at<cutoff
    and gs.state#>>'{activity,kind}' in ('combat','mining','woodcutting','fishing','herbalism','alchemy','processing','faith','training','exploration')
    and (
      case when gs.state#>>'{activity,startedAtMs}' ~ '^[0-9]{1,16}$'
      then (gs.state#>>'{activity,startedAtMs}')::numeric between extract(epoch from s.updated_at)*1000+1 and extract(epoch from clock_timestamp())*1000
      else false end
      or (
        s.updated_at<clock_timestamp()-interval '6 hours'
        and case when gs.state#>>'{activity,lastClaimAtMs}' ~ '^[0-9]{1,16}$'
        then (gs.state#>>'{activity,lastClaimAtMs}')::numeric between extract(epoch from (s.updated_at+interval '2 hours'))*1000 and extract(epoch from clock_timestamp())*1000
        else false end
      )
    )
  order by s.updated_at,x.id limit p_limit
 loop
  a:=candidate.controller_account_id;
  -- Match the account fence used by solo dungeon entry; never wait behind
  -- an active gameplay transaction or room choice.
  if not pg_try_advisory_xact_lock(hashtextextended('online-coop:'||a::text,0)) then continue; end if;
  select * into r from public.expedition_runs
   where id=candidate.id and controller_account_id=a and coop_mode='qmode'
     and status='active' and phase='awaiting_choice' for update skip locked;
  if not found then continue; end if;
  select state into g from public.online_game_states where account_id=a for update skip locked;
  if not found or g#>>'{activity,kind}' is null or g#>>'{activity,kind}' not in ('combat','mining','woodcutting','fishing','herbalism','alchemy','processing','faith','training','exploration') then continue; end if;
  select state_json into priv from public.coop_run_private_state
   where run_id=r.id and updated_at<cutoff
     and (
      case when g#>>'{activity,startedAtMs}' ~ '^[0-9]{1,16}$'
      then (g#>>'{activity,startedAtMs}')::numeric between extract(epoch from updated_at)*1000+1 and extract(epoch from clock_timestamp())*1000
      else false end
      or (
        updated_at<clock_timestamp()-interval '6 hours'
        and case when g#>>'{activity,lastClaimAtMs}' ~ '^[0-9]{1,16}$'
        then (g#>>'{activity,lastClaimAtMs}')::numeric between extract(epoch from (updated_at+interval '2 hours'))*1000 and extract(epoch from clock_timestamp())*1000
        else false end
      )
    )
   for update skip locked;
  if not found or priv#>>'{run,phase}' is distinct from 'awaiting_choice' or priv ? 'pending' then continue; end if;
  select projection_json,event_cursor into proj,ec from public.coop_run_client_snapshots
    where run_id=r.id and state_version=r.state_version and updated_at<cutoff for update skip locked;
  if not found or proj->>'phase' is distinct from 'awaiting_choice'
     or proj#>>'{settlement,status}' is distinct from 'not_ready' then continue; end if;
  perform 1 from public.coop_account_reservations
    where account_id=a and run_id=r.id and reservation_kind='run' for update skip locked;
  if not found then continue; end if;
  perform 1 from public.coop_run_access_memberships
    where run_id=r.id and account_id=a and active and membership_kind='controller'
      and last_seen_at<cutoff and presence_status='safety_ai' for update skip locked;
  if not found then continue; end if;
  -- Never touch live parties, resolving rooms, rewards awaiting collection,
  -- or another human participant. Historical receipts remain immutable.
  if exists(select 1 from public.coop_run_access_memberships where run_id=r.id and account_id<>a and active)
    or exists(select 1 from public.expedition_run_members where run_id=r.id and member_kind='human' and account_id is distinct from a)
    or not exists(select 1 from public.expedition_run_members where run_id=r.id and member_kind='human' and account_id=a)
    or exists(select 1 from public.live_dungeon_account_slots where account_id=a)
    or exists(select 1 from public.coop_due_jobs where resource_id=r.id::text and status<>'complete')
    or exists(select 1 from public.coop_reward_entitlements where run_id=r.id and claimed_at is null)
  then continue; end if;
  priv:=jsonb_set(priv,'{run,phase}','"abandoned"'::jsonb);
  proj:=(proj-'boonOffers'-'artifactOffers'-'selectedNodeId'-'resolvesAtMs')
    ||jsonb_build_object('phase','abandoned','stateVersion',r.state_version+1,
      'decisionRevision',r.state_version+1,'options','[]'::jsonb,'potionPreparationOpen',false);
  perform public.commit_coop_runtime_server_v1(r.id,a,r.state_version,'abandoned',
    r.current_node_id,r.cleared_pre_boss_count,priv,proj,ec+1,'run_abandoned',proj,
    'qmode-expiry:'||r.id::text||':abandoned');
  delete from public.coop_account_reservations where account_id=a and run_id=r.id and reservation_kind='run';
  get diagnostics changed=row_count;
  if changed<>1 then raise exception 'qmode_recovery_reservation_changed'; end if;
  update public.coop_run_access_memberships set active=false,left_at=clock_timestamp(),presence_status='dropped'
    where run_id=r.id and account_id=a and active;
  get diagnostics changed=row_count;
  if changed<>1 then raise exception 'qmode_recovery_membership_changed'; end if;
  update public.expedition_run_members set active_participant_account_id=null
    where run_id=r.id and active_participant_account_id=a;
  recovered:=recovered+1;
 end loop;
 return recovered;
end;
$$;
revoke all on function public.recover_abandoned_qmode_runs_server_v1(integer,uuid) from public,anon,authenticated;
grant execute on function public.recover_abandoned_qmode_runs_server_v1(integer,uuid) to service_role;

