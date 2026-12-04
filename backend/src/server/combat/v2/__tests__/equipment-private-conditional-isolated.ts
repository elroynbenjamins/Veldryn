/** Minimal adapter boundary fixtures, not minted equipment or combat balance. */
import {strict as assert} from 'node:assert';
import {issueEq2PrivateHitQaV22,authorizeEq2PrivateHitQaV22,RARE_STANDALONE_TRAITS_RELEASED,type Eq2PrivateHitIdV22} from '../equipment-private-hit-qa-v22';
import {simulateCombat} from '../../engine-v2-review';
import type {CombatantDefinition,CombatInput} from '../../types';
import {runPrivateConditionalBoundaries,runPrivateSupportBoundaries} from './equipment-private-conditional-boundaries';
const stats={maxHp:1000,attackPower:100,healingPower:100,defense:100,accuracy:1000,evasion:0,critChance:0,critMultiplier:1.5,haste:0};
const boss:CombatantDefinition={id:'QA_BOUNDARY_ENEMY',name:'QA boundary enemy',team:'enemies',role:'enemy',level:20,boss:true,stats,basicAttackMs:2000,basicAttackCoeff:1,abilities:[]};
const ravager:CombatantDefinition={...boss,id:'QA_EQ2_RAVAGER_BOUNDARY',name:'QA Ravager',boss:false,team:'players',role:'damage',classId:'RAVAGER',
 combatV2:{version:2,resource:'fury',specializationId:'qa-ravager'}};
const ironwarden:CombatantDefinition={...boss,id:'QA_EQ2_IRONWARDEN_BOUNDARY',name:'QA Ironwarden',boss:false,team:'players',role:'tank',classId:'IRONWARDEN',
 combatV2:{version:2,resource:'guard',specializationId:'qa-ironwarden'}};
runPrivateConditionalBoundaries(ravager,ironwarden,boss);

const healer:CombatantDefinition={...ironwarden,id:'QA_EQ2_DAWNKEEPER_BOUNDARY',classId:'DAWNKEEPER',role:'support',name:'QA Dawnkeeper',
 combatV2:{version:2,resource:'radiance',specializationId:'qa-dawnkeeper'}};
const stonecaller:CombatantDefinition={...ironwarden,id:'QA_EQ2_STONECALLER_BOUNDARY',classId:'STONECALLER',role:'support',name:'QA Stonecaller',
 stats:{...stats,maxHp:1400},combatV2:{version:2,resource:'resonance',specializationId:'qa-stonecaller'}};
runPrivateSupportBoundaries(healer,stonecaller,ironwarden,{...ravager,stats:{...ravager.stats,maxHp:1200}},boss);

// Exercise the real launch-player display-name identity without relaxing scope.
runPrivateSupportBoundaries({...healer,classId:'Dawnkeeper'},
 {...stonecaller,classId:'Stonecaller'},ironwarden,ravager,boss);
for(const classId of ['Stonecaller','dawnkeeper','IRONWARDEN',undefined]){
 const wrong={...healer,classId};
 assert.throws(()=>issueEq2PrivateHitQaV22({seed:'QA_V28_WRONG_CLASS',players:[wrong],enemies:[boss]},
  wrong.id,['eq2_t4_brightweave:4'],()=>true),/fixture_scope/);
}

/** Exact standalone blueprint trait fixtures. Actual balance remains separate. */
assert.equal(RARE_STANDALONE_TRAITS_RELEASED,false);
const rareTank={...ironwarden,level:45},rareDamage={...ravager,level:45},rareSupport={...healer,level:45};
const rareRuntime=(actor:CombatantDefinition,id:Eq2PrivateHitIdV22)=>{
 const input={seed:'QA_RARE_STANDALONE',players:[actor],enemies:[boss]};
 const token=issueEq2PrivateHitQaV22(input,actor.id,[id],()=>true);
 return authorizeEq2PrivateHitQaV22(input,token)!;
};
const incoming=(now:number)=>({now,actorId:boss.id,targetId:rareTank.id,abilityId:'BASIC',originalEnemyAbility:true,direct:true,physical:true,nontrue:true,sourceAlive:true,targetAlive:true,targetHp:500,targetMaxHp:1000,shield:0,raw:100});
{
 const r=rareRuntime(rareTank,'EQ2_RARE_T2_IRONROOT_GUARD'),e=incoming(1000);
 assert.equal(r.afterShieldHit(e,80),undefined);
 r.beforeIncomingHit(e);r.absorbShield(e,100);r.afterIncomingHit(e,80);
 const grant=r.afterShieldHit(e,80);assert.equal(grant?.amount,30);assert.equal(grant?.expiresAt,7000);
 assert.equal(r.afterShieldHit(e,80),undefined);
 assert.equal(r.shieldAvailable(rareTank.id,1000),0);assert.equal(r.shieldAvailable(rareTank.id,1001),30);
 const hit=incoming(2000);r.beforeIncomingHit(hit);assert.equal(r.absorbShield(hit,100)?.amount,30);assert.equal(r.absorbShield(hit,100),undefined);
}
{
 const r=rareRuntime(rareTank,'EQ2_RARE_T4_STEADFAST_ANCHOR'),e=incoming(1000);
 r.beforeIncomingHit(e);assert.deepEqual(r.afterIncomingHit(e,80),['EQ2_RARE_T4_STEADFAST_ANCHOR']);
 assert.equal(r.beforeIncomingHit(incoming(1000)).reductionPct,0);
 assert.equal(r.beforeIncomingHit({...incoming(2000),direct:false}).reductionPct,0);
 assert.equal(r.beforeIncomingHit(incoming(2001)).reductionPct,6);assert.equal(r.beforeIncomingHit(incoming(2002)).reductionPct,0);
}
const outgoing=(now:number)=>({now,actorId:rareDamage.id,targetId:boss.id,abilityId:'AUTHORED_SKILL',originalClassAbility:true,direct:true,physical:true,nontrue:true,sourceAlive:true,targetAlive:true,targetHp:450,targetMaxHp:1000,shield:0,raw:100});
{
 const r=rareRuntime(rareDamage,'EQ2_RARE_T3_MIRAGE_PRECISION');
 assert.equal(r.beforeDirectHit({...outgoing(1000),targetHp:500}).bonusPct,0);
 assert.equal(r.beforeDirectHit({...outgoing(1000),abilityId:'BASIC'}).bonusPct,0);
 assert.equal(r.beforeDirectHit(outgoing(1000)).bonusPct,5);assert.equal(r.beforeDirectHit(outgoing(18999)).bonusPct,0);
 assert.equal(r.beforeDirectHit(outgoing(19000)).bonusPct,5);
}
{
 const r=rareRuntime(rareDamage,'EQ2_RARE_T4_SPELLTHREAD_ECHO');
 const hit=(now:number)=>{const e=outgoing(now);const result=r.beforeDirectHit(e);const earned=r.afterDirectHit(e,100);return {result,earned};};
 assert.deepEqual(hit(1000).earned,[]);assert.deepEqual(hit(2000).earned,['EQ2_RARE_T4_SPELLTHREAD_ECHO']);
 assert.equal(hit(2000).result.bonusPct,0);assert.equal(hit(3000).result.bonusPct,7);assert.equal(hit(4000).result.bonusPct,0);
}
const healing=(now:number)=>({now,actorId:rareSupport.id,targetId:rareSupport.id,abilityId:'AUTHORED_HEAL',originalClassHeal:true,direct:true,sourceAlive:true,targetAlive:true,targetHpBefore:500,targetMaxHp:1000,actualHeal:100});
{
 const r=rareRuntime(rareSupport,'EQ2_RARE_T2_WOODLAND_MENDING');
 assert.deepEqual(r.afterSupportHeal({...healing(1000),actualHeal:0}),[]);
 const e=healing(1000);assert.equal(r.afterSupportHeal(e)[0]?.channel,'defense');
 assert.deepEqual(r.afterSupportHeal(e),[]);assert.equal(r.timedStat(rareSupport.id,1001,'defense').pct,2.5);assert.equal(r.timedStat(rareSupport.id,6000,'defense').pct,0);
}
{
 const r=rareRuntime(rareSupport,'EQ2_RARE_T3_AMBERGLASS_WARD');
 assert.deepEqual(r.afterSupportHeal({...healing(1000),abilityId:'GEM_HEAL'}),[]);
 const g=r.afterSupportHeal(healing(1000))[0];assert.ok(g?.channel==='shield'&&g.amount===30);
 assert.equal(r.shieldAvailable(rareSupport.id,1001),30);assert.equal(r.shieldAvailable(rareSupport.id,7000),0);
}
for(const [actor,item] of [[rareTank,'EQ2_RARE_T3_MIRAGE_PRECISION'],[{...rareTank,level:1},'EQ2_RARE_T2_IRONROOT_GUARD'],[{...rareTank,classId:'RAVAGER'},'EQ2_RARE_T2_IRONROOT_GUARD']] as const){
 assert.throws(()=>rareRuntime(actor,item),/fixture_scope/);
}
console.log('PASS: six provisional standalone rare traits; role/wear gates, cooldowns, no recursive procs, timed expiration and receipt boundaries');

/** Full private-engine smoke, not a balance result. Synthetic gear/enemy
 * keep the trigger reachable; no production ownership or equip authority. */
const damageSkill={id:'QA_RARE_STRIKE',name:'QA strike',priority:100,cooldownMs:1600,castTimeMs:0,target:'current_target' as const,effects:[{kind:'damage' as const,coeff:1.6,damageType:'physical' as const}]};
const healSkill={id:'QA_RARE_MEND',name:'QA mend',priority:100,cooldownMs:1800,castTimeMs:0,target:'self' as const,effects:[{kind:'heal' as const,coeff:2.5}]};
const damageActor={...rareDamage,stats:{...rareDamage.stats,maxHp:3000,attackPower:160,defense:100},abilities:[damageSkill]};
const tankActor={...rareTank,stats:{...rareTank.stats,maxHp:2000,attackPower:50,defense:80},abilities:[]};
const healActor={...rareSupport,stats:{...rareSupport.stats,maxHp:2000,healingPower:250,attackPower:40,defense:80},abilities:[healSkill]};
const damageFoe={...boss,boss:false,stats:{...stats,maxHp:2400,defense:10,attackPower:1},basicAttackCoeff:0};
const tankFoe={...boss,boss:false,stats:{...stats,maxHp:10000,defense:50,attackPower:270},basicAttackMs:2000,basicAttackCoeff:1};
const fixtures:readonly {actor:CombatantDefinition;enemy:CombatantDefinition;id:Eq2PrivateHitIdV22;detail:string}[]=[
 {actor:tankActor,enemy:tankFoe,id:'EQ2_RARE_T2_IRONROOT_GUARD',detail:'private_qa_shield_granted'},
 {actor:tankActor,enemy:tankFoe,id:'EQ2_RARE_T4_STEADFAST_ANCHOR',detail:'private_qa_defense_earned'},
 {actor:damageActor,enemy:damageFoe,id:'EQ2_RARE_T3_MIRAGE_PRECISION',detail:'private_qa_current_hit_only'},
 {actor:damageActor,enemy:damageFoe,id:'EQ2_RARE_T4_SPELLTHREAD_ECHO',detail:'private_qa_current_hit_only'},
 {actor:healActor,enemy:tankFoe,id:'EQ2_RARE_T2_WOODLAND_MENDING',detail:'private_qa_support_defense_earned'},
 {actor:healActor,enemy:tankFoe,id:'EQ2_RARE_T3_AMBERGLASS_WARD',detail:'private_qa_shield_granted'},
];
for(const f of fixtures){
 const input:CombatInput={seed:'QA_RARE_ENGINE_'+f.id,players:[f.actor],enemies:[f.enemy],maxDurationMs:40000};
 const baseline=simulateCombat(input);
 const token=issueEq2PrivateHitQaV22(input,f.actor.id,[f.id],()=>true);
 const run=simulateCombat(input,undefined,undefined,undefined,token);
 assert.deepEqual(run,simulateCombat(input,undefined,undefined,undefined,token),'Rare trait engine replay '+f.id);
 assert.ok(run.events.some(e=>e.type==='equipment_trait_trigger'&&e.abilityId?.includes(f.id)&&e.detail===f.detail),'No engine trait trigger '+f.id);
 assert.ok(!baseline.events.some(e=>e.type==='equipment_trait_trigger'&&e.abilityId?.includes(f.id)),'Trait leaked into default combat');
 assert.ok(run.events.every(e=>!e.abilityId?.includes(f.id)||e.type==='equipment_trait_trigger'),'Trait created a recursive hit or heal');
}
console.log('PASS: six rare standalone trait engine smoke cases and no-authority parity');
