-- REVIEW CANDIDATE. Deploy only with matching Edge/client and staged rollback test.
-- Existing ACTIVE collection owners retain their pet. Revoked collections are not
-- revived. Future collection grants never grant a pet. No client-owned save is trusted.
create table private.luxe_independent_pet_grants_v1(
 account_id uuid not null references auth.users(id) on delete cascade,
 pet_id text not null check(pet_id in ('ascendant-celestial-aetherion','ascendant-draconic-vharaxis','ascendant-abyssal-nhalzuun','ascendant-paradox-aeon','ascendant-sakura-spirit-fox','ascendant-stormforged-direwolf')),
 granted_at timestamptz not null default now(),
 primary key(account_id,pet_id)
);
alter table private.luxe_independent_pet_grants_v1 enable row level security;
revoke all on private.luxe_independent_pet_grants_v1 from public,anon,authenticated;
grant select on private.luxe_independent_pet_grants_v1 to service_role;
-- Freeze collection writes until the backfill and projection switch complete.
lock table private.ultra_luxe_collection_grants_v1 in share row exclusive mode;
insert into private.luxe_independent_pet_grants_v1(account_id,pet_id,granted_at)
select g.account_id,d.pet_id,g.granted_at
from private.ultra_luxe_collection_grants_v1 g
cross join lateral private.ultra_luxe_full_set_definition_v1(g.collection_id) d
where g.revoked_at is null
on conflict do nothing;

create function private.luxe_independent_pet_ids_v1(p_account_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(pet_id order by pet_id),'[]'::jsonb)
 from private.luxe_independent_pet_grants_v1 where account_id=p_account_id
$$;
revoke all on function private.luxe_independent_pet_ids_v1(uuid) from public,anon,authenticated;
grant execute on function private.luxe_independent_pet_ids_v1(uuid) to service_role;

-- Collection CAS stays collection-only. The combined projection is PRIVATE and
-- contains exact pet IDs; no public grant RPC or name/badge authority gains them.
create function private.luxe_appearance_grants_v1(p_account_id uuid,p_collections jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$
 select p_collections||private.luxe_independent_pet_ids_v1(p_account_id)
$$;
revoke all on function private.luxe_appearance_grants_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function private.luxe_appearance_grants_v1(uuid,jsonb) to service_role;

do $patch$
declare f regprocedure; d text; a text; b text;
begin
 f:='private.ultra_luxe_project_hero_v1(jsonb,jsonb)'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='if left(val,10)=''ascendant-'' or left(val,10)=''ascendant_'' then';
 if position(a in d)=0 then raise exception 'LUXE_PET_HERO_DRIFT';end if;
 d:=replace(d,a,a||$hero$
   if field='selectedCosmeticPetId' then
    if not coalesce(grants ? val,false) or val not in ('ascendant-celestial-aetherion','ascendant-draconic-vharaxis','ascendant-abyssal-nhalzuun','ascendant-paradox-aeon','ascendant-sakura-spirit-fox','ascendant-stormforged-direwolf') then hero:=hero-field;end if;
    continue;
   end if;
 $hero$);
 execute d;

 f:='private.ultra_luxe_project_state_v1(jsonb,jsonb)'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='celestial:=case field';
 if position(a in d)=0 then raise exception 'LUXE_PET_STATE_DRIFT';end if;
 d:=replace(d,a,$state$
  if field='unlockedCosmeticPetIds' then
   clean:=clean||coalesce((select jsonb_agg(x order by x) from jsonb_array_elements_text(grants) x where x in ('ascendant-celestial-aetherion','ascendant-draconic-vharaxis','ascendant-abyssal-nhalzuun','ascendant-paradox-aeon','ascendant-sakura-spirit-fox','ascendant-stormforged-direwolf')),'[]'::jsonb);
   a:=jsonb_set(a,array[field],clean);
   continue;
  end if;
  celestial:=case field$state$);
 execute d;

 foreach f in array array['public.load_online_game_ultra_luxe_v1(uuid)'::regprocedure,
 'public.read_online_game_receipt_ultra_luxe_v1(uuid,text)'::regprocedure,
 'public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid)'::regprocedure] loop
  d:=pg_get_functiondef(f);
  if position('private.ultra_luxe_project_response_v1(' in d)=0 then raise exception 'LUXE_PET_WRAPPER_DRIFT';end if;
  -- Only projection calls get pet IDs, not collection CAS or exposed collectionIds.
  foreach a in array array['private.ultra_luxe_project_response_v1(result,grants)','private.ultra_luxe_project_response_v1(r->''response'',grants)','private.ultra_luxe_project_response_v1(p_response,grants)','private.ultra_luxe_project_response_v1(r,grants)'] loop
   d:=replace(d,a,replace(a,',grants)',',private.luxe_appearance_grants_v1(p_account_id,grants))'));
  end loop;
  if position('private.luxe_appearance_grants_v1(' in d)=0 then raise exception 'LUXE_PET_WRAPPER_PATCH_MISSING';end if;
  if f='public.load_online_game_ultra_luxe_v1(uuid)'::regprocedure then
   a:='jsonb_build_object(''ultraLuxeCollectionIds'',grants)';
   if position(a in d)=0 then raise exception 'LUXE_PET_LOAD_DRIFT';end if;
   d:=replace(d,a,'jsonb_build_object(''ultraLuxeCollectionIds'',grants,''ultraLuxePetIds'',private.luxe_independent_pet_ids_v1(p_account_id))');
  end if;
  execute d;
 end loop;

 f:='public.ultra_luxe_collection_self_v1()'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='jsonb_build_object(''accountId'',uid,''collectionIds'',public.ultra_luxe_grants_server_v1(uid))';
 if position(a in d)=0 then raise exception 'LUXE_PET_SELF_DRIFT';end if;
 execute replace(d,a,'jsonb_build_object(''accountId'',uid,''collectionIds'',public.ultra_luxe_grants_server_v1(uid),''petIds'',private.luxe_independent_pet_ids_v1(uid))');

 f:='public.undo_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,text,text)'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='private.ultra_luxe_project_hero_v1(hero,grants)';
 if position(a in d)=0 then raise exception 'LUXE_PET_UNDO_DRIFT';end if;
 execute replace(d,a,'private.ultra_luxe_project_hero_v1(hero,private.luxe_appearance_grants_v1(p_account_id,grants))');

 f:='private.ultra_luxe_project_public_v1(uuid,jsonb)'::regprocedure;
 d:=pg_get_functiondef(f);
 a:='private.ultra_luxe_project_hero_v1(hero,g)';
 if position(a in d)=0 then raise exception 'LUXE_PET_PUBLIC_DRIFT';end if;
 d:=replace(d,a,'private.ultra_luxe_project_hero_v1(hero,private.luxe_appearance_grants_v1(p_account_id,g))');
 a:='if jsonb_typeof(p_profile->''collectionShowcase'')=''array'' then';
 if position(a in d)=0 then raise exception 'LUXE_PET_PUBLIC_SHELF_DRIFT';end if;
 d:=replace(d,a,$shelf$
  allowed_ids:=array(select x from unnest(allowed_ids) x where x not in ('ascendant-celestial-aetherion','ascendant-draconic-vharaxis','ascendant-abyssal-nhalzuun','ascendant-paradox-aeon','ascendant-sakura-spirit-fox','ascendant-stormforged-direwolf'))
    ||array(select jsonb_array_elements_text(private.luxe_independent_pet_ids_v1(p_account_id)));
  if jsonb_typeof(p_profile->'collectionShowcase')='array' then
 $shelf$);
 execute d;
end $patch$;
-- Check RLS, account deletion cascade, and no direct client read/write.
do $verify$
begin
 if not (select relrowsecurity from pg_class where oid='private.luxe_independent_pet_grants_v1'::regclass)
 or has_table_privilege('authenticated','private.luxe_independent_pet_grants_v1','SELECT,INSERT,UPDATE,DELETE')
 or has_table_privilege('anon','private.luxe_independent_pet_grants_v1','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege('authenticated','private.luxe_independent_pet_ids_v1(uuid)','EXECUTE')
 or has_function_privilege('anon','private.luxe_independent_pet_ids_v1(uuid)','EXECUTE')
 then raise exception 'LUXE_PET_ACL';end if;
end $verify$;
