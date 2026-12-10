-- DRAFT ONLY: inspect the deployed definition and run staging privacy tests before
-- generating a migration. Extend the existing access-checked public profile
-- projection; do not grant clients access to auth.users.
set local lock_timeout = '3s';
do $patch$
declare
 definition text;
 marker text := '''accountId'',p_target_account_id,''displayName''';
 replacement text := '''accountId'',p_target_account_id,''accountCreatedDay'',(select to_char(u.created_at at time zone ''UTC'',''YYYY-MM-DD'') from auth.users u where u.id=p_target_account_id),''displayName''';
begin
 definition := pg_get_functiondef('public.profile_public_v43(uuid)'::regprocedure);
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
