import {equipmentBonusRange,rollSharedOffhandBonuses,sharedOffhandBonusConfig,equipmentBonusMintVersion} from '../src/core/equipment-bonus-rolls';
import {sharedOffhandCutoverWeaponStats} from '../src/content/equipment-v2-shared-offhand-contract';
import assert from 'node:assert/strict';
import {CLASSES} from '../src/content/classes';
import {ITEMS,itemDef} from '../src/content/items';
import {recipeDef} from '../src/content/skills';
import {equipmentClassCompatible} from '../src/core/equipment-class-compatibility';
import {EQ2_SHARED_OFFHAND_TIERS,sharedOffhandBaseStats,sharedOffhandBudget,sharedOffhandWeaponBudget} from '../src/content/equipment-v2-shared-offhand-contract';
import {EQ2_SHARED_OFFHAND_RECIPE_CANDIDATES as candidates} from '../src/content/equipment-v2-shared-offhand-recipes';
import {equipmentV2QualityMultiplier,equipmentV2StatBudget} from '../src/core/equipment-crafting-v2-foundation';
assert.equal(candidates.length,35);
assert.equal(new Set(candidates.map(p=>p.id)).size,35);
assert.equal(candidates.filter(p=>p.profession==='smithing').length,15);
assert.equal(candidates.filter(p=>p.profession==='tailoring').length,20);
for(const tier of EQ2_SHARED_OFFHAND_TIERS)for(const cls of CLASSES){
 const matches=candidates.filter(p=>p.tier===tier&&equipmentClassCompatible(p,cls.id));
 assert.equal(matches.length,2,cls.id+':'+tier);
 assert.ok(matches.some(p=>p.key==='WAR_CHARM'));
}
for(const p of candidates){
 assert.equal(p.releaseApproved,false);
 assert.equal(p.setId,null);
 assert.equal(p.handsRequired,0);
 assert.equal(p.recipe[0],'CRAFT_'+p.id);
 assert.equal(p.recipe[6],null);
 assert.ok(p.recipe[2]>=1&&p.recipe[3]>0&&p.recipe[4]>0&&p.recipe[5]>0);
 for(const input of p.effectiveInputs){assert.ok(Number.isInteger(input.quantity)&&input.quantity>0);assert.doesNotThrow(()=>itemDef(input.itemId));}
 for(const quality of [0,50,100])for(const rarity of [1,1.1,1.25,1.42,1.65,1.85]){
  const stats=sharedOffhandBaseStats(p.tier,p.profile,quality,rarity);
  assert.ok(Math.abs(equipmentV2StatBudget(stats)-sharedOffhandBudget(p.tier)*equipmentV2QualityMultiplier(quality)*rarity)<1e-8);
 }
 assert.ok(Math.abs(sharedOffhandWeaponBudget(p.tier)+sharedOffhandBudget(p.tier)-20.52*p.tier)<1e-8);
 assert.ok(!ITEMS.some(i=>i.id===p.id),'candidate remains unregistered until safe cutover');
 assert.equal(recipeDef(p.recipe[0]),undefined);
}
assert.ok(equipmentClassCompatible({},'IRONWARDEN'));
assert.ok(!equipmentClassCompatible({classRestriction:'WAYFINDER'},'IRONWARDEN'));
assert.ok(!equipmentClassCompatible({classRestrictions:[]},'IRONWARDEN'));
assert.ok(!equipmentClassCompatible({classRestriction:'WAYFINDER',classRestrictions:['IRONWARDEN']},'IRONWARDEN'));
console.log('Shared offhand recipe and budget contract: 35 candidates, 45 class/tier pairs');

for(const p of candidates)for(const rarity of ['common','uncommon','rare','epic','legendary','mythic'] as const){
 const config=sharedOffhandBonusConfig(p.id,rarity)!;
 const rolls=rollSharedOffhandBonuses(p.id,rarity,'test-receipt',.312345)!;
 assert.equal(equipmentBonusMintVersion(p.id),8);
 assert.equal(rolls.length,config.count);
 assert.equal(rolls[0].stat,p.preferredStat);
 assert.equal(new Set(rolls.map(r=>r.stat)).size,rolls.length);
 assert.deepEqual(rolls,rollSharedOffhandBonuses(p.id,rarity,'test-receipt',.312345));
 for(const roll of rolls){const range=equipmentBonusRange(p.tier,roll.stat,'offhand',rarity,8)!;assert.ok(range&&roll.basisPoints>=range[0]&&roll.basisPoints<=range[1]&&(roll.basisPoints-range[0])%10===0);}
 assert.ok(!rolls.some(r=>r.stat==='evasion'||r.stat==='healingPower'));
}
assert.equal(equipmentBonusMintVersion('EQ2_OFFHAND_T1_IRONWARDEN'),7);
assert.equal(equipmentBonusRange(1,'ward','offhand','common',7),undefined);
assert.equal(equipmentBonusRange(1,'penetration','offhand','common',7),undefined);
for(const tier of EQ2_SHARED_OFFHAND_TIERS)for(const profile of ['attack','attack_defense','attack_health'] as const){
 const stats=sharedOffhandCutoverWeaponStats(tier,profile);
 assert.ok(Math.abs(equipmentV2StatBudget(stats)-sharedOffhandWeaponBudget(tier))<=1);
}
