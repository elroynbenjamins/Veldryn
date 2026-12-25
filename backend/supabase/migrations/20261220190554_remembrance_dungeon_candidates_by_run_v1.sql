-- Already applied in production as version 20261220190554. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.
create or replace function private.remembrance_dungeon_candidates_2026(p_run uuid default null)
returns table(account_id uuid, run_id uuid, completed_at timestamptz)
language plpgsql
set search_path to ''
as $function$
begin
 if p_run is not null then
  return query
  select distinct e.recipient_account_id,r.id,r.completed_at
  from public.expedition_runs r
  join public.coop_run_private_state p on p.run_id=r.id
  join public.coop_reward_entitlements e on e.run_id=r.id and e.entitlement_kind='participant' and e.reward_stage='final'
  where r.id=p_run and r.status='completed' and r.phase='completed' and r.coop_mode in ('qmode','live')
  and r.completed_at>=timestamptz '2026-01-01 00:00+00' and r.completed_at<timestamptz '2026-12-31 00:00+00'
  and r.completed_at<=clock_timestamp()
  and p.state_json#>>'{run,phase}'='completed' and coalesce(p.state_json#>>'{run,practiceOnly}','false')='false'
  and not(p.state_json->'run'?'eventId')
  and exists(select 1 from public.coop_node_results n where n.run_id=r.id and n.node_id=p.state_json#>>'{run,lastResolution,nodeId}' and n.success and n.result_json->>'kind'='combat' and n.result_json->>'reason'='victory')
  and private.remembrance_eligible_receipt_account_2026(e.recipient_account_id);
  return;
 end if;
 return query
 select distinct e.recipient_account_id,r.id,r.completed_at
 from public.expedition_runs r
 join public.coop_run_private_state p on p.run_id=r.id
 join public.coop_reward_entitlements e on e.run_id=r.id and e.entitlement_kind='participant' and e.reward_stage='final'
 where r.status='completed' and r.phase='completed' and r.coop_mode in ('qmode','live')
 and r.completed_at>=timestamptz '2026-01-01 00:00+00' and r.completed_at<timestamptz '2026-12-31 00:00+00'
 and r.completed_at<=clock_timestamp()
 and p.state_json#>>'{run,phase}'='completed' and coalesce(p.state_json#>>'{run,practiceOnly}','false')='false'
 and not(p.state_json->'run'?'eventId')
 and exists(select 1 from public.coop_node_results n where n.run_id=r.id and n.node_id=p.state_json#>>'{run,lastResolution,nodeId}' and n.success and n.result_json->>'kind'='combat' and n.result_json->>'reason'='victory')
 and private.remembrance_eligible_receipt_account_2026(e.recipient_account_id);
end
$function$;
revoke all on function private.remembrance_dungeon_candidates_2026(uuid) from public, anon, authenticated;
