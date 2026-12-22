-- Sync dungeon_shop_catalogue_v1 prices with the rebalanced catalog
-- from PR #2711: cheaper chests, pricier cosmetics.
--
-- The TypeScript catalog (dungeon-shop-catalog-v1.ts) was updated but the
-- database rows that the online handler reads via releasedPrices were not,
-- so players still see the old prices.

begin;

-- Chests: lower prices to make weekly purchases more accessible.
update public.dungeon_shop_catalogue_v1 set price = 200 where item_id = 'dshop_asterfall_chest';
update public.dungeon_shop_catalogue_v1 set price = 500 where item_id = 'dshop_sunscar_chest';
update public.dungeon_shop_catalogue_v1 set price = 800 where item_id = 'dshop_frostmarch_chest';
update public.dungeon_shop_catalogue_v1 set price = 500 where item_id = 'dshop_effect_gem_chest';

-- Cosmetics: raise prices so permanent rewards feel aspirational.
-- Icons: 500 -> 1500
update public.dungeon_shop_catalogue_v1 set price = 1500 where item_id = 'dshop_asterfall_icon';
update public.dungeon_shop_catalogue_v1 set price = 1500 where item_id = 'dshop_sunscar_icon';
update public.dungeon_shop_catalogue_v1 set price = 1500 where item_id = 'dshop_frostmarch_icon';

-- Borders: 950 -> 2000
update public.dungeon_shop_catalogue_v1 set price = 2000 where item_id = 'dshop_asterfall_border';
update public.dungeon_shop_catalogue_v1 set price = 2000 where item_id = 'dshop_sunscar_border';
update public.dungeon_shop_catalogue_v1 set price = 2000 where item_id = 'dshop_frostmarch_border';

-- Backgrounds: 1500 -> 3000
update public.dungeon_shop_catalogue_v1 set price = 3000 where item_id = 'dshop_asterfall_background';
update public.dungeon_shop_catalogue_v1 set price = 3000 where item_id = 'dshop_sunscar_background';
update public.dungeon_shop_catalogue_v1 set price = 3000 where item_id = 'dshop_frostmarch_background';

-- Pets: 3000 -> 5000
update public.dungeon_shop_catalogue_v1 set price = 5000 where item_id = 'dshop_asterfall_pet';
update public.dungeon_shop_catalogue_v1 set price = 5000 where item_id = 'dshop_sunscar_pet';
update public.dungeon_shop_catalogue_v1 set price = 5000 where item_id = 'dshop_frostmarch_pet';

-- Candies stay at 200 — already correct.

-- Validate the effect gem chest hardcoded check still passes.
do $check$
begin
  if not exists(
    select 1 from public.dungeon_shop_catalogue_v1
    where item_id = 'dshop_effect_gem_chest' and price = 500
  ) then raise exception 'effect_gem_chest_price_mismatch';
  end if;
end $check$;

commit;
