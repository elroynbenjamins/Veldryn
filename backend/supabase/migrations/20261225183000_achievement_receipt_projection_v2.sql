begin;
-- Additive, service-only projection. Existing claims, title payouts and journal
-- history are never rewritten. New medals have no currency or title payout.
insert into public.achievement_catalog(achievement_id,category,name,description,required,points,reward)
values
 ('receipt_delver_1','Expeditions','First Delve','Complete a dungeon with a final participant reward.',1,10,'{"gold":0}'),
 ('receipt_delver_5','Expeditions','Dungeon Adventurer','Complete 5 eligible dungeons.',5,15,'{"gold":0}'),
 ('receipt_delver_20','Expeditions','Dungeon Veteran','Complete 20 eligible dungeons.',20,25,'{"gold":0}'),
 ('receipt_delver_75','Expeditions','Dungeon Master','Complete 75 eligible dungeons.',75,40,'{"gold":0}'),
 ('receipt_scout_report_5','Progression','Field Researcher','Collect 5 distinct scouting reports.',5,15,'{"gold":0}'),
 ('receipt_scout_report_10','Progression','Seasoned Scout','Collect 10 distinct scouting reports.',10,25,'{"gold":0}'),
 ('receipt_pathfinder_routes_10','Collection','Pathfinder of the Known Roads','Discover 10 distinct launch scouting routes.',10,25,'{"gold":0}')
on conflict(achievement_id) do nothing;

create or replace function private.achievement_receipt_metrics_v2(p_account_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
   'dungeonClears',(select count(distinct e.run_id) from public.coop_reward_entitlements e join public.expedition_runs r on r.id=e.run_id
       where e.recipient_account_id=p_account_id and e.entitlement_kind='participant' and e.reward_stage='final' and r.status='completed' and r.tier between 1 and 9),
   'scoutingReports',(select count(distinct s.assignment_id) from public.scouting_claims_v1 s where s.account_id=p_account_id),
   'launchRoutes',(select count(*) from unnest(array['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD','SCOUT_SUNSCAR','SCOUT_SUNSCAR_SCORCHWIND','SCOUT_SUNSCAR_MIRAGE','SCOUT_SUNSCAR_CROWN','SCOUT_FROSTMARCH','SCOUT2_FROST_WHITEPINE','SCOUT2_FROST_SHIVERLAKE','SCOUT2_FROST_WYRMSPINE']) route
       where route=any(coalesce((select credited_discovery_ids from public.account_exploration_v1 where account_id=p_account_id),'{}'::text[])))
 );
$$;
revoke all on function private.achievement_receipt_metrics_v2(uuid) from public,anon,authenticated;

create or replace function private.achievement_receipt_metric_key_v2(p_id text)
returns text language sql immutable security invoker set search_path='' as $$
 select case
   when p_id in ('receipt_delver_1','receipt_delver_5','receipt_delver_20','receipt_delver_75') then 'dungeonClears'
   when p_id in ('receipt_scout_report_5','receipt_scout_report_10') then 'scoutingReports'
   when p_id='receipt_pathfinder_routes_10' then 'launchRoutes' end;
$$;
revoke all on function private.achievement_receipt_metric_key_v2(text) from public,anon,authenticated;

create or replace function public.achievement_snapshot_receipts_v2(p_account_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_base jsonb; v_metrics jsonb; v_entries jsonb;
begin
 if not exists(select 1 from auth.users where id=p_account_id and is_anonymous is false) then raise exception 'LINK_ACCOUNT_REQUIRED';end if;
 if not exists(select 1 from public.online_game_states where account_id=p_account_id) then raise exception 'ACCOUNT_NOT_FOUND';end if;
 v_base:=public.achievement_snapshot_server_v1(p_account_id);
 v_metrics:=private.achievement_receipt_metrics_v2(p_account_id);
 -- The old RPC remains intact including original reward contract. Its new
 -- catalogue rows default to zero, so replace those rows with verified counts.
 select coalesce(jsonb_agg(entry order by entry->>'id'),'[]'::jsonb) into v_entries from (
  select case when private.achievement_receipt_metric_key_v2(e->>'id') is not null then
   e||jsonb_build_object(
   'progress',least((e->>'required')::bigint,greatest(case when (e->>'claimed')::boolean then (e->>'required')::bigint else 0 end,coalesce((v_metrics->>private.achievement_receipt_metric_key_v2(e->>'id'))::bigint,0))),
   'completed',(e->>'claimed')::boolean or coalesce((v_metrics->>private.achievement_receipt_metric_key_v2(e->>'id'))::bigint,0)>=(e->>'required')::bigint)
   when (e->>'claimed')::boolean then e||jsonb_build_object('completed',true,'progress',(e->>'required')::integer)
   else e end as entry
  from jsonb_array_elements(v_base->'entries') e
 ) x;
 return v_base||jsonb_build_object('entries',v_entries,'score',coalesce((select sum((e->>'points')::integer) from jsonb_array_elements(v_entries)e where (e->>'completed')::boolean),0));
end $$;
revoke all on function public.achievement_snapshot_receipts_v2(uuid) from public,anon,authenticated;
grant execute on function public.achievement_snapshot_receipts_v2(uuid) to service_role;

-- Only the new reward-free medals may be claimed here. The original
-- Exploration payout path is deliberately not replaced or enabled.
create or replace function public.achievement_claim_receipt_v2(p_account_id uuid,p_achievement_id text,p_request_id text,p_now timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_replay boolean:=false; v_receipt public.achievement_claims%rowtype; v_entry jsonb;
 v_character uuid; v_reward jsonb;
begin
 if not exists(select 1 from auth.users where id=p_account_id and is_anonymous is false) then raise exception 'LINK_ACCOUNT_REQUIRED';end if;
 if p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,128}$' or private.achievement_receipt_metric_key_v2(p_achievement_id) is null then raise exception 'INVALID_ACHIEVEMENT_REQUEST';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
 select character_id into v_character from public.online_game_states where account_id=p_account_id for update;
 if not found then raise exception 'ACCOUNT_NOT_FOUND';end if;
 select * into v_receipt from public.achievement_claims where account_id=p_account_id and request_id=p_request_id;
 if found then
   if v_receipt.achievement_id<>p_achievement_id then raise exception 'ACHIEVEMENT_NONCE_CONFLICT';end if;
   v_replay:=true;
 else
   if exists(select 1 from public.achievement_claims where account_id=p_account_id and achievement_id=p_achievement_id) then raise exception 'ACHIEVEMENT_ALREADY_CLAIMED';end if;
   if v_character is null or not exists(select 1 from public.characters where id=v_character and account_id=p_account_id) then raise exception 'CHARACTER_REQUIRED';end if;
   select reward into v_reward from public.achievement_catalog where achievement_id=p_achievement_id and enabled for share;
   if v_reward is distinct from '{"gold":0}'::jsonb then raise exception 'ACHIEVEMENT_CATALOG_DRIFT';end if;
   select e into v_entry from jsonb_array_elements(public.achievement_snapshot_receipts_v2(p_account_id)->'entries') e where e->>'id'=p_achievement_id;
   if coalesce((v_entry->>'completed')::boolean,false) is not true then raise exception 'ACHIEVEMENT_INCOMPLETE';end if;
   insert into public.achievement_claims(account_id,achievement_id,request_id,credited_character_id,payout,claimed_at)
    values(p_account_id,p_achievement_id,p_request_id,v_character,v_reward,clock_timestamp()) returning * into v_receipt;
 end if;
 return jsonb_build_object('achievementId',v_receipt.achievement_id,'payout',v_receipt.payout,'creditedCharacterId',v_receipt.credited_character_id,'claimedAtMs',floor(extract(epoch from v_receipt.claimed_at)*1000)::bigint,'idempotentReplay',v_replay,'snapshot',public.achievement_snapshot_receipts_v2(p_account_id));
end $$;
revoke all on function public.achievement_claim_receipt_v2(uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.achievement_claim_receipt_v2(uuid,text,text,timestamptz) to service_role;

-- Keep existing showcase claim-ownership checks, reject guests before mutation,
-- and return the same authoritative receipt projection as the read endpoint.
create or replace function public.achievement_showcase_receipts_v2(p_account_id uuid,p_achievement_ids text[],p_request_id text,p_now timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_saved jsonb;
begin
 if not exists(select 1 from auth.users where id=p_account_id and is_anonymous is false) then raise exception 'LINK_ACCOUNT_REQUIRED';end if;
 if not exists(select 1 from public.online_game_states where account_id=p_account_id) then raise exception 'ACCOUNT_NOT_FOUND';end if;
 if p_achievement_ids is null or array_position(p_achievement_ids,null) is not null then raise exception 'ACHIEVEMENT_SHOWCASE_INVALID';end if;
 v_saved:=public.achievement_showcase_update_server_v1(p_account_id,p_achievement_ids,p_request_id,p_now);
 return v_saved||jsonb_build_object('snapshot',public.achievement_snapshot_receipts_v2(p_account_id));
end $$;
revoke all on function public.achievement_showcase_receipts_v2(uuid,text[],text,timestamptz) from public,anon,authenticated;
grant execute on function public.achievement_showcase_receipts_v2(uuid,text[],text,timestamptz) to service_role;
commit;
