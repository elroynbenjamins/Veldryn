import {strict as assert} from 'node:assert';
import type {CombatantDefinition} from '../../types';
import {simulateCombat} from '../../engine-v2-review';
import {prepareSoloBossCounterplayKitsV2 as prepareSoloEnemyKitsV2,prepareSoloEnemyKitsV2 as prepareLegacyBossKit,verifyPersistedEnemyKitsV2,verifyPersistedPartyEnemyKitsV2,type PersistedEnemyKitV2} from '../enemy-kit-composer';
import {projectPersistedBossCounterplayV2} from '../boss-counterplay-contract';
import {enemyV2SnapshotDigest} from '../enemy-engine-authority';
import {prepareAsterfallBossCounterplayV2 as prepareAsterfallBossV2} from '../boss-counterplay-asterfall-profile';
import {prepareRegionalBossCounterplayV2 as prepareRegionalBossV2} from '../boss-counterplay-regional-profile';

const stats={maxHp:4000,attackPower:100,healingPower:0,defense:100,
 accuracy:1000,evasion:100,critChance:0,critMultiplier:1.5,haste:0};
const boss=(id:string,name:string):CombatantDefinition=>({
 id,name,boss:true,team:'enemies',role:'enemy',level:40,stats:{...stats},
 basicAttackMs:2500,basicAttackCoeff:.6,abilities:[],tags:[],
 phases:[{id:'LEGACY_PHASE',name:'Legacy untouched',hpPct:.8,
  target:'self',effects:[{kind:'shield',flat:15}]}],
});
const hero:CombatantDefinition={
 id:'HERO',name:'Unmodified legacy player',team:'players',role:'damage',
 level:40,stats:{...stats,maxHp:8000,attackPower:250,defense:250},
 basicAttackMs:2300,basicAttackCoeff:1,abilities:[],
};
const six=[
 ['BOSS_EXP_ROOT','Rootbound Heart','asterfall',2,1],
 ['BOSS_EXP_BELL','Bell-Warden','asterfall',2,2],
 ['BOSS_EXP_SOLAR','The Buried Heliarch','sunscar',3,1],
 ['BOSS_EXP_SPHINX','The Veiled Sphinx','sunscar',3,1],
 ['BOSS_EXP_BELLBEAST','The Bellbeast of Shiverlake','frostmarch',5,1],
 ['BOSS_EXP_CANTOR','The Frozen Cantor','frostmarch',5,1],
] as const;
const seen=new Set<string>();
const traitIds:Readonly<Record<string,string>>={
 BOSS_EXP_ROOT:'reflective_bark',BOSS_EXP_BELL:'weakening_hex',
 BOSS_EXP_SOLAR:'searing_exposure',BOSS_EXP_SPHINX:'mirage_reflection',
 BOSS_EXP_BELLBEAST:'rending_frost',BOSS_EXP_CANTOR:'chilling_dissonance',
};
let interrupted=0,legacyChecks=0,traitChecks=0;
for(const [id,name,region,tier,castCount] of six){
 const raw=boss(id,name);
 const original=JSON.stringify(raw);
 const olderFrozen={...raw,tags:['enemy-v2:boss-profile:legacy-1']};
 const direct=region==='asterfall'
  ?prepareAsterfallBossV2(olderFrozen,'enemy-v2-prototype-1')
  :prepareRegionalBossV2(olderFrozen,'enemy-v2-prototype-1');
 assert.equal(direct,olderFrozen,
  'Never double-compile a legacy or previously frozen V2 boss profile');
 const legacyInput={seed:'old-inflight-boss',players:[hero],enemies:[raw],
  maxDurationMs:4500};
 const before=simulateCombat(legacyInput);
 const options={ruleset:'enemy-v2-prototype-1' as const,
  serverSeed:'server-persisted-boss-seed',encounterId:'BOSS_QA_'+id,
  region,equipmentTier:tier,eliteEnemyIds:[] as string[]};
 const candidate=prepareSoloEnemyKitsV2([raw],options);
 const stored:PersistedEnemyKitV2={...candidate,
  source:'server-persisted-v2',revision:1};
 const preview=projectPersistedBossCounterplayV2([raw],stored);
 const v1=prepareLegacyBossKit([raw],options);
 assert.equal(v1.bossProfileVersion,undefined);
 const oldStored:PersistedEnemyKitV2={...v1,source:'server-persisted-v2',revision:1};
 assert.deepEqual(verifyPersistedEnemyKitsV2([raw],oldStored).enemies,v1.preparedEnemies);
 assert.throws(()=>projectPersistedBossCounterplayV2([raw],oldStored),/counterplay_profile_not_selected/);
 assert.throws(()=>verifyPersistedEnemyKitsV2([raw],{...stored,bossProfileVersion:undefined}),/stored_boss_profile_mismatch/);
 assert.throws(()=>verifyPersistedPartyEnemyKitsV2([raw],{...stored,mode:'party'}),/invalid_stored_boss_profile_version/);
 assert.throws(()=>verifyPersistedEnemyKitsV2([raw],{...oldStored,bossProfileVersion:2}),/stored_boss_profile_mismatch/);
 assert.deepEqual(prepareLegacyBossKit([raw],options),v1);
 assert.equal(preview.length,1);
 assert.equal(preview[0].bossId,id);
 assert.equal(preview[0].casts.length,castCount);
 assert.deepEqual(preview[0].phases.map(p=>p.hpPercent),[70,35]);
 const trait=preview[0].traits;
 assert.equal(trait.length,1,'Each boss has one unique visible trait identity');
 assert.equal(trait[0].id,traitIds[id]);
 assert.ok(trait[0].name&&trait[0].mechanic&&trait[0].counter,
  'Trait preview must explain mechanic and give a universal counter');
 assert.ok(candidate.preparedEnemies[0].tags?.includes(
  'enemy-v2:boss-trait:'+trait[0].id));
 const prepared=candidate.preparedEnemies[0];
 const effects=[
  ...prepared.abilities.flatMap(a=>a.effects),
  ...(prepared.phases??[]).flatMap(p=>p.effects),
 ];
 const has=(predicate:(effect:typeof effects[number])=>boolean)=>
  effects.some(predicate);
 switch(id){
  case 'BOSS_EXP_ROOT':
  case 'BOSS_EXP_SPHINX':
   assert.ok(has(e=>e.kind==='shield'&&
    (e.shieldReflectPct??0)>.0&&(e.shieldReflectPct??0)<=.10),
    'Reflective boss trait requires a capped, real shield-reflection effect');
   break;
  case 'BOSS_EXP_BELL':
   assert.ok(has(e=>e.kind==='debuff'&&e.tag==='healing_received'&&
    e.value===-.10&&e.durationMs===4000));
   assert.ok(has(e=>e.kind==='dot'&&e.tag==='echo'&&e.durationMs===4000));
   break;
  case 'BOSS_EXP_SOLAR':
   assert.ok(has(e=>e.kind==='dot'&&e.tag==='burn'&&e.durationMs===4000));
   assert.ok(has(e=>e.kind==='debuff'&&e.tag==='damage_taken'&&
    e.value===.04&&e.durationMs===4000));
   break;
  case 'BOSS_EXP_BELLBEAST':
   assert.ok(has(e=>e.kind==='dot'&&e.tag==='bleed'&&e.durationMs===4000));
   assert.ok(has(e=>e.kind==='buff'&&e.tag==='defense_pct'&&
    e.value===.06&&e.durationMs===6000));
   break;
  case 'BOSS_EXP_CANTOR':
   assert.ok(has(e=>e.kind==='debuff'&&e.tag==='haste'&&
    e.value===-.05&&e.durationMs===5000));
   assert.ok(has(e=>e.kind==='dot'&&e.tag==='dissonance'));
   break;
 }
 traitChecks++;
 assert.equal(candidate.preparedEnemies[0].phases?.length,3,
  'Legacy phase must be preserved alongside the two V2 phases');
 assert.equal(stored.preview[0].profile,region+'-boss-v2',
  'Revised authored boss traits require the new versioned kit profile');
 assert.throws(()=>projectPersistedBossCounterplayV2([raw],{
  ...stored,preview:[{...stored.preview[0],profile:region+'-boss-v1'}],
 }),/stored_boss_profile_mismatch/,
  'An old profile marker cannot authorize a revised boss trait kit');
 const removedTrait=candidate.preparedEnemies.map(e=>({
  ...e,tags:e.tags?.filter(t=>!t.startsWith('enemy-v2:boss-trait:')),
 }));
 assert.throws(()=>projectPersistedBossCounterplayV2([raw],{
  ...stored,preparedEnemies:removedTrait,
  preparedEnemyDigest:enemyV2SnapshotDigest(removedTrait),
 }),/stored_boss_authored_kit_mismatch/,
  'Even a rehashed snapshot may not remove its signed boss trait');
 assert.equal(JSON.stringify(raw),original);
 assert.deepEqual(simulateCombat(legacyInput),before,
  'Old in-flight dungeon/boss replays must not be recompiled');
 assert.deepEqual(projectPersistedBossCounterplayV2([raw],stored),preview,
  'Persisted boss tells must replay byte-for-byte');
 const safe=JSON.stringify(preview);
 assert.ok(!safe.includes(options.serverSeed));
 assert.ok(!safe.includes('coeff')&&!safe.includes('maxHp'));
 for(const cast of preview[0].casts){
  assert.ok(cast.castMs>=1100,'Minimum readable mobile cast window');
  assert.ok(cast.tell.length>0&&cast.counter.length>0&&cast.fallback.length>0);
  assert.ok(!seen.has(cast.abilityId),'Authored cast ID must be unique');
  seen.add(cast.abilityId);
  if(cast.interruptible)interrupted++;
 }
 const forgedPreview:PersistedEnemyKitV2={...stored,
  preview:[{...stored.preview[0],phaseNames:['Fake','Fake']}]};
 assert.throws(()=>projectPersistedBossCounterplayV2([raw],forgedPreview),
  /stored_preview_mechanics_mismatch/);
 const weakerCast=candidate.preparedEnemies.map(e=>({
  ...e,abilities:e.abilities.map(a=>({...a,castTimeMs:100})),
 }));
 assert.throws(()=>projectPersistedBossCounterplayV2([raw],{
  ...stored,preparedEnemies:weakerCast,
  preparedEnemyDigest:enemyV2SnapshotDigest(weakerCast),
 }),/stored_boss_authored_kit_mismatch|cast_counter_contract_mismatch/);
 const forgedPhases=candidate.preparedEnemies.map(e=>({...e,
  phases:e.phases?.map(p=>p.id==='LEGACY_PHASE'?p:{...p,hpPct:.40}),
 }));
 assert.throws(()=>projectPersistedBossCounterplayV2([raw],{
  ...stored,preparedEnemies:forgedPhases,
  preparedEnemyDigest:enemyV2SnapshotDigest(forgedPhases),
 }),/stored_boss_authored_kit_mismatch|phase_counter_contract_mismatch/);
 if(id==='BOSS_EXP_ROOT'||id==='BOSS_EXP_SPHINX'){
  const forgedReflection=candidate.preparedEnemies.map(e=>({
   ...e,abilities:e.abilities.map(a=>({
    ...a,effects:a.effects.map(fx=>fx.shieldReflectPct!==undefined?{
     ...fx,shieldReflectPct:.5,
    }:fx),
   })),
  }));
  assert.throws(()=>projectPersistedBossCounterplayV2([raw],{
   ...stored,preparedEnemies:forgedReflection,
   preparedEnemyDigest:enemyV2SnapshotDigest(forgedReflection),
  }),/stored_boss_authored_kit_mismatch/,
   'Even a rehashed 50% reflected shield must fail closed');
 }
 const forgedDamage=candidate.preparedEnemies.map(e=>({
  ...e,abilities:e.abilities.map(a=>a.id===preview[0].casts[0].abilityId?{
   ...a,effects:a.effects.map(fx=>({...fx,
    ...(fx.coeff!==undefined?{coeff:fx.coeff*1.2}:{flat:999999})})),
  }:a),
 }));
 assert.throws(()=>projectPersistedBossCounterplayV2([raw],{
  ...stored,preparedEnemies:forgedDamage,
  preparedEnemyDigest:enemyV2SnapshotDigest(forgedDamage),
 }),/stored_boss_authored_kit_mismatch/,
  'Re-hashing a changed boss damage/shield should not authorize it');
 legacyChecks++;
}
assert.equal(legacyChecks,6);
assert.equal(seen.size,7);
assert.equal(interrupted,3);
assert.equal(traitChecks,6);
console.log('PASS: 6 boss profiles, 6 implemented trait identities, 7 readable casts, 12 phases, 3 interrupts, class-neutral responses, bounded effect proofs and unchanged legacy replays');
