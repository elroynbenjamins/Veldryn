import {strict as assert} from 'node:assert';
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from '../../engine';
import {compileElementalGearV2,ELEMENTAL_EQUIPMENT_VERSION,type StoredElementalRollV2} from '../choice-elemental-equipment';
import {CombatRng} from '../../deterministic-rng';
import {hitChance} from '../../calculations';
import {launchPlayer} from '../../content/launch-combat';
import type {AbilityDefinition,CombatantDefinition,CombatInput,DamageType} from '../../types';
import {compileChoiceNodesV2,prepareChoiceEncounterV2,classChoiceTreeV2,CHOICE_POLICY_VERSION,authorizeChoiceEngineV2,choiceDamageMultiplierV2,type ChoicePlayerSource,type ChoiceEnemySource,type ChoiceEngineAuthority} from '../choice-progression-engine-authority';
import {choiceClassStatsAtLevelV2,candidateChoiceClassPolicyV2} from '../choice-progression-class-curve';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {CLASS_NAMES_V2} from '../skill-catalog';
import type {ApprovedClassBaselinePolicyV2,ApprovedClassProfileV2} from '../class-baseline';
import {RESOURCE_BY_CLASS_V2} from '../resource-runtime';
// Same entropy and draw order; only the explicitly authorized ruleset uses
// the correct 52-bit denominator. Ordinary released RNG remains exact.
const legacyRolls=new CombatRng('choice-rng-regression'),fullRolls=new CombatRng('choice-rng-regression',true);
let misses=0,crits=0,maxRoll=0;
for(let n=0;n<4096;n++){
 const old=legacyRolls.next('probe'),next=fullRolls.next('probe');
 assert.ok(old>=0&&old<=.5&&next>=0&&next<1);
 assert.ok(Math.abs(next-old*2)<1e-14);
 if(next>.75)misses++;if(next<.05)crits++;maxRoll=Math.max(maxRoll,next);
}
assert.ok(maxRoll>.99);assert.ok(misses>850&&misses<1200);assert.ok(crits>140&&crits<280);
assert.ok(Math.abs(hitChance(357,350,1400)-hitChance(350,350,1400)-.005)<1e-10);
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
const scope=(cls:ClassIdV2,nodes:string[])=>nodes.map(n=>cls+':'+n);
const source=(nodes:string[],cls:ClassIdV2='DAWNKEEPER'):ChoicePlayerSource=>({actorId:'P',accountId:'A',characterId:'C',classId:cls,level:25,revision:1,policyVersion:CHOICE_POLICY_VERSION,selectedNodeIds:scope(cls,nodes)});
const foe=(resistanceBps:ChoiceEnemySource['resistanceBps']={}):ChoiceEnemySource=>({actorId:'E',kitId:'fixture',revision:1,resistanceBps});
const input=(type:DamageType,dot=false):CombatInput=>({seed:'choice-engine-same-seed',players:[actor(type,dot)],enemies:[enemy()],maxDurationMs:8500});
const prepare=(i:CombatInput,nodes:string[],res:ChoiceEnemySource['resistanceBps']={})=>prepareChoiceEncounterV2(i,[source(nodes)],[foe(res)],()=>true);
const run=(p:ReturnType<typeof prepare>)=>simulateCombatWithServerAuthoritiesV2(p.input,{choice:p.authority});
const damage=(r:ReturnType<typeof run>)=>r.events.filter(e=>e.actorId==='P'&&e.abilityId==='TEST_TYPED'&&(e.type==='damage'||e.type==='dot_tick')).reduce((n,e)=>n+(e.amount??0),0);
const incoming=(r:ReturnType<typeof run>)=>r.events.filter(e=>e.actorId==='E'&&e.abilityId==='TEST_TYPED'&&e.type==='damage').reduce((n,e)=>n+(e.amount??0),0);
const fire=compileChoiceNodesV2('DAWNKEEPER',25,scope('DAWNKEEPER',['fire:1','fire:2','fire:6']));
assert.equal(fire.attackFlat,2);assert.equal(fire.fireDamageBps,100);
assert.throws(()=>compileChoiceNodesV2('DAWNKEEPER',25,scope('DAWNKEEPER',['fire:8'])),/disconnected/);
assert.throws(()=>compileChoiceNodesV2('DAWNKEEPER',1,scope('DAWNKEEPER',['fire:1'])),/budget/);
for(const type of ['fire','ice','shadow','arcane','nature','physical','true'] as const){
 for(const dot of [false,true]){
  const i=input(type,dot),baseline=run(prepare(i,['fire:2'])),resisted=run(prepare(i,['fire:2'],{fire:2000})),boosted=run(prepare(i,['fire:2','fire:1']));
  const base=damage(baseline);assert.ok(base>0);
  assert.ok(Math.abs(damage(resisted)-base*(type==='fire'?.8:1))<.15);
  assert.ok(Math.abs(damage(boosted)-base*(type==='fire'?1.01:1))<.15);
  assert.deepEqual(run(prepare(i,['fire:2','fire:1'])),boosted);
 }
}
// The Dawnkeeper fire sector is an authored damage path, so its nearest
// resistance node is the arcane one just outside it.
const resistBase=['fire:2','fire:3','fire:8','arcane:5'],resistNodes=[...resistBase,'arcane:6'];
const i=input('fire'),ri={...i,enemies:[enemy('arcane')]},baseline=run(prepare(ri,resistBase)),resistance=run(prepare(ri,resistNodes));
assert.ok(Math.abs(incoming(resistance)-incoming(baseline)*.99)<.15);
// Authored enemy abilities can use the V2_ENEMY_ prefix. Generated
// events still bypass the passive multiplier; true damage stays true.
const namedEnemy={...ri.enemies[0],abilities:[{...ri.enemies[0].abilities[0],id:'V2_ENEMY_FIRE_PROBE'}]};
const namedInput={...ri,enemies:[namedEnemy]};
const namedBase=run(prepare(namedInput,resistBase)),namedResist=run(prepare(namedInput,resistNodes));
const namedIncoming=(r:ReturnType<typeof run>)=>r.events.filter(e=>e.actorId==='E'&&e.abilityId==='V2_ENEMY_FIRE_PROBE'&&e.type==='damage').reduce((n,e)=>n+(e.amount??0),0);
assert.ok(namedIncoming(namedBase)>0);
assert.ok(Math.abs(namedIncoming(namedResist)-namedIncoming(namedBase)*.99)<.15);
const authored=prepare(namedInput,resistNodes);
const profiles=authorizeChoiceEngineV2(authored.input,authored.authority);
assert.equal(choiceDamageMultiplierV2(profiles,'E','P','arcane','V2_ENEMY_FIRE_PROBE'),.99);
assert.equal(choiceDamageMultiplierV2(profiles,'E','P','fire','V2_COUNTER:fake'),1);
assert.equal(choiceDamageMultiplierV2(profiles,'E','P','true','V2_ENEMY_FIRE_PROBE'),1);
const physicalActor={...launchPlayer('Ravager',25),id:'P',abilities:[{...skill('physical'),effects:[{kind:'damage' as const,coeff:1}]}],
 combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2.RAVAGER,specializationId:'test'}};
const physicalInput={...i,players:[physicalActor]};
const physical=prepareChoiceEncounterV2(physicalInput,[source(['physical:1'],'RAVAGER')],[foe()],()=>true);
const physicalProfiles=authorizeChoiceEngineV2(physical.input,physical.authority);
assert.equal(choiceDamageMultiplierV2(physicalProfiles,'P','E',undefined,'TEST_TYPED'),1.01);
assert.equal(choiceDamageMultiplierV2(physicalProfiles,'P','E','physical','BASIC'),1.01);
assert.equal(choiceDamageMultiplierV2(physicalProfiles,'P','E',undefined,'V2_CAPSTONE:fake'),1);
const healer=launchPlayer('Stonecaller',25);
const healerInput={...i,players:[{...healer,id:'P',combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2.STONECALLER,specializationId:'test'}}]};
const healing=prepareChoiceEncounterV2(healerInput,[source(['support:1','support:5','arcane:8','arcane:12'],'STONECALLER')],[foe()],()=>true);
assert.equal(healing.input.players[0].stats.healingPower,healer.stats.healingPower+1);
const root=prepare(i,['fire:2']);
assert.equal(root.input.players[0].stats.attackPower,i.players[0].stats.attackPower+1);
const faster=prepare(i,['fire:2','fire:3','fire:4']);
assert.equal(faster.input.players[0].stats.haste,i.players[0].stats.haste+.01);
const tank=launchPlayer('Ironwarden',25);
const tankActor:CombatantDefinition={...tank,id:'P',abilities:[],basicAttackCoeff:0,basicAttackMs:999999,
 combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.IRONWARDEN,specializationId:'test'},
 stats:{...tank.stats,maxHp:100000,accuracy:99999,evasion:0,critChance:0,haste:0}};
const tankInput={...i,players:[tankActor]};
const tankRun=(nodes:string[])=>run(prepareChoiceEncounterV2(tankInput,[source(nodes,'IRONWARDEN')],[foe()],()=>true));
const tankBase=tankRun(['defense:1']),reduced=tankRun(['defense:1','defense:2']);
assert.ok(Math.abs(incoming(reduced)-incoming(tankBase)*.99)<.15);
const reflected=tankRun(['defense:2','defense:3','defense:8','vitality:5']);
const retaliation=reflected.events.filter(e=>e.abilityId==='V2_PASSIVE:RETALIATION'&&e.type==='passive_trigger').reduce((n,e)=>n+(e.amount??0),0);
assert.ok(retaliation>0);
// Each retaliation is 1% of the hit that landed plus a strike worth 0.3% of
// the tank's max HP (100000, +5 from the path's own node).
const strikes=reflected.events.filter(e=>e.abilityId==='V2_PASSIVE:RETALIATION').map(e=>e.amount??0);
assert.ok(strikes.length>=5&&strikes.every(a=>a>=300.015&&a<300.6));
assert.equal(tankBase.events.some(e=>e.abilityId==='V2_PASSIVE:RETALIATION'),false);
const allIds=new Set<string>(),signatures=new Set<string>();
for(const cls of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 const tree=classChoiceTreeV2(cls),by=new Map(tree.nodes.map(n=>[n.id,n]));
 assert.equal(tree.nodes.length,216);assert.equal(tree.version,CHOICE_POLICY_VERSION);
 const keystones=tree.nodes.filter(n=>n.kind==='keystone');
 assert.equal(keystones.length,3);assert.ok(keystones.every(n=>n.name&&n.tradeoff&&n.tradeoff.amount<0));
 assert.equal(tree.nodes.reduce((n,x)=>n+x.neighbors.length,0)/2,450);
 assert.ok(Object.isFrozen(tree)&&Object.isFrozen(tree.nodes));
 const q=[...tree.roots],seen=new Set<string>();
 while(q.length){const node=q.shift()!;if(seen.has(node))continue;seen.add(node);q.push(...by.get(node)!.neighbors);}
 assert.equal(seen.size,216);
 const chosen=[...seen].slice(0,74);
 assert.ok(Object.keys(compileChoiceNodesV2(cls,75,chosen)).length>0);
 for(const n of tree.nodes){assert.ok(!allIds.has(n.id));allIds.add(n.id);}
 signatures.add(JSON.stringify(tree.nodes.map(n=>[n.stat,n.amount,n.neighbors.map(id=>id.slice(cls.length+1))])));
 for(const other of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
  if(other!==cls)assert.throws(()=>compileChoiceNodesV2(cls,75,[classChoiceTreeV2(other).roots[0]]),/node_identity/);
 }
 assert.throws(()=>compileChoiceNodesV2(cls,75,[tree.roots[0].slice(cls.length+1)]),/node_identity/);
}
assert.equal(allIds.size,1944);assert.equal(signatures.size,9);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),policyVersion:'old'}],[foe()],()=>true),/policy_version/);
// Exact-copy elemental gear shares one typed channel with passive nodes.
// Match seed and skill; the element-only roll changes no base stats.
const typedRoll:StoredElementalRollV2={version:ELEMENTAL_EQUIPMENT_VERSION,instanceId:'w',itemId:'fixture_weapon',ownerCharacterId:'C',tier:'T1',rarity:'rare',quality:50,element:'fire',kind:'damage',bps:200};
const typedGear=compileElementalGearV2('P','C',{weapon:'w'},
 {w:{id:'w',itemId:'fixture_weapon',ownerCharacterId:'C',tier:'T1',rarity:'rare',quality:50}},
 {fixture_weapon:{itemId:'fixture_weapon',slot:'weapon',tier:'T1',primaryStats:{attackPower:1}}},
 {w:{instanceId:'w',slot:'weapon',tier:'T1',rarity:'rare',quality:50,affixes:[]}},
 {countsByTierRarity:{'T1:rare':1}},{w:typedRoll});
let effectA='',effectB='';
const nodes=['fire:1','fire:2'];
const noGear=prepareChoiceEncounterV2(i,[source(nodes)],[foe({fire:-1000})],(_i,_p,_e,_d,_g,effect)=>{effectA=effect;return true;});
const withGear=prepareChoiceEncounterV2(i,[source(nodes)],[foe({fire:-1000})],(_i,_p,_e,_d,g,effect)=>{effectB=effect;assert.equal(g[0].outgoing.fire,200);return true;},[typedGear]);
assert.deepEqual(noGear.input,withGear.input);assert.notEqual(effectA,effectB);
const withProfile=authorizeChoiceEngineV2(withGear.input,withGear.authority);
assert.ok(Math.abs(choiceDamageMultiplierV2(withProfile,'P','E','fire','TEST_TYPED')-1.03*1.1)<1e-12);
assert.ok(Math.abs(damage(run(withGear))-damage(run(noGear))*1.03/1.01)<.15);
assert.equal(choiceDamageMultiplierV2(withProfile,'P','E','ice','TEST_TYPED'),1);
assert.throws(()=>prepareChoiceEncounterV2(i,[source(nodes)],[foe()],()=>true,[{...typedGear}]),/gear_identity/);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source(nodes),characterId:'OTHER'}],[foe()],()=>true,[typedGear]),/gear_identity/);
const original=JSON.stringify(i);
const prepared=prepare(i,['fire:1']);
assert.equal(JSON.stringify(i),original);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:{} as ChoiceEngineAuthority}),/invalid_authority/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2({...prepared.input,seed:'changed'},{choice:prepared.authority}),/invalid_authority/);
assert.throws(()=>prepareChoiceEncounterV2(i,[source([])],[foe()],()=>false),/unverified_source/);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),level:75}],[foe()],()=>true),/player_source/);
assert.throws(()=>prepareChoiceEncounterV2(i,[source([])],[foe({fire:3001})],()=>true),/enemy_source/);
assert.throws(()=>prepareChoiceEncounterV2({...i,enemyDamageProfile:'qmode-v1'},[source([])],[foe()],()=>true),/complete_new_encounter/);
const legacy={...i,players:[launchPlayer('Dawnkeeper',25)]};
assert.deepEqual(simulateCombat(legacy),simulateCombatWithServerAuthoritiesV2(legacy,{}));
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:prepared.authority,rngReviewPolicy:'action-stream-qa-v2-full-range'}),/mixed_choice_review_authority/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:prepared.authority,partySync:{} as NonNullable<import('../../engine').ServerCombatAuthoritiesV2['partySync']>}),/mixed_choice_review_authority/);
assert.throws(()=>prepareChoiceEncounterV2(legacy,[source([])],[foe()],()=>true),/player_source/);
const profileRows:Partial<Record<ClassIdV2,ApprovedClassProfileV2>>={};
for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 // Independent synthetic baseline (launchPlayer is used only for ability fixture).
 const p=launchPlayer(CLASS_NAMES_V2[classId],1);
 const start={maxHp:CLASS_ROLES_V2[classId]==='tank'?150:100,attackPower:30,healingPower:20,defense:10,accuracy:30,evasion:20,critChance:.05,critMultiplier:1.5,haste:0};
 profileRows[classId]={classId,minLevel:1,maxLevel:75,statsAtLevel:()=>({...start}),basicAttackMs:p.basicAttackMs,basicAttackCoeff:p.basicAttackCoeff,abilities:p.abilities};
}
const basePolicy:ApprovedClassBaselinePolicyV2={version:'synthetic-choice-curve-fixture',profiles:profileRows};
const lowGrowth=candidateChoiceClassPolicyV2(basePolicy);
for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
 const start=basePolicy.profiles[classId]!.statsAtLevel(1),profile=lowGrowth.profiles[classId]!;
 assert.deepEqual(profile.statsAtLevel(1),start);
 assert.ok(Math.abs(profile.statsAtLevel(75).maxHp-start.maxHp*1.1)<1e-8);
 assert.equal(profile.statsAtLevel(75).critChance,start.critChance);
 assert.equal(profile.statsAtLevel(75).accuracy,start.accuracy);
 assert.deepEqual(choiceClassStatsAtLevelV2(start,75,75,0),start);
 assert.throws(()=>profile.statsAtLevel(76),/choice_class_curve_invalid/);
}
assert.throws(()=>candidateChoiceClassPolicyV2({...basePolicy,profiles:{}}),/missing_profile/);
console.log('PASS: private actual engine typed direct/tick damage, passive stats, digest and legacy isolation.');
