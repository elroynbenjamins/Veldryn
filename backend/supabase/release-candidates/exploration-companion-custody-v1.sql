-- Unapplied hosted custody candidate. Runtime remains disabled; no activation in this file.
-- Protects reserved companions and their owning character until the claim is settled.
create or replace function private.scouting_saved_busy_ids_v1(s jsonb)
returns text[] language sql immutable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id) filter(where id is not null),'{}'::text[]) from (
  select s#>>'{character,equippedCombatCompanionId}' id
  union all select x#>>'{character,equippedCombatCompanionId}' from jsonb_array_elements(coalesce(s->'otherCharacters','[]')) x
  union all select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProgress,season,activeRun,teamCompanionIds}','[]'))
  union all select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProjection,teamCompanionIds}','[]')) where nullif(s#>>'{account,companionTrialProjection,activeRunId}','') is not null
  union all select jsonb_array_elements_text(coalesce(x->'companionIds','[]')) from jsonb_array_elements(coalesce(s#>'{account,companionAssignments}','[]')) x where coalesce(x->>'status','') not in ('claimed','cancelled')
 ) busy;
$$;
create or replace function private.scouting_reserved_ids_v1(p_account_id uuid)
returns text[] language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id),'{}'::text[]) from public.scouting_assignments_v1 a cross join lateral unnest(a.companion_ids) id
 where a.account_id=p_account_id and a.status in ('active','completed');
$$;
-- All writes to the canonical save row take its row lock. Reject any new
-- persisted equip/Trial/legacy assignment overlap. A dispatch also advances
-- the save revision so a command simulated before reservation loses its CAS.
create or replace function private.scouting_save_custody_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then return new;end if;
 if exists(select 1 from public.scouting_assignments_v1 a where a.account_id=new.account_id and a.status in ('active','completed') and not exists(select 1 from jsonb_array_elements(jsonb_build_array(new.state)||coalesce(new.state->'otherCharacters','[]')) x where x#>>'{character,id}'=a.character_id::text)) then
  raise exception 'SCOUTING_CHARACTER_RESERVED';
 end if;
 if exists(select 1 from unnest(private.scouting_reserved_ids_v1(new.account_id)) id
  where not coalesce(new.state#>'{account,unlockedCombatCompanionIds}' ? id,false)) then
  raise exception 'SCOUTING_COMPANION_OWNERSHIP_RESERVED';
 end if;
 if private.scouting_saved_busy_ids_v1(new.state)&&private.scouting_reserved_ids_v1(new.account_id) then
  raise exception 'SCOUTING_COMPANION_RESERVED';
 end if;
 return new;
end $$;
create trigger scouting_save_custody_v1 before insert or update of state on public.online_game_states
 for each row execute function private.scouting_save_custody_v1();
revoke all on function private.scouting_saved_busy_ids_v1(jsonb),private.scouting_reserved_ids_v1(uuid),private.scouting_save_custody_v1() from public,anon,authenticated;
grant execute on function private.scouting_saved_busy_ids_v1(jsonb),private.scouting_reserved_ids_v1(uuid),private.scouting_save_custody_v1() to service_role;


-- PostgREST service-only wrapper for the actual gameplay gateway. Private
-- reservation helpers and underlying tables remain inaccessible to clients.
create or replace function public.scouting_reserved_ids_server_v1(p_account_id uuid)
returns text[] language sql stable security invoker set search_path=pg_catalog
as $$ select private.scouting_reserved_ids_v1(p_account_id) $$;
revoke all on function public.scouting_reserved_ids_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.scouting_reserved_ids_server_v1(uuid) to service_role;
