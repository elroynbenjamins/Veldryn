/** One call carries a whole saved build: class stats, the compiled Stat Tree,
 * the Gems 2.0 families its keystones grant, and the authored skills. A mode
 * supplies sources and verification; it never assembles authorities itself. */
import {strict as assert} from 'node:assert';
import {simulateUnifiedCombatV2,type UnifiedV2TreeSources} from '../unified-encounter';
import {CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation-authority';
import {RESOURCE_BY_CLASS_V2} from '../resource-runtime';
import type {ChoicePlayerSource,ChoiceEnemySource} from '../choice-progression-engine-authority';
import type {CombatInput,CombatantDefinition} from '../../types';

const TRUNK=['DAWNKEEPER:0:t1','DAWNKEEPER:0:t2','DAWNKEEPER:0:t3','DAWNKEEPER:0:t4','DAWNKEEPER:0:t5'];
const TO_KEYSTONE=[...TRUNK,'DAWNKEEPER:0:t6','DAWNKEEPER:0:k'];

const player=():CombatantDefinition=>({
 id:'P',name:'Keeper',team:'players',role:'support',level:60,classId:'DAWNKEEPER',
 stats:{maxHp:4200,attackPower:260,defense:180,evasion:120,accuracy:900,critChance:.1,critMultiplier:1.5,haste:0,healingPower:240},
 abilities:[{id:'TREE_STRIKE',name:'Strike',cooldownMs:1500,castTimeMs:0,target:'current_target',priority:10,
  effects:[{kind:'damage',coeff:1.1,damageType:'fire'}]}],
 basicAttackMs:2000,basicAttackCoeff:.7,
 combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.DAWNKEEPER,specializationId:'QA'}});
const foe=():CombatantDefinition=>({
 id:'E',name:'Target',team:'enemies',role:'damage',boss:true,level:60,
 stats:{maxHp:900000,attackPower:320,defense:200,evasion:100,accuracy:900,critChance:.05,critMultiplier:1.5,haste:0,healingPower:0},
 abilities:[{id:'SWIPE',name:'Swipe',cooldownMs:2000,castTimeMs:0,target:'current_target',priority:10,
  effects:[{kind:'damage',coeff:.8,damageType:'physical'}]}],
 basicAttackMs:2000,basicAttackCoeff:.7});

const encounter=():CombatInput=>({seed:'unified-tree',players:[player()],enemies:[foe()],maxDurationMs:12000});
const source=(nodes:readonly string[]):ChoicePlayerSource=>({actorId:'P',accountId:'A',characterId:'C',
 classId:'DAWNKEEPER',level:60,revision:1,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:[...nodes]});
const enemySource=():ChoiceEnemySource=>({actorId:'E',kitId:'fixture',revision:1,resistanceBps:{}});
const sources=(nodes:readonly string[]):UnifiedV2TreeSources=>({players:[source(nodes)],enemies:[enemySource()],verify:()=>true});

const damage=(r:ReturnType<typeof simulateUnifiedCombatV2>)=>
 r.combat.events.filter(e=>e.actorId==='P'&&(e.type==='damage'||e.type==='dot_tick')).reduce((n,e)=>n+(e.amount??0),0);

// Disabled stays byte-identical, so adopting this entrypoint changes nothing
// until a mode turns it on.
const off=simulateUnifiedCombatV2(encounter(),[],false,sources(TRUNK));
assert.deepEqual(off.combat.events,simulateUnifiedCombatV2(encounter(),[],false).combat.events);
assert.equal(off.keystoneFamilies,undefined);

// A tree with no keystone applies its stat channels and grants no family.
const trunk=simulateUnifiedCombatV2(encounter(),[],true,sources(TRUNK));
assert.deepEqual(trunk.keystoneFamilies,{});
const none=simulateUnifiedCombatV2(encounter(),[],true,{players:[source([])],enemies:[enemySource()],verify:()=>true});
assert.ok(damage(trunk)>damage(none),'an allocated tree must out-damage an empty one');

// Reaching the keystone reports its family, whether or not the grant gate is on.
delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;
const dark=simulateUnifiedCombatV2(encounter(),[],true,sources(TO_KEYSTONE));
assert.deepEqual(dark.keystoneFamilies,{P:['effect2_momentum']});
assert.equal(dark.combat.events.filter(e=>e.type==='gem_state').length,0,'dark: the family is reported, not executed');

process.env.STAT_TREE_EFFECT_GEM_AUTHORITY='true';
try{
 const granted=simulateUnifiedCombatV2(encounter(),[],true,sources(TO_KEYSTONE));
 assert.deepEqual(granted.keystoneFamilies,{P:['effect2_momentum']});
 assert.ok(granted.combat.events.filter(e=>e.type==='gem_state').length>0,
  'with the gate set the keystone family must execute');
 // Same encounter, same seed: the keystone is the only difference.
 assert.notDeepEqual(granted.combat.events,dark.combat.events);
 // Verification is the caller's, and a refusal must stop the encounter.
 assert.throws(()=>simulateUnifiedCombatV2(encounter(),[],true,
  {players:[source(TO_KEYSTONE)],enemies:[enemySource()],verify:()=>false}),/unverified_source|not_verified/);
}finally{delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;}

// A build the tree compiler rejects never reaches the engine.
assert.throws(()=>simulateUnifiedCombatV2(encounter(),[],true,sources(['DAWNKEEPER:0:t3'])),/disconnected/);
assert.throws(()=>simulateUnifiedCombatV2(encounter(),[],true,
 {players:[{...source(TRUNK),policyVersion:'stat-constellation-v1-retired'}],enemies:[enemySource()],verify:()=>true}),
 /policy_version/);

console.log('PASS unified encounter carries stats, tree and keystone families in one call, dark until each gate is set');
