-- Review candidate only; must be validated on staging before creating a deployment migration.
-- Preserve the existing authoritative account lock, receipt handling, grant checks and erasure fence.
-- Replace only the exact old validation clauses; fail closed if the deployed function differs.
do $luxe$
declare
 f regprocedure := 'public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)'::regprocedure;
 d text; p text;
 old_pet text := 'hero->>''selectedCosmeticPetId'' is distinct from d.pet_id';
 old_title text := 'hero->>''profileTitle'' is distinct from d.title_name';
begin
 d:=pg_get_functiondef(f);
 if (length(d)-length(replace(d,old_pet,'')))/length(old_pet)<>2
 or (length(d)-length(replace(d,old_title,'')))/length(old_title)<>2 then
  raise exception 'LUXE_APPEARANCE_CONTRACT_DRIFT';
 end if;
 p:=replace(replace(d,old_pet,'hero->>''selectedCosmeticPetId'' is distinct from current_game#>>''{state,character,selectedCosmeticPetId}'''),old_title,'hero->>''profileTitle'' is distinct from current_game#>>''{state,character,profileTitle}''');
 -- Restrict new equips; maintain replay behavior and historical ownership/asset compatibility.
 if position('current_game:=public.load_online_game_ultra_luxe_v1(p_account_id);' in p)=0 then raise exception 'LUXE_LOAD_CONTRACT_DRIFT';end if;
 if position('current_grants:=public.ultra_luxe_grants_server_v1(p_account_id);' in p)=0 then raise exception 'LUXE_GRANT_CONTRACT_DRIFT';end if;
 p:=replace(p,'current_grants:=public.ultra_luxe_grants_server_v1(p_account_id);',
 'if p_collection_id not in (''ascendant-draconic-dominion'',''ascendant-paradox-eternal'',''ascendant-sakura-enchantment'',''ascendant-stormforged-sovereign'') then raise exception ''RETIRED_LUXE_COLLECTION'';end if;
 current_grants:=public.ultra_luxe_grants_server_v1(p_account_id);');
 execute p;
 if has_function_privilege('authenticated',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE') or not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'LUXE_SERVICE_RPC_ACL';end if;
end $luxe$;
-- Existing undo journals compare before/applied values and only undo changed fields.
-- Newly recorded pet/title values are equal, so undo cannot touch them.
-- Expire existing undo records at deployment so old-format equips cannot restore old pet/title.
delete from private.ultra_luxe_full_set_undo_v1 where before_slots->'selectedCosmeticPetId' is distinct from applied_slots->'selectedCosmeticPetId'
 or before_slots->'profileTitle' is distinct from applied_slots->'profileTitle';
