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
const expandedClasses=new Set(['DREADGUARD','WAYFINDER','HEXWEAVER','KNIFE_DANCER','STONECALLER']);
assert.equal(candidates.length,60);
assert.equal(new Set(candidates.map(p=>p.id)).size,60);
assert.equal(candidates.filter(p=>p.profession==='smithing').length,15);
assert.equal(candidates.filter(p=>p.profession==='tailoring').length,45);
for(const tier of EQ2_SHARED_OFFHAND_TIERS)for(const cls of CLASSES){
 const matches=candidates.filter(p=>p.tier===tier&&equipmentClassCompatible(p,cls.id));
 assert.equal(matches.length,expandedClasses.has(cls.id)?3:2,cls.id+':'+tier);
 assert.ok(matches.some(p=>p.profile.includes('defense')),'defensive offhand '+cls.id);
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
 const item=itemDef(p.id);assert.equal(item.slot,'offhand');assert.deepEqual(item.classRestrictions,p.classRestrictions);
 assert.equal(item.attack,p.baseStats.attack);assert.equal(item.defense,p.baseStats.defense);assert.equal(item.hp,p.baseStats.hp);
 assert.deepEqual(recipeDef(p.recipe[0])?.inputs,p.effectiveInputs);
 assert.ok(ITEMS.some(i=>i.id===p.id));
}
assert.ok(equipmentClassCompatible({},'IRONWARDEN'));
assert.ok(!equipmentClassCompatible({classRestriction:'WAYFINDER'},'IRONWARDEN'));
assert.ok(!equipmentClassCompatible({classRestrictions:[]},'IRONWARDEN'));
assert.ok(!equipmentClassCompatible({classRestriction:'WAYFINDER',classRestrictions:['IRONWARDEN']},'IRONWARDEN'));
console.log('Shared offhand recipe and budget contract: 60 candidates, 45 class/tier pairs');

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
assert.equal(equipmentBonusMintVersion('EQ2_OFFHAND_T1_IRONWARDEN'),11);
assert.equal(equipmentBonusRange(1,'ward','offhand','common',7),undefined);
assert.equal(equipmentBonusRange(1,'penetration','offhand','common',7),undefined);
for(const tier of EQ2_SHARED_OFFHAND_TIERS)for(const profile of ['attack','attack_defense','attack_health'] as const){
 const stats=sharedOffhandCutoverWeaponStats(tier,profile);
 assert.ok(Math.abs(equipmentV2StatBudget(stats)-sharedOffhandWeaponBudget(tier))<=1);
}

import {pairedSharedOffhandWeaponBase,transferSharedOffhandBudget} from '../src/core/shared-offhand-weapon-budget';
import {createCharacter,newGame} from '../src/core/game';
import {workshopCodexV2} from '../src/core/workshop-v2';
for(const cls of CLASSES)for(const tier of EQ2_SHARED_OFFHAND_TIERS){
 const choices=workshopCodexV2(tier,'all',cls.id).weapons.filter(p=>p.slot==='offhand');
 assert.equal(choices.length,expandedClasses.has(cls.id)?3:2,cls.id+':'+tier);
}
const hero=createCharacter(newGame(0),'WAYFINDER','Offhand Tester','male');
hero.character!.equipment={weapon:'EQ2_WEAPON_T5_WAYFINDER'};
assert.equal(pairedSharedOffhandWeaponBase(hero,'EQ2_WEAPON_T5_WAYFINDER'),undefined);
hero.character!.equipment.offhand='EQ2_OFFHAND_T5_QUIVER';
// The Wayfinder bow stays two-handed, so its class off-hand still pairs with it.
assert.ok(pairedSharedOffhandWeaponBase(hero,'EQ2_WEAPON_T5_WAYFINDER'));
hero.character!.equipment.offhand='EQ2_OFFHAND_T5_SMALL_SHIELD';
assert.equal(pairedSharedOffhandWeaponBase(hero,'EQ2_WEAPON_T5_WAYFINDER'),undefined);

for(const weaponTier of EQ2_SHARED_OFFHAND_TIERS)for(const p of candidates)for(const weaponScale of [.75,1,1.25,1.85*1.25*1.16])for(const offhandScale of [.75,1,1.25,1.85*1.25*1.16]){
 const normal={attack:sharedOffhandWeaponBudget(weaponTier)*weaponScale,defense:0,hp:0};
 const old={attack:normal.attack+sharedOffhandBudget(weaponTier)*weaponScale,defense:0,hp:0};
 const a=sharedOffhandBaseStats(p.tier,p.profile);
 const accessory={attack:a.attack*offhandScale,defense:a.defense*offhandScale,hp:a.hp*offhandScale};
 const projected=transferSharedOffhandBudget(old,normal,accessory);
 const combined=equipmentV2StatBudget(projected)+equipmentV2StatBudget(accessory);
 assert.ok(Math.abs(combined-Math.max(equipmentV2StatBudget(old),equipmentV2StatBudget(normal)+equipmentV2StatBudget(accessory)))<1e-8);
 assert.ok(equipmentV2StatBudget(projected)>=equipmentV2StatBudget(normal)-1e-8);
}

import {draftCraftedGearInstance,normalizeCraftedGearInstances} from '../src/core/crafted-gear-instances';
import {normalizeEquipmentBonuses} from '../src/core/equipment-bonus-rolls';
import {startEquipmentCraft} from '../src/core/equipment-crafting-queue';
for(const p of candidates){
 const copy=draftCraftedGearInstance({itemId:p.id,ownerCharacterId:hero.character!.id,jobId:'shared-offhand-'+p.id,createdAtMs:1,roll:.3});
 assert.equal(copy.equipmentBonusRollVersion,8);
 assert.equal(copy.equipmentBonuses?.[0]?.stat,p.preferredStat);
 assert.deepEqual(normalizeCraftedGearInstances([copy])[0]?.equipmentBonuses,copy.equipmentBonuses);
 assert.equal(normalizeEquipmentBonuses(p.id,copy.rarity,copy.equipmentBonuses,7),undefined);
}
assert.throws(()=>startEquipmentCraft(hero,'CRAFT_EQ2_OFFHAND_T1_IRONWARDEN',1000),/legacy offhand is no longer craftable/);
console.log('PASS: shared offhand catalogue, mint receipt preservation, affix ranges, class restrictions and mixed-investment budget');

/** Exercise the actual command path used by the online Gameplay Edge, not just
 * catalogue lookup or direct instance minting. Every tier/archetype must
 * reserve resources, settle exactly one copy, and equip it on a legal class. */
import {executeGameCommand} from '../src/core/game-commands';
import {equipmentCraftAvailability,equipmentCraftingQueue} from '../src/core/equipment-crafting-queue';
import {craftedGearInstances} from '../src/core/crafted-gear-instances';
import {totalXpAtLevel} from '../src/core/progression';
for(const p of candidates){
 const recipe=recipeDef(p.recipe[0])!;
 const initial=createCharacter(newGame(0),p.classes[0],'Offhand Tester','male');
 const funded={...initial,
  character:{...initial.character!,level:60,gold:recipe.gold},
  skills:initial.skills.map(s=>s.skillId===recipe.skillId?{...s,level:99,xp:totalXpAtLevel(99)}:s),
  inventory:{...initial.inventory,capacity:200,stacks:recipe.inputs.map(i=>({...i}))},
  bank:{...initial.bank,stacks:[]},
 };
 assert.equal(equipmentCraftAvailability(funded,recipe.id,1000).ready,true,p.id);
 const started=executeGameCommand(funded,{type:'craft',args:{id:recipe.id}},1000).state;
 const jobs=equipmentCraftingQueue(started);
 assert.equal(jobs.length,1,p.id);
 const job=jobs[0];
 assert.equal(job.recipeId,recipe.id,p.id);
 assert.equal(job.reservedGold,recipe.gold,p.id);
 assert.deepEqual(job.reservedInputs,recipe.inputs,p.id);
 assert.equal(started.character!.gold,0,p.id);
 for(const input of recipe.inputs)assert.equal(started.inventory.stacks.filter(s=>s.itemId===input.itemId).reduce((n,s)=>n+s.quantity,0),0,p.id);
 const settled=executeGameCommand(started,{type:'craft_claim_all'},job.completesAtMs,{randomRoll:.3}).state;
 const copies=craftedGearInstances(settled).filter(i=>i.itemId===p.id);
 assert.equal(copies.length,1,p.id);
 assert.equal(copies[0].equipmentBonuses?.[0]?.stat,p.preferredStat,p.id);
 const replay=executeGameCommand(settled,{type:'craft_claim_all'},job.completesAtMs,{randomRoll:.3}).state;
 assert.equal(craftedGearInstances(replay).filter(i=>i.itemId===p.id).length,1,p.id);
 const equipped=executeGameCommand(replay,{type:'gear_equip',args:{instanceId:copies[0].id}},job.completesAtMs).state;
 assert.equal(equipped.character!.equipment.offhand,p.id,p.id);
 assert.equal(equipped.character!.equipmentInstanceIds?.offhand,copies[0].id,p.id);
}
console.log('PASS: all 60 shared offhand recipes through craft, claim, replay and exact-copy equip commands');