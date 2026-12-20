import * as assert from 'node:assert/strict';
import {simulateCombat} from '../../combat/engine';
import type {CombatantDefinition} from '../../combat/types';
import {buildOwnedCompanionCombatant} from '../combat-adapter';
import {applyCharacterCompanionAssist} from '../character-assist';
import {activeCompanionTechnique,companionSignatureTechnique,companionTechniques} from '../content';
import type {OwnedCompanionSnapshot} from '../domain';

const actor=(id:string,team:'players'|'enemies'):CombatantDefinition=>({id,name:id,team,role:team==='players'?'damage':'enemy',level:20,stats:{maxHp:100,attackPower:100,healingPower:100,defense:0,accuracy:100000,evasion:0,critChance:0,critMultiplier:1,haste:0},basicAttackMs:1000,basicAttackCoeff:0,abilities:[]});
const player=actor('player','players'),enemy=actor('enemy','enemies');
player.abilities=[{id:'execute',name:'Execute',cooldownMs:1000,castTimeMs:0,target:'current_target',effects:[{kind:'damage',coeff:.1,executeBelowHpPct:.3,executeBonus:.5}],priority:1}];
const execute=simulateCombat({seed:'execute-effects',players:[player],enemies:[enemy],maxDurationMs:20000});
const damage=execute.events.filter(e=>e.abilityId==='execute'&&e.type==='damage');
assert.ok(damage[0].amount!<11,'execute must not boost a healthy target');assert.ok(damage.some(e=>e.amount!>14),'execute must actually boost low-HP damage');
const defender=actor('defender','players');defender.abilities=[{id:'reflect',name:'Reflect',cooldownMs:100000,castTimeMs:0,target:'self',effects:[{kind:'shield',flat:40,shieldReflectPct:.2}],priority:1}];
enemy.basicAttackCoeff=.2;
const reflected=simulateCombat({seed:'reflection-effects',players:[defender],enemies:[enemy],maxDurationMs:15000});
const hits=reflected.events.filter(e=>e.abilityId==='COMPANION_REFLECT');assert.ok(hits.length>0,'absorbed damage must reflect');assert.ok(hits.reduce((s,e)=>s+(e.amount??0),0)<=8.02,'reflection cannot outlive its 40-HP shield');
const p:OwnedCompanionSnapshot={companionId:'UNIT_002',level:20,xp:0,ascensionTier:2,bondLevel:10,bondXp:7560,bondCurveVersion:2,bondTraitUnlocked:true};
assert.ok((buildOwnedCompanionCombatant(p,{mode:'companion_trial'}).abilities[0].effects[0].shieldReflectPct??0)>0,'Rune Brace must keep its intrinsic reflected share');
const owner={...actor('owner','players'),classId:'WAYFINDER'};
assert.ok((applyCharacterCompanionAssist(owner,p).abilities[0].effects[0].shieldReflectPct??0)>0,'Rune Brace keeps its reflected damage in character combat');
const d={...p,companionId:'UNIT_001'};
assert.ok((applyCharacterCompanionAssist({...owner,classId:'IRONWARDEN',role:'tank'},d).abilities[0].effects[0].executeBonus??0)>.18,'Hamstring Pounce preserves its unique finisher and technique');

const baseProgress=(companionId:string):OwnedCompanionSnapshot=>({companionId,level:20,xp:0,ascensionTier:2,bondLevel:10,bondXp:7560,bondCurveVersion:2,bondTraitUnlocked:true});
const assist=(id:string)=>applyCharacterCompanionAssist({...actor('owner','players'),classId:'WAYFINDER'},baseProgress(id)).abilities.at(-1)!;
assert.equal(assist('UNIT_001').name,'Ironwood Hound: Hamstring Pounce');
assert.ok(assist('UNIT_001').effects.some(e=>e.kind==='debuff'&&e.tag==='damage_done'),'Hound must weaken enemy attacks');
assert.ok(assist('UNIT_003').effects.some(e=>e.kind==='hot'),'Silver Current must add actual regeneration');
assert.ok(assist('UNIT_004').effects.some(e=>e.kind==='debuff'&&e.tag==='damage_taken'),'Briar Charge must expose enemies');
assert.ok(assist('UNIT_006').effects.some(e=>e.kind==='buff'&&e.tag==='damage_taken'),'Page\'s Vow must mitigate hits');
assert.ok(assist('UNIT_008').effects.some(e=>e.kind==='cleanse'),'Dawn Pinion must cleanse DoTs');
assert.ok(assist('UNIT_010').effects.some(e=>e.kind==='debuff'),'Siege Bolt must expose targets');
assert.equal(assist('UNIT_009').effects[0].bonusVsDebuffed,.12,'Echo Rend must reward coordinated debuff play');
assert.ok(assist('UNIT_011').effects.some(e=>e.kind==='debuff'&&e.tag==='crit_taken'&&e.value===.03),'Memory Command must create a party-wide critical-hit opening');
assert.equal(assist('UNIT_011').target,'current_target','Memory Command must damage an enemy, not an ally');
assert.ok(assist('UNIT_012').effects.some(e=>e.kind==='buff'&&e.tag==='damage_done'),'Oathglass utility must modify real damage');
assert.ok(assist('UNIT_002').effects[0].flat!>assist('UNIT_003').effects[0].flat!,'Tank shield should be more substantial than the direct heal');
assert.equal(assist('UNIT_005').target,'interruptible_casting_enemy','Lantern Snuff must find actual casts');
assert.equal(assist('UNIT_005').aiCondition,'target_casting','Lantern Snuff must save its cooldown for casts');
const wispOwner=applyCharacterCompanionAssist({...actor('owner','players'),classId:'WAYFINDER'},baseProgress('UNIT_005'));
const castingEnemy={...actor('caster','enemies'),abilities:[{id:'dangerous_cast',name:'Dangerous Cast',cooldownMs:8000,castTimeMs:2200,interruptible:true,target:'current_target' as const,effects:[{kind:'damage' as const,coeff:.3}],priority:90}]};
const withWisp=simulateCombat({seed:'wisp-actually-interrupts',players:[wispOwner],enemies:[castingEnemy],maxDurationMs:6500});
assert.ok(withWisp.events.some(e=>e.type==='interrupt'&&e.abilityId==='owner:UNIT_005:assist'),'Lantern Wisp should cancel a real cast');
const withoutCast=simulateCombat({seed:'wisp-no-cast',players:[wispOwner],enemies:[actor('quiet','enemies')],maxDurationMs:2500});
assert.ok(!withoutCast.events.some(e=>e.abilityId==='owner:UNIT_005:assist'),'Lantern Wisp should not waste the interrupt without a cast');
const heavyEnemy={...actor('bulky','enemies'),stats:{...enemy.stats,maxHp:100000}};
const briar=buildOwnedCompanionCombatant(baseProgress('UNIT_004'),{mode:'companion_trial'});
const briarFight=simulateCombat({seed:'briar-exposes-target',players:[briar],enemies:[heavyEnemy],maxDurationMs:2500});
assert.ok(briarFight.events.some(e=>e.type==='status_apply'&&e.statusTag==='damage_taken'&&e.actorId==='UNIT_004'),'Briar vulnerability must reach real combat');
const twoTargets=simulateCombat({seed:'briar-strike-and-mark-same-target',players:[briar],enemies:[
 {...actor('enemy-a','enemies'),stats:{...enemy.stats,maxHp:50000}},
 {...actor('enemy-b','enemies'),stats:{...enemy.stats,maxHp:50000}},
],maxDurationMs:100});
const briarHit=twoTargets.events.find(e=>e.abilityId==='UNIT_004_ACTIVE'&&e.type==='damage');
const briarMark=twoTargets.events.find(e=>e.abilityId==='UNIT_004_ACTIVE'&&e.type==='status_apply');
assert.ok(briarHit&&briarMark,'Briar Charge must deal damage and mark the enemy');
assert.equal(briarHit!.targetId,briarMark!.targetId,'Briar Charge must expose the same enemy it strikes');

assert.equal(buildOwnedCompanionCombatant(baseProgress('UNIT_011'),{mode:'companion_trial'}).abilities[0].target,'current_target','Memory Command must be offensive in Trials');
assert.ok(buildOwnedCompanionCombatant(baseProgress('UNIT_003'),{mode:'companion_trial'}).abilities[0].effects.some(e=>e.kind==='hot'),'Silver Current regen must work in Trials');
assert.ok(buildOwnedCompanionCombatant(baseProgress('UNIT_008'),{mode:'companion_trial'}).abilities[0].effects.some(e=>e.kind==='cleanse'),'Dawnwing cleanse must work in Trials');

assert.equal(assist('UNIT_008').target,'lowest_hp_ally_with_dot','Dawnwing assist must prioritize an ally suffering a DoT');
assert.equal(buildOwnedCompanionCombatant(baseProgress('UNIT_008'),{mode:'companion_trial'}).abilities[0].target,'lowest_hp_ally_with_dot','Dawnwing Trial targeting must prefer an afflicted ally');
const dawnTrial=buildOwnedCompanionCombatant(baseProgress('UNIT_008'),{mode:'companion_trial'});
const testDawn:CombatantDefinition={...dawnTrial,basicAttackMs:99999,abilities:[{...dawnTrial.abilities[0],cooldownMs:100}]};
const testTank:CombatantDefinition={...actor('healthy-tank','players'),role:'tank',basicAttackMs:99999};
const injured:CombatantDefinition={...actor('injured-ally','players'),basicAttackMs:99999};
const poisonEnemy:CombatantDefinition={...actor('poison-caster','enemies'),basicAttackMs:99999,stats:{...enemy.stats,maxHp:100000},abilities:[{
 id:'poison_dot',name:'Poison',priority:99,cooldownMs:10000,castTimeMs:0,target:'current_target',
 effects:[{kind:'dot',flat:1,tickMs:500,durationMs:3000,tag:'poison'}],
}]};
const emergency=simulateCombat({seed:'dawnwing-afflicted-priority',players:[testTank,injured,testDawn],enemies:[poisonEnemy],maxDurationMs:600,
 initialPlayerState:{'injured-ally':{hp:30,downed:false,cooldownRemainingMs:{},basicAttackRemainingMs:99999}},
});
assert.ok(emergency.events.some(e=>e.type==='status_apply'&&e.abilityId==='poison_dot'&&e.targetId==='healthy-tank'),'Enemy must apply the test DoT to the healthy tank');
assert.ok(emergency.events.some(e=>e.type==='status_remove'&&e.abilityId==='UNIT_008_ACTIVE'&&e.targetId==='healthy-tank'&&e.statusKind==='dot'),'Dawnwing must cleanse the poisoned ally, not waste the cleanse on a different low-HP ally');



const ownedAssist=(progress:OwnedCompanionSnapshot)=>applyCharacterCompanionAssist({...actor('owner','players'),basicAttackCoeff:.65,classId:'WAYFINDER'},progress);
/** 2.0.6: one signature Technique per companion. Isolate it by moving Bond 6 to
 * Bond 7 with the Bond trait still locked — only the Technique unlock changes. */
const locked=(id:string):OwnedCompanionSnapshot=>({...baseProgress(id),ascensionTier:1,bondLevel:6,bondTraitUnlocked:false});
const unlocked=(id:string):OwnedCompanionSnapshot=>({...locked(id),bondLevel:7});
const names=new Set<string>();
for(let i=1;i<=12;i++){
 const id=`UNIT_${String(i).padStart(3,'0')}`;
 const choices=companionTechniques(id);
 assert.equal(choices.length,1,`${id}: exactly one signature Technique`);
 assert.equal(choices[0].id,companionSignatureTechnique(id)?.id,`${id}: signature Technique must be the only one`);
 assert.ok(!names.has(choices[0].name),`${id}: no generic duplicated Technique labels`);
 names.add(choices[0].name);
 assert.ok(choices[0].effects.length>0&&choices[0].effects.some(e=>e.value!==0),`${id}: Technique must carry a real effect`);
 assert.ok(!activeCompanionTechnique(locked(id)),`${id}: Technique applied before its unlock`);
 assert.equal(activeCompanionTechnique(unlocked(id))?.id,choices[0].id,`${id}: Technique did not apply on unlock`);
 const off=buildOwnedCompanionCombatant(locked(id),{mode:'companion_trial'});
 const on=buildOwnedCompanionCombatant(unlocked(id),{mode:'companion_trial'});
 assert.notEqual(JSON.stringify({stats:off.stats,ability:off.abilities[0]}),JSON.stringify({stats:on.stats,ability:on.abilities[0]}),`${id}: Technique must change actual gameplay`);
}
// Flicker Sense is the Wisp's surviving Technique: real Haste and a sooner interrupt.
const earlyWisp=ownedAssist(unlocked('UNIT_005')),lockedWisp=ownedAssist(locked('UNIT_005'));
assert.ok(earlyWisp.stats.haste>lockedWisp.stats.haste,'Flicker Sense should improve actual Haste');
assert.ok(earlyWisp.abilities.at(-1)!.cooldownMs<lockedWisp.abilities.at(-1)!.cooldownMs,'Flicker Sense should actually interrupt sooner');
const trialTech=buildOwnedCompanionCombatant(unlocked('UNIT_005'),{mode:'companion_trial'});
assert.ok(trialTech.stats.haste>buildOwnedCompanionCombatant(locked('UNIT_005'),{mode:'companion_trial'}).stats.haste,'Technique haste must affect standalone Trial simulation');
assert.ok(trialTech.abilities[0].aiCondition==='target_casting','Technique changes must never turn an interrupt into a wasted cast');


/** One enemy, one mark, one strike: identical seed and target selection.
 * A harmless buff and a harmful debuff use the same modifier tag/value, so the
 * only difference is whether Echo's attack sees a pre-existing debuff. */
const echoAttack:CombatantDefinition={...actor('echo','players'),abilities:[{id:'echo_combo',name:'Echo Combo',cooldownMs:3000,castTimeMs:0,target:'current_target',priority:1,effects:[{kind:'damage',coeff:1,bonusVsDebuffed:.12}]}]};
function echoMarkProbe(kind:'buff'|'debuff'){
 const opener:CombatantDefinition={...actor('opener','players'),abilities:[{id:'mark',name:'Mark',cooldownMs:3000,castTimeMs:0,target:'current_target',priority:1,effects:[{kind,value:.04,durationMs:3000,tag:'crit_taken'}]}]};
 const result=simulateCombat({seed:'echo-mark-same-rng',players:[opener,echoAttack],enemies:[{...actor('target','enemies'),stats:{...enemy.stats,maxHp:100000}}],maxDurationMs:100});
 return result.events.find(e=>e.type==='damage'&&e.abilityId==='echo_combo')?.amount??0;
}
const unmarkedEcho=echoMarkProbe('buff'),markedEcho=echoMarkProbe('debuff');
assert.ok(unmarkedEcho>0&&markedEcho>=unmarkedEcho*1.115,`Echo requires an existing enemy debuff: ${unmarkedEcho} vs ${markedEcho}`);

// Memory Command must make critical strikes more likely in a real deterministic
// combat simulation. A harmless mark preserves the same RNG calls as the real
// mark, isolating the marked target's crit modifier.
const critProbe=(markCritical:boolean)=>{
 let critical=0;
 for(let sample=0;sample<48;sample++){
  const markerActor:CombatantDefinition={...actor('memory','players'),basicAttackMs:99999,abilities:[{
   id:'memory_mark',name:'Memory Mark',priority:50,cooldownMs:12000,castTimeMs:0,target:'current_target',
   effects:[{kind:'debuff',value:.03,durationMs:6000,tag:markCritical?'crit_taken':'noncritical_control'}],
  }]};
  const striker:CombatantDefinition={...actor('striker','players'),basicAttackMs:99999,stats:{...player.stats,critChance:.1,critMultiplier:1.5},abilities:[{
   id:'critical_probe',name:'Critical Probe',priority:50,cooldownMs:300,castTimeMs:0,target:'current_target',
   effects:[{kind:'damage',coeff:1}],
  }]};
  const outcome=simulateCombat({seed:`memory-mark-crit-${sample}`,players:[markerActor,striker],enemies:[{...actor('dummy','enemies'),basicAttackMs:99999,stats:{...enemy.stats,maxHp:100000}}],maxDurationMs:2500});
  critical+=outcome.events.filter(e=>e.type==='damage'&&e.abilityId==='critical_probe'&&e.critical).length;
 }
 return critical;
};
const baselineCrits=critProbe(false),markedCrits=critProbe(true);
assert.ok(markedCrits>baselineCrits,`Memory Command crit window must affect real rolls: ${baselineCrits} -> ${markedCrits}`);

console.log('PASS actual execute damage, finite shield reflection, Trial and co-op signature effects and technique effects');
