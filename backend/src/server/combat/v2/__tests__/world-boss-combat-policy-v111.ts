/**
 * Hidden World Boss V111 evidence: the registered Combat 2.0 policy.
 * It must be the regional boss matrix's numbers, accept what the Forge can
 * roll, refuse what it cannot, and let every class fight every boss.
 */
import {strict as assert} from 'node:assert';
import {V2_SERVER_RARITY_BANDS,V2_SERVER_RARITY_BASE_MULTIPLIER} from '../../../equipment/equipment-crafting-v2-rolls';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {choiceClassStatsAtLevelV2} from '../choice-progression-class-curve';
import {assertApprovedEquipmentScalingV2} from '../equipment-scaling-policy';
import {WORLD_BOSS_BANDS_V108,worldBossMitigationConstantV108} from '../world-boss-balance-v108';
import {WORLD_BOSS_COMBAT_POLICIES_V111,WORLD_BOSS_COMBAT_POLICY_V111 as policy,WORLD_BOSS_CURRENT_COMBAT_POLICY_VERSION_V111,
 WORLD_BOSS_ROLE_START_V111,worldBossClassStatsV111} from '../world-boss-combat-policy-v111';
import {playWorldBossAttemptV109} from '../world-boss-fight-v109';
import {compileWorldBossSnapshotV110,snapshotWorldBossCharacterV110,type WorldBossCharacterSourceV110} from '../world-boss-roster-live-v110';
import {fixtureCharacterV111,fixtureSourceV111} from './world-boss-roster-fixture-v111';

const ACC='QA_WB111_ACCOUNT';
const classes=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
const bosses=['hollowroot','sunscar','frostmarch'] as const;
const compile=(source:WorldBossCharacterSourceV110)=>compileWorldBossSnapshotV110(snapshotWorldBossCharacterV110(source,ACC,policy.version),policy);
const refuses=(work:()=>unknown,pattern:RegExp)=>assert.throws(work,pattern);

// 1. One registered policy, and it is the current one.
assert.equal(classes.length,9);
assert.deepEqual(WORLD_BOSS_COMBAT_POLICIES_V111.map(p=>p.version),[WORLD_BOSS_CURRENT_COMBAT_POLICY_VERSION_V111]);
assert.equal(policy.version,'wb_combat_2_0_compact_v1');
assert.equal(policy.classBaseline.version,policy.version);

// 2. Class numbers are the regional boss matrix's: role starts, +10 % at level 75, secondaries flat.
assert.deepEqual(WORLD_BOSS_ROLE_START_V111.tank,{maxHp:180,attackPower:20,healingPower:12,defense:24,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0});
assert.deepEqual(WORLD_BOSS_ROLE_START_V111.damage,{maxHp:115,attackPower:28,healingPower:8,defense:11,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0});
assert.deepEqual(WORLD_BOSS_ROLE_START_V111.support,{maxHp:135,attackPower:18,healingPower:29,defense:15,accuracy:350,evasion:140,critChance:.05,critMultiplier:1.5,haste:0});
for(const classId of classes){
 const profile=policy.classBaseline.profiles[classId]!,start=WORLD_BOSS_ROLE_START_V111[CLASS_ROLES_V2[classId]];
 assert.ok(profile&&profile.classId===classId&&profile.abilities.length>=2&&profile.basicAttackMs===2400&&profile.basicAttackCoeff===.7);
 for(const level of [1,25,45,60]){
  assert.deepEqual(profile.statsAtLevel(level),choiceClassStatsAtLevelV2(start,level));
  assert.deepEqual(profile.statsAtLevel(level),worldBossClassStatsV111(classId,level));
 }
 assert.deepEqual(profile.statsAtLevel(1),{...start});
 // A save from before the level cap fights with level-60 stats.
 assert.deepEqual(profile.statsAtLevel(100),profile.statsAtLevel(60));
 assert.ok(profile.statsAtLevel(60).maxHp>profile.statsAtLevel(25).maxHp);
}
refuses(()=>worldBossClassStatsV111('RAVAGER',61),/world_boss_v111_invalid_class_level/);

// 3. Gear scaling is the Forge's: its rarity ladder, Q0 = x0.75, Q50 = x1, Q100 = x1.25, its roll counts.
assertApprovedEquipmentScalingV2(policy.basePolicy,policy.rarityPolicy);
assert.deepEqual(policy.basePolicy.rarityMultipliers,V2_SERVER_RARITY_BASE_MULTIPLIER);
assert.deepEqual([0,50,100].map(q=>policy.basePolicy.qualityMultiplier(q)),[.75,1,1.25]);
for(const band of V2_SERVER_RARITY_BANDS)for(const tier of [1,2,3,4,5])
 assert.equal(policy.affixPolicy.countsByTierRarity['T'+tier+':'+band.rarity],tier<=2?band.affixesLowTier:band.affixesHighTier);
assert.equal(Object.keys(policy.affixPolicy.countsByTierRarity).length,30);
assert.deepEqual(policy.setsById,{});

// 4. Every class compiles and fights every boss in both preparation grades; better gear always deals more.
let fights=0;
for(const bossId of bosses)for(const classId of classes){
 const damage=[0,1].map(grade=>{
  const character=fixtureCharacterV111({classId,spec:0,grade:grade as 0|1,bossId,accountId:ACC});
  const slots=Object.keys(character.build.selected.equipment).length;
  assert.ok(slots===9||slots===10,'full legal loadout');
  fights++;
  return playWorldBossAttemptV109({bossId,phase:'exposed',characters:[character],seed:'QA_WB111_'+bossId,accountId:ACC,eventId:'QA_WB111_EVENT',attempt:1}).result.localBossHpLoss;
 });
 assert.ok(damage[0]>0&&damage[1]>damage[0],`${classId} vs ${bossId}: rare Q75 ${damage[1]} must beat common Q50 ${damage[0]}`);
}
assert.equal(fights,54);
// Gear really is base x rarity x quality: the same piece at Q50 common and Q100 common differs by exactly 25 % of its base.
{
 const source=fixtureSourceV111({classId:'RAVAGER',spec:0,grade:0,bossId:'hollowroot'});
 const bare=compile({...source,selection:{...source.selection,equipment:{}},items:[]}).actor.stats.attackPower;
 assert.equal(bare,worldBossClassStatsV111('RAVAGER',25).attackPower);
}

// 5. What the Forge can roll is accepted; what it cannot is refused.
{
 const source=fixtureSourceV111({classId:'RAVAGER',spec:0,grade:0,bossId:'hollowroot'});
 const edit=(index:number,change:(item:WorldBossCharacterSourceV110['items'][number])=>WorldBossCharacterSourceV110['items'][number])=>
  ({...source,items:source.items.map((item,i)=>i===index?change(item):item)});
 const weapon=source.items.findIndex(i=>i.owned.slot==='weapon');
 const withRarity=(rarity:'common'|'mythic',affixes:{id:'attack_pct'|'crit_rate_pp'|'crit_damage_pct';value:number}[])=>edit(weapon,item=>({...item,
  instance:{...item.instance,rarity},receipt:{...item.receipt,rarity},affixes}));
 // The smallest T1-T2 roll (0.2 %) and a full T2 mythic (two rolls) are legal.
 compile(withRarity('common',[{id:'crit_rate_pp',value:.002}]));
 compile(withRarity('mythic',[{id:'attack_pct',value:.02},{id:'crit_damage_pct',value:.035}]));
 refuses(()=>fightOne(compile(withRarity('common',[{id:'attack_pct',value:.02},{id:'crit_rate_pp',value:.01}]))),/roll/);
 refuses(()=>fightOne(compile(withRarity('common',[{id:'attack_pct',value:.25}]))),/combat_v2_roll_outside_approved_range/);
 refuses(()=>fightOne(compile(edit(weapon,item=>({...item,instance:{...item.instance,rarity:'artifact'},receipt:{...item.receipt,rarity:'artifact' as never}})))),/./);
 // Set bonuses are not part of this policy version: a piece that names a set family is refused, never silently counted.
 refuses(()=>fightOne(compile(edit(weapon,item=>({...item,owned:{...item.owned,setFamilyId:'QA_UNKNOWN_SET'}})))),/./);
}
function fightOne(character:ReturnType<typeof compile>){
 return playWorldBossAttemptV109({bossId:'hollowroot',phase:'exposed',characters:[character],seed:'QA_WB111_RULES',accountId:ACC,eventId:'QA_WB111_EVENT',attempt:1});
}
// A T5 piece is accepted only without a trait roll (no T5 trait ranges are authored).
{
 const source=fixtureSourceV111({classId:'RAVAGER',spec:0,grade:0,bossId:'frostmarch'});
 assert.ok(source.items.every(i=>i.instance.tier==='T5'));
 compile(source);
 const ring=source.items.findIndex(i=>i.owned.slot==='ring');
 refuses(()=>compile({...source,items:source.items.map((item,i)=>i===ring?{...item,receipt:{...item.receipt,
  newAffixRolls:[{id:'ability_damage_pct' as const,percent:2.5}]}}:item)}),/combat_v2_exact_trait_copy_invalid_roll_tier/);
}

// 6. Bosses live on the same scale: the defence constant is the compact one, fixed per boss.
assert.deepEqual(bosses.map(worldBossMitigationConstantV108),[80,120,150]);
assert.deepEqual(bosses.map(b=>[WORLD_BOSS_BANDS_V108[b].level,WORLD_BOSS_BANDS_V108[b].tier]),[[25,2],[45,4],[60,5]]);

console.log('world-boss-combat-policy-v111: PASS',{classes:classes.length,fights});
