-- Extend the existing access-checked public profile projection with the UTC account creation day.
-- No direct client access to auth.users is granted.
set local lock_timeout = '3s';
do $patch$
declare
 definition text;
 marker text := '''accountId'',p_target_account_id,''displayName''';
 replacement text := '''accountId'',p_target_account_id,''accountCreatedDay'',(select to_char(u.created_at at time zone ''UTC'',''YYYY-MM-DD'') from auth.users u where u.id=p_target_account_id),''displayName''';
begin
 definition := pg_get_functiondef('public.profile_public_v43(uuid)'::regprocedure);
 -- Hosted migration timestamps differ: staging 20261210124606, production 20261210125556.
 -- Only the two exact verified post-deployment definitions may skip replay.
 if md5(definition) in ('6a57da1f68560f2d45064ec10d155f10','fa1a3839e29bc5ddda3d72695036c4a0') then
   if md5(pg_get_functiondef('public.profile_character_public_v1(uuid,uuid)'::regprocedure)) <> '761e5e4a5eabce6b56cc2da06c38cec6' or
      md5(pg_get_functiondef('private.ultra_luxe_project_public_v1(uuid,jsonb)'::regprocedure)) <> '43b75959dbb4f61166fb71cbfe6b2ca7' or
      has_function_privilege('anon','public.profile_public_v43(uuid)','EXECUTE') or
      not has_function_privilege('authenticated','public.profile_public_v43(uuid)','EXECUTE') or
      has_table_privilege('authenticated','auth.users','SELECT') then
     raise exception 'account date installed but profile security or projection changed; inspect before replay';
   end if;
   return;
 end if;
 -- Exact read-only inspected staging and production definitions (10 Dec 2026).
 if md5(definition) not in ('811d70912b80373f77e01e9ce262d483','4fb5603b73ef75a1b5d0753002998d47') or
    md5(pg_get_functiondef('public.profile_character_public_v1(uuid,uuid)'::regprocedure)) <> '761e5e4a5eabce6b56cc2da06c38cec6' or
    md5(pg_get_functiondef('private.ultra_luxe_project_public_v1(uuid,jsonb)'::regprocedure)) <> '43b75959dbb4f61166fb71cbfe6b2ca7' then
   raise exception 'profile RPC or cosmetic projection drift; inspect before patching';
 end if;
 if position('accountCreatedDay' in definition)>0 then
   raise exception 'account creation field already exists; inspect before retrying';
 end if;
 if position(marker in definition)=0 or
    length(definition)-length(replace(definition,marker,''))<>length(marker) then
   raise exception 'profile projection changed; inspect and rebase this draft';
 end if;
 if position('if not v_allowed then return null' in lower(definition))=0 or
    position('public.player_blocks' in definition)=0 then
   raise exception 'profile privacy guard shape changed; inspect before patching';
 end if;
 execute replace(definition,marker,replacement);
 if has_function_privilege('anon','public.profile_public_v43(uuid)','EXECUTE') or
    not has_function_privilege('authenticated','public.profile_public_v43(uuid)','EXECUTE') then
   raise exception 'unexpected public profile RPC grants';
 end if;
end
$patch$;
-- The character-specific projection must preserve v_base.accountCreatedDay when
-- switching heroes. Verify against the current deployed definition, plus self,
-- public, guild-only, private and bilateral blocked viewers on staging.
