import {strict as assert} from 'node:assert';
import {simulateCombat} from '../../engine';
import {launchPlayer} from '../../content/launch-combat';
import type {AbilityDefinition,CombatantDefinition,CombatInput,DamageType} from '../../types';
import {compileChoiceNodesV2,prepareChoiceEncounterV2,type ChoicePlayerSource,type ChoiceEnemySource,type ChoiceEngineAuthority} from '../choice-progression-engine-authority';
import {RESOURCE_BY_CLASS_V2} from '../resource-runtime';
const skill=(type:DamageType,dot=false):AbilityDefinition=>({id:'TEST_TYPED',name:'Test',cooldownMs:2000,castTimeMs:0,target:'current_target',priority:100,
 effects:[{kind:dot?'dot':'damage',coeff:1,damageType:type,...(dot?{durationMs:1500,tickMs:500}:{})}]});
const actor=(type:DamageType,dot=false):CombatantDefinition=>{
 const p=launchPlayer('Dawnkeeper',25);
 return {...p,id:'P',abilities:[skill(type,dot)],basicAttackMs:999999,
  combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.DAWNKEEPER,specializationId:'test'},
  stats:{...p.stats,maxHp:100000,accuracy:99999,critChance:0,haste:0}};
};
const enemy=(type:DamageType='fire'):CombatantDefinition=>({id:'E',name:'Fixture',team:'enemies',role:'enemy',level:25,
 stats:{maxHp:1e8,attackPower:100,healingPower:0,defense:0,accuracy:99999,evasion:0,critChance:0,critMultiplier:1.5,haste:0},
 abilities:[skill(type)],basicAttackMs:999999,basicAttackCoeff:0});
const source=(nodes:string[]):ChoicePlayerSource=>({actorId:'P',accountId:'A',characterId:'C',classId:'DAWNKEEPER',level:25,revision:1,selectedNodeIds:nodes});
const foe=(resistanceBps:ChoiceEnemySource['resistanceBps']={}):ChoiceEnemySource=>({actorId:'E',kitId:'fixture',revision:1,resistanceBps});
const input=(type:DamageType,dot=false):CombatInput=>({seed:'choice-engine-same-seed',players:[actor(type,dot)],enemies:[enemy()],maxDurationMs:8500});
const prepare=(i:CombatInput,nodes:string[],res:ChoiceEnemySource['resistanceBps']={})=>prepareChoiceEncounterV2(i,[source(nodes)],[foe(res)],()=>true);
const run=(p:ReturnType<typeof prepare>)=>simulateCombat(p.input,undefined,undefined,p.authority);
const damage=(r:ReturnType<typeof run>)=>r.events.filter(e=>e.actorId==='P'&&e.abilityId==='TEST_TYPED'&&(e.type==='damage'||e.type==='dot_tick')).reduce((n,e)=>n+(e.amount??0),0);
const incoming=(r:ReturnType<typeof run>)=>r.events.filter(e=>e.actorId==='E'&&e.abilityId==='TEST_TYPED'&&e.type==='damage').reduce((n,e)=>n+(e.amount??0),0);
const fire=compileChoiceNodesV2('DAWNKEEPER',25,['fire:1','fire:2']);
assert.equal(fire.fireDamageBps,100);assert.equal(fire.fireResistanceBps,100);
assert.throws(()=>compileChoiceNodesV2('DAWNKEEPER',25,['fire:8']),/disconnected/);
assert.throws(()=>compileChoiceNodesV2('DAWNKEEPER',1,['fire:1']),/budget/);
for(const type of ['fire','ice','shadow','arcane','nature','physical','true'] as const){
 for(const dot of [false,true]){
  const i=input(type,dot),baseline=run(prepare(i,[])),resisted=run(prepare(i,[],{fire:2000})),boosted=run(prepare(i,['fire:1']));
  const base=damage(baseline);assert.ok(base>0);
  assert.ok(Math.abs(damage(resisted)-base*(type==='fire'?.8:1))<.15);
  assert.ok(Math.abs(damage(boosted)-base*(type==='fire'?1.01:1))<.15);
  assert.deepEqual(run(prepare(i,['fire:1'])),boosted);
 }
}
const i=input('fire'),baseline=run(prepare(i,[])),resistance=run(prepare(i,['fire:1','fire:2']));
assert.ok(Math.abs(incoming(resistance)-incoming(baseline)*.99)<.15);
const healing=prepare(i,['support:1']);assert.ok(healing.input.players[0].stats.healingPower>i.players[0].stats.healingPower);
const original=JSON.stringify(i);
const prepared=prepare(i,['fire:1']);
assert.equal(JSON.stringify(i),original);
assert.throws(()=>simulateCombat(prepared.input,undefined,undefined,{} as ChoiceEngineAuthority),/invalid_authority/);
assert.throws(()=>simulateCombat({...prepared.input,seed:'changed'},undefined,undefined,prepared.authority),/invalid_authority/);
assert.throws(()=>prepareChoiceEncounterV2(i,[source([])],[foe()],()=>false),/unverified_source/);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),level:75}],[foe()],()=>true),/player_source/);
assert.throws(()=>prepareChoiceEncounterV2(i,[source([])],[foe({fire:3001})],()=>true),/enemy_source/);
assert.throws(()=>prepareChoiceEncounterV2({...i,enemyDamageProfile:'qmode-v1'},[source([])],[foe()],()=>true),/complete_new_encounter/);
const legacy={...i,players:[launchPlayer('Dawnkeeper',25)]};
assert.deepEqual(simulateCombat(legacy),simulateCombat(legacy,undefined,undefined,undefined));
assert.throws(()=>prepareChoiceEncounterV2(legacy,[source([])],[foe()],()=>true),/player_source/);
console.log('PASS: private actual engine typed direct/tick damage, passive stats, digest and legacy isolation.');
