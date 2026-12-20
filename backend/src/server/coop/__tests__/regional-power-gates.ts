import {strict as assert} from 'node:assert';
import {REGIONAL_DUNGEON_BALANCE_VERSION,regionalPowerMultipliers,regionalCombatPowerBoost} from '../regional-power-balance';

assert.equal(REGIONAL_DUNGEON_BALANCE_VERSION,'regional-tier-power-v1');
for(const id of ['EXP_001','EXP_003','EXP_005'])for(const tier of [1,2,3]){
 const row=regionalPowerMultipliers(id,tier,true);
 if(!row)throw new Error('new online regional dungeon missing scaled encounter pressure');
 assert.ok(row.attack>0&&row.attack<2&&row.hp>0&&row.hp<4&&row.defense>0&&row.defense<4);
 assert.equal(regionalPowerMultipliers(id,tier,false),undefined,'saved legacy runs retain old enemy stats');
}
assert.equal(regionalPowerMultipliers('EXP_005',1,true)?.enemyLevel,45,'Frostmarch is re-levelled from its authored 70 to the 2.0 entry gate');
assert.equal(regionalPowerMultipliers('EXP_001',1,true)?.enemyLevel,10);
assert.equal(regionalPowerMultipliers('EXP_003',1,true)?.enemyLevel,25);
for(const id of ['EXP_001','EXP_003','EXP_005']){
 const rows=[1,2,3].map(tier=>regionalPowerMultipliers(id,tier,true)!);
 for(const stat of ['attack','hp','defense'] as const){
  assert.ok(rows[0][stat]<rows[1][stat]&&rows[1][stat]<rows[2][stat],id+' has monotonic tier '+stat);
 }
}
console.log('PASS: versioned regional encounter scale and legacy-run protection');

assert.equal(regionalCombatPowerBoost('EXP_001',2500,true),1);
assert.ok(regionalCombatPowerBoost('EXP_001',5000,true)>regionalCombatPowerBoost('EXP_001',3750,true));
assert.ok(regionalCombatPowerBoost('EXP_003',8500,true)>regionalCombatPowerBoost('EXP_003',7250,true));
assert.ok(regionalCombatPowerBoost('EXP_001',5000,true)<1.4,'Combat Power increases must stay capped');
assert.equal(regionalCombatPowerBoost('EXP_001',50000,true),1.4,'No unlimited power in normalized co-op');
assert.equal(regionalCombatPowerBoost('EXP_001',50000,false),1,'Legacy saved runs keep original equipment normalization');
assert.equal(regionalCombatPowerBoost('EXP_007',50000,true),1,'Development dungeons have no published power scaling');
assert.equal(regionalCombatPowerBoost('EXP_005',8000,true),1,'Frostmarch power above its baseline starts from no bonus');
assert.ok(regionalCombatPowerBoost('EXP_005',11000,true)>regionalCombatPowerBoost('EXP_005',9500,true),'Frostmarch overgearing stays meaningful');
assert.equal(regionalCombatPowerBoost('EXP_005',50000,true),1.4,'Frostmarch shares the published co-op power ceiling');

const root=regionalPowerMultipliers('EXP_001',2,true,'BOSS_EXP_ROOT')!;
const bell=regionalPowerMultipliers('EXP_001',2,true,'BOSS_EXP_BELL')!;
assert.ok(root.attack<bell.attack,'New Asterfall routes compensate for the legacy 2.9x Rootbound modifier');
const solar=regionalPowerMultipliers('EXP_003',3,true,'BOSS_EXP_SOLAR')!;
const sphinx=regionalPowerMultipliers('EXP_003',3,true,'BOSS_EXP_SPHINX')!;
assert.ok(solar.attack<sphinx.attack&&solar.hp<sphinx.hp,'Solar boss mechanics need lower raw pressure than Sphinx');
assert.equal(regionalPowerMultipliers('EXP_001',2,false,'BOSS_EXP_ROOT'),undefined,'Old completed and running graphs must not be retuned');
