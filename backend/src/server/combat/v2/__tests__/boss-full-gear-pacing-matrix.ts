/**
 * PRIVATE / SYNTHETIC ONLY. Six regional bosses × nine classes × two specs
 * × two low/high profiles = 216 encounters per scope (432 total).
 * Keeps the historical three-slot baseline and adds synthetic full-slot QA.
 * Grip follows the pinned T1–T4 armament manifest; T5 extrapolates it.
 * Extra slot stats and the 2-piece effect are test inputs, NOT finalized Forge values.
 * Canonical tiered set identities preserve the fail-closed compiler gate.
 * Exercises actual class / skill / owned equipment / 2-piece set / affix /
 * persisted enemy pipeline. No live numbers, drops, player data or rollout.
 */
import {strict as assert} from 'node:assert';
import type {CombatStats,CombatantDefinition,CombatInput} from '../../types';
import {launchPlayer,rootboundHeartBoss,bellWardenBoss} from '../../content/launch-combat';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SKILLS_V2,SPECIALIZATIONS_V2} from '../skill-catalog';
import {CLASS_ROLES_V2,GEAR_SLOTS_V2,type ClassIdV2,type GearSlotV2} from '../build-contract';
import {simulateUnifiedEquipmentCombatV2,type TrustedEquipmentRuntimeV2} from '../unified-equipment-encounter';
import {prepareSoloBossCounterplayKitsV2 as prepareSoloEnemyKitsV2,type PersistedEnemyKitV2} from '../enemy-kit-composer';
import {projectPersistedBossCounterplayV2} from '../boss-counterplay-contract';
import {observeBossPacingV2,aggregateBossPacingV2,
 type BossPacingObservationV2} from '../boss-pacing-diagnostics';
import {equipmentQualityMultiplierV2} from '../equipment-scaling-policy';
import {tieredSetV2} from '../set-catalog';
import {RESOURCE_CAP_V2} from '../resource-runtime';
import type {VerifiedSkillBuildV2} from '../skill-effects';
import type {ServerAffixPolicyV2} from '../equipment-affixes';

const bosses=[
 {id:'BOSS_EXP_ROOT',name:'Rootbound Heart',region:'asterfall',tier:'T2',level:25},
 {id:'BOSS_EXP_BELL',name:'Bell-Warden',region:'asterfall',tier:'T2',level:25},
 {id:'BOSS_EXP_SOLAR',name:'The Buried Heliarch',region:'sunscar',tier:'T3',level:35},
 {id:'BOSS_EXP_SPHINX',name:'The Veiled Sphinx',region:'sunscar',tier:'T3',level:35},
 {id:'BOSS_EXP_BELLBEAST',name:'The Bellbeast of Shiverlake',region:'frostmarch',tier:'T5',level:55},
 {id:'BOSS_EXP_CANTOR',name:'The Frozen Cantor',region:'frostmarch',tier:'T5',level:55},
] as const;
type Boss=(typeof bosses)[number];
type QualityProfile='low'|'high';
const profiles:readonly QualityProfile[]=['low','high'];
/** Only effects introduced by the six new boss-exclusive trait kits. */
const traitStatusTags:Readonly<Record<Boss['id'],readonly string[]>>={
 BOSS_EXP_ROOT:[],
 BOSS_EXP_BELL:['healing_received','echo'],
 BOSS_EXP_SOLAR:['burn','damage_taken'],
 BOSS_EXP_SPHINX:[],
 BOSS_EXP_BELLBEAST:['bleed','defense_pct'],
 BOSS_EXP_CANTOR:['haste','dissonance'],
};
type GearScope='three-slot'|'full-slot';
const baselineSlots=['helmet','chest','weapon'] as const satisfies readonly GearSlotV2[];
// Snapshot from equipment-crafting-v2-armament-manifest.ts, blob 800cd8cf98f6641892650b10419f8d0f784c88c6.
// Every weapon is one-handed, so every class fields all ten slots at T1–T4.
// T5 is a provisional QA assumption only.
const grip:Readonly<Record<ClassIdV2,'one'>>={
 IRONWARDEN:'one',BASTION:'one',DREADGUARD:'one',WAYFINDER:'one',
 RAVAGER:'one',HEXWEAVER:'one',KNIFE_DANCER:'one',DAWNKEEPER:'one',STONECALLER:'one',
};
function slotsFor(classId:ClassIdV2,scope:GearScope):readonly GearSlotV2[]{
 if(scope==='three-slot')return baselineSlots;
 return GEAR_SLOTS_V2.filter(slot=>slot!=='offhand'||grip[classId]==='one');
}
// Synthetic extra base values only; intentionally retain the original three-slot
// inputs and two-piece bonus so the incremental slot effect is measurable.
function extraSlotStats(slot:GearSlotV2,tier:number):Partial<Record<keyof CombatStats,number>>{
 switch(slot){
  case 'gloves':return {attackPower:tier*6};
  case 'legs':return {maxHp:tier*60,defense:tier*8};
  case 'boots':return {maxHp:tier*30,defense:tier*4};
  case 'cape':return {maxHp:tier*35};
  case 'amulet':return {attackPower:tier*5,healingPower:tier*3};
  case 'ring':return {attackPower:tier*5};
  case 'offhand':return {maxHp:tier*35,defense:tier*8};
  default:throw Error('unexpected_extra_qa_slot:'+slot);
 }
}
const statKeys:readonly (keyof CombatStats)[]=[
 'maxHp','attackPower','healingPower','defense','accuracy','evasion',
 'critChance','critMultiplier','haste',
];
const ceilings=Object.fromEntries(statKeys.map(k=>[k,1e8])) as Record<keyof CombatStats,number>;
const affixLimits=Object.fromEntries([
 'attack_pct','defense_pct','max_hp_pct','haste_pp','crit_rate_pp','crit_damage_pct',
 'accuracy_pp','evasion_pp','penetration_pp','ward_pp','shield_strength_pct',
 'class_healing_pct','hex_potency_pct',
].map(key=>[key,{min:.01,max:.10}])) as ServerAffixPolicyV2['limits'];
function baseBoss(b:Boss):CombatantDefinition{
 if(b.id==='BOSS_EXP_ROOT')return rootboundHeartBoss(b.level);
 if(b.id==='BOSS_EXP_BELL')return bellWardenBoss(b.level);
 return {
  id:b.id,name:b.name,team:'enemies',role:'enemy',boss:true,level:b.level,
  stats:{maxHp:26000,attackPower:220,healingPower:0,defense:240,
   accuracy:920,evasion:100,critChance:.02,critMultiplier:1.5,haste:0},
  basicAttackMs:2800,basicAttackCoeff:.65,abilities:[],tags:[],phases:[],
 };
}
function verifiedSyntheticGear(
 classId:ClassIdV2,b:Boss,profile:QualityProfile,
 actor:CombatantDefinition,specId:string,capstoneId:string,scope:GearScope,
):{build:VerifiedSkillBuildV2;runtime:TrustedEquipmentRuntimeV2}{
 const role=CLASS_ROLES_V2[classId],high=profile==='high',tierNumber=Number(b.tier.slice(1));
 const quality=high?100:0,rarity=high?'rare':'common';
 const characterId='QA_BOSS_CHAR_'+classId;
 // Use the canonical structural identity, never an invented legacy set.
 // Only helmet/chest belong to this set in BOTH arms; keep the same
 // explicitly synthetic +4% HP test effect to isolate the slot delta.
 const set=tieredSetV2(role==='tank'?'citadel':role==='damage'?'breakerforge':'rootshield',b.tier);
 if(!set||set.role!==role||!set.slots.includes('helmet')||!set.slots.includes('chest')||!set.thresholds.includes(2))
  throw Error('missing_canonical_qa_set');
 const setId=set.id;
 const equipment:Partial<Record<GearSlotV2,string>>={};
 const ownedItemsById:Record<string,{
  instanceId:string;slot:GearSlotV2;tier:string;eligibleRoles:typeof role[];
  setFamilyId?:string;requiredLevel:number;eligibleClasses?:readonly ClassIdV2[];
 }>={};
 const instances:Record<string,{
  id:string;itemId:string;tier:string;rarity:string;quality:number;ownerCharacterId:string;
 }>={};
 // Authoritative item definitions require a literal tier union, not string.
 const definitions:Record<string,{
  itemId:string;slot:GearSlotV2;tier:Boss['tier'];
  primaryStats:Partial<Record<keyof CombatStats,number>>;
 }>={};
 const affixes:Record<string,{
  instanceId:string;slot:GearSlotV2;tier:string;rarity:string;quality:number;
  affixes:{id:'max_hp_pct'|'attack_pct';value:number}[];
 }>={};
 const slots=slotsFor(classId,scope);
 assert.equal(new Set(slots).size,slots.length);
 assert.equal(slots.length,scope==='three-slot'?3:grip[classId]==='one'?10:9);
 assert.equal(slots.includes('offhand'),scope==='full-slot'&&grip[classId]==='one');
 for(const slot of slots){
  const instanceId='QA_BOSS_'+classId+'_'+b.tier+'_'+profile+'_'+slot;
  const itemId='QA_BOSS_ITEM_'+b.tier+'_'+slot;
  equipment[slot]=instanceId;
  ownedItemsById[instanceId]={
   instanceId,slot,tier:b.tier,eligibleRoles:[role],requiredLevel:1,
   ...(scope==='full-slot'&&(slot==='weapon'||slot==='offhand')?{eligibleClasses:[classId]}:{}),
   ...(slot==='helmet'||slot==='chest'?{setFamilyId:setId}:{}),
  };
  instances[instanceId]={id:instanceId,itemId,tier:b.tier,rarity,quality,
   ownerCharacterId:characterId};
  definitions[itemId]={
   itemId,tier:b.tier,slot,
   primaryStats:slot==='helmet'?{maxHp:tierNumber*70}
    :slot==='chest'?{maxHp:tierNumber*90,defense:tierNumber*12}
    :slot==='weapon'?{attackPower:tierNumber*24,healingPower:tierNumber*6}
    :extraSlotStats(slot,tierNumber),
  };
  affixes[instanceId]={instanceId,slot,tier:b.tier,rarity,quality,
   affixes:high&&slot==='weapon'?[{id:'attack_pct',value:.06}]:
    high&&slot==='helmet'?[{id:'max_hp_pct',value:.04}]:[],
  };
 }
 const selectedSkills=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId&&
  SKILLS_V2.some(x=>x.id===s.id&&x.unlockLevel<=b.level)).slice(0,2);
 assert.equal(selectedSkills.length,2);
 const build:VerifiedSkillBuildV2={
  actor,verified:{classId,level:b.level,ownedInstanceIds:new Set(Object.values(equipment))},
  selected:{
   specializationId:specId,equipment,
   activeSkills:selectedSkills.map(s=>({skillId:s.id,variantId:s.variants[0].id})),
   talentRanks:{},signaturePassiveIds:[],capstoneId:b.level>=50?capstoneId:null,
  },
  ownedItemsById,
  setsById:{[setId]:set},
 };
 const stats={...actor.stats};
 const runtime:TrustedEquipmentRuntimeV2={
  actorId:actor.id,characterId,
  classBaselinePolicy:{version:'synthetic-boss-'+scope+'-v1',profiles:{
   [classId]:{
    classId,minLevel:1,maxLevel:75,statsAtLevel:()=>({...stats}),
    basicAttackMs:actor.basicAttackMs,basicAttackCoeff:actor.basicAttackCoeff,
    abilities:actor.abilities,
   },
  }},
  instancesById:instances,definitionsByItemId:definitions,
  affixesByInstanceId:affixes,
  basePolicy:{
   rarityMultipliers:{common:1,rare:1.05},
   qualityMultiplier:equipmentQualityMultiplierV2,ceilings,
  },
  rarityPolicy:{version:'synthetic-boss-rarity-v1',
   order:['common','rare'],multipliers:{common:1,rare:1.05}},
  setsPolicy:{effectsByThreshold:{
   [setId+':2']:[{stat:'maxHp',mode:'relative',value:.04}],
  },ceilings},
  affixPolicy:{
   limits:affixLimits,
   countsByTierRarity:{
    [b.tier+':common']:0,
    [b.tier+':rare']:1,
   },
   maxFinalHaste:1,maxFinalCritChance:1,maxFinalCritMultiplier:10,
  },
 };
 return {build,runtime};
}

type Measurement={
 bossId:string;classId:string;specId:string;profile:QualityProfile;
 slotCount:number;finalAttack:number;finalHp:number;finalDefense:number;
 playerDamage:number;playerHealing:number;playerTaken:number;
 traitObserved:boolean;traitEventCount:number;reflectEventCount:number;
 pacing:BossPacingObservationV2;
};
function runMatrix(scope:GearScope):Measurement[]{
const report:Measurement[]=[];
let reconciledPairs=0,deterministicReplays=0;
for(const b of bosses){
 for(const classId of Object.keys(CLASS_NAMES_V2) as ClassIdV2[]){
  const specs=SPECIALIZATIONS_V2.filter(s=>s.classId===classId);
  assert.equal(specs.length,2);
  for(const spec of specs){
   const actor={...launchPlayer(CLASS_NAMES_V2[classId],b.level),
    id:'QA_BOSS_ACTOR_'+classId};
   const original=JSON.stringify(actor);
   const base=baseBoss(b);
   assert.equal(base.name,b.name);
   const seed='QA_BOSS_GEAR_'+b.id+'_'+classId+'_'+spec.id;
   const candidate=prepareSoloEnemyKitsV2([base],{
    ruleset:'enemy-v2-prototype-1',serverSeed:seed,
    encounterId:'QA_BOSS_GEAR_'+b.id+'_'+classId,
    region:b.region,equipmentTier:(b.tier==='T2'?2:b.tier==='T3'?3:5),
    eliteEnemyIds:[],
   });
   const stored:PersistedEnemyKitV2={
    ...candidate,source:'server-persisted-v2',revision:1,
   };
   const previews=projectPersistedBossCounterplayV2([base],stored);
   assert.equal(previews.length,1);
   const input:CombatInput={
    seed,players:[actor],enemies:[base],tickMs:100,maxDurationMs:30000,
   };
   const results:Measurement[]=[];
   for(const profile of profiles){
    const {build,runtime}=verifiedSyntheticGear(
     classId,b,profile,actor,spec.id,spec.capstoneId,scope);
    // Synthetic authority only. It cannot sign a real persistent receipt.
    const trusted={
     snapshot:stored,verifyPersisted:(
      snapshot:PersistedEnemyKitV2,digest:string,
     )=>snapshot===stored&&/^[0-9a-f]{64}$/.test(digest),
    };
    const first=simulateUnifiedEquipmentCombatV2(input,[build],[runtime],true,trusted);
    const repeat=simulateUnifiedEquipmentCombatV2(input,[build],[runtime],true,trusted);
    assert.deepEqual(first,repeat,'Deterministic trusted gear/boss replay '+seed+' '+profile);
    deterministicReplays++;
    assert.equal(first.equipmentEvidence.length,1);
    const evidence=first.equipmentEvidence[0];
    const expectedSlots=slotsFor(classId,scope);
    assert.deepEqual(Object.keys(build.selected.equipment).sort(),[...expectedSlots].sort());
    assert.equal(evidence.baseSources.length,expectedSlots.length);
    assert.deepEqual(evidence.baseSources.map(x=>x.instanceId).sort(),
     Object.values(build.selected.equipment).sort());
    assert.equal(new Set(evidence.baseSources.map(x=>x.instanceId)).size,expectedSlots.length);
    assert.ok(evidence.baseSources.every(x=>x.tier===b.tier&&
     x.quality===(profile==='high'?100:0)&&x.rarity===(profile==='high'?'rare':'common')));
    assert.equal(evidence.setEffects.length,1);
    const setFamily=CLASS_ROLES_V2[classId]==='tank'?'citadel':CLASS_ROLES_V2[classId]==='damage'?'breakerforge':'rootshield';
    assert.equal(evidence.setEffects[0].thresholdId,'eq2_'+b.tier.toLowerCase()+'_'+setFamily+':2');
    assert.equal(evidence.affixSources.length,profile==='high'?2:0);
    assert.ok(evidence.statStages.afterAffixes.attackPower>=
      evidence.statStages.afterSets.attackPower);
    assert.equal(first.combat.enemies[0].definition.id,b.id);
    assert.deepEqual(first.enemyMechanicLabels,
     stored.preview.flatMap(p=>[
      ...p.abilityNames.map(x=>p.enemyId+': '+x),
      ...p.phaseNames.map(x=>p.enemyId+': '+x),
      ...p.traitIds.map(x=>p.enemyId+': '+x),
     ]));
    assert.ok(first.combat.events.length<10000);
    const player=first.combat.players[0],v2=player.combatV2;
    assert.ok(v2&&Number.isSafeInteger(v2.stacks)&&v2.stacks>=0&&
     v2.stacks<=RESOURCE_CAP_V2[v2.resource]);
    const preview=previews[0];
    const pacing=observeBossPacingV2({
     bossId:b.id,classId,specId:spec.id,
     casts:preview.casts.map(c=>({
      abilityId:c.abilityId,castMs:c.castMs,interruptible:c.interruptible,
     })),
     phases:preview.phases.map(p=>({
      phaseId:p.phaseId,hpPercent:p.hpPercent,
     })),
    },first.combat);
    const reflects=first.combat.events.filter(e=>e.type==='damage'&&
     e.abilityId==='COMPANION_REFLECT'&&e.actorId===b.id&&
     e.targetId===actor.id&&(e.amount??0)>0);
    const traitStatuses=first.combat.events.filter(e=>
     e.type==='status_apply'&&e.actorId===b.id&&
     traitStatusTags[b.id].includes(e.statusTag??''));
    const traitEventCount=reflects.length+traitStatuses.length;
    const measurement:Measurement={
     bossId:b.id,classId,specId:spec.id,profile,slotCount:expectedSlots.length,
     finalAttack:evidence.statStages.afterAffixes.attackPower,
     finalHp:evidence.statStages.afterAffixes.maxHp,
     finalDefense:evidence.statStages.afterAffixes.defense,
     playerDamage:player.damageDone,playerHealing:player.healingDone,
     playerTaken:player.damageTaken,pacing,
     traitObserved:traitEventCount>0,
     traitEventCount,reflectEventCount:reflects.length,
    };
    results.push(measurement);report.push(measurement);
   }
   assert.equal(JSON.stringify(actor),original,'The QA launch actor must not be mutated');
   assert.equal(results.length,2);
   assert.ok(results[1].finalAttack>results[0].finalAttack,
    'High-roll server gear must improve attack in every class/spec');
   assert.ok(results[1].finalHp>results[0].finalHp,
    'High-roll server gear must improve maximum HP');
   assert.ok(results[1].finalDefense>results[0].finalDefense,
    'Rarity/quality scaling must increase defense');
   reconciledPairs++;
  }
 }
}
assert.equal(reconciledPairs,108);
assert.equal(report.length,216);
assert.equal(deterministicReplays,216);
const results=profiles.map(profile=>{
 const observations=report.filter(x=>x.profile===profile).map(x=>x.pacing);
 const perBoss=aggregateBossPacingV2(observations);
 assert.equal(perBoss.length,6);
 assert.ok(perBoss.every(row=>row.cases===18&&row.classSpecCount===18));
 return {profile,bosses:perBoss};
});
for(let i=0;i<6;i++){
 assert.equal(results[0].bosses[i].bossId,results[1].bosses[i].bossId);
}
// Pair the SAME immutable class/spec + boss + server seed. A high-roll build
// can expose mechanics differently from a weak build; collect the differences
// as evidence, never hard-code "every spec must clear" as a CI criterion.
const perBossComparison=results[0].bosses.map((low,i)=>{
 const high=results[1].bosses[i];
 const matchingLow=report.filter(r=>r.bossId===low.bossId&&r.profile==='low');
 const matchingHigh=report.filter(r=>r.bossId===high.bossId&&r.profile==='high');
 assert.equal(matchingLow.length,18);
 assert.equal(matchingHigh.length,18);
 return {
  bossId:low.bossId,
  lowWins:low.wins,highWins:high.wins,
  lowTimeouts:low.timeouts,highTimeouts:high.timeouts,
  lowPhase70:low.phase70Cases,highPhase70:high.phase70Cases,
  lowPhase35:low.phase35Cases,highPhase35:high.phase35Cases,
  lowMedianBossHpPercent:low.bossHpP50Percent,
  highMedianBossHpPercent:high.bossHpP50Percent,
  lowDurationP50Ms:low.durationP50Ms,highDurationP50Ms:high.durationP50Ms,
  highWinsBeforeTell:high.winsBeforeFirstTell,
  highWipesBeforeTell:high.wipesBeforeFirstTell,
  highHpWallTimeouts:high.timeoutsWithBossHpAbove70,
  lowTraitExposureCases:matchingLow.filter(x=>x.traitObserved).length,
  highTraitExposureCases:matchingHigh.filter(x=>x.traitObserved).length,
  lowTraitEffectEvents:matchingLow.reduce((n,x)=>n+x.traitEventCount,0),
  highTraitEffectEvents:matchingHigh.reduce((n,x)=>n+x.traitEventCount,0),
  lowReflectEvents:matchingLow.reduce((n,x)=>n+x.reflectEventCount,0),
  highReflectEvents:matchingHigh.reduce((n,x)=>n+x.reflectEventCount,0),
 };
});
assert.equal(perBossComparison.length,6);
// This is a diagnostic comparison, NEVER a release win rate or numeric goal.
console.log(JSON.stringify({
 type:scope==='three-slot'?'SYNTHETIC_THREE_SLOT_EQUIPMENT_V2_BOSS_PACING_NOT_RELEASE_TUNING':
  'SYNTHETIC_FULL_SLOT_EQUIPMENT_V2_BOSS_PACING_NOT_RELEASE_TUNING',
 scenarios:report.length,pairs:reconciledPairs,deterministicReplays,
 itemsPerProfile:scope==='three-slot'?3:null,
 nineSlotScenarios:report.filter(r=>r.slotCount===9).length,
 tenSlotScenarios:report.filter(r=>r.slotCount===10).length,
 armorSetThreshold:2,
 highProfileAffixCount:2,lowProfileAffixCount:0,
 maxDurationMs:30000,results,perBossComparison,
}));
console.log('PASS: 216 private deterministic six-boss x 18-spec x low/high '+scope+' encounters');
return report;
}
const baseline=runMatrix('three-slot');
const full=runMatrix('full-slot');
// Every weapon is one-handed, so all 216 rows field ten slots and none field nine.
assert.equal(full.filter(x=>x.slotCount===10).length,216);
assert.equal(full.filter(x=>x.slotCount===9).length,0);
assert.equal(full.reduce((n,x)=>n+x.slotCount,0),2160);
const key=(r:Measurement)=>[r.bossId,r.classId,r.specId,r.profile].join('|');
const byKey=new Map(baseline.map(r=>[key(r),r]));
assert.equal(byKey.size,216);
assert.equal(new Set(full.map(key)).size,216);
for(const row of full){
 const previous=byKey.get(key(row));
 assert.ok(previous,'Missing matched historical baseline');
 assert.equal(previous.slotCount,3);
 assert.ok(row.finalAttack>previous.finalAttack);
 assert.ok(row.finalHp>previous.finalHp);
 assert.ok(row.finalDefense>previous.finalDefense);
}
console.log(JSON.stringify({
 type:'SYNTHETIC_SLOT_EXPANSION_NOT_RELEASE_TUNING',
 baselineScenarios:baseline.length,fullScenarios:full.length,
 matchedSlotComparisons:full.length,totalScenarios:baseline.length+full.length,
 fullNineSlot:0,fullTenSlot:216,fullEquippedSources:2160,
 tier5Grip:'provisional T1-T4 extrapolation',
}));
console.log('PASS: 432 deterministic gear scenarios, 216 matched slot-expansion comparisons');
