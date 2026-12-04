-- Staging-only rollback; use two disposable auth users.
select set_config('veldryn.fixture_owner',gen_random_uuid()::text,true);
select set_config('veldryn.fixture_viewer',gen_random_uuid()::text,true);
insert into auth.users(id,aud,role,created_at,updated_at,raw_app_meta_data,raw_user_meta_data)
select a,'authenticated','authenticated',now(),now(),'{}'::jsonb,'{}'::jsonb from (values(current_setting('veldryn.fixture_owner')::uuid),(current_setting('veldryn.fixture_viewer')::uuid)) t(a);
select public.set_ultra_luxe_grant_server_v1(current_setting('veldryn.fixture_owner')::uuid,'ascendant-sakura-enchantment',true,'isolated badge fixture');
select public.set_ultra_luxe_grant_server_v1(current_setting('veldryn.fixture_owner')::uuid,'ascendant-stormforged-sovereign',true,'isolated badge fixture');
select set_config('request.jwt.claim.sub',current_setting('veldryn.fixture_owner'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('veldryn.fixture_owner'),'role','authenticated')::text,true);
set local role authenticated;
do $owned$
declare badge text; data jsonb;
begin
 foreach badge in array array['ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest'] loop
  data:=public.update_player_equipped_badge_v2(badge);
  if data->>'equippedBadgeId' is distinct from badge or not (data->'ownedExtras' ? badge) then raise exception 'LUXE_BADGE_OWNED_READBACK_%',badge;end if;
 end loop;
 data:=public.update_player_profile_badges_v3(array['ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest']);
 if not (data->'featuredExtras' @> '["ascendant_sakura_blossom_crest","ascendant_stormforged_wolf_crest"]'::jsonb) then raise exception 'LUXE_BADGE_FEATURED_READBACK';end if;
end $owned$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('veldryn.fixture_viewer'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('veldryn.fixture_viewer'),'role','authenticated')::text,true);
set local role authenticated;
do $unowned$
declare badge text;
begin
 foreach badge in array array['ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest'] loop
  begin perform public.update_player_equipped_badge_v2(badge);raise exception 'UNOWNED_BADGE_ACCEPTED';
  exception when others then if sqlerrm<>'BADGE_NOT_OWNED' then raise;end if;end;
  begin perform public.update_player_profile_badges_v3(array[badge]);raise exception 'UNOWNED_FEATURED_ACCEPTED';
  exception when others then if sqlerrm<>'BADGE_NOT_OWNED' then raise;end if;end;
 end loop;
end $unowned$;
reset role;
select public.set_ultra_luxe_grant_server_v1(current_setting('veldryn.fixture_owner')::uuid,'ascendant-sakura-enchantment',false,'isolated revoke fixture');
select public.set_ultra_luxe_grant_server_v1(current_setting('veldryn.fixture_owner')::uuid,'ascendant-stormforged-sovereign',false,'isolated revoke fixture');
do $revoked$
begin
 if exists(select 1 from private.player_badge_preferences_v1 where account_id=current_setting('veldryn.fixture_owner')::uuid and (equipped_badge_id in ('ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest') or profile_badge_ids&&array['ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest'])) then raise exception 'REVOKED_BADGE_RETAINED';end if;
end $revoked$;
rollback;
select 'six-set new badge equip, showcase, denial and revocation fixture passed' result,(select count(*) from private.ultra_luxe_collection_grants_v1)=0 as no_grants_persisted;
