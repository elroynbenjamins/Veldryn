import {strict as assert} from 'node:assert';
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from '../../engine';
import {compileElementalGearV2,ELEMENTAL_EQUIPMENT_VERSION,type StoredElementalRollV2} from '../choice-elemental-equipment';
import {CombatRng} from '../../deterministic-rng';
import {hitChance} from '../../calculations';
import {launchPlayer} from '../../content/launch-combat';
import type {AbilityDefinition,CombatantDefinition,CombatInput,DamageType} from '../../types';
import {prepareChoiceEncounterV2,CHOICE_POLICY_VERSION,authorizeChoiceEngineV2,choiceDamageMultiplierV2,choiceEffectFamiliesV2,type ChoicePlayerSource,type ChoiceEnemySource,type ChoiceEngineAuthority} from '../choice-progression-engine-authority';
import {compileConstellationV2,compileConstellationEffectFamiliesV2,CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation-authority';
import {statTreeV2,KEYSTONE_EFFECT_GRADE_V2} from '../stat-tree-constellation.generated';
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
// The engine compiles the live Stat Tree. Ids are <class>:<path>:<node>: t1..t6
// is a path's trunk (t1 its root), b<n><x> a side branch, k its keystone.
assert.equal(CHOICE_POLICY_VERSION,CONSTELLATION_POLICY_VERSION_V2);
const fire=compileConstellationV2('DAWNKEEPER',25,scope('DAWNKEEPER',['0:t1','0:t2','0:b1a']));
assert.equal(fire.attackFlat,2);assert.equal(fire.fireDamageBps,100);
assert.throws(()=>compileConstellationV2('DAWNKEEPER',25,scope('DAWNKEEPER',['0:t3'])),/disconnected/);
assert.throws(()=>compileConstellationV2('DAWNKEEPER',1,scope('DAWNKEEPER',['0:t1'])),/budget/);
for(const type of ['fire','ice','shadow','arcane','nature','physical','true'] as const){
 for(const dot of [false,true]){
  const i=input(type,dot),baseline=run(prepare(i,['2:t1'])),resisted=run(prepare(i,['2:t1'],{fire:2000})),boosted=run(prepare(i,['2:t1','0:t1']));
  const base=damage(baseline);assert.ok(base>0);
  assert.ok(Math.abs(damage(resisted)-base*(type==='fire'?.8:1))<.15);
  assert.ok(Math.abs(damage(boosted)-base*(type==='fire'?1.01:1))<.15);
  assert.deepEqual(run(prepare(i,['2:t1','0:t1'])),boosted);
 }
}
// Resistance is authored on few paths; the Hexweaver's Spellguard is one. Its
// first arcane resistance node sits three steps in.
const hexweaver=launchPlayer('Hexweaver',25);
const warded:CombatantDefinition={...hexweaver,id:'P',abilities:[skill('fire')],basicAttackMs:999999,
 combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.HEXWEAVER,specializationId:'test'},
 stats:{...hexweaver.stats,maxHp:100000,accuracy:99999,critChance:0,haste:0}};
const resistBase=['2:t1','2:t2','2:b1a'],resistNodes=[...resistBase,'2:b1b'];
const i=input('fire'),ri={...i,players:[warded],enemies:[enemy('arcane')]};
const prepareWarded=(input:CombatInput,nodes:string[])=>prepareChoiceEncounterV2(input,[source(nodes,'HEXWEAVER')],[foe()],()=>true);
const baseline=run(prepareWarded(ri,resistBase)),resistance=run(prepareWarded(ri,resistNodes));
assert.ok(incoming(baseline)>0);
assert.ok(Math.abs(incoming(resistance)-incoming(baseline)*.99)<.15);
// Authored enemy abilities can use the V2_ENEMY_ prefix. Generated
// events still bypass the passive multiplier; true damage stays true.
const namedEnemy={...ri.enemies[0],abilities:[{...ri.enemies[0].abilities[0],id:'V2_ENEMY_FIRE_PROBE'}]};
const namedInput={...ri,enemies:[namedEnemy]};
const namedBase=run(prepareWarded(namedInput,resistBase)),namedResist=run(prepareWarded(namedInput,resistNodes));
const namedIncoming=(r:ReturnType<typeof run>)=>r.events.filter(e=>e.actorId==='E'&&e.abilityId==='V2_ENEMY_FIRE_PROBE'&&e.type==='damage').reduce((n,e)=>n+(e.amount??0),0);
assert.ok(namedIncoming(namedBase)>0);
assert.ok(Math.abs(namedIncoming(namedResist)-namedIncoming(namedBase)*.99)<.15);
const authored=prepareWarded(namedInput,resistNodes);
const profiles=authorizeChoiceEngineV2(authored.input,authored.authority);
assert.equal(choiceDamageMultiplierV2(profiles,'E','P','arcane','V2_ENEMY_FIRE_PROBE'),.99);
assert.equal(choiceDamageMultiplierV2(profiles,'E','P','fire','V2_COUNTER:fake'),1);
assert.equal(choiceDamageMultiplierV2(profiles,'E','P','true','V2_ENEMY_FIRE_PROBE'),1);
const physicalActor={...launchPlayer('Ravager',25),id:'P',abilities:[{...skill('physical'),effects:[{kind:'damage' as const,coeff:1}]}],
 combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2.RAVAGER,specializationId:'test'}};
const physicalInput={...i,players:[physicalActor]};
const physical=prepareChoiceEncounterV2(physicalInput,[source(['0:t1','0:t2'],'RAVAGER')],[foe()],()=>true);
const physicalProfiles=authorizeChoiceEngineV2(physical.input,physical.authority);
assert.equal(choiceDamageMultiplierV2(physicalProfiles,'P','E',undefined,'TEST_TYPED'),1.01);
assert.equal(choiceDamageMultiplierV2(physicalProfiles,'P','E','physical','BASIC'),1.01);
assert.equal(choiceDamageMultiplierV2(physicalProfiles,'P','E',undefined,'V2_CAPSTONE:fake'),1);
const healer=launchPlayer('Stonecaller',25);
const healerInput={...i,players:[{...healer,id:'P',combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2.STONECALLER,specializationId:'test'}}]};
const healing=prepareChoiceEncounterV2(healerInput,[source(['1:t1'],'STONECALLER')],[foe()],()=>true);
assert.equal(healing.input.players[0].stats.healingPower,healer.stats.healingPower+1);
const root=prepare(i,['0:t1','0:t2']);
assert.equal(root.input.players[0].stats.attackPower,i.players[0].stats.attackPower+1);
const faster=prepare(i,['0:t1','0:t2','0:t3','0:t4','0:b2a','0:b2b']);
assert.equal(faster.input.players[0].stats.haste,i.players[0].stats.haste+.01);
// The constellation authors accuracy in basis points of hit
// chance. The engine resolves ratings over 1400, so 50 bps is 7 rating: the
// same half point of hit chance asserted above.
const aimed=prepare(i,['0:t1','0:b0a','0:b0b']);
assert.equal(aimed.input.players[0].stats.accuracy,i.players[0].stats.accuracy+7);
assert.equal(aimed.input.players[0].stats.evasion,i.players[0].stats.evasion);
const skirmisher={...launchPlayer('Wayfinder',25),id:'P',combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2.WAYFINDER,specializationId:'test'}};
const evasive=prepareChoiceEncounterV2({...i,players:[skirmisher]},[source(['1:t1'],'WAYFINDER')],[foe()],()=>true);
// Speed is one stat: a half-step Speed node is plain Speed, never evasion rating.
assert.ok(Math.abs(evasive.input.players[0].stats.haste-skirmisher.stats.haste-.005)<1e-12);
assert.equal(evasive.input.players[0].stats.evasion,skirmisher.stats.evasion);
assert.equal(evasive.input.players[0].stats.accuracy,skirmisher.stats.accuracy);
const tank=launchPlayer('Ironwarden',25);
const tankActor:CombatantDefinition={...tank,id:'P',abilities:[],basicAttackCoeff:0,basicAttackMs:999999,
 combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.IRONWARDEN,specializationId:'test'},
 stats:{...tank.stats,maxHp:100000,accuracy:99999,evasion:0,critChance:0,haste:0}};
const tankInput={...i,players:[tankActor]};
const tankRun=(nodes:string[])=>run(prepareChoiceEncounterV2(tankInput,[source(nodes,'IRONWARDEN')],[foe()],()=>true));
const tankBase=tankRun(['0:t1','0:b0a']),reduced=tankRun(['0:t1','0:b0a','0:b0b','0:b0f']);
assert.ok(Math.abs(incoming(reduced)-incoming(tankBase)*.99)<.15);
const reflected=tankRun(['1:t1']);
const retaliation=reflected.events.filter(e=>e.abilityId==='V2_PASSIVE:RETALIATION'&&e.type==='passive_trigger').reduce((n,e)=>n+(e.amount??0),0);
assert.ok(retaliation>0);
// Each retaliation is 1% of the hit that landed plus a strike worth 0.3% of
// the tank's max HP (100000).
const strikes=reflected.events.filter(e=>e.abilityId==='V2_PASSIVE:RETALIATION').map(e=>e.amount??0);
assert.ok(strikes.length>=5&&strikes.every(a=>a>300&&a<300.6));
assert.equal(tankBase.events.some(e=>e.abilityId==='V2_PASSIVE:RETALIATION'),false);
// Every keystone carries one penalty. On a stat the character has none of, the
// penalty floors at zero instead of going negative and failing the encounter.
const fortified=prepareChoiceEncounterV2(tankInput,[source(['0:t1','0:t2','0:t3','0:t4','0:t5','0:t6','0:k'],'IRONWARDEN')],[foe()],()=>true).input.players[0];
assert.equal(tankActor.stats.haste,0);assert.equal(fortified.stats.haste,0);
assert.equal(fortified.stats.defense,tankActor.stats.defense+9);assert.equal(fortified.stats.maxHp,tankActor.stats.maxHp+30);
const warlord=prepareChoiceEncounterV2(tankInput,[source(['1:t1','1:t2','1:t3','1:t4','1:t5','1:t6','1:k'],'IRONWARDEN')],[foe()],()=>true).input.players[0];
assert.equal(warlord.combatV2?.equipmentEffects?.shieldStrengthPct,0);
// With Speed to lose, the same penalty is taken in full.
const quickTank={...tankActor,stats:{...tankActor.stats,haste:.05}};
const slowed=prepareChoiceEncounterV2({...tankInput,players:[quickTank]},[source(['0:t1','0:t2','0:t3','0:t4','0:t5','0:t6','0:k'],'IRONWARDEN')],[foe()],()=>true).input.players[0];
assert.ok(Math.abs(slowed.stats.haste-.03)<1e-12);
const allIds=new Set<string>(),signatures=new Set<string>(),allFamilies=new Set<string>();
const classIds=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
for(const cls of classIds){
 const tree=statTreeV2(cls),by=tree.byId,roots=tree.nodes.filter(n=>n.root).map(n=>n.id);
 assert.equal(tree.nodes.length,108);assert.equal(roots.length,3);assert.equal(tree.paths.length,3);
 const keystones=tree.nodes.filter(n=>n.kind==='keystone');
 // One keystone per path: a larger package, one authored penalty, and one
 // Gems 2.0 effect family that no other keystone of the class shares.
 assert.equal(keystones.length,3);assert.deepEqual(keystones.map(n=>n.path).sort(),[0,1,2]);
 assert.ok(keystones.every(n=>n.name&&n.effects.filter(e=>e.amount<0).length===1&&n.effect?.startsWith('effect2_')));
 assert.equal(new Set(keystones.map(n=>n.effect)).size,3);
 assert.equal(tree.nodes.reduce((n,x)=>n+x.neighbors.length,0)/2,108);
 assert.ok(tree.nodes.every(n=>n.neighbors.every(other=>by.get(other)!.neighbors.includes(n.id))));
 const q=[...roots],seen=new Set<string>();
 while(q.length){const node=q.shift()!;if(seen.has(node))continue;seen.add(node);q.push(...by.get(node)!.neighbors);}
 assert.equal(seen.size,108);
 // Level 60 funds 59 points, and the engine accepts every one of them.
 const chosen=[...seen].slice(0,59);
 assert.ok(Object.keys(compileConstellationV2(cls,60,chosen)).length>0);
 assert.throws(()=>compileConstellationV2(cls,60,[...seen].slice(0,60)),/budget/);
 assert.throws(()=>compileConstellationV2(cls,61,chosen),/budget/);
 // All three keystones at once: three families, sorted, and only for a
 // selection the stat compiler accepts.
 const trunks=tree.nodes.filter(n=>/:(t[1-6]|k)$/.test(n.id)).map(n=>n.id);
 assert.equal(trunks.length,21);
 const families=compileConstellationEffectFamiliesV2(cls,60,trunks);
 assert.deepEqual(families,keystones.map(n=>n.effect!).sort());
 assert.deepEqual(compileConstellationEffectFamiliesV2(cls,60,trunks.filter(id=>!id.endsWith(':k'))),[]);
 assert.throws(()=>compileConstellationEffectFamiliesV2(cls,60,keystones.map(n=>n.id)),/disconnected/);
 for(const family of families)allFamilies.add(family);
 for(const n of tree.nodes){assert.ok(!allIds.has(n.id));allIds.add(n.id);}
 signatures.add(JSON.stringify(tree.nodes.map(n=>[n.effects,n.neighbors.map(id=>id.slice(cls.length+1))])));
 for(const other of classIds){
  if(other!==cls)assert.throws(()=>compileConstellationV2(cls,60,[statTreeV2(other).nodes.find(n=>n.root)!.id]),/node_identity/);
 }
 assert.throws(()=>compileConstellationV2(cls,60,[roots[0].slice(cls.length+1)]),/node_identity/);
 // An id from the retired 216-node lattice is not a node of any class.
 assert.throws(()=>compileConstellationV2(cls,60,[cls+':physical:1']),/node_identity/);
}
assert.equal(allIds.size,972);assert.equal(signatures.size,9);assert.equal(allFamilies.size,14);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),policyVersion:'old'}],[foe()],()=>true),/policy_version/);
// One tree. The retired lattice is refused by version and by node id; it is
// never translated into the live tree.
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),policyVersion:'choice-progression-review-v7-build-paths'}],[foe()],()=>true),/policy_version/);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),selectedNodeIds:['DAWNKEEPER:fire:1']}],[foe()],()=>true),/node_identity/);
// Character level and the level that funds the tree are separate facts. The
// actor is level 25; its tree is funded by a combat skill level of its own.
const radiance=['0:t1','0:t2','0:t3','0:t4','0:t5','0:t6','0:k'];
const wide=statTreeV2('DAWNKEEPER').nodes.filter(n=>n.path===0&&!n.bridge).map(n=>n.id);
assert.equal(wide.length,31);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),selectedNodeIds:wide}],[foe()],()=>true),/budget/);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source([]),selectedNodeIds:wide,treeLevel:31}],[foe()],()=>true),/budget/);
const funded=prepareChoiceEncounterV2(i,[{...source([]),selectedNodeIds:wide,treeLevel:32}],[foe()],()=>true);
assert.equal(funded.input.players[0].level,25);
for(const treeLevel of [0,1.5,61])assert.throws(()=>prepareChoiceEncounterV2(i,[{...source(radiance),treeLevel}],[foe()],()=>true),/player_source|budget/);
assert.throws(()=>prepareChoiceEncounterV2(i,[{...source(['0:t1','0:t2']),treeLevel:2}],[foe()],()=>true),/budget/);
// A keystone carries its Gems 2.0 effect family through the same token as
// its stats: one copy, at the keystone grade, bound to the compiled digest.
let keystoneDigest='',trunkDigest='';
const keyed=prepareChoiceEncounterV2(i,[source(radiance)],[foe()],(_i,_p,_e,_d,_g,effect)=>{keystoneDigest=effect;return true;});
const trunkOnly=prepareChoiceEncounterV2(i,[source(radiance.slice(0,6))],[foe()],(_i,_p,_e,_d,_g,effect)=>{trunkDigest=effect;return true;});
const keyedProfiles=authorizeChoiceEngineV2(keyed.input,keyed.authority);
assert.deepEqual(choiceEffectFamiliesV2(keyedProfiles,'P'),{families:['effect2_momentum'],grade:KEYSTONE_EFFECT_GRADE_V2});
assert.ok(Object.isFrozen(choiceEffectFamiliesV2(keyedProfiles,'P').families));
assert.deepEqual(choiceEffectFamiliesV2(keyedProfiles,'E').families,[]);
assert.deepEqual(choiceEffectFamiliesV2(keyedProfiles,'NOBODY').families,[]);
assert.deepEqual(choiceEffectFamiliesV2(authorizeChoiceEngineV2(trunkOnly.input,trunkOnly.authority),'P').families,[]);
assert.notEqual(keystoneDigest,trunkDigest);
// The keystone's own stat lines still apply: +6% fire on top of the trunk's
// three, +3 attack on top of three, and its authored -2 Armor.
assert.ok(Math.abs(choiceDamageMultiplierV2(keyedProfiles,'P','E','fire','TEST_TYPED')-1.09)<1e-12);
assert.equal(keyed.input.players[0].stats.attackPower,i.players[0].stats.attackPower+6);
assert.equal(keyed.input.players[0].stats.defense,i.players[0].stats.defense-2);
// No token, no families: an unauthorized run can read nothing.
assert.deepEqual(choiceEffectFamiliesV2(authorizeChoiceEngineV2(keyed.input),'P').families,[]);
// Exact-copy elemental gear shares one typed channel with passive nodes.
// Match seed and skill; the element-only roll changes no base stats.
const typedRoll:StoredElementalRollV2={version:ELEMENTAL_EQUIPMENT_VERSION,instanceId:'w',itemId:'fixture_weapon',ownerCharacterId:'C',tier:'T1',rarity:'rare',quality:50,element:'fire',kind:'damage',bps:200};
const typedGear=compileElementalGearV2('P','C',{weapon:'w'},
 {w:{id:'w',itemId:'fixture_weapon',ownerCharacterId:'C',tier:'T1',rarity:'rare',quality:50}},
 {fixture_weapon:{itemId:'fixture_weapon',slot:'weapon',tier:'T1',primaryStats:{attackPower:1}}},
 {w:{instanceId:'w',slot:'weapon',tier:'T1',rarity:'rare',quality:50,affixes:[]}},
 {countsByTierRarity:{'T1:rare':1}},{w:typedRoll});
let effectA='',effectB='';
const nodes=['0:t1','0:t2'];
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
const prepared=prepare(i,['0:t1']);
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
// A tree now composes with party synchronization: the choice rule no longer
// refuses the pair, so an unissued sync token fails its own check instead.
// Only the action-stream review RNG above stays mutually exclusive with a
// tree, because it re-seeds every roll and would change the tree's replay.
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(prepared.input,{choice:prepared.authority,partySync:{} as NonNullable<import('../../engine').ServerCombatAuthoritiesV2['partySync']>}),/party_sync_authority_not_issued/);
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
