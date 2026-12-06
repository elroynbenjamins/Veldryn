import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHESTS,REGIONAL_CHESTS_ENABLED,REPLACED_SHOP_OFFERS,rollRegionalChest,regionalChestWeek,chestAllowance} from '../regional-reward-chests-v1.mjs';
test('staged policy, exact weights and unique offer replacement',()=>{
 assert.equal(REGIONAL_CHESTS_ENABLED,false);
 assert.equal(Object.keys(CHESTS).length,3);
 assert.equal(new Set(REPLACED_SHOP_OFFERS).size,12);
 for(const [region,pool] of Object.entries(CHESTS)){
  assert.equal(pool.rows.reduce((s,r)=>s+r.weight,0),100);
  const hits=new Map();
  for(let ticket=0;ticket<100;ticket++){
   let step=0;
   const result=rollRegionalChest(region,max=>(step++===0?ticket:0));
   assert.equal(result.length,2);
   hits.set(result[0].id,(hits.get(result[0].id)||0)+1);
  }
  for(const row of pool.rows)assert.equal(hits.get(row.id),row.weight);
 }
});
test('independent draws may repeat; inclusive quantity bounds',()=>{
 for(const [region,pool] of Object.entries(CHESTS)){
  const low=rollRegionalChest(region,()=>0);
  assert.deepEqual(low,[{kind:pool.rows[0].kind,id:pool.rows[0].id,quantity:pool.rows[0].min},{kind:pool.rows[0].kind,id:pool.rows[0].id,quantity:pool.rows[0].min}]);
  const last=pool.rows.at(-1),high=rollRegionalChest(region,max=>max-1);
  assert.deepEqual(high,[{kind:last.kind,id:last.id,quantity:last.max},{kind:last.kind,id:last.id,quantity:last.max}]);
 }
});
test('weekly limits independent and UTC Monday boundary',()=>{
 assert.equal(regionalChestWeek('2026-12-06T23:59:59Z'),'2026-11-30');
 assert.equal(regionalChestWeek('2026-12-07T00:00:00Z'),'2026-12-07');
 assert.deepEqual(chestAllowance('Sunscar',3,1),{earnedRemaining:0,shopRemaining:2,marks:600});
 assert.throws(()=>chestAllowance('Sunscar',-1,0));
 assert.throws(()=>rollRegionalChest('unknown',()=>0));
 assert.throws(()=>rollRegionalChest('Sunscar',max=>max));
});
