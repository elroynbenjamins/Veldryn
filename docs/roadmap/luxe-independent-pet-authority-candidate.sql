-- Supersedes the independent-pet candidate. All six Deluxe pets are retired.
-- Historical collection IDs remain reserved; no replacement ownership table.
create function private.luxe_pet_retired_v1(id text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(id in ('ascendant-celestial-aetherion','ascendant-draconic-vharaxis','ascendant-abyssal-nhalzuun','ascendant-paradox-aeon','ascendant-sakura-spirit-fox','ascendant-stormforged-direwolf','premium:celestial-sovereign:aetherion-starborn','premium:draconic-dominion:vharaxis-eternal-flame','premium:abyssal-majesty:nhalzuun-abyssborn','premium:paradox-eternal:aeon-timeless'),false)
$$;
revoke all on function private.luxe_pet_retired_v1(text) from public,anon,authenticated;
grant execute on function private.luxe_pet_retired_v1(text) to service_role;
do $patch$
declare f regprocedure; d text; a text;
begin
 f:='private.ultra_luxe_project_hero_v1(jsonb,jsonb)'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='val:=hero->>field;';
 if position(a in d)=0 then raise exception 'LUXE_PET_HERO_DRIFT';end if;
 execute replace(d,a,a||$hero$
  if field='selectedCosmeticPetId' and private.luxe_pet_retired_v1(val) then
   hero:=hero-field;continue;
  end if;
 $hero$);
 f:='private.ultra_luxe_project_state_v1(jsonb,jsonb)'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='celestial:=case field';
 if position(a in d)=0 then raise exception 'LUXE_PET_STATE_DRIFT';end if;
 execute replace(d,a,$state$
  if field='unlockedCosmeticPetIds' then
   select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into clean
   from jsonb_array_elements(clean) with ordinality t(value,ord)
   where not private.luxe_pet_retired_v1(value#>>'{}');
   a:=jsonb_set(a,array[field],clean);continue;
  end if;
  celestial:=case field$state$);
 f:='private.ultra_luxe_project_public_v1(uuid,jsonb)'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='if jsonb_typeof(p_profile->''collectionShowcase'')=''array'' then';
 if position(a in d)=0 then raise exception 'LUXE_PET_PUBLIC_SHELF_DRIFT';end if;
 d:=replace(d,a,$shelf$
  allowed_ids:=array(select x from unnest(allowed_ids) x where not private.luxe_pet_retired_v1(x));
  if jsonb_typeof(p_profile->'collectionShowcase')='array' then
 $shelf$);
 a:='where coalesce(left(value->>''id'',10),'''') not in';
 if position(a in d)=0 then raise exception 'LUXE_PET_PUBLIC_FILTER_DRIFT';end if;
 d:=replace(d,a,'where not private.luxe_pet_retired_v1(value->>''id'') and (coalesce(left(value->>''id'',10),'''') not in');
 a:='or value->>''id''=any(allowed_ids);';
 if position(a in d)=0 then raise exception 'LUXE_PET_PUBLIC_FILTER_TAIL_DRIFT';end if;
 execute replace(d,a,'or value->>''id''=any(allowed_ids));');
end $patch$;
-- Historical undo rows must never restore a retired pet. Preserve other slots.
update private.ultra_luxe_full_set_undo_v1
set before_slots=before_slots-'selectedCosmeticPetId',applied_slots=applied_slots-'selectedCosmeticPetId'
where before_slots ? 'selectedCosmeticPetId' or applied_slots ? 'selectedCosmeticPetId';
-- Raw save cleanup requires the exact deployed persistence schema and writer locks.
-- The authoritative load, commit, receipt, public projection and undo already strip
-- the retired IDs. Do not edit historical receipts or historical migrations.
