-- The ten cosmetic sets went on sale without being added to the purchase
-- ledger's product allowlist, so paid purchases were refused with
-- UNKNOWN_GOOGLE_PLAY_PRODUCT and never acknowledged. Keep this list in step
-- with GOOGLE_PLAY_PRODUCTS in functions/_shared/google-play.ts.
alter table private.google_play_purchases_v1 drop constraint google_play_purchases_v1_product_id_check;
alter table private.google_play_purchases_v1 add constraint google_play_purchases_v1_product_id_check check(product_id in(
 'vip','vip_plus','supporter_monthly',
 'profile_cosmetic_frostbound_set_v1','profile_cosmetic_amberglass_set_v1','profile_cosmetic_briarbound_set_v1',
 'profile_cosmetic_tideborne_set_v1','profile_cosmetic_crimson_oath_set_v1','profile_cosmetic_nightreaver_set_v1',
 'profile_cosmetic_amethyst_sanctum_set_v1','profile_cosmetic_sunforged_crown_set_v1',
 'profile_cosmetic_sakura_luxe_set_v1','profile_cosmetic_stormforged_luxe_set_v1'));

-- Patch only the allowlist, so the rest of the live function stays as it is.
do $patch$
declare
 v_oid oid;
 def text;
 anchor constant text:='''vip'',''vip_plus'',''vip_plus_upgrade'',''supporter_monthly''';
 added constant text:=',''profile_cosmetic_frostbound_set_v1'',''profile_cosmetic_amberglass_set_v1'',''profile_cosmetic_briarbound_set_v1'',''profile_cosmetic_tideborne_set_v1'',''profile_cosmetic_crimson_oath_set_v1'',''profile_cosmetic_nightreaver_set_v1'',''profile_cosmetic_amethyst_sanctum_set_v1'',''profile_cosmetic_sunforged_crown_set_v1'',''profile_cosmetic_sakura_luxe_set_v1'',''profile_cosmetic_stormforged_luxe_set_v1''';
begin
 select p.oid into strict v_oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname='google_play_record_purchase_v1';
 def:=pg_get_functiondef(v_oid);
 if length(def)-length(replace(def,anchor,''))<>length(anchor)
    or position('profile_cosmetic_' in def)>0
    or has_function_privilege('authenticated',v_oid,'EXECUTE')
    or has_function_privilege('anon',v_oid,'EXECUTE') then
  raise exception 'GOOGLE_PLAY_RECORD_PURCHASE_DRIFT';
 end if;
 execute replace(def,anchor,anchor||added);
end $patch$;
