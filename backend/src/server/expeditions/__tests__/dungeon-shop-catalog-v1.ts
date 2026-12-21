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
assert.equal(DUNGEON_SHOP_CATALOG_VERSION,'dungeon-marks-shop-v4-2026-12-14');
assert.equal(dungeonShopPurchasesEnabledV1(),true,'The DB global gate and per-SKU enabled flags authorize releases, not the client');
assert.equal(DUNGEON_SHOP_CATALOG_V1.length,19);
assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.permanent).length,12);
assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.perUtcWeek!==undefined).length,7);
assert.equal(new Set(DUNGEON_SHOP_CATALOG_V1.map(row=>row.id)).size,19);
assert.equal(new Set(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.grant.kind==='profile_collectible').map(row=>row.grant.kind==='profile_collectible'?row.grant.rewardId:'')).size,12);
assert.equal(DUNGEON_SHOP_CATALOG_V1.filter(row=>row.category==='chest').length,4);
for(const region of ['Asterfall','Sunscar','Frostmarch']){
  const set=DUNGEON_SHOP_CATALOG_V1.filter(row=>row.firstClearRegion===region);
  assert.equal(set.length,5);
  const cosmetics=set.filter(row=>row.category!=='chest');
  assert.deepEqual(cosmetics.map(row=>row.marks),[1500,2000,3000,5000]);
  assert.equal(cosmetics.reduce((sum,row)=>sum+row.marks,0),11500);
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
    if(offer.grant.chestRegion==='EffectGem')assert.equal(offer.firstClearRegion,undefined);else assert.ok(offer.firstClearRegion);
  }
}
const chests=DUNGEON_SHOP_CATALOG_V1.filter(row=>row.grant.kind==='regional_chest');
assert.equal(chests.length,4);
assert.deepEqual(chests.map(row=>row.marks),[500,200,500,800]);
const initial:DungeonShopAccountViewV1={
  marks:5000,clearedRegions:['Sunscar'],ownedRewardIds:[],unlockedCraftingTiers:[1,2],purchasesThisUtcWeek:{},
};
assert.equal(dungeonShopQuoteV1('dshop_effect_gem_chest',{...initial,clearedRegions:[],marks:500}).status,'eligible');
assert.equal(dungeonShopQuoteV1('dshop_effect_gem_chest',{...initial,marks:499}).status,'insufficient_marks');
assert.equal(dungeonShopQuoteV1('dshop_effect_gem_chest',{...initial,purchasesThisUtcWeek:{dshop_effect_gem_chest:3}}).status,'weekly_limit');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_pet',initial).status,'eligible');
assert.equal(dungeonShopQuoteV1('dshop_asterfall_icon',initial).status,'region_locked');
assert.equal(dungeonShopQuoteV1('dshop_asterfall_pet',{...initial,clearedRegions:['Asterfall'],marks:5000}).status,'eligible');
assert.equal(dungeonShopOfferV1('dshop_asterfall_pet')?.grant.kind,'profile_collectible');
assert.equal(dungeonShopQuoteV1('dshop_frostmarch_pet',initial).status,'region_locked');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_pet',{...initial,ownedRewardIds:['DUNGEON_PET_SUNSCAR_001']}).status,'already_owned');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_pet',{...initial,marks:4999}).status,'insufficient_marks');
assert.equal(dungeonShopQuoteV1('not_real',initial).status,'unknown_offer');
assert.equal(dungeonShopQuoteV1('dshop_asterfall_chest',initial).status,'region_locked');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_chest',initial).status,'eligible');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_chest',{...initial,purchasesThisUtcWeek:{dshop_sunscar_chest:3}}).status,'weekly_limit');
assert.equal(dungeonShopQuoteV1('dshop_sunscar_chest',{...initial,marks:100}).status,'insufficient_marks');
assert.equal(dungeonShopOfferV1('dshop_asterfall_chest')?.marks,200);
assert.equal(dungeonShopOfferV1('dshop_frostmarch_chest')?.marks,800);
assert.throws(()=>dungeonShopQuoteV1('dshop_sunscar_chest',initial,-1),/invalid_server_shop_price/);
const candies=DUNGEON_SHOP_CATALOG_V1.filter(row=>row.grant.kind==='timed_consumable');
assert.deepEqual(candies.map(row=>row.id),['dshop_candy_combat_xp','dshop_candy_skill_xp','dshop_candy_gathering_speed']);
for(const candy of candies){
  assert.equal(candy.category,'candy');assert.equal(candy.marks,200);assert.equal(candy.perUtcWeek,1);
  assert.equal(candy.firstClearRegion,undefined,'candy needs no regional clear');
  assert.ok(candy.grant.kind==='timed_consumable'&&candy.grant.percent===10&&candy.grant.durationSeconds===5*3600);
}
assert.equal(dungeonShopQuoteV1('dshop_candy_skill_xp',{...initial,clearedRegions:[]}).status,'eligible');
assert.equal(dungeonShopQuoteV1('dshop_candy_skill_xp',{...initial,purchasesThisUtcWeek:{dshop_candy_skill_xp:1}}).status,'weekly_limit');
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,8,23,59)),'2026-11-02');
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,9,0,0)),'2026-11-09');
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,15,23,59)),'2026-11-09');
assert.equal(dungeonShopUtcWeekKey(Date.UTC(2026,10,16,0,0)),'2026-11-16');
assert.throws(()=>dungeonShopUtcWeekKey(NaN),/invalid_dungeon_shop_clock/);
console.log('Dungeon Marks Shop V1 hidden-catalogue tests passed');
