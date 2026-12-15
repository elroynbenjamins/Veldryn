-- DISPOSABLE QA ONLY. Separate private V14-compatible credit path.
-- Preserves source identity, 900s conversion and 40 EP cap. Does not
-- replace legacy V14, alter sealed finale snapshots or pay rewards.
-- Delayed recurring credit is allowed until a terminal certificate exists.
-- Null means source not eligible under the canonical source-time rules.
BEGIN;
create function private.credit_party_event_activity_23_review(
 p_party_id uuid,p_event_starts_at timestamptz,
 p_source_type text,p_source_ref uuid,p_node_id text,
 p_actor_account_id uuid,p_request_id text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 w private.party_event_weeks_v11%rowtype;
 s private.party_event_stages_v11%rowtype;
 member_progress private.party_event_member_progress_v14%rowtype;
 existing private.party_event_activity_credits_v14%rowtype;
 v_account_id uuid;
 v_character_id uuid;
 v_joined_at timestamptz;
 v_occurred_at timestamptz;
 v_begin_at timestamptz;
 v_seconds integer;
 v_source_id text;
 v_participants integer;
 v_weight numeric;
 v_points integer;
 v_available integer;
 v_next_carry integer;
 v_now timestamptz;
 v_total_points integer;
 v_stage_ends_at timestamptz;
begin
 if p_party_id is null or p_event_starts_at is null
  or p_source_ref is null or p_source_type is null
  or p_request_id is null or length(p_request_id) not between 8 and 180
 then raise exception 'party_event_v14_invalid_input';end if;

 -- Stable globally unique source identity; exact retries can be replayed from
 -- the private immutable credit even after party membership/presence expires.
 if p_source_type='idle' and p_node_id is null and p_actor_account_id is null then
  v_source_id:='idle:'||p_source_ref::text;
 elsif p_source_type='craft' and p_node_id is null and p_actor_account_id is null then
  v_source_id:='craft:'||p_source_ref::text;
 elsif p_source_type='coop_node' and p_node_id is not null
   and length(p_node_id) between 1 and 100 and p_actor_account_id is not null then
  v_source_id:='coop:'||encode(sha256(convert_to(
   p_source_ref::text||':'||p_node_id||':'||p_actor_account_id::text,'UTF8')),'hex');
 else raise exception 'party_event_v14_invalid_source_shape';end if;

 -- Lock the entire week: serializes different accounts, source replays and
 -- stage transitions, so 40-EP caps and party total cannot race.
 select * into w from private.party_event_weeks_v11
 where party_id=p_party_id and event_starts_at=p_event_starts_at for update;
 if not found then raise exception 'party_event_v14_week_missing';end if;
 v_now:=clock_timestamp();

 select * into existing from private.party_event_activity_credits_v14
  where source_event_id=v_source_id or request_id=p_request_id for update;
 if found then
  if existing.source_event_id is distinct from v_source_id
   or existing.request_id is distinct from p_request_id
   or existing.party_id is distinct from p_party_id
   or existing.event_starts_at is distinct from p_event_starts_at
  then raise exception 'party_event_v14_conflicting_replay';end if;
  return jsonb_build_object('creditId',existing.id,'replayed',true,
    'eventPointsGranted',existing.points_credited,'totalMemberPoints',
    (select activity_points from private.party_event_member_progress_v14
       where party_id=p_party_id and event_starts_at=p_event_starts_at
        and account_id=existing.account_id),'stage',existing.stage);
 end if;


 -- Do not infer stage from dispatch time. Resolve the immutable source
 -- first. A previously recorded receipt still replays even after settlement.
 if w.active_stage not between 1 and 3 or v_now<w.event_starts_at
 then raise exception 'PE23_INVALID_WEEK';end if;
 if not exists(select 1 from private.party_event_enrollment_plans_23_review p
  where p.party_id=w.party_id and p.event_starts_at=w.event_starts_at)
 then raise exception 'PE23_MISSING_ENROLLMENT_PLAN';end if;

 if p_source_type='idle' then
  select c.account_id,c.id,r.created_at,
    r.created_at-make_interval(secs=>r.elapsed_sec),
    r.elapsed_sec
   into v_account_id,v_character_id,v_occurred_at,v_begin_at,v_seconds
  from public.idle_claim_receipts r
  join public.characters c on c.id=r.character_id
  join private.party_event_gathering_activities_v13 a
   on a.activity_id=r.activity_id and a.enabled
  where r.claim_id=p_source_ref and r.elapsed_sec>=a.min_elapsed_sec
    and r.elapsed_sec between 60 and 86400
    and r.resource_amount>0 and r.xp_amount>=0;
  if not found then return null;end if;

 elsif p_source_type='craft' then
  select c.account_id,c.id,r.created_at,wgt.units_per_action
   into v_account_id,v_character_id,v_occurred_at,v_weight
  from public.craft_receipts r
  join public.characters c on c.id=r.character_id
  join public.party_activity_weights_v16 wgt
    on wgt.kind='crafting' and wgt.content_id=r.recipe_id
  where r.receipt_id=p_source_ref and r.quantity>0
    and r.quantity<=100000 and wgt.units_per_action>0;
  if not found then return null;end if;
  -- Existing v16 crafting weights are measured against roughly one minute
  -- of baseline effort. Convert those server-authoritative weights to
  -- conservative whole seconds; cap one craft receipt at one hour of effort
  -- to avoid minting 40 EP from a bulk claim banked before the event.
  select least(3600::numeric, greatest(1::numeric,ceil(r.quantity*v_weight*60)))::integer
  into v_seconds from public.craft_receipts r where r.receipt_id=p_source_ref;
  v_begin_at:=v_occurred_at;

 elsif p_source_type='coop_node' then

   -- V49: verify a HUMAN account/character witnessed by the finalized
   -- canonical node transaction. The witness was captured BEFORE the later
   -- disconnect or run cleanup, never supplied by the client or a replay.
   select witness.account_id,witness.character_id,witness.node_committed_at
    into v_account_id,v_character_id,v_occurred_at
   from private.party_event_coop_node_actors_v49 witness
   join public.coop_node_results source
    on source.run_id=witness.run_id and source.node_id=witness.node_id
     and source.success=true
     and source.committed_at=witness.node_committed_at
     and source.fencing_generation=witness.fencing_generation
     and source.start_state_hash=witness.start_state_hash
   where witness.run_id=p_source_ref
    and witness.node_id=p_node_id
    and witness.account_id=p_actor_account_id;
   if not found then return null;end if;

   -- Count only REAL witnessed human participants of THIS event's frozen
   -- roster; no Echo, late member, other party or post-node disconnect
   -- shortcut is accepted. No mutable access.active lookup at credit time.
   select count(distinct roster.account_id) into v_participants
   from private.party_event_roster_v11 roster
   join private.party_event_coop_node_actors_v49 witness
    on witness.run_id=p_source_ref and witness.node_id=p_node_id
     and witness.account_id=roster.account_id
     and witness.character_id=roster.character_id
     and witness.node_committed_at=v_occurred_at
   where roster.party_id=p_party_id and roster.event_starts_at=p_event_starts_at
    and roster.joined_at<=witness.node_committed_at;
   if v_participants<2 then return null;end if;
   -- A successful legitimate human shared node = 15-minute-equivalent EP.
   v_seconds:=900;v_begin_at:=v_occurred_at;
 end if;


 -- Historical intervals are half-open: [opened_at,next_opened_at).
 -- A source at the transition belongs to the new stage, not both.
 select * into s from private.party_event_stages_v11
 where party_id=p_party_id and event_starts_at=p_event_starts_at
  and opened_at<=v_occurred_at order by stage desc limit 1 for share;
 if not found then return null;end if;
 select coalesce(min(opened_at),w.event_ends_at) into v_stage_ends_at
 from private.party_event_stages_v11 where party_id=p_party_id
 and event_starts_at=p_event_starts_at and stage>s.stage;
 if v_occurred_at>=least(v_stage_ends_at,w.event_ends_at)
  or (p_source_type='idle' and s.stage<>1)
  or (p_source_type='craft' and s.stage not in(2,3))
  or (p_source_type='coop_node' and s.stage<>2)
 then return null;end if;
 select joined_at into v_joined_at from private.party_event_roster_v11
  where party_id=p_party_id and event_starts_at=p_event_starts_at
   and account_id=v_account_id and character_id=v_character_id;
 if v_joined_at is null or v_begin_at is null
   or v_begin_at<greatest(v_joined_at,s.opened_at)
   or v_occurred_at<v_begin_at or v_occurred_at>v_now
   or v_occurred_at>=w.event_ends_at or v_seconds is null
   or v_seconds<1 or v_seconds>86400
 then return null;end if;

 -- Only a genuinely eligible source reaches the write fence. A missing
 -- eligible receipt after certification is a reconciliation error, never
 -- silently acknowledged or used to change a signed terminal ledger.
 if w.status='settled' or exists(
  select 1 from private.party_event_terminal_certificates_23_review t
  where t.party_id=w.party_id and t.event_starts_at=w.event_starts_at)
 then raise exception 'PE23_ELIGIBLE_SOURCE_AFTER_CERTIFICATION';end if;

 insert into private.party_event_member_progress_v14(
  party_id,event_starts_at,account_id)
 values(p_party_id,p_event_starts_at,v_account_id)
 on conflict(party_id,event_starts_at,account_id) do nothing;
 select * into member_progress from private.party_event_member_progress_v14
 where party_id=p_party_id and event_starts_at=p_event_starts_at
  and account_id=v_account_id for update;
 v_available:=greatest(0,40-member_progress.activity_points);
 v_points:=least(v_available,floor((member_progress.carried_seconds+v_seconds)/900.0)::integer);
 v_next_carry:=case when v_points>=v_available then 0
  else mod(member_progress.carried_seconds+v_seconds,900) end;

 update private.party_event_member_progress_v14
  set activity_points=activity_points+v_points,
   carried_seconds=v_next_carry,updated_at=v_now
  where party_id=p_party_id and event_starts_at=p_event_starts_at
   and account_id=v_account_id;

 insert into private.party_event_activity_credits_v14(
  source_event_id,request_id,party_id,event_starts_at,account_id,
  stage,source_type,source_ref,node_id,verified_seconds,points_credited,
  carried_seconds_after,committed_at)
 values(v_source_id,p_request_id,p_party_id,p_event_starts_at,v_account_id,
  s.stage,p_source_type,p_source_ref,p_node_id,v_seconds,
  v_points,v_next_carry,v_now);

 select coalesce(sum(activity_points),0)::integer into v_total_points
 from private.party_event_member_progress_v14
 where party_id=p_party_id and event_starts_at=p_event_starts_at;

 return jsonb_build_object(
  'replayed',false,'eventPointsGranted',v_points,
  'totalMemberPoints',member_progress.activity_points+v_points,
  'totalPartyActivityPoints',v_total_points,
  'memberCarriedSeconds',v_next_carry,'stage',s.stage);
end;$$;

REVOKE ALL ON FUNCTION private.credit_party_event_activity_23_review(uuid,timestamptz,text,uuid,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
