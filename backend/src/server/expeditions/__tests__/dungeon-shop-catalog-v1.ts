import {strict as assert} from 'node:assert';
import {
  DUNGEON_SHOP_CATALOG_V1,
  DUNGEON_SHOP_CATALOG_VERSION,
  dungeonShopOfferV1,
  dungeonShopQuoteV1,
  dungeonShopPurchasesEnabledV1,
  dungeonShopUtcWeekKey,
  validateDungeonShopCatalogV1,
  type DungeonShopAccountViewV1,
} from '../dungeon-shop-catalog-v1';

validateDungeonShopCatalogV1();
assert.equal(DUNGEON_SHOP_CATALOG_VERSION,'dungeon-marks-shop-v3-2026-11-15');
assert.equal(dungeonShopPurchasesEnabledV1(),true,'The DB global gate and per-SKU enabled flags authorize releases, not the client');
assert.equal(DUNGEON_SHOP_CATALOG_V1.length,15);
assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.permanent).length,12);
assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.perUtcWeek!==undefined).length,15);
assert.equal(new Set(DUNGEON_SHOP_CATALOG_V1.map(row=>row.id)).size,15);
assert.equal(new Set(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.grant.kind==='profile_collectible').map(row=>row.grant.kind==='profile_collectible'?row.grant.rewardId:'')).size,12);
assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.category==='chest').length,3);
for(const region of ['Asterfall','Sunscar','Frostmarch']){
  const set=DUNGEON_SHOP_CATALOG_V1.filter(row=>row.firstClearRegion===region);
  assert.equal(set.length,5);
  const cosmetics=set.filter(row=>row.category!=='chest');
  assert.deepEqual(cosmetics.map(row=>row.marks),[500,950,1500,3000]);
  assert.equal(cosmetics.reduce((sum,row)=>sum+row.marks,0),5950);
  assert.deepEqual(cosmetics.map(row=>row.category),['icon','border','background','pet']);
  assert.equal(cosmetics.every(row=>row.permanent),true);
  const chest=set.find(row=>row.category==='chest');
  assert.ok(chest);
  assert.equal(chest.grant.kind,'regional_chest');
}
for(const offer of DUNGEON_SHOP_CATALOG_V1){
  if(offer.grant.kind==='profile_collectible'){
    if(offer.category==='icon')assert.equal(offer.grant.bonus,undefined);
    else{
      assert.equal(offer.grant.bonus?.ownedBps,50);
      assert.equal(offer.grant.bonus?.activeBps,offer.category==='pet'?300:200);
    }
  }else if(offer.grant.kind==='regional_chest'){
    assert.equal(offer.category,'chest');
    assert.equal(offer.perUtcWeek,3);
    assert.ok(offer.firstClearRegion);
  }
}
const chests=DUNGEON_SHOP_CATALOG_V1.filter(row=>row.grant.kind==='regional_chest');
assert.equal(chests.length,3);
assert.deepEqual(chests.map(row=>row.marks),[300,600,900]);
const initial:DungeonShopAccountViewV1={
  marks:4000,clearedRegions:['Sunscar'],ownedRewardIds:[],unlockedCraftingTiers:[1,2],purchasesThisUtcWeek:{},
};
assert.equal(dungeonShopQuoteV1('dshop_sunscar_pet',initial).status,'eligible');
assert.equal(dungeonShopQuoteV1('dshop_asterfall_icon',initial).status,'region_locked');
assert.equal(dungeonShopQuoteV1('dshop_asterfall_pet',{...initial,clearedRegions:['Asterfall'],marks:3000}).status,'eligible');
assert.equal(dungeonShopOfferV1('dshop_asterfall_pet')?.grant.kind,'profile_collectible');
assert.equal(dungeonShopQuoteV1('dshop_frostmarch_pet',initial).status,'region_locked');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_pet',{...initial,ownedRewardIds:['DUNGEON_PET_SUNSCAR_001']}).status,'already_owned');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_pet',{...initial,marks:1000}).status,'insufficient_marks');
assert.equal(dungeonShopQuoteV1('not_real',initial).status,'unknown_offer');
assert.equal(dungeonShopQuoteV1('dshop_asterfall_chest',initial).status,'region_locked');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_chest',initial).status,'eligible');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_chest',{...initial,purchasesThisUtcWeek:{dshop_sunscar_chest:3}}).status,'weekly_limit');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_chest',{...initial,marks:100}).status,'insufficient_marks');
assert.equal(dungeonShopOfferV1('dshop_asterfall_chest')?.marks,300);
assert.equal(dungeonShopOfferV1('dshop_frostmarch_chest')?.marks,900);
assert.throws(()=>dungeonShopQuoteV1('dshop_sunscar_chest',initial,-1),/invalid_server_shop_price/);
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,8,23,59)),'2026-11-02');
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,9,0,0)),'2026-11-09');
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,15,23,59)),'2026-11-09');
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,16,0,0)),'2026-11-16');
assert.throws(()=>dungeonShopUtcWeekKey(NaN),/invalid_dungeon_shop_clock/);
console.log('Dungeon Marks Shop V1 hidden-catalogue tests passed');
