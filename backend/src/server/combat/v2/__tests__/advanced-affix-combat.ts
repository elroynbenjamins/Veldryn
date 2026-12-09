import {applyMergedStatGemsForRehearsal,MERGED_STAT_ENGINE_RELEASE_ENABLED} from '../../gem-merged-stat-rehearsal';
import {STAT_GEMS_V2} from '../../../equipment/gems/gem-catalog-v2';
import {temporarySpeedProjectionQA} from '../simplified-speed-policy';
import {strict as assert} from 'node:assert';
import {launchPlayer} from '../../content/launch-combat';
import {simulateCombat} from '../../engine';
import {simulateCombat as simulateCoreCombat} from '../../engine-v2-review';
import type {CombatantDefinition,CombatV2EquipmentEffects,AbilityDefinition} from '../../types';
import {RESOURCE_BY_CLASS_V2} from '../resource-runtime';
import {simplifiedSpeedProjectionQA,SIMPLIFIED_STAT_TAG_V2} from '../equipment-affixes';

const zero:CombatV2EquipmentEffects={
 accuracyPp:0,evasionPp:0,penetrationPp:0,wardPp:0,
 shieldStrengthPct:0,hexPotencyPct:0,
};
const encounter=(actor:CombatantDefinition,enemy:CombatantDefinition,seed:string)=>({
 seed,players:[actor],enemies:[enemy],maxDurationMs:12000,
});
const profile=(mods:Partial<CombatV2EquipmentEffects>,skill:AbilityDefinition):CombatantDefinition=>{
 const p=launchPlayer('Hexweaver',25);
 return {...p,abilities:[skill],basicAttackMs:999999,
  combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.HEXWEAVER,
    specializationId:'synthetic-spec',equipmentEffects:{...zero,...mods}},
  tags:['combat-v2'],stats:{...p.stats,maxHp:100000,accuracy:700,
    defense:400,critChance:0,haste:0},
 };
};
const enemy=(skill?:AbilityDefinition):CombatantDefinition=>({
 id:'ENEMY_TRAINING',name:'Synthetic enemy',team:'enemies',role:'enemy',level:25,
 stats:{maxHp:1e8,attackPower:160,healingPower:0,defense:1700,
   accuracy:900,evasion:620,critChance:0,critMultiplier:1.5,haste:0},
 basicAttackMs:skill?999999:2700,basicAttackCoeff:.7,
 abilities:skill?[skill]:[],
});
const hit:AbilityDefinition={id:'TEST_HIT',name:'Test strike',cooldownMs:1600,
 castTimeMs:0,target:'current_target',priority:100,
 effects:[{kind:'damage',coeff:1,damageType:'physical'}]};
const hitZero=simulateCombat(encounter(profile({},hit),enemy(),'hit-probe'));
const hitGear=simulateCombat(encounter(profile({accuracyPp:.50,penetrationPp:.30},hit),enemy(),'hit-probe'));
assert.ok(hitGear.players[0].damageDone>hitZero.players[0].damageDone,
 'Accuracy and penetration must improve dealt damage on the same seed');
const penetrationOnly=simulateCombat(encounter(profile({penetrationPp:.30},hit),enemy(),'hit-probe'));
assert.ok(penetrationOnly.players[0].damageDone>hitZero.players[0].damageDone,
 'Penetration must reduce physical defense mitigation');
const evasionBase=simulateCombat(encounter(profile({},hit),enemy(),'evasion-probe'));
const evasionGear=simulateCombat(encounter(profile({evasionPp:.80},hit),enemy(),'evasion-probe'));
assert.ok(evasionGear.players[0].damageTaken<=evasionBase.players[0].damageTaken,
 'Evasion must not increase incoming direct hit damage');
const enemySpell:AbilityDefinition={id:'TEST_SHADOW',name:'Shadow pulse',
 cooldownMs:1500,castTimeMs:0,target:'current_target',priority:100,
 effects:[{kind:'damage',coeff:1,damageType:'shadow'}]};
const magicalBase=simulateCombat(encounter(profile({},hit),enemy(enemySpell),'ward-probe'));
const ward=simulateCombat(encounter(profile({wardPp:.40},hit),enemy(enemySpell),'ward-probe'));
assert.ok(ward.players[0].damageTaken<magicalBase.players[0].damageTaken,
 'Ward must mitigate nonphysical damage');
const physicalEnemy=enemy({...enemySpell,effects:[{kind:'damage',coeff:1,damageType:'physical'}]});
const physicalBase=simulateCombat(encounter(profile({},hit),physicalEnemy,'physical-ward'));
const physicalWard=simulateCombat(encounter(profile({wardPp:.40},hit),physicalEnemy,'physical-ward'));
assert.deepEqual(physicalWard.events,physicalBase.events,
 'Ward must have no effect against physical attack event damage');
assert.equal(physicalWard.players[0].damageTaken,physicalBase.players[0].damageTaken);
const shield:AbilityDefinition={id:'TEST_SHIELD',name:'Protect',
 cooldownMs:2500,castTimeMs:0,target:'self',priority:100,
 effects:[{kind:'shield',coeff:1}]};
const shieldBase=simulateCombat(encounter(profile({},shield),enemy(),'shield-probe'));
const shieldBuff=simulateCombat(encounter(profile({shieldStrengthPct:.20},shield),enemy(),'shield-probe'));
const shieldAmount=(r:ReturnType<typeof simulateCombat>)=>
 r.events.filter(e=>e.type==='shield').reduce((x,e)=>x+(e.amount??0),0);
assert.ok(shieldAmount(shieldBuff)>shieldAmount(shieldBase),
 'Shield strength must increase actual generated shield amount');
const hex:AbilityDefinition={id:'TEST_HEX',name:'Shadow curse',cooldownMs:2500,
 castTimeMs:0,target:'current_target',priority:100,
 effects:[{kind:'dot',coeff:.4,damageType:'shadow',durationMs:6000,tickMs:1000}]};
const curseBase=simulateCombat(encounter(profile({},hex),enemy(),'hex-probe'));
const curseBuff=simulateCombat(encounter(profile({hexPotencyPct:.20},hex),enemy(),'hex-probe'));
assert.ok(curseBuff.players[0].damageDone>curseBase.players[0].damageDone,
 'Hex potency must increase own shadow DoT damage');
const physicalDoT={...hex,effects:[{kind:'dot' as const,coeff:.4,
 damageType:'physical' as const,durationMs:6000,tickMs:1000}]};
const physicalDotBase=simulateCombat(encounter(profile({},physicalDoT),enemy(),'physical-dot'));
const physicalDotHex=simulateCombat(encounter(profile({hexPotencyPct:.20},physicalDoT),enemy(),'physical-dot'));
assert.deepEqual(physicalDotHex.events,physicalDotBase.events,
 'Hex potency must not modify physical DoT events');
assert.equal(physicalDotHex.players[0].damageDone,physicalDotBase.players[0].damageDone);
const legacy=launchPlayer('Hexweaver',25);
const legacyCombat=simulateCombat(encounter(legacy,enemy(),'legacy-parity'));
assert.deepEqual(simulateCombat(encounter(legacy,enemy(),'legacy-parity')),legacyCombat,
 'Legacy class replay must remain deterministic');
console.log('PASS: hit/evasion, penetration, ward, shields and hex DoT effect channels; physical and legacy isolation');

// Launch core semantics: unified damage and recovery, historical tests above unchanged.
const core=(mods:Partial<CombatV2EquipmentEffects>,skill:AbilityDefinition):CombatantDefinition=>{
 const actor=profile(mods,skill);return {...actor,tags:[...actor.tags!,'combat-v2-core-unified-output-v1']};
};
for(const ability of [hex,physicalDoT]){
 const a=simulateCoreCombat(encounter(core({},ability),enemy(),'unified-dot'));
 const b=simulateCoreCombat(encounter(core({abilityDamagePct:.20},ability),enemy(),'unified-dot'));
 assert.ok(b.players[0].damageDone>a.players[0].damageDone,'Ability Damage covers class DoTs of every damage type');
 const legacyIgnored=simulateCoreCombat(encounter(core({hexPotencyPct:.20},ability),enemy(),'unified-dot'));
 assert.deepEqual(legacyIgnored.events,a.events,'Retired Hex Potency has no core effect');
}
const coreShieldBase=simulateCoreCombat(encounter(core({},shield),enemy(),'unified-shield'));
const coreShieldBonus=simulateCoreCombat(encounter(core({forgeHealingPowerPct:.20},shield),enemy(),'unified-shield'));
assert.ok(shieldAmount(coreShieldBonus)>shieldAmount(coreShieldBase),'Healing bonus covers authored class shields');
assert.deepEqual(simulateCoreCombat(encounter(core({shieldStrengthPct:.20},shield),enemy(),'unified-shield')).events,coreShieldBase.events,'Retired shield strength has no core effect');
const coreHitBase=simulateCoreCombat(encounter(core({},hit),enemy(),'unified-hit'));
const coreHitBonus=simulateCoreCombat(encounter(core({abilityDamagePct:.20},hit),enemy(),'unified-hit'));
assert.ok(coreHitBonus.players[0].damageDone>coreHitBase.players[0].damageDone);
const basic={...core({},hit),abilities:[],basicAttackMs:1500};
const basicBonus={...basic,combatV2:{...basic.combatV2!,equipmentEffects:{...zero,abilityDamagePct:.20}}};
assert.deepEqual(simulateCoreCombat(encounter(basic,enemy(),'unified-basic')).events,simulateCoreCombat(encounter(basicBonus,enemy(),'unified-basic')).events,'Basic attacks remain excluded');
console.log('PASS: core unified direct/periodic damage and class shielding; historical channels isolated');

// Targeted response probes for the consolidated output channels. These
// are matched synthetic scenarios, not final balance or CP evidence.
const heal:AbilityDefinition={...shield,id:'TEST_HEAL',name:'Mend',effects:[{kind:'heal',coeff:.15}]};
const hot:AbilityDefinition={...shield,id:'TEST_HOT',name:'Renew',effects:[{kind:'hot',coeff:.1,durationMs:6000,tickMs:1000}]};
const probes=[
 {skill:hit,event:'damage',key:'abilityDamagePct'},
 {skill:hex,event:'dot_tick',key:'abilityDamagePct'},
 {skill:physicalDoT,event:'dot_tick',key:'abilityDamagePct'},
 {skill:shield,event:'shield',key:'forgeHealingPowerPct'},
 {skill:heal,event:'heal',key:'forgeHealingPowerPct'},
 {skill:hot,event:'hot_tick',key:'forgeHealingPowerPct'},
] as const;
const responses=probes.map(({skill,event,key})=>{
 const samples=[0,.05,.10,.20].map(value=>{
  const player=core({[key]:value},skill);
  const result=simulateCoreCombat(encounter(player,enemy(),'unified-response-'+skill.id));
  const amount=result.events.filter(e=>e.type===event&&e.actorId===player.id&&e.abilityId===skill.id).reduce((n,e)=>n+(e.amount??0),0);
  assert.ok(Number.isFinite(amount)&&amount>0,'Expected positive matched output: '+skill.id);
  return {percent:value*100,amount};
 });
 // Output is measured after encounter mechanics; it can plateau through
 // overheal and other caps. Do not equate total output with raw multiplier.
 assert.ok(samples[3].amount>=samples[0].amount,'20% must not reduce isolated output: '+skill.id);
 return {skill:skill.id,event,channel:key,samples};
});
console.log('UNIFIED_OUTPUT_RESPONSE '+JSON.stringify({scope:'SYNTHETIC_ISOLATED_CORE_OUTPUT',cpApproved:false,releaseEnabled:false,responses}));

// The isolated engine response is downstream of the new source compiler.
// Test the effective channels together, including hybrid abilities and Ward.
// Simplified stat projections are QA inputs for the unified equipment review
// engine, not the historical replay engine. Preserve legacy probes above.
const simplified=(ability:AbilityDefinition,abilityPower=0,speed=0,penetration=0):CombatantDefinition=>{
 const projection=simplifiedSpeedProjectionQA(speed);
 const a=core({abilityDamagePct:abilityPower,forgeHealingPowerPct:abilityPower,evasionPp:projection.evasionPp,penetrationPp:penetration},ability);
 return {...a,tags:[...a.tags!,SIMPLIFIED_STAT_TAG_V2],stats:{...a.stats,haste:projection.haste},combatV2:{...a.combatV2!,simplifiedStatTotalsQA:{speed,abilityPower}}};
};
for(const {skill,event} of probes){
 const measure=(value:number)=>{
  const a=simplified(skill,value);
  return simulateCoreCombat(encounter(a,enemy(),'simplified-response-'+skill.id)).events
   .filter(e=>e.type===event&&e.actorId===a.id&&e.abilityId===skill.id).reduce((n,e)=>n+(e.amount??0),0);
 };
 const a=measure(0),b=measure(.10);
 assert.ok(a>0&&b>a,'Simplified Ability Power scales '+event+' '+skill.id);
}
const hybrid:AbilityDefinition={...hit,id:'TEST_HYBRID',effects:[...hit.effects,{kind:'shield',coeff:1,target:'self'}]};
const hybrid0=simulateCoreCombat(encounter(simplified(hybrid),enemy(),'hybrid-ability'));
const hybrid10=simulateCoreCombat(encounter(simplified(hybrid,.10),enemy(),'hybrid-ability'));
for(const kind of ['damage','shield'] as const){
 const first=(r:ReturnType<typeof simulateCoreCombat>)=>r.events.find(e=>e.type===kind&&e.abilityId===hybrid.id)?.amount??0;
 assert.ok(first(hybrid0)>0&&Math.abs(first(hybrid10)/first(hybrid0)-1.10)<.002,'Hybrid output scales once per effect: '+kind);
}
const basicSpeed=(value:number)=>{
 const a=simplified(hit,0,value);
 return simulateCoreCombat(encounter({...a,abilities:[],basicAttackMs:1500},enemy(),'simplified-speed')).events
  .filter(e=>e.actorId===a.id&&e.abilityId==='BASIC'&&['damage','miss'].includes(e.type)).length;
};
assert.ok(basicSpeed(.40)>basicSpeed(0),'Speed increases basic action frequency');
const basicPower=(value:number)=>{
 const a=simplified(hit,value);
 return simulateCoreCombat(encounter({...a,abilities:[],basicAttackMs:1500},enemy(),'simplified-basic-power')).events;
};
assert.deepEqual(basicPower(.20),basicPower(0),'Ability Power cannot scale ordinary attacks');
const wardedEnemy:CombatantDefinition={...enemy(),stats:{...enemy().stats,defense:0},
 combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.HEXWEAVER,specializationId:'synthetic-enemy',equipmentEffects:{...zero,wardPp:.40}}};
for(const damageType of ['shadow','physical','true'] as const){
 const skill:AbilityDefinition={...hit,id:'TEST_PEN_'+damageType,effects:[{kind:'damage',coeff:1,damageType}]};
 const first=(a:CombatantDefinition)=>simulateCoreCombat(encounter(a,wardedEnemy,'simplified-pen-'+damageType)).events
  .find(e=>e.type==='damage'&&e.actorId===a.id&&e.abilityId===skill.id)?.amount??0;
 const base=first(simplified(skill)),boost=first(simplified(skill,0,0,.25));
 assert.ok(base>0);
 assert.ok(Math.abs(boost/base-(damageType==='shadow'?.70/.60:1))<.003,'Ward penetration applies only to magic: '+damageType);
 assert.equal(first(core({penetrationPp:.25},skill)),first(core({},skill)),'Historical Ward remains unchanged');
}
console.log('PASS: simplified Ability Power output, hybrid single scaling, basic attack isolation, Speed cadence and Ward penetration');

assert.deepEqual(temporarySpeedProjectionQA(.18,.12),{hasteDelta:.07,evasionPpDelta:.0175});
assert.deepEqual(temporarySpeedProjectionQA(.30,0),{hasteDelta:0,evasionPpDelta:0});
assert.deepEqual(temporarySpeedProjectionQA(.10,-.15),{hasteDelta:-.15,evasionPpDelta:-.025});
assert.deepEqual(temporarySpeedProjectionQA(.20,.04),{hasteDelta:.02,evasionPpDelta:.005});
assert.throws(()=>temporarySpeedProjectionQA(.10,NaN),/simplified_temporary_speed_invalid/);
const tempo:AbilityDefinition={id:'TEST_TEMPO',name:'Temporary Speed',cooldownMs:999999,castTimeMs:0,priority:100,target:'self',
 effects:[{kind:'buff',tag:'haste',value:.12,durationMs:2200,target:'self'}]};
const tempoActor={...simplified(tempo,0,.18),basicAttackMs:1000};
const tempoFight=simulateCoreCombat({...encounter(tempoActor,enemy(),'simplified-tempo'),maxDurationMs:5000,tickMs:100});
const basicTimes=tempoFight.events.filter(e=>e.actorId===tempoActor.id&&e.abilityId==='BASIC'&&['damage','miss'].includes(e.type)).map(e=>e.atMs);
const intervals=basicTimes.slice(1).map((t,i)=>({from:basicTimes[i],delta:t-basicTimes[i]}));
assert.ok(intervals.some(r=>r.from<2200&&r.delta===800),'active Speed above knee uses shared curve');
assert.ok(intervals.some(r=>r.from>=2200&&r.delta===900),'expiry restores permanent Speed cadence');
console.log('PASS: shared temporary Speed projection, slow boundary, and in-engine buff expiry cadence');


assert.equal(MERGED_STAT_ENGINE_RELEASE_ENABLED,false);
const mergedBase=(skill:AbilityDefinition):CombatantDefinition=>{
 const actor=core({abilityDamagePct:0,forgeHealingPowerPct:0,evasionPp:0},skill);
 return {...actor,tags:[...actor.tags!,SIMPLIFIED_STAT_TAG_V2],combatV2:{...actor.combatV2!,simplifiedStatTotalsQA:{speed:0,abilityPower:0}}};
};
const mergedSocket=(familyId:string,grade=5,rollPercent=120)=>({instanceId:'worn-one',itemId:'gem:'+familyId+':g'+grade,rollPercent});
for(const family of STAT_GEMS_V2)for(const grade of [1,2,3,4,5])for(let roll=80;roll<=120;roll+=5){
 const actor=mergedBase(hit),snapshot=JSON.stringify(actor);
 const result=applyMergedStatGemsForRehearsal(actor,[mergedSocket(family.familyId,grade,roll)]);
 assert.ok(Object.values(result.totals).every(v=>v>0));
 assert.equal(result.releaseEnabled,false);
 assert.equal(JSON.stringify(actor),snapshot);
 assert.throws(()=>applyMergedStatGemsForRehearsal(result.actor,[mergedSocket(family.familyId,grade,roll)]),/scope/);
}
const actor=mergedBase(hit);
assert.equal(applyMergedStatGemsForRehearsal(actor,[mergedSocket('stat_might')]).actor,actor);
const modernMight=applyMergedStatGemsForRehearsal(actor,[mergedSocket('stat2_might')]).actor;
assert.ok(Math.abs(modernMight.stats.attackPower/actor.stats.attackPower-1.042)<1e-8);
const modernFortitude=applyMergedStatGemsForRehearsal(actor,[mergedSocket('stat2_fortitude')]).actor;
assert.ok(Math.abs(modernFortitude.stats.defense/actor.stats.defense-1.03)<1e-8);
assert.equal(modernFortitude.combatV2!.equipmentEffects!.wardPp,.0132);
const modernSharpness=applyMergedStatGemsForRehearsal(actor,[mergedSocket('stat2_sharpness')]).actor;
assert.equal(modernSharpness.combatV2!.equipmentEffects!.penetrationPp,.0084);
assert.equal(modernSharpness.combatV2!.equipmentEffects!.accuracyPp,.0096);
const modernSwift=applyMergedStatGemsForRehearsal(actor,[mergedSocket('stat2_swift')]).actor;
assert.equal(modernSwift.combatV2!.simplifiedStatTotalsQA!.speed,.018);
assert.equal(modernSwift.stats.haste,.018);
assert.equal(modernSwift.combatV2!.equipmentEffects!.evasionPp,.0045);
const modernPotent=applyMergedStatGemsForRehearsal(actor,[mergedSocket('stat2_potent')]).actor;
assert.equal(modernPotent.combatV2!.equipmentEffects!.abilityDamagePct,.0168);
assert.equal(modernPotent.combatV2!.equipmentEffects!.forgeHealingPowerPct,.0168);
assert.equal(modernPotent.stats.healingPower,actor.stats.healingPower);
const withGem=(skill:AbilityDefinition,familyId:string)=>applyMergedStatGemsForRehearsal(mergedBase(skill),[mergedSocket(familyId)]).actor;
const baseDamage=simulateCoreCombat(encounter(actor,enemy(),'merged-stat-damage'));
assert.ok(simulateCoreCombat(encounter(modernMight,enemy(),'merged-stat-damage')).players[0].damageDone>baseDamage.players[0].damageDone);
assert.ok(simulateCoreCombat(encounter(modernPotent,enemy(),'merged-stat-damage')).players[0].damageDone>baseDamage.players[0].damageDone);
const baseShield=simulateCoreCombat(encounter(mergedBase(shield),enemy(),'merged-stat-shield'));
assert.ok(shieldAmount(simulateCoreCombat(encounter(withGem(shield,'stat2_potent'),enemy(),'merged-stat-shield')))>shieldAmount(baseShield));
const baseWard=simulateCoreCombat(encounter(actor,enemy(enemySpell),'merged-stat-ward'));
assert.ok(simulateCoreCombat(encounter(modernFortitude,enemy(enemySpell),'merged-stat-ward')).players[0].damageTaken<baseWard.players[0].damageTaken);
assert.throws(()=>applyMergedStatGemsForRehearsal(actor,[mergedSocket('stat2_might'),mergedSocket('stat2_vitality')]),/invalid_socket/);
const highSpeed={...actor,stats:{...actor.stats,haste:.495},combatV2:{...actor.combatV2!,simplifiedStatTotalsQA:{speed:.79,abilityPower:0},equipmentEffects:{...actor.combatV2!.equipmentEffects!,evasionPp:.12375}}};
const capped=applyMergedStatGemsForRehearsal(highSpeed,[mergedSocket('stat2_swift')]).actor;
assert.equal(capped.stats.haste,.5);assert.equal(capped.combatV2!.simplifiedStatTotalsQA!.speed,.8);
console.log('PASS: merged stat gem actor projection and actual simplified combat replay coverage');
