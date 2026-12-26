import assert from 'node:assert/strict';
import {launchPlayer} from '../../combat/content/launch-combat';
import {simulateCombatWithServerAuthoritiesV2} from '../../combat/engine';
import {issuePartyEventTargetAuthorityV1,readPartyEventMitigationV1,PARTY_EVENT_FORMATION_ENEMY_IDS} from '../../combat/v2/party-event-target-authority-v1';
import {PARTY_EVENT_MITIGATION_POLICY_V1 as policy,type PartyEventMitigationStatsV1} from '../party-event-mitigation-v1';
import type {AbilityDefinition,CombatantDefinition,CombatInput,DamageType} from '../../combat/types';
const roles={PARTY_EVENT_BOSS:'boss',PARTY_EVENT_GUARD_1:'fighter',PARTY_EVENT_GUARD_2:'ranger'} as const;
const stat=(ward:number,penetration:number):PartyEventMitigationStatsV1=>({policy,ward,penetration});
const ability=(kind:'damage'|'dot',damageType:DamageType,target:AbilityDefinition['target']):AbilityDefinition=>({id:'QA_HIT',name:'QA Hit',priority:10,cooldownMs:99999,castTimeMs:0,target,effects:[{kind,damageType,coeff:1.0,...(kind==='dot'?{durationMs:3000,tickMs:1000,tag:'QA_DOT'}:{})}]});
const meta=(wardPp:number,penetrationPp:number)=>({version:2 as const,resource:'focus' as const,specializationId:'QA_ONLY',equipmentEffects:{wardPp,penetrationPp,accuracyPp:0,evasionPp:0,shieldStrengthPct:0,hexPotencyPct:0}});
function fixture(kind:'damage'|'dot',type:DamageType,mode:'incoming'|'outgoing',selected:boolean,enemyWard=0):CombatInput{
 const players=['Wayfinder','Dawnkeeper'].map((name,i)=>{const a=launchPlayer(name,25);return {...a,id:'p'+i,stats:{...a.stats,maxHp:100000,accuracy:99999,evasion:0,critChance:0,attackPower:1000},abilities:mode==='outgoing'&&i===0?[ability(kind,type,'current_target')]:[],basicAttackMs:99999,...(i===0&&selected?{combatV2:meta(.85,.90),tags:['combat-v2']}:{} )};});
 const enemies=PARTY_EVENT_FORMATION_ENEMY_IDS.map((id,i):CombatantDefinition=>({id,name:id,team:'enemies',role:'enemy',boss:i===0,level:25,stats:{maxHp:100000,attackPower:1000,healingPower:1,defense:800,accuracy:99999,evasion:0,critChance:0,critMultiplier:1.5,haste:0},basicAttackMs:99999,basicAttackCoeff:0,abilities:mode==='incoming'&&i===0?[ability(kind,type,'all_enemies')]:[],...(i===0&&enemyWard>0?{combatV2:meta(enemyWard,0)}:{})}));
 return {seed:'party-mitigation-channel',players,enemies,maxDurationMs:5000};
}
function run(input:CombatInput,stats:PartyEventMitigationStatsV1){
 const grant=issuePartyEventTargetAuthorityV1(input,'boss_first',roles,{p0:stats,p1:stat(0,0)});
 assert.throws(()=>readPartyEventMitigationV1(grant),/invalid_target_authority/);
 const result=simulateCombatWithServerAuthoritiesV2(input,{partyEventTargetOrder:grant});
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(input,{partyEventTargetOrder:grant}),/invalid_target_authority/);
 return result;
}
function amounts(input:CombatInput,stats:PartyEventMitigationStatsV1,mode:'incoming'|'outgoing'){
 const hits=run(input,stats).events.filter(e=>(e.type==='damage'||e.type==='dot_tick')&&e.abilityId==='QA_HIT'&&(mode==='incoming'?e.targetId==='p0':e.actorId==='p0')).map(e=>e.amount!);
 assert.ok(hits.length&&hits.every(n=>n>0),JSON.stringify({input,hits}).slice(0,300));return hits;
}
const near=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<.02,`${actual} != ${expected}`);
for(const selected of [false,true])for(const kind of ['damage','dot'] as const)for(const type of ['physical','arcane','true'] as const){
 const incoming=fixture(kind,type,'incoming',selected);
 const baseline=amounts(incoming,stat(0,0),'incoming'),warded=amounts(incoming,stat(.40,0),'incoming');
 assert.equal(warded.length,baseline.length);
 for(let i=0;i<baseline.length;i++)near(warded[i],baseline[i]*(type==='arcane'?.60:1));
 const outgoing=fixture(kind,type,'outgoing',selected),noPen=amounts(outgoing,stat(0,0),'outgoing'),pen=amounts(outgoing,stat(0,.50),'outgoing');
 assert.equal(pen.length,noPen.length);
 for(let i=0;i<pen.length;i++)if(type==='true')near(pen[i],noPen[i]);else assert.ok(pen[i]>noPen[i]);
 if(type==='arcane'&&selected){
  const wardedTarget=amounts(fixture(kind,type,'outgoing',selected,.40),stat(0,.50),'outgoing');
  for(let i=0;i<pen.length;i++)near(wardedTarget[i],pen[i]*.80);
 }
}
const input=fixture('damage','arcane','incoming',false);
assert.throws(()=>issuePartyEventTargetAuthorityV1(input,'boss_first',roles,{p0:stat(.1,.1)}),/invalid_mitigation_snapshot/);
assert.throws(()=>issuePartyEventTargetAuthorityV1(input,'boss_first',roles,{p0:stat(NaN,.1),p1:stat(0,0)}),/invalid_mitigation_snapshot/);
const grant=issuePartyEventTargetAuthorityV1(input,'boss_first',roles,{p0:stat(.1,.1),p1:stat(0,0)});
assert.throws(()=>simulateCombatWithServerAuthoritiesV2({...input},{partyEventTargetOrder:grant}),/invalid_target_authority/);
console.log('PASS B exact-input Ward/penetration: magical direct + DoT, physical defense only, true untouched, default + selected actor, no duplicate compiled gear, invalid/unowned/replay authority rejected');
