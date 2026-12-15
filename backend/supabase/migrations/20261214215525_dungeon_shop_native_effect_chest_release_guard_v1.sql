-- Bind new Effect Gem Chest purchases to the coordinated native reward release.
-- A pause does not revoke purchased chests or alter stored open/purchase receipts.
create or replace function public.dungeon_shop_native_effect_chest_ready_v1()
returns boolean language plpgsql stable security invoker set search_path='' as $$
declare v_ready boolean;
begin
 if to_regprocedure('public.native_gem_reward_reservations_released_v2()') is null then return false;end if;
 execute 'select public.native_gem_reward_reservations_released_v2()' into v_ready;
 return coalesce(v_ready,false);
end $$;
revoke all on function public.dungeon_shop_native_effect_chest_ready_v1() from public,anon,authenticated;
grant execute on function public.dungeon_shop_native_effect_chest_ready_v1() to service_role;

do $guard$
declare d text; a text; b text;
begin
 select replace(pg_get_functiondef('public.regional_chest_purchase_server_v2(uuid,text,text)'::regprocedure),chr(13),'') into strict d;
 a:='if not v_offer.enabled then raise exception ''dungeon_shop_offer_unreleased'';end if;';
 b:=a||chr(10)||' if p_item_id=''dshop_effect_gem_chest'' and not public.dungeon_shop_native_effect_chest_ready_v1() then raise exception ''dungeon_shop_offer_unreleased'';end if;';
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 or strpos(d,'dshop_effect_gem_chest')=0 then raise exception 'native chest purchase gate anchor mismatch';end if;
 execute replace(d,a,b);

 select replace(pg_get_functiondef('public.dungeon_shop_snapshot_server_v1(uuid)'::regprocedure),chr(13),'') into strict d;
 a:='into v_prices from public.dungeon_shop_catalogue_v1 where enabled;';
 b:='into v_prices from public.dungeon_shop_catalogue_v1 where enabled and (item_id<>''dshop_effect_gem_chest'' or public.dungeon_shop_native_effect_chest_ready_v1());';
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'native chest shop snapshot anchor mismatch';end if;
 execute replace(d,a,b);

 select replace(pg_get_functiondef('public.regional_chest_snapshot_server_v3(uuid)'::regprocedure),chr(13),'') into strict d;
 a:='if v_owned=0 and not exists(select 1 from public.dungeon_shop_catalogue_v1 where item_id=''dshop_effect_gem_chest'' and enabled) then return v_snapshot;end if;';
 b:='if v_owned=0 and (not public.dungeon_shop_native_effect_chest_ready_v1() or not exists(select 1 from public.dungeon_shop_catalogue_v1 where item_id=''dshop_effect_gem_chest'' and enabled)) then return v_snapshot;end if;';
 if (length(d)-length(replace(d,a,'')))/length(a)<>1 then raise exception 'native chest inventory snapshot anchor mismatch';end if;
 execute replace(d,a,b);

 if has_function_privilege('authenticated','public.dungeon_shop_native_effect_chest_ready_v1()','execute') or has_function_privilege('anon','public.dungeon_shop_native_effect_chest_ready_v1()','execute') or not has_function_privilege('service_role','public.dungeon_shop_native_effect_chest_ready_v1()','execute') then raise exception 'native chest gate ACL drift';end if;
end
$guard$;
