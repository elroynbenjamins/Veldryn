-- Veldryn six-collection Ultra Luxe authority: consolidated release migration.
-- Source components were validated on staging in rollback fixtures; do not seed grants here.
-- Apply atomically via the migration runner. Existing profile privacy and badge selection gates are preserved.
-- Guard the fresh installation and the production baseline.
do $preflight$
begin
 if to_regclass('private.ultra_luxe_collection_grants_v1') is not null then
  raise exception 'LUXE_AUTHORITY_ALREADY_PRESENT_RECONCILE_MIGRATION_HISTORY';
 end if;
 if exists(select 1 from public.online_game_states where state::text like '%"ascendant-%') then
  raise exception 'LUXE_CANONICAL_STATE_REQUIRES_OWNERSHIP_RECONCILIATION';
 end if;
 if to_regprocedure('public.commit_online_game_guild_pve_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,uuid)') is null then
  raise exception 'LUXE_GAMEPLAY_COMMIT_MISSING';
 end if;
end $preflight$;

-- Component: ultra-luxe-six-set-grant-schema-candidate.sql


-- The deployment must include transactional game commit and public identity checks.

create table private.ultra_luxe_collection_grants_v1 (
 account_id uuid not null references auth.users(id) on delete cascade,
 collection_id text not null check(collection_id in ('ascendant-celestial-sovereign','ascendant-draconic-dominion','ascendant-abyssal-majesty','ascendant-paradox-eternal','ascendant-sakura-enchantment','ascendant-stormforged-sovereign')),
 granted_at timestamptz not null default now(),
 revoked_at timestamptz,
 primary key(account_id,collection_id)
);
create table private.ultra_luxe_grant_audit_v1 (
 id bigint generated always as identity primary key,
 account_id uuid not null,
 collection_id text not null,
 action text not null check(action in ('grant','revoke')),
 reason text not null check(length(trim(reason)) between 1 and 240),
 recorded_at timestamptz not null default now()
);
alter table private.ultra_luxe_collection_grants_v1 enable row level security;
alter table private.ultra_luxe_grant_audit_v1 enable row level security;
revoke all on private.ultra_luxe_collection_grants_v1,private.ultra_luxe_grant_audit_v1 from public,anon,authenticated;
grant usage on schema private to service_role;
grant select,insert,update on private.ultra_luxe_collection_grants_v1 to service_role;
grant select,insert on private.ultra_luxe_grant_audit_v1 to service_role;
grant usage on sequence private.ultra_luxe_grant_audit_v1_id_seq to service_role;

-- Existing backend convention: public RPC transport, service role only; invoker security.
create function public.ultra_luxe_grants_server_v1(p_account_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(collection_id order by collection_id),'[]'::jsonb)
 from private.ultra_luxe_collection_grants_v1
 where account_id=p_account_id and revoked_at is null
$$;
revoke all on function public.ultra_luxe_grants_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.ultra_luxe_grants_server_v1(uuid) to service_role;

-- Self-only readback for wardrobe discovery. Never accept a target account ID.
create function public.ultra_luxe_collection_self_v1()
returns jsonb language plpgsql stable security definer set search_path='' as $self_collections$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'AUTH_REQUIRED';end if;
 return jsonb_build_object('accountId',uid,'collectionIds',public.ultra_luxe_grants_server_v1(uid));
end $self_collections$;
revoke all on function public.ultra_luxe_collection_self_v1() from public,anon,authenticated;
grant execute on function public.ultra_luxe_collection_self_v1() to authenticated;

-- Narrow account existence check; no broad auth.users read grant.
create function private.ultra_luxe_account_exists_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $exists$
 select exists(select 1 from auth.users where id=p_account_id)
$exists$;
revoke all on function private.ultra_luxe_account_exists_v1(uuid) from public,anon,authenticated;
grant execute on function private.ultra_luxe_account_exists_v1(uuid) to service_role;

create function public.set_ultra_luxe_grant_server_v1(p_account_id uuid,p_collection_id text,p_granted boolean,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
 if p_account_id is null or p_collection_id is null or p_collection_id not in ('ascendant-celestial-sovereign','ascendant-draconic-dominion','ascendant-abyssal-majesty','ascendant-paradox-eternal','ascendant-sakura-enchantment','ascendant-stormforged-sovereign') or p_granted is null or p_reason is null or length(trim(p_reason)) not between 1 and 240 then
  raise exception 'INVALID_ULTRA_LUXE_GRANT';
 end if;
 -- The account must exist even for a no-op revoke.
 if not private.ultra_luxe_account_exists_v1(p_account_id) then raise exception 'ACCOUNT_NOT_FOUND';end if;
 -- Serialize grants and gameplay commits for the same account.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 if p_granted then
  insert into private.ultra_luxe_collection_grants_v1(account_id,collection_id)
  values(p_account_id,p_collection_id)
  on conflict(account_id,collection_id) do update set granted_at=now(),revoked_at=null
  where private.ultra_luxe_collection_grants_v1.revoked_at is not null;
 else
  update private.ultra_luxe_collection_grants_v1 set revoked_at=now()
  where account_id=p_account_id and collection_id=p_collection_id and revoked_at is null;
 end if;
 get diagnostics changed=row_count;
 if changed>0 then
  insert into private.ultra_luxe_grant_audit_v1(account_id,collection_id,action,reason)
  values(p_account_id,p_collection_id,case when p_granted then 'grant' else 'revoke' end,trim(p_reason));
 end if;
 return jsonb_build_object('changed',changed>0,'collectionIds',public.ultra_luxe_grants_server_v1(p_account_id));
end $$;
revoke all on function public.set_ultra_luxe_grant_server_v1(uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.set_ultra_luxe_grant_server_v1(uuid,text,boolean,text) to service_role;
-- Helpers operate exclusively on trusted grant lists; no client grant RPC.
create function private.ultra_luxe_project_hero_v1(hero jsonb, grants jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $hero$
declare
 c boolean:=coalesce(grants ? 'ascendant-celestial-sovereign',false);
 d boolean:=coalesce(grants ? 'ascendant-draconic-dominion',false);
 a boolean:=coalesce(grants ? 'ascendant-abyssal-majesty',false);
 p boolean:=coalesce(grants ? 'ascendant-paradox-eternal',false);
 sk boolean:=coalesce(grants ? 'ascendant-sakura-enchantment',false);
 sf boolean:=coalesce(grants ? 'ascendant-stormforged-sovereign',false);
 field text; val text;
begin
 if jsonb_typeof(hero) is distinct from 'object' then return hero;end if;
 foreach field in array array['profileBackgroundId','profileBorderId','selectedCosmeticPetId','profileIconId'] loop
  val:=hero->>field;
  if left(val,10)='ascendant-' or left(val,10)='ascendant_' then
   if not ((c and val=case field when 'profileBackgroundId' then 'ascendant-celestial-astral-sanctum' when 'profileBorderId' then 'ascendant-celestial-crown-of-the-cosmos' when 'selectedCosmeticPetId' then 'ascendant-celestial-aetherion' else 'ascendant-celestial-crown-icon' end) or
           (d and val=case field when 'profileBackgroundId' then 'ascendant-draconic-dominion-of-ash' when 'profileBorderId' then 'ascendant-draconic-throne-of-embers' when 'selectedCosmeticPetId' then 'ascendant-draconic-vharaxis' else 'ascendant-draconic-ruby-icon' end)
           or (a and coalesce(val=case field when 'profileBackgroundId' then 'ascendant-abyssal-forgotten-abyss' when 'profileBorderId' then 'ascendant-abyssal-crown-of-the-depths' when 'selectedCosmeticPetId' then 'ascendant-abyssal-nhalzuun' end,false))
           or (p and coalesce(val=case field when 'profileBackgroundId' then 'ascendant-paradox-beyond-the-veil' when 'profileBorderId' then 'ascendant-paradox-fractured-eternity' when 'selectedCosmeticPetId' then 'ascendant-paradox-aeon' end,false))
           or (sk and coalesce(val=case field when 'profileBackgroundId' then 'ascendant-sakura-petal-sanctuary' when 'profileBorderId' then 'ascendant-sakura-blossom-crown' when 'selectedCosmeticPetId' then 'ascendant-sakura-spirit-fox' end,false))
           or (sf and coalesce(val=case field when 'profileBackgroundId' then 'ascendant-stormforged-thunderkeep' when 'profileBorderId' then 'ascendant-stormforged-steel-crown' when 'selectedCosmeticPetId' then 'ascendant-stormforged-direwolf' end,false))) then
    if field='profileBackgroundId' then hero:=jsonb_set(hero,array[field],to_jsonb('asterfall-night'::text));
    elsif field='profileIconId' then hero:=jsonb_set(hero,array[field],to_jsonb('class:'||coalesce(hero->>'classId','IRONWARDEN')));
    else hero:=hero-field;end if;
   end if;
  end if;
 end loop;
 val:=lower(trim(hero->>'profileTitle'));
 if (val='sovereign of the stars' and not c) or (val='dragon sovereign' and not d) or (val='monarch of the deep' and not a) or (val='beyond existence' and not p) or (val='sakura dreamkeeper' and not sk) or (val='stormforged warden' and not sf) then
  hero:=jsonb_set(hero,'{profileTitle}',to_jsonb('New Adventurer'::text));
 end if;
 return hero;
end $hero$;

create function private.ultra_luxe_project_state_v1(s jsonb, grants jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $state$
declare
 a jsonb; field text; item text; celestial text; draconic text; abyssal text; paradox text; sk text; sf text; clean jsonb; roster jsonb;
begin
 if jsonb_typeof(s) is distinct from 'object' then return s;end if;
 a:=case when jsonb_typeof(s->'account')='object' then s->'account' else '{}'::jsonb end;
 foreach field in array array['unlockedProfileBackgroundIds','unlockedProfileBorderIds','unlockedCosmeticPetIds','unlockedProfileIconIds','unlockedTitleIds'] loop
  select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into clean
  from jsonb_array_elements(case when jsonb_typeof(a->field)='array' then a->field else '[]'::jsonb end) with ordinality t(value,ord)
  where jsonb_typeof(value)='string' and left(value#>>'{}',10) not in ('ascendant-','ascendant_');
  celestial:=case field when 'unlockedProfileBackgroundIds' then 'ascendant-celestial-astral-sanctum' when 'unlockedProfileBorderIds' then 'ascendant-celestial-crown-of-the-cosmos' when 'unlockedCosmeticPetIds' then 'ascendant-celestial-aetherion' when 'unlockedProfileIconIds' then 'ascendant-celestial-crown-icon' else 'ascendant-celestial-title' end;
  draconic:=case field when 'unlockedProfileBackgroundIds' then 'ascendant-draconic-dominion-of-ash' when 'unlockedProfileBorderIds' then 'ascendant-draconic-throne-of-embers' when 'unlockedCosmeticPetIds' then 'ascendant-draconic-vharaxis' when 'unlockedProfileIconIds' then 'ascendant-draconic-ruby-icon' else 'ascendant-draconic-title' end;
  if grants ? 'ascendant-celestial-sovereign' then clean:=clean||jsonb_build_array(celestial);end if;
  if grants ? 'ascendant-draconic-dominion' then clean:=clean||jsonb_build_array(draconic);end if;
  abyssal:=case field when 'unlockedProfileBackgroundIds' then 'ascendant-abyssal-forgotten-abyss' when 'unlockedProfileBorderIds' then 'ascendant-abyssal-crown-of-the-depths' when 'unlockedCosmeticPetIds' then 'ascendant-abyssal-nhalzuun' when 'unlockedTitleIds' then 'ascendant-abyssal-title' end;
  paradox:=case field when 'unlockedProfileBackgroundIds' then 'ascendant-paradox-beyond-the-veil' when 'unlockedProfileBorderIds' then 'ascendant-paradox-fractured-eternity' when 'unlockedCosmeticPetIds' then 'ascendant-paradox-aeon' when 'unlockedTitleIds' then 'ascendant-paradox-title' end;
  if abyssal is not null and grants ? 'ascendant-abyssal-majesty' then clean:=clean||jsonb_build_array(abyssal);end if;
  if paradox is not null and grants ? 'ascendant-paradox-eternal' then clean:=clean||jsonb_build_array(paradox);end if;
  sk:=case field when 'unlockedProfileBackgroundIds' then 'ascendant-sakura-petal-sanctuary' when 'unlockedProfileBorderIds' then 'ascendant-sakura-blossom-crown' when 'unlockedCosmeticPetIds' then 'ascendant-sakura-spirit-fox' when 'unlockedTitleIds' then 'ascendant-sakura-title' end;
  if sk is not null and grants ? 'ascendant-sakura-enchantment' then clean:=clean||jsonb_build_array(sk);end if;
  sf:=case field when 'unlockedProfileBackgroundIds' then 'ascendant-stormforged-thunderkeep' when 'unlockedProfileBorderIds' then 'ascendant-stormforged-steel-crown' when 'unlockedCosmeticPetIds' then 'ascendant-stormforged-direwolf' when 'unlockedTitleIds' then 'ascendant-stormforged-title' end;
  if sf is not null and grants ? 'ascendant-stormforged-sovereign' then clean:=clean||jsonb_build_array(sf);end if;
  a:=jsonb_set(a,array[field],clean);
 end loop;
 -- The shared social portrait also needs the same private-ID sanitation.
 item:=a->>'profileIconId';
 if left(item,10) in ('ascendant-','ascendant_') and not (coalesce(a->'unlockedProfileIconIds','[]'::jsonb) ? item) then
  if jsonb_typeof(s->'character')='object' then
   a:=jsonb_set(a,'{profileIconId}',to_jsonb('class:'||coalesce(s#>>'{character,classId}','IRONWARDEN')));
  else a:=a-'profileIconId';end if;
 end if;
 s:=jsonb_set(s,'{account}',a);
 if jsonb_typeof(s->'character')='object' then s:=jsonb_set(s,'{character}',private.ultra_luxe_project_hero_v1(s->'character',grants));end if;
 if jsonb_typeof(s->'otherCharacters')='array' then
  select coalesce(jsonb_agg(case when jsonb_typeof(value->'character')='object' then jsonb_set(value,'{character}',private.ultra_luxe_project_hero_v1(value->'character',grants)) else value end order by ord),'[]'::jsonb)
   into roster from jsonb_array_elements(s->'otherCharacters') with ordinality t(value,ord);
  s:=jsonb_set(s,'{otherCharacters}',roster);
 end if;
 return s;
end $state$;

create function private.ultra_luxe_project_response_v1(r jsonb, grants jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $response$
 select case when jsonb_typeof(r->'state')='object' then jsonb_set(r,'{state}',private.ultra_luxe_project_state_v1(r->'state',grants)) else r end
$response$;

create function public.load_online_game_ultra_luxe_v1(p_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $load$
declare grants jsonb; result jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 grants:=public.ultra_luxe_grants_server_v1(p_account_id);
 result:=public.load_online_game_server_v1(p_account_id);
 return private.ultra_luxe_project_response_v1(result,grants)||jsonb_build_object('ultraLuxeCollectionIds',grants);
end $load$;

create function public.read_online_game_receipt_ultra_luxe_v1(p_account_id uuid,p_request_id text)
returns jsonb language plpgsql security invoker set search_path='' as $receipt$
declare r jsonb; grants jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 grants:=public.ultra_luxe_grants_server_v1(p_account_id);
 r:=public.read_online_game_receipt_server_v1(p_account_id,p_request_id);
 if r is null then return null;end if;
 return jsonb_set(r,'{response}',private.ultra_luxe_project_response_v1(r->'response',grants));
end $receipt$;

create function public.commit_online_game_ultra_luxe_v1(p_account_id uuid,p_expected_version bigint,p_expected_gold bigint,p_request_id text,p_request_hash text,p_response jsonb,p_contributions jsonb,p_expected_grants jsonb,p_deleted_character_id uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $commit$
declare grants jsonb; r jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 grants:=public.ultra_luxe_grants_server_v1(p_account_id);
 if grants is distinct from p_expected_grants then raise exception 'stale_state_ultra_luxe_grants';end if;
 r:=public.commit_online_game_guild_pve_v1(p_account_id,p_expected_version,p_expected_gold,p_request_id,p_request_hash,private.ultra_luxe_project_response_v1(p_response,grants),p_contributions,p_deleted_character_id);
 return private.ultra_luxe_project_response_v1(r,grants);
end $commit$;

revoke all on function private.ultra_luxe_project_hero_v1(jsonb,jsonb),private.ultra_luxe_project_state_v1(jsonb,jsonb),private.ultra_luxe_project_response_v1(jsonb,jsonb) from public,anon,authenticated;
grant execute on function private.ultra_luxe_project_hero_v1(jsonb,jsonb),private.ultra_luxe_project_state_v1(jsonb,jsonb),private.ultra_luxe_project_response_v1(jsonb,jsonb) to service_role;
revoke all on function public.load_online_game_ultra_luxe_v1(uuid),public.read_online_game_receipt_ultra_luxe_v1(uuid,text),public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.load_online_game_ultra_luxe_v1(uuid),public.read_online_game_receipt_ultra_luxe_v1(uuid,text),public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid) to service_role;

-- Public profile filtering happens AFTER the existing authenticated visibility and block gates.
-- No collection ownership list is exposed to another player.
create function private.ultra_luxe_project_public_v1(p_account_id uuid,p_profile jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $public_profile$
declare
 g jsonb; hero jsonb; projected jsonb; allowed_ids text[]:=array[]::text[]; showcase jsonb;
 field text; output_field text;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if jsonb_typeof(p_profile) is distinct from 'object' then return p_profile;end if;
 g:=public.ultra_luxe_grants_server_v1(p_account_id);
 hero:=jsonb_build_object('classId',p_profile#>>'{character,classId}',
  'profileTitle',p_profile->>'title','profileBackgroundId',p_profile->>'backgroundId',
  'profileBorderId',p_profile->>'borderId','selectedCosmeticPetId',p_profile->>'petId',
  'profileIconId',p_profile#>>'{character,profileIconId}');
 projected:=private.ultra_luxe_project_hero_v1(hero,g);
 foreach field in array array['profileTitle','profileBackgroundId','profileBorderId','selectedCosmeticPetId'] loop
  output_field:=case field when 'profileTitle' then 'title' when 'profileBackgroundId' then 'backgroundId' when 'profileBorderId' then 'borderId' else 'petId' end;
  if projected->field is distinct from hero->field then
   p_profile:=jsonb_set(p_profile,array[output_field],coalesce(projected->field,'null'::jsonb));
  end if;
 end loop;
 if projected->'profileIconId' is distinct from hero->'profileIconId' then
  p_profile:=jsonb_set(p_profile,'{character,profileIconId}',coalesce(projected->'profileIconId','null'::jsonb));
 end if;
 p_profile:=(p_profile-'ultraLuxeTitleId'-'ultraLuxeAppearanceVerified'-'ultraLuxeAppearanceVersion')||jsonb_build_object('ultraLuxeAppearanceVerified',true,'ultraLuxeAppearanceVersion',2);
 if g ? 'ascendant-celestial-sovereign' and p_profile->>'title'='Sovereign of the Stars' then
  p_profile:=p_profile||jsonb_build_object('ultraLuxeTitleId','ascendant-celestial-title');
 elsif g ? 'ascendant-draconic-dominion' and p_profile->>'title'='Dragon Sovereign' then
  p_profile:=p_profile||jsonb_build_object('ultraLuxeTitleId','ascendant-draconic-title');
 elsif g ? 'ascendant-abyssal-majesty' and p_profile->>'title'='Monarch of the Deep' then
  p_profile:=p_profile||jsonb_build_object('ultraLuxeTitleId','ascendant-abyssal-title');
 elsif g ? 'ascendant-paradox-eternal' and p_profile->>'title'='Beyond Existence' then
  p_profile:=p_profile||jsonb_build_object('ultraLuxeTitleId','ascendant-paradox-title');
 elsif g ? 'ascendant-sakura-enchantment' and p_profile->>'title'='Sakura Dreamkeeper' then
  p_profile:=p_profile||jsonb_build_object('ultraLuxeTitleId','ascendant-sakura-title');
 elsif g ? 'ascendant-stormforged-sovereign' and p_profile->>'title'='Stormforged Warden' then
  p_profile:=p_profile||jsonb_build_object('ultraLuxeTitleId','ascendant-stormforged-title');
 end if;
 if g ? 'ascendant-celestial-sovereign' then allowed_ids:=allowed_ids||array['ascendant-celestial-astral-sanctum','ascendant-celestial-crown-of-the-cosmos','ascendant-celestial-aetherion','ascendant-celestial-crown-icon'];end if;
 if g ? 'ascendant-draconic-dominion' then allowed_ids:=allowed_ids||array['ascendant-draconic-dominion-of-ash','ascendant-draconic-throne-of-embers','ascendant-draconic-vharaxis','ascendant-draconic-ruby-icon'];end if;
 if g ? 'ascendant-abyssal-majesty' then allowed_ids:=allowed_ids||array['ascendant-abyssal-forgotten-abyss','ascendant-abyssal-crown-of-the-depths','ascendant-abyssal-nhalzuun'];end if;
 if g ? 'ascendant-paradox-eternal' then allowed_ids:=allowed_ids||array['ascendant-paradox-beyond-the-veil','ascendant-paradox-fractured-eternity','ascendant-paradox-aeon'];end if;
 if g ? 'ascendant-sakura-enchantment' then allowed_ids:=allowed_ids||array['ascendant-sakura-petal-sanctuary','ascendant-sakura-blossom-crown','ascendant-sakura-spirit-fox'];end if;
 if g ? 'ascendant-stormforged-sovereign' then allowed_ids:=allowed_ids||array['ascendant-stormforged-thunderkeep','ascendant-stormforged-steel-crown','ascendant-stormforged-direwolf'];end if;
 if jsonb_typeof(p_profile->'collectionShowcase')='array' then
  select coalesce(jsonb_agg(value order by ord),'[]'::jsonb) into showcase
  from jsonb_array_elements(p_profile->'collectionShowcase') with ordinality t(value,ord)
  where coalesce(left(value->>'id',10),'') not in ('ascendant-','ascendant_') or value->>'id'=any(allowed_ids);
  p_profile:=jsonb_set(p_profile,'{collectionShowcase}',showcase);
 end if;
 if left(p_profile->>'effectId',10) in ('ascendant-','ascendant_') then p_profile:=jsonb_set(p_profile,'{effectId}','null'::jsonb);end if;
 return p_profile;
end $public_profile$;
revoke all on function private.ultra_luxe_project_public_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function private.ultra_luxe_project_public_v1(uuid,jsonb) to service_role;

-- Guarded edits of the existing definer entrypoints, preserving their original ACLs,
-- visibility, character ownership and block checks. Fail on function shape drift.
do $patch_public$
declare v_def text; v_old text; v_new text; v_tail text; v_sig regprocedure;
begin
 foreach v_sig in array array['public.profile_public_v43(uuid)'::regprocedure,'public.profile_character_public_v1(uuid,uuid)'::regprocedure] loop
  v_def:=replace(pg_get_functiondef(v_sig),chr(13),'');
  if position('private.ultra_luxe_project_public_v1(p_target_account_id,' in v_def)>0 then continue;end if;
  if v_sig='public.profile_public_v43(uuid)'::regprocedure then
   if position('auth.uid()' in v_def)=0 or position('public.player_blocks' in v_def)=0 or position('if not v_allowed then return null' in v_def)=0 then raise exception 'ULTRA_LUXE_PROFILE_PRIVACY_DRIFT';end if;
   v_old:='return jsonb_build_object(';
   v_new:='return private.ultra_luxe_project_public_v1(p_target_account_id,jsonb_build_object(';
  else
   if position('v_base:=public.profile_public_v43(p_target_account_id)' in v_def)=0 or position('if v_base is null then return null' in v_def)=0 or position('c.account_id=p_target_account_id' in v_def)=0 then raise exception 'ULTRA_LUXE_CHARACTER_PRIVACY_DRIFT';end if;
   v_old:='return v_base || jsonb_build_object(';
   v_new:='return private.ultra_luxe_project_public_v1(p_target_account_id,v_base || jsonb_build_object(';
  end if;
  if length(v_def)-length(replace(v_def,v_old,''))<>length(v_old) then raise exception 'ULTRA_LUXE_PROFILE_RETURN_DRIFT';end if;
  v_tail:=substring(v_def from $rx$\);[[:space:]]*end[[:space:]]*\$function\$[[:space:]]*$rx$);
  if v_tail is null then raise exception 'ULTRA_LUXE_PROFILE_TAIL_DRIFT';end if;
  v_def:=replace(v_def,v_old,v_new);
  v_def:=left(v_def,length(v_def)-length(v_tail))||')'||v_tail;
  -- The legacy base response did not project profile icons in all server versions.
  if v_sig='public.profile_public_v43(uuid)'::regprocedure and position('''profileIconId''' in substring(v_def from position(v_new in v_def)))=0 then
   v_old:='''selectedSkinId'',coalesce(v_character->>''selectedSkinId'',''starting''))';
   if position(v_old in v_def)=0 then raise exception 'ULTRA_LUXE_LEGACY_ICON_DRIFT';end if;
   v_def:=replace(v_def,v_old,'''profileIconId'',coalesce(nullif(v_character->>''profileIconId'',''''),''class:''||coalesce(v_character->>''classId'',''IRONWARDEN'')), '||v_old);
  end if;
  execute v_def;
 end loop;
end $patch_public$;

-- Verified private name selection: only preset IDs, never client color stops.
create table private.ultra_luxe_name_selection_v1(
 account_id uuid primary key references auth.users(id) on delete cascade,
 preset_id text not null check(preset_id in ('ascendant-celestial-name','ascendant-draconic-name'))
);
alter table private.ultra_luxe_name_selection_v1 enable row level security;
revoke all on private.ultra_luxe_name_selection_v1 from public,anon,authenticated;
create function private.ultra_luxe_owned_names_v1(p_account_id uuid) returns text[]
language sql stable security invoker set search_path='' as $names$
 select coalesce(array_agg(case collection_id when 'ascendant-celestial-sovereign' then 'ascendant-celestial-name' when 'ascendant-draconic-dominion' then 'ascendant-draconic-name' end order by collection_id),array[]::text[])
 from private.ultra_luxe_collection_grants_v1 where account_id=p_account_id and revoked_at is null and collection_id in ('ascendant-celestial-sovereign','ascendant-draconic-dominion')
$names$;
create function private.ultra_luxe_selected_name_v1(p_account_id uuid) returns text
language sql stable security invoker set search_path='' as $selected$
 select preset_id from private.ultra_luxe_name_selection_v1 where account_id=p_account_id and preset_id=any(private.ultra_luxe_owned_names_v1(p_account_id))
$selected$;
create function private.ultra_luxe_name_style_v1(p_account_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $style$
 select case private.ultra_luxe_selected_name_v1(p_account_id)
 when 'ascendant-celestial-name' then '{"mode":"gradient","gradientColors":["#F3C86F","#FFF4D9","#D6E8FF"],"animation":"flow","ultraLuxePresetId":"ascendant-celestial-name"}'::jsonb
 when 'ascendant-draconic-name' then '{"mode":"gradient","gradientColors":["#FF9460","#FFE0A1","#EE6651"],"animation":"flow","ultraLuxePresetId":"ascendant-draconic-name"}'::jsonb else null end
$style$;
revoke all on function private.ultra_luxe_owned_names_v1(uuid),private.ultra_luxe_selected_name_v1(uuid),private.ultra_luxe_name_style_v1(uuid) from public,anon,authenticated;

create function public.ultra_luxe_name_self_v1() returns jsonb
language plpgsql stable security definer set search_path='' as $self$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'AUTH_REQUIRED';end if;
 return jsonb_build_object('accountId',uid,'ownedIds',private.ultra_luxe_owned_names_v1(uid),'selectedId',private.ultra_luxe_selected_name_v1(uid));
end $self$;
create function public.ultra_luxe_name_select_v1(p_preset_id text default null) returns jsonb
language plpgsql security definer set search_path='' as $select$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'AUTH_REQUIRED';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||uid::text,0));
 if p_preset_id is null then
  delete from private.ultra_luxe_name_selection_v1 where account_id=uid;
 else
  if not (p_preset_id=any(private.ultra_luxe_owned_names_v1(uid))) then raise exception 'ULTRA_LUXE_NAME_NOT_OWNED';end if;
  insert into private.ultra_luxe_name_selection_v1(account_id,preset_id) values(uid,p_preset_id)
  on conflict(account_id) do update set preset_id=excluded.preset_id;
 end if;
 return public.ultra_luxe_name_self_v1();
end $select$;
revoke all on function public.ultra_luxe_name_self_v1(),public.ultra_luxe_name_select_v1(text) from public,anon,authenticated;
grant execute on function public.ultra_luxe_name_self_v1(),public.ultra_luxe_name_select_v1(text) to authenticated;

-- Reuse the existing badge authority and canonical IDs. Independent historical
-- manual badge grants remain valid; the new collection entitlement adds no row
-- to the legacy grant table and does not auto-equip a badge.
do $badge_patch$
declare d text; old text:=' ) unlocked;'; new text:=$union$
  union
  select case collection_id when 'ascendant-celestial-sovereign' then 'ascendant_sovereign_of_stars' when 'ascendant-draconic-dominion' then 'ascendant_dragon_sovereign' when 'ascendant-abyssal-majesty' then 'ascendant_monarch_of_deep' when 'ascendant-paradox-eternal' then 'ascendant_beyond_existence' when 'ascendant-sakura-enchantment' then 'ascendant_sakura_blossom_crest' when 'ascendant-stormforged-sovereign' then 'ascendant_stormforged_wolf_crest' end,6
  from private.ultra_luxe_collection_grants_v1 where account_id=p_account_id and revoked_at is null
 ) unlocked;$union$;
begin
 d:=replace(pg_get_functiondef('private.player_badge_unlocks_v1(uuid)'::regprocedure),chr(13),'');
 if position('private.ultra_luxe_collection_grants_v1' in d)=0 then
  if length(d)-length(replace(d,old,''))<>length(old) then raise exception 'ULTRA_LUXE_BADGE_UNLOCK_DRIFT';end if;
  execute replace(d,old,new);
 end if;
end $badge_patch$;

-- Keep legacy VIP+/Supporter preference unchanged; selected private name wins
-- only while its grant is active. Existing v2 reads use this same name source.
do $social_patch$
declare d text; old text:=$old$g.tag_color_id,
    case$old$; new text:=$new$g.tag_color_id,
    coalesce(private.ultra_luxe_name_style_v1(ids.account_id),case$new$;
begin
 d:=replace(pg_get_functiondef('public.guild_identities(uuid[])'::regprocedure),chr(13),'');
 if position('private.ultra_luxe_name_style_v1' in d)=0 then
  if position('where auth.uid() is not null' in d)=0 or length(d)-length(replace(d,old,''))<>length(old) or position(E'    end\n  from unnest' in d)=0 then raise exception 'ULTRA_LUXE_SOCIAL_DRIFT';end if;
  d:=replace(d,old,new);d:=replace(d,E'    end\n  from unnest',E'    end)\n  from unnest');execute d;
 end if;
end $social_patch$;

-- Do not let a revoked preset auto-activate on later regrant.
create function private.ultra_luxe_revoke_selection_v1() returns trigger
language plpgsql security definer set search_path='' as $revoke$
declare badge text; preset text;
begin
 if old.revoked_at is null and new.revoked_at is not null then
  badge:=case new.collection_id when 'ascendant-celestial-sovereign' then 'ascendant_sovereign_of_stars' when 'ascendant-draconic-dominion' then 'ascendant_dragon_sovereign' when 'ascendant-abyssal-majesty' then 'ascendant_monarch_of_deep' when 'ascendant-paradox-eternal' then 'ascendant_beyond_existence' when 'ascendant-sakura-enchantment' then 'ascendant_sakura_blossom_crest' when 'ascendant-stormforged-sovereign' then 'ascendant_stormforged_wolf_crest' end;
  preset:=case new.collection_id when 'ascendant-celestial-sovereign' then 'ascendant-celestial-name' when 'ascendant-draconic-dominion' then 'ascendant-draconic-name' end;
  if preset is not null then delete from private.ultra_luxe_name_selection_v1 where account_id=new.account_id and preset_id=preset;end if;
  if not exists(select 1 from private.player_collectible_badges_v1 where account_id=new.account_id and badge_id=badge) then
   update private.player_badge_preferences_v1 set equipped_badge_id=case when equipped_badge_id=badge then 'none' else equipped_badge_id end,
    featured_badge_ids=array_remove(featured_badge_ids,badge),profile_badge_ids=array_remove(profile_badge_ids,badge)
   where account_id=new.account_id and (equipped_badge_id=badge or badge=any(featured_badge_ids) or badge=any(profile_badge_ids));
  end if;
 end if;
 return new;
end $revoke$;
revoke all on function private.ultra_luxe_revoke_selection_v1() from public,anon,authenticated;
create trigger ultra_luxe_revoke_selection_v1 after update of revoked_at on private.ultra_luxe_collection_grants_v1 for each row execute function private.ultra_luxe_revoke_selection_v1();

-- Before migration: verify service_role permissions (including auth.users read),
-- RLS/execute privileges, no-op audit behavior, pair serialization, revocation,
-- receipt replay sanitization, and existing profile privacy/block enforcement.


-- Component: ultra-luxe-full-set-commit-candidate.sql

-- catalogue, authoritative private name selection and gameplay wrappers from #1834.

-- must derive account/character from current state and compute authoritative p_response.
-- Request hash must cover action kind, character ID, collection, expected name selection,
-- expected revision and exact wardrobe changes; reserve luxe_full_set_ for this command.

create function private.ultra_luxe_full_set_definition_v1(p_collection_id text)
returns table(background_id text,border_id text,pet_id text,title_name text,preset_id text)
language sql immutable security invoker set search_path='' as $definition$
 select v.bg,v.border,v.pet,v.title,v.preset from (values
 ('ascendant-celestial-sovereign','ascendant-celestial-astral-sanctum','ascendant-celestial-crown-of-the-cosmos','ascendant-celestial-aetherion','Sovereign of the Stars','ascendant-celestial-name'),
 ('ascendant-draconic-dominion','ascendant-draconic-dominion-of-ash','ascendant-draconic-throne-of-embers','ascendant-draconic-vharaxis','Dragon Sovereign','ascendant-draconic-name'),
 ('ascendant-abyssal-majesty','ascendant-abyssal-forgotten-abyss','ascendant-abyssal-crown-of-the-depths','ascendant-abyssal-nhalzuun','Monarch of the Deep','ascendant-abyssal-name'),
 ('ascendant-paradox-eternal','ascendant-paradox-beyond-the-veil','ascendant-paradox-fractured-eternity','ascendant-paradox-aeon','Beyond Existence','ascendant-paradox-name'),
 ('ascendant-sakura-enchantment','ascendant-sakura-petal-sanctuary','ascendant-sakura-blossom-crown','ascendant-sakura-spirit-fox','Sakura Dreamkeeper','ascendant-sakura-name'),
 ('ascendant-stormforged-sovereign','ascendant-stormforged-thunderkeep','ascendant-stormforged-steel-crown','ascendant-stormforged-direwolf','Stormforged Warden','ascendant-stormforged-name')
 ) as v(id,bg,border,pet,title,preset) where v.id=p_collection_id
$definition$;
revoke all on function private.ultra_luxe_full_set_definition_v1(text) from public,anon,authenticated;

-- Service-only invoker, with narrow grants on the existing private table/helpers.
-- service_role already bypasses RLS, but no client role gains table access.
grant select,insert,update on private.ultra_luxe_name_selection_v1 to service_role;
grant execute on function private.ultra_luxe_full_set_definition_v1(text),private.ultra_luxe_owned_names_v1(uuid),private.ultra_luxe_selected_name_v1(uuid) to service_role;

-- Never grant this function to authenticated/anon. Existing commit performs the
-- authoritative revision/wallet/receipt validation. Any failed postcondition aborts
-- the entire PostgreSQL transaction, including the gameplay commit and receipt.
create function public.commit_ultra_luxe_full_set_server_v1(
 p_account_id uuid,p_character_id uuid,p_collection_id text,
 p_expected_version bigint,p_expected_gold bigint,p_expected_grants jsonb,
 p_expected_name_id text,p_request_id text,p_request_hash text,p_response jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $full_set$
declare
 d record; current_game jsonb; current_grants jsonb; owned_names text[];
 selected_name text; existing_receipt jsonb; ack jsonb; hero jsonb; readback jsonb;
begin
 if p_account_id is null or p_character_id is null or p_expected_version is null or p_expected_gold is null
  or p_request_id is null or p_request_id !~ '^luxe_full_set_[A-Za-z0-9_-]{16,80}$'
  or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then
  raise exception 'INVALID_ULTRA_LUXE_FULL_SET_REQUEST';
 end if;
 select * into d from private.ultra_luxe_full_set_definition_v1(p_collection_id);
 if not found then raise exception 'UNKNOWN_ULTRA_LUXE_SET';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 -- Receipt handling precedes any writes, including private-name upserts.
 -- Replay returns CURRENT authority, not a stale name or a historical character equip.
 existing_receipt:=public.read_online_game_receipt_ultra_luxe_v1(p_account_id,p_request_id);
 if existing_receipt is not null then
  if existing_receipt->>'requestHash' is distinct from p_request_hash then raise exception 'ULTRA_LUXE_REQUEST_HASH_MISMATCH';end if;
  current_game:=public.load_online_game_ultra_luxe_v1(p_account_id);
  return jsonb_build_object('replayed',true,'gameplay',current_game,
   'nameSelection',jsonb_build_object('accountId',p_account_id,'ownedIds',private.ultra_luxe_owned_names_v1(p_account_id),'selectedId',private.ultra_luxe_selected_name_v1(p_account_id)));
 end if;
 current_game:=public.load_online_game_ultra_luxe_v1(p_account_id);
 current_grants:=public.ultra_luxe_grants_server_v1(p_account_id);
 owned_names:=private.ultra_luxe_owned_names_v1(p_account_id);
 selected_name:=private.ultra_luxe_selected_name_v1(p_account_id);
 if current_game#>>'{state,character,id}' is distinct from p_character_id::text then raise exception 'STALE_ULTRA_LUXE_CHARACTER';end if;
 if current_grants is distinct from p_expected_grants or not coalesce(current_grants ? p_collection_id,false)
  or not coalesce(d.preset_id=any(owned_names),false) then raise exception 'STALE_ULTRA_LUXE_FULL_SET_GRANT';end if;
 if selected_name is distinct from p_expected_name_id then raise exception 'STALE_ULTRA_LUXE_NAME_SELECTION';end if;
 if (current_game->>'version')::bigint is distinct from p_expected_version
  or (current_game->>'walletGold')::bigint is distinct from p_expected_gold then raise exception 'STALE_ULTRA_LUXE_GAMEPLAY';end if;
 -- The trusted Edge action is cosmetic-only and must preserve every other field
 -- except normal engine reconciliation. Do not expose this service function to a client.
 hero:=p_response#>'{state,character}';
 if p_response->>'accountId' is distinct from p_account_id::text
  or hero->>'id' is distinct from p_character_id::text
  or hero->>'profileBackgroundId' is distinct from d.background_id
  or hero->>'profileBorderId' is distinct from d.border_id
  or hero->>'selectedCosmeticPetId' is distinct from d.pet_id
  or hero->>'profileTitle' is distinct from d.title_name
  or coalesce(hero->>'profileEffectId','')<>'' then raise exception 'INVALID_ULTRA_LUXE_FULL_SET_APPEARANCE';end if;
 ack:=public.commit_online_game_ultra_luxe_v1(p_account_id,p_expected_version,p_expected_gold,p_request_id,p_request_hash,p_response,'[]'::jsonb,p_expected_grants);
 hero:=ack#>'{state,character}';
 if hero->>'id' is distinct from p_character_id::text
  or hero->>'profileBackgroundId' is distinct from d.background_id
  or hero->>'profileBorderId' is distinct from d.border_id
  or hero->>'selectedCosmeticPetId' is distinct from d.pet_id
  or hero->>'profileTitle' is distinct from d.title_name
  or coalesce(hero->>'profileEffectId','')<>'' then raise exception 'ULTRA_LUXE_FULL_SET_COMMIT_MISMATCH';end if;
 insert into private.ultra_luxe_name_selection_v1(account_id,preset_id) values(p_account_id,d.preset_id)
 on conflict(account_id) do update set preset_id=excluded.preset_id;
 if private.ultra_luxe_selected_name_v1(p_account_id) is distinct from d.preset_id then raise exception 'ULTRA_LUXE_FULL_SET_NAME_MISMATCH';end if;
 readback:=jsonb_build_object('accountId',p_account_id,'ownedIds',private.ultra_luxe_owned_names_v1(p_account_id),'selectedId',private.ultra_luxe_selected_name_v1(p_account_id));
 return jsonb_build_object('replayed',false,'gameplay',ack,'nameSelection',readback);
end $full_set$;
revoke all on function public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb) to service_role;
-- Not yet executed. Validate against the unified candidate schema, actual gameplay
-- action contract, SQL role ownership and receipt format; test rollback of both
-- fields, revocation/regrant, concurrent name edit, replay after later edit,
-- account/character switch, request-hash mismatch, and no wallet/gear mutations.
-- The combined command intentionally equips dedicated canonical pieces; legacy
-- alias compatibility must be resolved at the trusted Edge action boundary.


-- Component: ultra-luxe-six-name-authority-candidate.sql

-- Apply in the same isolated transaction as the unified six-set grant catalogue
-- and ultra-luxe-full-set-commit-candidate.sql. The canonical set-definition
-- helper in that file must exist first. These changes do not expand collection
-- ownership; a preset is owned only if its exact active collection grant exists.

alter table private.ultra_luxe_name_selection_v1
 drop constraint ultra_luxe_name_selection_v1_preset_id_check,
 add constraint ultra_luxe_name_selection_v1_preset_id_check check(preset_id in (
 'ascendant-celestial-name','ascendant-draconic-name','ascendant-abyssal-name',
 'ascendant-paradox-name','ascendant-sakura-name','ascendant-stormforged-name'));

create or replace function private.ultra_luxe_owned_names_v1(p_account_id uuid)
returns text[] language sql stable security invoker set search_path='' as $names$
 select coalesce(array_agg(d.preset_id order by g.collection_id),array[]::text[])
 from private.ultra_luxe_collection_grants_v1 g
 cross join lateral private.ultra_luxe_full_set_definition_v1(g.collection_id) d
 where g.account_id=p_account_id and g.revoked_at is null
$names$;

-- Existing self-selection and public identity projection consume these same
-- helpers, so no client supplies colors or bypasses VIP+/Supporter fallback.
create or replace function private.ultra_luxe_name_style_v1(p_account_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $style$
 select jsonb_build_object('mode','gradient','gradientColors',to_jsonb(v.colors),
  'animation','flow','ultraLuxePresetId',v.id)
 from (values
 ('ascendant-celestial-name',array['#F3C86F','#FFF4D9','#D6E8FF']),
 ('ascendant-draconic-name',array['#FF9460','#FFE0A1','#EE6651']),
 ('ascendant-abyssal-name',array['#55C8C9','#D4FFF4','#70A9F2']),
 ('ascendant-paradox-name',array['#B9A0F9','#F4EDFF','#8FB5F9']),
 ('ascendant-sakura-name',array['#F5A6C8','#FFF5FA','#E58BB7']),
 ('ascendant-stormforged-name',array['#63CFFF','#E0EAF5','#639AF8'])
 ) as v(id,colors) where v.id=private.ultra_luxe_selected_name_v1(p_account_id)
$style$;

-- #1834's existing revoke trigger handles first two presets plus badge cleanup.
-- Preserve it; add only missing name cleanup for the other four. Regrant never
-- resurrects an old selected name. This private trigger needs no client ACL.
grant delete on private.ultra_luxe_name_selection_v1 to service_role;
create function private.ultra_luxe_revoke_new_name_v1() returns trigger
language plpgsql security invoker set search_path='' as $revoke$
declare target_preset text;
begin
 if new.collection_id not in ('ascendant-celestial-sovereign','ascendant-draconic-dominion') then
  select d.preset_id into target_preset from private.ultra_luxe_full_set_definition_v1(new.collection_id) d;
  if target_preset is not null then
   delete from private.ultra_luxe_name_selection_v1 where account_id=new.account_id and preset_id=target_preset;
  end if;
 end if;
 return new;
end $revoke$;
revoke all on function private.ultra_luxe_revoke_new_name_v1() from public,anon,authenticated;
grant execute on function private.ultra_luxe_revoke_new_name_v1() to service_role;
create trigger ultra_luxe_revoke_new_name_v1 after update of revoked_at on private.ultra_luxe_collection_grants_v1
 for each row when (old.revoked_at is null and new.revoked_at is not null) execute function private.ultra_luxe_revoke_new_name_v1();

-- Existing owner/ACL of replaced helpers retained. Explicitly close public roles,
-- while preserving service-only access required by the combined commit.
revoke all on function private.ultra_luxe_owned_names_v1(uuid),private.ultra_luxe_name_style_v1(uuid) from public,anon,authenticated;
grant execute on function private.ultra_luxe_owned_names_v1(uuid),private.ultra_luxe_name_style_v1(uuid) to service_role;
-- Candidate remains unexecuted. Verify constraint name, function ownership,
-- role privileges, self-only RPC readback, public projection, concurrent
-- grant/selection/commit and all-six revocation/regrant in rollback fixture.


-- Component: ultra-luxe-full-set-undo-candidate.sql


-- One bounded, private undo record per account. No whole game save, inventory,
-- wallet or client-provided previous appearance. Latest full equip replaces it.
create table private.ultra_luxe_full_set_undo_v1(
 account_id uuid primary key references auth.users(id) on delete cascade,
 character_id uuid not null, equip_request_id text not null,
 before_slots jsonb not null, applied_slots jsonb not null,
 before_name text, applied_name text not null,
 expires_at timestamptz not null
);
alter table private.ultra_luxe_full_set_undo_v1 enable row level security;
revoke all on private.ultra_luxe_full_set_undo_v1 from public,anon,authenticated;
grant select,insert,update,delete on private.ultra_luxe_full_set_undo_v1 to service_role;
create function private.ultra_luxe_undo_slots_v1(hero jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $slots$
 select jsonb_build_object('profileBackgroundId',hero->'profileBackgroundId','profileBorderId',hero->'profileBorderId',
 'selectedCosmeticPetId',hero->'selectedCosmeticPetId','profileTitle',hero->'profileTitle','profileEffectId',hero->'profileEffectId')
$slots$;
revoke all on function private.ultra_luxe_undo_slots_v1(jsonb) from public,anon,authenticated;
grant execute on function private.ultra_luxe_undo_slots_v1(jsonb) to service_role;

-- Wrap the tested combined transaction instead of duplicating its authority.
-- The same account lock spans the pre-image, equip and journal upsert.
alter function public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)
 rename to commit_ultra_luxe_full_set_base_v1;
create function public.commit_ultra_luxe_full_set_server_v1(
 p_account_id uuid,p_character_id uuid,p_collection_id text,p_expected_version bigint,p_expected_gold bigint,
 p_expected_grants jsonb,p_expected_name_id text,p_request_id text,p_request_hash text,p_response jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $equip$
declare previous_game jsonb; result jsonb; previous_slots jsonb; next_slots jsonb;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 previous_game:=public.load_online_game_ultra_luxe_v1(p_account_id);
 result:=public.commit_ultra_luxe_full_set_base_v1(p_account_id,p_character_id,p_collection_id,p_expected_version,p_expected_gold,p_expected_grants,p_expected_name_id,p_request_id,p_request_hash,p_response);
 if not (result->>'replayed')::boolean then
  previous_slots:=private.ultra_luxe_undo_slots_v1(previous_game#>'{state,character}');
  next_slots:=private.ultra_luxe_undo_slots_v1(result#>'{gameplay,state,character}');
  insert into private.ultra_luxe_full_set_undo_v1(account_id,character_id,equip_request_id,before_slots,applied_slots,before_name,applied_name,expires_at)
  values(p_account_id,p_character_id,p_request_id,previous_slots,next_slots,p_expected_name_id,result#>>'{nameSelection,selectedId}',clock_timestamp()+interval '10 minutes')
  on conflict(account_id) do update set character_id=excluded.character_id,equip_request_id=excluded.equip_request_id,
   before_slots=excluded.before_slots,applied_slots=excluded.applied_slots,before_name=excluded.before_name,applied_name=excluded.applied_name,expires_at=excluded.expires_at;
 end if;
 return result||jsonb_build_object('undoEquipRequestId',(select equip_request_id from private.ultra_luxe_full_set_undo_v1
  where account_id=p_account_id and character_id=p_character_id and equip_request_id=p_request_id and expires_at>clock_timestamp()));
end $equip$;
revoke all on function public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb) to service_role;

-- Invalidate the stored pre-image on any grant revocation for the account.
-- Regrant never revives an old undo. No additional public permissions.
create function private.ultra_luxe_invalidate_undo_v1() returns trigger
language plpgsql security invoker set search_path='' as $invalidate$
begin
 delete from private.ultra_luxe_full_set_undo_v1 where account_id=new.account_id;
 return new;
end $invalidate$;
revoke all on function private.ultra_luxe_invalidate_undo_v1() from public,anon,authenticated;
grant execute on function private.ultra_luxe_invalidate_undo_v1() to service_role;
create trigger ultra_luxe_invalidate_undo_v1 after update of revoked_at on private.ultra_luxe_collection_grants_v1
 for each row when (old.revoked_at is null and new.revoked_at is not null) execute function private.ultra_luxe_invalidate_undo_v1();

-- Undo takes only a receipt ID and current expected revision, never old slots
-- or name colors from the client. A later manual edit of a slot is preserved.
-- Current gameplay is loaded inside the lock. Commit both appearance and name
-- via the existing gameplay transaction; replay never consumes a newer journal.
create function public.undo_ultra_luxe_full_set_server_v1(
 p_account_id uuid,p_character_id uuid,p_equip_request_id text,p_expected_version bigint,
 p_request_id text,p_request_hash text
) returns jsonb language plpgsql security invoker set search_path='' as $undo$
declare j private.ultra_luxe_full_set_undo_v1%rowtype; prior jsonb; g jsonb; s jsonb; hero jsonb; old_hero jsonb;
 grants jsonb; current_slots jsonb; f text; val jsonb; name_now text; name_target text; names text[]; ack jsonb; changed boolean:=false;
begin
 if p_account_id is null or p_character_id is null or p_expected_version is null or p_expected_version<0
  or p_equip_request_id is null or p_equip_request_id !~ '^luxe_full_set_[A-Za-z0-9_-]{16,80}$'
  or p_request_id is null or p_request_id !~ '^luxe_undo_set_[A-Za-z0-9_-]{16,80}$'
  or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$' then raise exception 'INVALID_ULTRA_LUXE_UNDO_REQUEST';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 prior:=public.read_online_game_receipt_ultra_luxe_v1(p_account_id,p_request_id);
 if prior is not null then
  if prior->>'requestHash' is distinct from p_request_hash then raise exception 'ULTRA_LUXE_REQUEST_HASH_MISMATCH';end if;
  return jsonb_build_object('replayed',true,'gameplay',public.load_online_game_ultra_luxe_v1(p_account_id),'nameSelection',
   jsonb_build_object('accountId',p_account_id,'ownedIds',private.ultra_luxe_owned_names_v1(p_account_id),'selectedId',private.ultra_luxe_selected_name_v1(p_account_id)));
 end if;
 select * into j from private.ultra_luxe_full_set_undo_v1 where account_id=p_account_id and character_id=p_character_id and equip_request_id=p_equip_request_id and expires_at>clock_timestamp();
 if not found then raise exception 'STALE_ULTRA_LUXE_UNDO';end if;
 g:=public.load_online_game_ultra_luxe_v1(p_account_id);s:=g->'state';hero:=s->'character';old_hero:=hero;
 if hero->>'id' is distinct from p_character_id::text or (g->>'version')::bigint is distinct from p_expected_version then raise exception 'STALE_ULTRA_LUXE_GAMEPLAY';end if;
 grants:=g->'ultraLuxeCollectionIds';names:=private.ultra_luxe_owned_names_v1(p_account_id);
 name_now:=private.ultra_luxe_selected_name_v1(p_account_id);name_target:=name_now;
 current_slots:=private.ultra_luxe_undo_slots_v1(hero);
 foreach f in array array['profileBackgroundId','profileBorderId','selectedCosmeticPetId','profileTitle','profileEffectId'] loop
  if current_slots->f is not distinct from j.applied_slots->f and j.before_slots->f is distinct from j.applied_slots->f then
   val:=j.before_slots->f;
   if val is null or val='null'::jsonb then hero:=hero-f;else hero:=jsonb_set(hero,array[f],val);end if;
  end if;
 end loop;
 -- Private IDs are validated against current grants. Ordinary previous slots
 -- come from a trusted saved pre-image; no arbitrary client patch is accepted.
 hero:=private.ultra_luxe_project_hero_v1(hero,grants);
 if name_now=j.applied_name then
  name_target:=case when j.before_name=any(names) then j.before_name else null end;
 end if;
 changed:=hero is distinct from old_hero or name_target is distinct from name_now;
 if not changed then raise exception 'STALE_ULTRA_LUXE_UNDO_NO_CHANGES';end if;
 hero:=jsonb_set(hero,'{gold}',g->'walletGold');
 s:=jsonb_set(s,'{character}',hero);
 ack:=public.commit_online_game_ultra_luxe_v1(p_account_id,p_expected_version,(g->>'walletGold')::bigint,p_request_id,p_request_hash,
  jsonb_build_object('accountId',p_account_id,'state',s,'version',p_expected_version+1,'serverNow',g->'serverNow'),'[]'::jsonb,grants);
 if private.ultra_luxe_undo_slots_v1(ack#>'{state,character}') is distinct from private.ultra_luxe_undo_slots_v1(hero) then raise exception 'ULTRA_LUXE_UNDO_COMMIT_MISMATCH';end if;
 if name_target is distinct from name_now then
  if name_target is null then delete from private.ultra_luxe_name_selection_v1 where account_id=p_account_id;
  else insert into private.ultra_luxe_name_selection_v1(account_id,preset_id) values(p_account_id,name_target) on conflict(account_id) do update set preset_id=excluded.preset_id;end if;
 end if;
 if private.ultra_luxe_selected_name_v1(p_account_id) is distinct from name_target then raise exception 'ULTRA_LUXE_UNDO_NAME_MISMATCH';end if;
 delete from private.ultra_luxe_full_set_undo_v1 where account_id=p_account_id and equip_request_id=p_equip_request_id;
 return jsonb_build_object('replayed',false,'gameplay',ack,'nameSelection',jsonb_build_object('accountId',p_account_id,'ownedIds',names,'selectedId',name_target));
end $undo$;
revoke all on function public.undo_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.undo_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,text,text) to service_role;


-- Component: ultra-luxe-six-badge-compatibility-candidate.sql
-- Six-set badge compatibility: apply only with the verified collection grant
-- authority. Existing ownership checks, limits, and independent legacy badges remain.
do $badge_compat$
declare c record; d text; original text:='''ascendant_beyond_existence''::text';
 extended text:='''ascendant_beyond_existence''::text, ''ascendant_sakura_blossom_crest''::text, ''ascendant_stormforged_wolf_crest''::text';
 old_token text:='''ascendant_beyond_existence''';
 new_tokens text:='''ascendant_beyond_existence'',''ascendant_sakura_blossom_crest'',''ascendant_stormforged_wolf_crest''';
begin
 for c in select conname,conrelid::regclass as rel,pg_get_constraintdef(oid) as def
   from pg_constraint where (conrelid,conname) in (
    ('private.player_badge_preferences_v1'::regclass,'player_badge_one_selection_v2'),
    ('private.player_badge_preferences_v1'::regclass,'player_profile_badges_v3'),
    ('private.player_collectible_badges_v1'::regclass,'player_collectible_badges_v1_badge_id_check')) loop
  if position('ascendant_sakura_blossom_crest' in c.def)>0 and position('ascendant_stormforged_wolf_crest' in c.def)>0 then continue;end if;
  if length(c.def)-length(replace(c.def,original,''))<>length(original)
     or position('ascendant_sakura_blossom_crest' in c.def)>0 or position('ascendant_stormforged_wolf_crest' in c.def)>0 then
    raise exception 'LUXE_BADGE_CONSTRAINT_DRIFT_%',c.conname;
  end if;
  execute format('alter table %s drop constraint %I, add constraint %I %s',c.rel,c.conname,c.conname,replace(c.def,original,extended));
 end loop;
 if (select count(*) from pg_constraint where (conrelid,conname) in (
    ('private.player_badge_preferences_v1'::regclass,'player_badge_one_selection_v2'),
    ('private.player_badge_preferences_v1'::regclass,'player_profile_badges_v3'),
    ('private.player_collectible_badges_v1'::regclass,'player_collectible_badges_v1_badge_id_check'))
    and position('ascendant_sakura_blossom_crest' in pg_get_constraintdef(oid))>0
    and position('ascendant_stormforged_wolf_crest' in pg_get_constraintdef(oid))>0)<>3 then raise exception 'LUXE_BADGE_CONSTRAINTS_MISSING';end if;
 d:=pg_get_functiondef('public.update_player_equipped_badge_v2(text)'::regprocedure);
 if position('ascendant_sakura_blossom_crest' in d)=0 and position('ascendant_stormforged_wolf_crest' in d)=0 then
  if length(d)-length(replace(d,old_token,''))<>2*length(old_token)
     or position('private.player_badge_unlocks_v1(v_uid)' in d)=0
     or position('BADGE_NOT_OWNED' in d)=0 or position('auth.uid()' in d)=0 then raise exception 'LUXE_BADGE_EQUIP_DRIFT';end if;
  execute replace(d,old_token,new_tokens);
 elsif length(d)-length(replace(d,new_tokens,''))<>2*length(new_tokens) then raise exception 'LUXE_BADGE_PARTIAL_PATCH';
 end if;
end $badge_compat$;

-- Fail closed if privilege/authority setup differs from the accepted staging fixture.
do $verify_install$
declare t text; p regprocedure;
begin
 foreach t in array array['ultra_luxe_collection_grants_v1','ultra_luxe_grant_audit_v1','ultra_luxe_name_selection_v1','ultra_luxe_full_set_undo_v1'] loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private' and c.relname=t and c.relrowsecurity)
   or has_table_privilege('authenticated','private.'||t,'SELECT,INSERT,UPDATE,DELETE')
   or has_table_privilege('anon','private.'||t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'LUXE_PRIVATE_TABLE_ACL_%',t;end if;
 end loop;
 foreach p in array array[
 'public.set_ultra_luxe_grant_server_v1(uuid,text,boolean,text)'::regprocedure,
 'public.ultra_luxe_grants_server_v1(uuid)'::regprocedure,
 'public.load_online_game_ultra_luxe_v1(uuid)'::regprocedure,
 'public.read_online_game_receipt_ultra_luxe_v1(uuid,text)'::regprocedure,
 'public.commit_online_game_ultra_luxe_v1(uuid,bigint,bigint,text,text,jsonb,jsonb,jsonb,uuid)'::regprocedure,
 'public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)'::regprocedure,
 'public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)'::regprocedure,
 'public.undo_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,text,text)'::regprocedure] loop
  if has_function_privilege('authenticated',p,'EXECUTE') or has_function_privilege('anon',p,'EXECUTE') or not has_function_privilege('service_role',p,'EXECUTE') then raise exception 'LUXE_SERVICE_RPC_ACL_%',p;end if;
 end loop;
 foreach p in array array['public.ultra_luxe_collection_self_v1()'::regprocedure,'public.ultra_luxe_name_self_v1()'::regprocedure,'public.ultra_luxe_name_select_v1(text)'::regprocedure] loop
  if has_function_privilege('anon',p,'EXECUTE') or not has_function_privilege('authenticated',p,'EXECUTE') then raise exception 'LUXE_SELF_RPC_ACL_%',p;end if;
 end loop;
 if exists(select 1 from private.ultra_luxe_collection_grants_v1) then raise exception 'LUXE_INSTALL_MUST_NOT_GRANT_COLLECTIONS';end if;
end $verify_install$;
