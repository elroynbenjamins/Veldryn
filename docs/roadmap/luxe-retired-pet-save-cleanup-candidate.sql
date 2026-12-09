-- Run AFTER the retirement authority migration and compatible Edge deployment.
-- No global resets; no receipt or gold/inventory edits. Stop if unexpected accounts
-- or fields are found. Run in a single transaction with an operator maintenance fence.
create function private.luxe_strip_retired_pet_save_v1(s jsonb) returns jsonb
language plpgsql immutable security invoker set search_path='' as $cleanup$
declare out_state jsonb:=s; h jsonb; row_state jsonb; roster jsonb:='[]'; clean jsonb;
begin
 if jsonb_typeof(s#>'{account,unlockedCosmeticPetIds}')='array' then
  select coalesce(jsonb_agg(v order by ord),'[]'::jsonb) into clean
   from jsonb_array_elements(s#>'{account,unlockedCosmeticPetIds}') with ordinality t(v,ord)
   where not private.luxe_pet_retired_v1(v#>>'{}');
  out_state:=jsonb_set(out_state,'{account,unlockedCosmeticPetIds}',clean,false);
 end if;
 if private.luxe_pet_retired_v1(s#>>'{character,selectedCosmeticPetId}') then
  out_state:=out_state#-'{character,selectedCosmeticPetId}';
 end if;
 if jsonb_typeof(s->'otherCharacters')='array' then
  for row_state in select v from jsonb_array_elements(s->'otherCharacters') with ordinality t(v,ord) order by ord loop
   if private.luxe_pet_retired_v1(row_state#>>'{character,selectedCosmeticPetId}') then
    row_state:=row_state#-'{character,selectedCosmeticPetId}';
   end if;
   roster:=roster||jsonb_build_array(row_state);
  end loop;
  out_state:=jsonb_set(out_state,'{otherCharacters}',roster,false);
 end if;
 return out_state;
end $cleanup$;
revoke all on function private.luxe_strip_retired_pet_save_v1(jsonb) from public,anon,authenticated;
grant execute on function private.luxe_strip_retired_pet_save_v1(jsonb) to service_role;
-- Exact account-scoped maintenance operation. No automatic invocation or RPC exposure.
create function private.luxe_cleanup_retired_pet_save_v1(p_account_id uuid) returns boolean
language plpgsql security invoker set search_path='' as $cleanup$
declare old_state jsonb; new_state jsonb; stored_state jsonb; old_rev bigint; stored_rev bigint;
begin
 -- Serialize against the existing authoritative Luxe + normal gameplay writers.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
 select state,revision into old_state,old_rev from public.online_game_states where account_id=p_account_id for update;
 if not found then return false;end if;
 new_state:=private.luxe_strip_retired_pet_save_v1(old_state);
 if new_state is not distinct from old_state then return false;end if;
 update public.online_game_states set state=new_state,revision=revision+1,updated_at=now()
 where account_id=p_account_id and revision=old_rev returning state,revision into stored_state,stored_rev;
 -- Existing save triggers must not make any unrelated changes during cleanup.
 if not found or stored_state is distinct from new_state or stored_rev is distinct from old_rev+1 then
  raise exception 'LUXE_CLEANUP_UNEXPECTED_SAVE_MUTATION';
 end if;
 return true;
end $cleanup$;
revoke all on function private.luxe_cleanup_retired_pet_save_v1(uuid) from public,anon,authenticated;
grant execute on function private.luxe_cleanup_retired_pet_save_v1(uuid) to service_role;
