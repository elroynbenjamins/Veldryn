-- Read the currently selected combat loadout. The original authority reader
-- was hard-coded to slot 0 and returned a boolean sentinel for slot 1, which
-- made a valid alternate-loadout command fail as an opaque 503.
create or replace function public.read_gameplay_tree_server_v2(p_account_id uuid,p_character_id uuid,p_expected_version bigint)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,private as $$
declare result jsonb; slot integer;
begin
 select coalesce((b.state#>>'{builds,selectedSlot}')::integer,0) into slot
 from private.combat_v2_choice_loadouts_review_v1 b
 where b.account_id=p_account_id and b.character_id=p_character_id;
 if slot not in (0,1) then slot:=0; end if;
 select jsonb_build_object('accountId',g.account_id,'characterId',g.character_id,
  'gameRevision',g.revision,'buildRevision',b.revision,
  'classId',c.class_id,'characterLevel',c.level,'policyVersion',b.state->>'policyVersion',
  'skills',case when (b.state#>'{builds,presets}') -> slot is not null and (b.state#>'{builds,presets}') -> slot <> 'null'::jsonb then
    ((b.state#>'{builds,presets}') -> slot -> 'selected') - 'equipment' else null end,
  'slotEmpty',coalesce((b.state#>'{builds,presets}') -> slot is null and (b.state#>'{trees}') -> slot is null,false),
  'nodes',case when b.revision is null then null
   when (b.state#>'{builds,presets}') -> slot is null then 'false'::jsonb
   when (b.state#>'{builds,presets}') -> slot = 'null'::jsonb and (b.state#>'{trees}') -> slot is null then null
   else (b.state#>'{trees}') -> slot end)
 into result from public.online_game_states g
 join public.characters c on c.id=g.character_id and c.account_id=g.account_id
 left join private.combat_v2_choice_loadouts_review_v1 b on b.character_id=c.id and b.account_id=c.account_id
 where g.account_id=p_account_id and g.character_id=p_character_id and g.revision=p_expected_version
  and g.state#>>'{character,id}'=p_character_id::text and g.state#>>'{character,classId}'=c.class_id;
 if result is null then raise exception 'stale_state'; end if;
 return result;
end $$;
revoke all on function public.read_gameplay_tree_server_v2(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.read_gameplay_tree_server_v2(uuid,uuid,bigint) to service_role;
