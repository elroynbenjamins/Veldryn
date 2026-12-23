import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CHESTS,DUNGEON_EQUIPMENT_POOLS,EFFECT_GEM_CHEST,REGIONAL_CHESTS_ENABLED,REPLACED_SHOP_OFFERS,WEEKLY_EARNED_LIMIT,WEEKLY_SHOP_LIMIT,ROLLS_PER_CHEST,rollRegionalChest,regionalChestWeek,chestAllowance} from '../regional-reward-chests-v1.mjs';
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
 assert.deepEqual(chestAllowance('Sunscar',3,1),{earnedRemaining:0,shopRemaining:2,marks:500});
 assert.throws(()=>chestAllowance('Sunscar',-1,0));
 assert.throws(()=>rollRegionalChest('unknown',()=>0));
 assert.throws(()=>rollRegionalChest('Sunscar',max=>max));
});
test('constants match approved design',()=>{
 assert.equal(WEEKLY_EARNED_LIMIT,3);
 assert.equal(WEEKLY_SHOP_LIMIT,3);
 assert.equal(ROLLS_PER_CHEST,2);
 assert.equal(CHESTS.Asterfall.marks,200);
 assert.equal(CHESTS.Sunscar.marks,500);
 assert.equal(CHESTS.Frostmarch.marks,800);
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
 assert.deepEqual(chestAllowance('Asterfall',3,3),{earnedRemaining:0,shopRemaining:0,marks:200});
});
test('chestAllowance boundary: none used',()=>{
 assert.deepEqual(chestAllowance('Frostmarch',0,0),{earnedRemaining:3,shopRemaining:3,marks:800});
});
test('regionalChestWeek rejects invalid input',()=>{
 assert.throws(()=>regionalChestWeek('invalid'));
 assert.throws(()=>regionalChestWeek(undefined));
});

test('SQL reward table mirrors the JS chest pools exactly',async()=>{
 const {readFileSync,readdirSync}=await import('node:fs');
 // The reward table is replaced by later migrations; the newest definition is the live one.
 const dir=new URL('../../../../supabase/migrations/',import.meta.url);
 const marker='create or replace function public.regional_chest_reward_table_v2()';
 const latest=readdirSync(dir).filter(f=>f.endsWith('.sql')&&readFileSync(new URL(f,dir),'utf8').includes(marker)).sort().pop();
 assert.ok(latest,'no migration defines the reward table');
 const body=readFileSync(new URL(latest,dir),'utf8').split(marker)[1].split('$$')[1];
 const rows=[...body.matchAll(/\('(\w+)','(\w+)','([\w:]+)',(\d+),(\d+)\)/g)].map(m=>[m[1],m[2],m[3],Number(m[4]),Number(m[5])].join('|')).sort();
 // A pool row carries the pool's name in JS and one row per member id in SQL, since the
 // database validates the exact item the client claims it rolled.
 const expected=Object.entries(CHESTS).flatMap(([region,pool])=>pool.rows.flatMap(r=>{
  const members=r.kind==='dungeon_equipment'?DUNGEON_EQUIPMENT_POOLS[region].equipment
   :r.kind==='dungeon_weapon'?DUNGEON_EQUIPMENT_POOLS[region].weapon:null;
  return members?members.map(id=>[region,r.kind,id,1,1].join('|')):[[region,r.kind,r.id,r.min,r.max].join('|')];
 })).sort();
 assert.deepEqual(rows,expected);
});

 test('effect gem chest guarantees one uniform current-family Grade I gem',()=>{
 assert.equal(EFFECT_GEM_CHEST.marks,500);
 assert.equal(EFFECT_GEM_CHEST.rows.length,14);
 const ids=new Set();
 for(let ticket=0;ticket<14;ticket++){
  const result=rollRegionalChest('EffectGem',max=>{assert.equal(max,14);return ticket});
  assert.equal(result.length,1);
  assert.match(result[0].id,/^gem:effect2_[a-z_]+:g1$/);
  assert.equal(result[0].quantity,1);ids.add(result[0].id);
 }
 assert.deepEqual([...ids].sort(),['momentum','execution','predator','ruin','bulwark','aegis','last_stand','retaliation','mercy','benediction','guardians_gift','sustenance','cadence','opportunist'].map(f=>`gem:effect2_${f}:g1`).sort());
 assert.deepEqual(chestAllowance('EffectGem',0,1),{earnedRemaining:0,shopRemaining:2,marks:500});
 });

test('weapon drops filtered by accountClasses when provided',()=>{
 for(const [region,pools] of Object.entries(DUNGEON_EQUIPMENT_POOLS)){
  const classes=['BASTION','HEXWEAVER'];
  for(let i=0;i<200;i++){
   const result=rollRegionalChest(region,max=>max-1,classes);
   for(const roll of result){
    if(roll.kind==='dungeon_weapon'){
     const isAllowed=classes.some(cls=>roll.id.endsWith('_'+cls));
     assert.ok(isAllowed,`weapon ${roll.id} not equippable by ${classes}`);
    }
   }
  }
 }
});

test('weapon drops unfiltered when accountClasses not provided',()=>{
 const allWeaponIds=new Set();
 for(let i=0;i<500;i++){
  const result=rollRegionalChest('Asterfall',max=>Math.floor(Math.random()*max));
  for(const roll of result){
   if(roll.kind==='dungeon_weapon')allWeaponIds.add(roll.id);
  }
 }
 assert.ok(allWeaponIds.size>2,'should see multiple different classes without filter');
});

test('weapon drops unfiltered when accountClasses is empty',()=>{
 const allWeaponIds=new Set();
 for(let i=0;i<500;i++){
  const result=rollRegionalChest('Asterfall',max=>Math.floor(Math.random()*max),[]);
  for(const roll of result){
   if(roll.kind==='dungeon_weapon')allWeaponIds.add(roll.id);
  }
 }
 assert.ok(allWeaponIds.size>2,'empty accountClasses should not filter');
});

test('single-class account gets only its weapons',()=>{
 const classes=['IRONWARDEN'];
 for(let i=0;i<200;i++){
  const result=rollRegionalChest('Sunscar',max=>max-1,classes);
  for(const roll of result){
   if(roll.kind==='dungeon_weapon'){
    assert.ok(roll.id.endsWith('_IRONWARDEN'),`expected IRONWARDEN weapon, got ${roll.id}`);
   }
  }
 }
});

test('native Effect Gem Chest matches backend and mobile canonical families',async()=>{
 const {readFileSync}=await import('node:fs');
 const ids=EFFECT_GEM_CHEST.rows.map(row=>row.id).sort();
 for(const path of ['../../equipment/gems/gem-catalog-v2.ts','../../../../../apps/mobile/src/content/gems-v2.ts']){
  const source=readFileSync(new URL(path,import.meta.url),'utf8');
  const expected=[...source.matchAll(/familyId:'(effect2_[a-z_]+)'/g)].map(match=>'gem:'+match[1]+':g1').sort();
  assert.equal(expected.length,14);
  assert.deepEqual(ids,expected);
 }
});
