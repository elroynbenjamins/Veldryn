import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHESTS,REGIONAL_CHESTS_ENABLED,REPLACED_SHOP_OFFERS,WEEKLY_EARNED_LIMIT,WEEKLY_SHOP_LIMIT,ROLLS_PER_CHEST,rollRegionalChest,regionalChestWeek,chestAllowance} from '../regional-reward-chests-v1.mjs';
test('staged policy, exact weights and unique offer replacement',()=>{
 assert.equal(REGIONAL_CHESTS_ENABLED,true);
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
test('constants match approved design',()=>{
 assert.equal(WEEKLY_EARNED_LIMIT,3);
 assert.equal(WEEKLY_SHOP_LIMIT,3);
 assert.equal(ROLLS_PER_CHEST,2);
 assert.equal(CHESTS.Asterfall.marks,300);
 assert.equal(CHESTS.Sunscar.marks,600);
 assert.equal(CHESTS.Frostmarch.marks,900);
 assert.equal(CHESTS.Asterfall.id,'DUNGEON_ASTERFALL_CHEST');
 assert.equal(CHESTS.Sunscar.id,'DUNGEON_SUNSCAR_CHEST');
 assert.equal(CHESTS.Frostmarch.id,'DUNGEON_FROSTMARCH_CHEST');
});
test('replaced shop offers match the 12 retired SKUs',()=>{
 const expected=['dshop_tempering_satchel','dshop_gem_dust_cache','dshop_tempering_core_cache','dshop_moss_fiber_100','dshop_greenwood_log_100','dshop_wolf_pelt_100','dshop_ironwood_log_100','dshop_dunewood_100','dshop_sunscale_100','dshop_sunstone_ingot_100','dshop_companion_essence','dshop_bondstone'];
 assert.deepEqual([...REPLACED_SHOP_OFFERS].sort(),[...expected].sort());
});
test('Frostmarch uses RIME_RESIN not Rimewolf Fur',()=>{
 const ids=CHESTS.Frostmarch.rows.map(r=>r.id);
 assert.ok(ids.includes('RIME_RESIN'));
 assert.ok(!ids.some(id=>/rimewolf|fur/i.test(id)));
});
test('all reward IDs are real resource strings',()=>{
 for(const pool of Object.values(CHESTS))
  for(const row of pool.rows)
   assert.match(row.id,/^[A-Za-z_]+$/);
});
test('chestAllowance boundary: all exhausted',()=>{
 assert.deepEqual(chestAllowance('Asterfall',3,3),{earnedRemaining:0,shopRemaining:0,marks:300});
});
test('chestAllowance boundary: none used',()=>{
 assert.deepEqual(chestAllowance('Frostmarch',0,0),{earnedRemaining:3,shopRemaining:3,marks:900});
});
test('regionalChestWeek rejects invalid input',()=>{
 assert.throws(()=>regionalChestWeek('invalid'));
 assert.throws(()=>regionalChestWeek(undefined));
});

test('SQL reward table mirrors the JS chest pools exactly',async()=>{
 const {readFileSync,readdirSync}=await import('node:fs');
 // A later migration may redefine the allowlist, so mirror the definition that
 // actually wins: the newest migration that declares the function.
 const dir=new URL('../../../../supabase/migrations/',import.meta.url);
 const marker='create or replace function public.regional_chest_reward_table_v2()';
 const defining=readdirSync(dir).filter(name=>name.endsWith('.sql')
  &&readFileSync(new URL(name,dir),'utf8').includes(marker)).sort();
 assert.ok(defining.length>0,'no migration defines regional_chest_reward_table_v2');
 const sql=readFileSync(new URL(defining[defining.length-1],dir),'utf8');
 const body=sql.split(marker)[1].split('$$')[1];
 const rows=[...body.matchAll(/\('(\w+)','(\w+)','(\w+)',(\d+),(\d+)\)/g)].map(m=>[m[1],m[2],m[3],Number(m[4]),Number(m[5])].join('|')).sort();
 const expected=Object.entries(CHESTS).flatMap(([region,pool])=>pool.rows.map(r=>[region,r.kind,r.id,r.min,r.max].join('|'))).sort();
 assert.deepEqual(rows,expected);
});
