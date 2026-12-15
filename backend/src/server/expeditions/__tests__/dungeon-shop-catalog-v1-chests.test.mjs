import assert from 'node:assert/strict';
import {test} from 'node:test';

test('dungeon shop catalog validates with regional chest offers',async()=>{
 const mod=await import('../dungeon-shop-catalog-v1.ts');
 assert.doesNotThrow(()=>mod.validateDungeonShopCatalogV1());
 const catalog=mod.DUNGEON_SHOP_CATALOG_V1;
 const chestOffers=catalog.filter(o=>o.category==='chest');
 assert.equal(chestOffers.length,4);
 for(const offer of chestOffers){
  assert.equal(offer.grant.kind,'regional_chest');
  assert.ok(['Asterfall','Sunscar','Frostmarch','EffectGem'].includes(offer.grant.chestRegion));
  assert.equal(offer.perUtcWeek,3);
  if(offer.grant.chestRegion==='EffectGem')assert.equal(offer.firstClearRegion,undefined);else assert.ok(offer.firstClearRegion);
 }
});

test('retired resource SKUs are absent from catalog',async()=>{
 const {DUNGEON_SHOP_CATALOG_V1}=await import('../dungeon-shop-catalog-v1.ts');
 const retired=['dshop_tempering_satchel','dshop_gem_dust_cache','dshop_tempering_core_cache','dshop_moss_fiber_100','dshop_greenwood_log_100','dshop_wolf_pelt_100','dshop_ironwood_log_100','dshop_dunewood_100','dshop_sunscale_100','dshop_sunstone_ingot_100','dshop_companion_essence','dshop_bondstone'];
 const catalogIds=new Set(DUNGEON_SHOP_CATALOG_V1.map(o=>o.id));
 for(const id of retired)assert.ok(!catalogIds.has(id),`retired SKU ${id} still in catalog`);
});

test('chest offer IDs follow naming convention',async()=>{
 const {DUNGEON_SHOP_CATALOG_V1}=await import('../dungeon-shop-catalog-v1.ts');
 const chestIds=DUNGEON_SHOP_CATALOG_V1.filter(o=>o.category==='chest').map(o=>o.id);
 assert.deepEqual(chestIds,['dshop_effect_gem_chest','dshop_asterfall_chest','dshop_sunscar_chest','dshop_frostmarch_chest']);
});
