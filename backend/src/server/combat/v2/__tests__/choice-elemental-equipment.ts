import {strict as assert} from 'node:assert';
import {compileElementalGearV2,isCompiledElementalGearV2,ELEMENTS,ELEMENTAL_EQUIPMENT_VERSION,type StoredElementalRollV2} from '../choice-elemental-equipment';
import {candidateEnemyElementsV2} from '../choice-enemy-elements';
import type {GearSlotV2} from '../build-contract';
import type {StoredEquipmentInstanceV2,EquipmentBaseDefinitionV2} from '../equipment-base-stats';
import type {TrustedEquipmentItemAffixesV2,ServerAffixPolicyV2} from '../equipment-affixes';
const policy:ServerAffixPolicyV2={limits:{} as ServerAffixPolicyV2['limits'],countsByTierRarity:Object.fromEntries([1,2,3,4,5].map(t=>['T'+t+':rare',1])),maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:3};
let cases=0;
for(const tier of [1,2,3,4,5] as const)for(const element of ELEMENTS)for(const kind of ['damage','resistance'] as const){
 const t=`T${tier}` as const,slot=kind==='damage'?'weapon':'helmet';
 const r:StoredElementalRollV2={version:ELEMENTAL_EQUIPMENT_VERSION,instanceId:'i',itemId:'d',ownerCharacterId:'C',tier:t,rarity:'rare',quality:50,element,kind,bps:100+(tier-1)*50};
 const instances={i:{id:'i',itemId:'d',ownerCharacterId:'C',tier:t,rarity:'rare',quality:50}};
 const defs:Record<string,EquipmentBaseDefinitionV2>={d:{itemId:'d',slot,tier:t,primaryStats:{attackPower:5}}};
 const ordinary:Record<string,TrustedEquipmentItemAffixesV2>={i:{instanceId:'i',slot,tier:t,rarity:'rare',quality:50,affixes:[]}};
 const result=compileElementalGearV2('P','C',{[slot]:'i'},instances,defs,ordinary,policy,{i:r});
 assert.ok(isCompiledElementalGearV2(result));assert.ok(!isCompiledElementalGearV2({...result}));
 assert.equal((kind==='damage'?result.outgoing:result.resistance)[element],r.bps);
 assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.sources[0]));
 assert.throws(()=>compileElementalGearV2('P','C',{[slot]:'i'},instances,defs,ordinary,policy,{i:{...r,bps:r.bps-1}}),/invalid_roll/);
 cases++;
}
assert.equal(cases,50);
const selected:Partial<Record<GearSlotV2,string>>={},instances:Record<string,StoredEquipmentInstanceV2>={},definitions:Record<string,EquipmentBaseDefinitionV2>={},ordinary:Record<string,TrustedEquipmentItemAffixesV2>={},rolls:Record<string,StoredElementalRollV2>={};
for(const slot of ['weapon','offhand','amulet','ring'] as const){
 selected[slot]=slot;
 instances[slot]={id:slot,itemId:slot,ownerCharacterId:'C',tier:'T5',rarity:'rare',quality:50};
 definitions[slot]={itemId:slot,slot,tier:'T5',primaryStats:{attackPower:5}};
 ordinary[slot]={instanceId:slot,slot,tier:'T5',rarity:'rare',quality:50,affixes:[]};
 rolls[slot]={version:ELEMENTAL_EQUIPMENT_VERSION,instanceId:slot,itemId:slot,ownerCharacterId:'C',tier:'T5',rarity:'rare',quality:50,element:'fire',kind:'damage',bps:400};
}
const overCap=compileElementalGearV2('P','C',selected,instances,definitions,ordinary,policy,rolls);
assert.equal(overCap.outgoing.fire,1200);assert.equal(overCap.rawOutgoing.fire,1600);assert.equal(overCap.sources.length,4);
delete rolls.ring;
assert.equal(compileElementalGearV2('P','C',selected,instances,definitions,ordinary,policy,rolls).outgoing.fire,1200);
// Adversarial standalone calls: the outer combined compiler is not the
// only protection against ambiguous equipment and malformed budget sources.
const check=(gear=selected,items=instances,defs=definitions,normal=ordinary,budget=policy,elemental=rolls)=>compileElementalGearV2('P','C',gear,items,defs,normal,budget,elemental);
assert.throws(()=>check({...selected,gloves:'weapon'}),/invalid_selection/);
assert.throws(()=>check({...selected,invalid:'weapon'} as typeof selected),/invalid_selection/);
assert.throws(()=>check({...selected,gloves:'constructor'}),/invalid_selection/);
assert.throws(()=>check(selected,Object.create(instances)),/invalid_source_maps/);
assert.throws(()=>check(selected,instances,Object.create(definitions)),/invalid_source_maps/);
assert.throws(()=>check(selected,instances,definitions,Object.create(ordinary)),/invalid_source_maps/);
assert.throws(()=>check(selected,instances,definitions,ordinary,{...policy,countsByTierRarity:Object.create(policy.countsByTierRarity)}),/invalid_source_maps/);
assert.throws(()=>check(selected,{...instances,weapon:{...instances.weapon,quality:101}},definitions,{...ordinary,weapon:{...ordinary.weapon,quality:101}},policy,{...rolls,weapon:{...rolls.weapon,quality:101}}),/source_mismatch/);
assert.throws(()=>check(selected,instances,definitions,{...ordinary,weapon:{...ordinary.weapon,affixes:new Array(1)}},{...policy,countsByTierRarity:{'T5:rare':2}}),/shared_roll_budget/);
assert.throws(()=>check(selected,instances,definitions,{...ordinary,weapon:{...ordinary.weapon,affixes:[{id:'attack_pct',value:.05}]}},policy),/shared_roll_budget/);
assert.throws(()=>check(selected,instances,definitions,ordinary,{...policy,countsByTierRarity:{'T5:rare':0}}),/shared_roll_budget/);
assert.throws(()=>check(selected,instances,definitions,ordinary,policy,Object.create(rolls)),/invalid_rows/);
assert.equal(check(selected,instances,definitions,{...ordinary,weapon:{...ordinary.weapon,affixes:[{id:'attack_pct',value:.05}]}},{...policy,countsByTierRarity:{'T5:rare':2}}).outgoing.fire,1200);
assert.deepEqual(check(),check());
console.log('PASS: 12 malformed elemental source/budget cases and valid shared-budget replay.');
let profiles=0;
for(const tier of [1,2,3,4,5])for(const region of ['asterfall','sunscar','frostmarch'] as const)for(const kind of ['normal','elite','boss'] as const){
 const p=candidateEnemyElementsV2(region,tier,kind);
 assert.equal(p.releaseEnabled,false);assert.ok(p.resistance!==p.weakness);
 assert.ok(p.resistanceBps[p.resistance]!>0&&p.resistanceBps[p.resistance]!<=3000);
 assert.ok(p.resistanceBps[p.weakness]!<0&&p.resistanceBps[p.weakness]!>=-2000);
 profiles++;
}
for(const [id,region] of [['BOSS_EXP_ROOT','asterfall'],['BOSS_EXP_BELL','asterfall'],['BOSS_EXP_SOLAR','sunscar'],['BOSS_EXP_SPHINX','sunscar'],['BOSS_EXP_BELLBEAST','frostmarch'],['BOSS_EXP_CANTOR','frostmarch']] as const){
 assert.equal(candidateEnemyElementsV2(region,5,'boss',id).bossId,id);profiles++;
}
assert.equal(profiles,51);
assert.throws(()=>candidateEnemyElementsV2('sunscar',5,'boss','BOSS_EXP_ROOT'),/boss_identity/);
assert.throws(()=>candidateEnemyElementsV2('asterfall',6,'normal'),/invalid_context/);
assert.throws(()=>candidateEnemyElementsV2('asterfall',2,'boss','constructor'),/boss_identity/);
console.log('PASS: 50 typed roll combinations, shared channel ceiling, 51 bounded enemy profile cases.');
