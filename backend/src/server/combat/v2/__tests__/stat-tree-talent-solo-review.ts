/** Phase-boundary tests against the actual 2.0.5 graph, authority and adapter.
 * These synthetic observations are controlled QA, not measured combat balance.
 */
import assert from 'node:assert/strict';
import type {AbilityDefinition,ActivePeriodicEffect,CombatInput,CombatantDefinition,CombatantState,CombatEvent} from '../../types';
import type {ClassIdV2} from '../build-contract';
import {RESOURCE_BY_CLASS_V2,RESOURCE_CAP_V2} from '../class-resource-policy-v2';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation.generated';
import {MAJOR_TALENT_DRAFTS,majorTalentNodeId} from '../stat-tree-major-talent-draft';
import {authorizeTalentMitigationReview,issueTalentMitigationReviewAuthority,supportsTalentSoloReview} from '../stat-tree-talent-mitigation-review';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
const close=(a:number,b:number,label?:string)=>assert.ok(Math.abs(a-b)<1e-8,label??a+' != '+b);
const strike:AbilityDefinition={id:'strike',name:'Strike',cooldownMs:6000,castTimeMs:0,priority:10,target:'current_target',combatV2:{spend:'all',bonusPerStack:0},effects:[{kind:'damage',coeff:1,damageType:'physical'}]};
const other:AbilityDefinition={...strike,id:'other',name:'Other',combatV2:undefined,cooldownMs:10000,priority:1};
const nature:AbilityDefinition={...strike,id:'nature',name:'Nature',effects:[{kind:'damage',coeff:1,damageType:'nature'},{kind:'damage',coeff:1,damageType:'physical'}]};
const heal:AbilityDefinition={...strike,id:'heal',name:'Heal',target:'self',effects:[{kind:'heal',flat:400}]};
const debuff:AbilityDefinition={...strike,id:'debuff',name:'Debuff',combatV2:undefined,effects:[{kind:'debuff',tag:'damage_done',value:-.05,durationMs:5000}]};
const barrier:AbilityDefinition={...strike,id:'barrier',name:'Barrier',target:'self',combatV2:undefined,effects:[{kind:'shield',flat:100}]};
const dot:AbilityDefinition={...strike,id:'dot',name:'Dot',combatV2:undefined,cooldownMs:10000,effects:[{kind:'dot',coeff:.5,damageType:'shadow',tickMs:1000,durationMs:6000}]};
const stats={maxHp:5000,attackPower:100,healingPower:100,defense:0,accuracy:140000,evasion:0,critChance:.75,critMultiplier:1.5,haste:0};
function fixture(cls:ClassIdV2,abilities:AbilityDefinition[]=[]):CombatInput{
 const player:CombatantDefinition={id:'hero',classId:cls,team:'players',role:'damage',name:'Review hero',level:60,
  combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2[cls],specializationId:'review'},stats:{...stats},basicAttackMs:500,basicAttackCoeff:1,abilities:structuredClone(abilities)};
 const enemy:CombatantDefinition={id:'enemy',team:'enemies',role:'enemy',name:'Review enemy',level:60,
  stats:{...stats,maxHp:100000,attackPower:10,critChance:0,defense:300},basicAttackMs:1000,basicAttackCoeff:1,abilities:[]};
 return {seed:'talent-solo-qa',players:[player],enemies:[enemy],maxDurationMs:12000,tickMs:10};
}
function allocation(input:CombatInput,id:string){
 const classId=input.players[0].classId as ClassIdV2;
 return {encounterId:'qa-run',actorId:'hero',accountId:'qa',characterId:'qa-char',classId,level:60,revision:1,policyVersion:CONSTELLATION_POLICY_VERSION_V2,
  selectedNodeIds:statTreeRouteV2(statTreeV2(classId),new Set<string>(),id)};
}
function actor(definition:CombatantDefinition):CombatantState{
 return {definition,hp:definition.stats.maxHp,shield:0,alive:true,downed:false,threat:{},cooldownReadyAt:{},nextBasicAt:0,periodic:[],modifiers:[],damageDone:0,healingDone:0,damageTaken:0,interrupts:0,triggeredPhases:[]};
}
function manual(cls:ClassIdV2,id:string){
 const input=fixture(cls,[strike,other,nature,heal,debuff,dot,barrier]),picked=allocation(input,cls+':'+id);
 const rt=authorizeTalentMitigationReview(input,issueTalentMitigationReviewAuthority(input,picked))!;
 const h=actor(input.players[0]),e=actor(input.enemies[0]),events:CombatEvent[]=[],cap=RESOURCE_CAP_V2[RESOURCE_BY_CLASS_V2[cls]];
 return {input,picked,rt,h,e,events,cap,begin:(at:number,id:string)=>rt.begin(at,h,id,events),finish:(id:string)=>rt.finish(h,id),
  spend:(at:number,a:AbilityDefinition,spent=cap,before=cap)=>rt.spend(at,h,a,spent,before,events),
  hit:(at:number,id:string,crit=false,element:'physical'|'nature'='physical')=>rt.hit(at,h,e,id,crit,element,events)};
}
{
 const q=manual('KNIFE_DANCER','0:b0n');
 q.begin(0,'strike');q.spend(0,strike);close(q.hit(0,'strike',true).crit,0,'same-action critical cannot consume charge');q.finish('strike');
 q.begin(100,'BASIC');close(q.hit(100,'BASIC').crit,0);q.finish('BASIC');
 q.begin(200,'BASIC');close(q.hit(200,'BASIC',true).crit,.08);close(q.hit(200,'BASIC',true).crit,0,'second hit cannot consume again');q.finish('BASIC');
 assert.equal(q.events.filter(e=>e.abilityId==='V2_MASTERY:KNIFE_DANCER:0:b0n').length,1);
}
{
 const q=manual('KNIFE_DANCER','0:b2m');
 q.begin(0,'strike');q.spend(0,strike,2);close(q.rt.penetration(q.h,q.e,'strike'),0);q.finish('strike');
 q.begin(100,'strike');q.spend(100,strike);close(q.rt.penetration(q.h,q.e,'strike'),.035);close(q.rt.penetration(q.h,q.e,'strike'),.035);q.finish('strike');
 q.begin(200,'BASIC');close(q.rt.penetration(q.h,q.e,'BASIC'),0);q.finish('BASIC');
}
{
 const q=manual('HEXWEAVER','0:b0n');
 q.begin(0,'strike');q.spend(0,strike);close(q.hit(0,'strike').damage,0);q.finish('strike');
 q.begin(100,'BASIC');close(q.hit(100,'BASIC').damage,.06);close(q.hit(100,'BASIC').damage,.06);q.finish('BASIC');
 q.begin(200,'BASIC');close(q.hit(200,'BASIC').damage,0);q.finish('BASIC');
}
{
 const q=manual('WAYFINDER','1:b0n');
 q.begin(0,'BASIC');q.hit(0,'BASIC');q.hit(0,'BASIC');close(q.rt.speed(q.h,0),.005);q.finish('BASIC');
 q.begin(1500,'BASIC');q.hit(1500,'BASIC');close(q.rt.speed(q.h,1500),.01);q.finish('BASIC');
 close(q.rt.speed(q.h,5500),0);close(q.rt.speed(q.e,1500),0);
}
{
 const q=manual('WAYFINDER','2:b2m');
 q.begin(0,'strike');q.spend(0,strike);q.finish('strike');
 q.begin(100,'BASIC');close(q.hit(100,'BASIC').damage,0);q.finish('BASIC');
 q.begin(200,'nature');close(q.hit(200,'nature',false,'physical').damage,0);close(q.hit(200,'nature',false,'nature').damage,.06);q.finish('nature');
 q.begin(300,'nature');close(q.hit(300,'nature',false,'nature').damage,0);q.finish('nature');
}
{
 const q=manual('WAYFINDER','2:b0n');
 q.begin(0,'BASIC');q.hit(0,'BASIC');q.finish('BASIC');
 q.begin(100,'nature');q.spend(100,nature,1);close(q.hit(100,'nature',false,'nature').damage,0);q.finish('nature');
 q.begin(200,'strike');q.spend(200,strike,1);close(q.hit(200,'strike').damage,.015);q.finish('strike');
}
{
 const q=manual('KNIFE_DANCER','1:b2m');
 q.h.cooldownReadyAt={other:10000,strike:12000};
 q.begin(1000,'strike');q.spend(1000,strike);assert.equal(q.h.cooldownReadyAt.other,9370);assert.equal(q.h.cooldownReadyAt.strike,12000);q.finish('strike');
}
{
 const q=manual('DREADGUARD','0:b0n');
 q.h.hp=2500;q.begin(0,'strike');q.spend(0,strike);assert.equal(q.h.hp,2625);assert.equal(q.h.healingDone,125);
 assert.equal(q.events.filter(e=>e.type==='heal'&&e.abilityId==='V2_MASTERY:DREADGUARD:0:b0n').length,1);
 assert.ok(!q.events.some(e=>e.type==='resource_gain'));q.finish('strike');
}
{
 const q=manual('DREADGUARD','0:b2m');
 q.h.hp=2500;q.begin(0,'heal');close(q.rt.healReceived(0,q.h,q.h,'heal',q.events),.03);close(q.rt.healReceived(0,q.h,q.e,'heal',q.events),0);q.finish('heal');
}
{
 const q=manual('DAWNKEEPER','1:b2m');
 q.h.hp=2000;q.begin(0,'heal');q.spend(0,heal);q.h.hp+=400;q.rt.healed(0,q.h,q.h,'heal',400,400,q.events);assert.equal(q.h.hp,2400);q.finish('heal');
 q.begin(100,'heal');q.h.hp+=400;q.rt.healed(100,q.h,q.h,'heal',400,400,q.events);assert.equal(q.h.hp,2832);q.finish('heal');
 assert.equal(q.h.healingDone,32);
}
{
 const q=manual('DREADGUARD','1:b0n');
 q.begin(0,'debuff');q.rt.debuff(0,q.h,q.e,'debuff',q.events);q.finish('debuff');
 q.rt.begin(100,q.e,'BASIC',q.events);close(q.rt.before(100,q.e,q.h,'BASIC'),.025);q.rt.finish(q.e,'BASIC');
 q.rt.begin(4000,q.e,'BASIC',q.events);close(q.rt.before(4000,q.e,q.h,'BASIC'),0);q.rt.finish(q.e,'BASIC');
}
{
 const q=manual('HEXWEAVER','1:b0n');
 const p:ActivePeriodicEffect={sourceId:'hero',effectId:'dot',kind:'dot',coeff:.5,flat:0,damageType:'shadow',nextTickAt:1000,expiresAt:6000,tickMs:1000};
 q.begin(0,'dot');q.rt.registerPeriodic(q.h,q.e,p);q.finish('dot');
 close(q.rt.periodicHit(1000,q.h,q.e,p,true,q.events),0);
 p.nextTickAt=2000;close(q.rt.periodicHit(2000,q.h,q.e,p,false,q.events),0);
 p.nextTickAt=3000;close(q.rt.periodicHit(3000,q.h,q.e,p,true,q.events),.02);
 close(q.rt.periodicHit(3000,q.h,q.e,p,true,q.events),0,'same application tick cannot repeat');
 const replacement={...p,nextTickAt:4000,expiresAt:9000};
 q.begin(3001,'dot');q.rt.registerPeriodic(q.h,q.e,replacement);q.rt.registerPeriodic(q.h,q.e,replacement);q.finish('dot');
 close(q.rt.periodicHit(4000,q.h,q.e,replacement,true,q.events),0);
 close(q.rt.periodicHit(4000,q.h,q.e,{...replacement},true,q.events),0,'unregistered object cannot proc');
}
{
 const q=manual('HEXWEAVER','2:b0n');
 q.begin(0,'strike');q.spend(0,strike);q.finish('strike');
 close(q.rt.availableShield(0,q.h),125);assert.equal(q.h.shield,0);
 close(q.rt.absorbTalent(1000,q.h,50,q.events),50);close(q.rt.availableShield(1000,q.h),75);
 assert.ok(!q.events.some(e=>e.type==='resource_gain'));
 q.rt.tick(5000,q.h,q.events);close(q.rt.availableShield(5000,q.h),0);assert.equal(q.h.shield,0);
}
{
 const q=manual('DAWNKEEPER','1:b0n');
 q.h.hp=4900;q.begin(0,'heal');q.h.hp+=100;q.rt.healed(0,q.h,q.h,'heal',400,100,q.events);q.finish('heal');
 close(q.rt.availableShield(0,q.h),30);assert.equal(q.h.shield,0);
}
{
 const q=manual('IRONWARDEN','0:b0n');
 q.begin(0,'barrier');q.h.shield=100;q.rt.nativeGrant(q.h,q.h,'barrier',100,0);q.finish('barrier');
 q.rt.begin(100,q.e,'BASIC',q.events);q.h.shield=50;q.rt.nativeAbsorbed(100,q.e,q.h,'BASIC',50,100,true,q.events);
 close(q.rt.before(100,q.e,q.h,'BASIC'),0);q.rt.finish(q.e,'BASIC');
 q.rt.begin(200,q.e,'BASIC',q.events);close(q.rt.before(200,q.e,q.h,'BASIC'),.04);q.rt.finish(q.e,'BASIC');
 const unknown=manual('IRONWARDEN','0:b0n');
 unknown.h.shield=100;unknown.rt.begin(100,unknown.e,'BASIC',unknown.events);
 unknown.h.shield=50;unknown.rt.nativeAbsorbed(100,unknown.e,unknown.h,'BASIC',50,100,true,unknown.events);unknown.rt.finish(unknown.e,'BASIC');
 unknown.rt.begin(200,unknown.e,'BASIC',unknown.events);close(unknown.rt.before(200,unknown.e,unknown.h,'BASIC'),0);unknown.rt.finish(unknown.e,'BASIC');
}
{
 const q=manual('BASTION','0:b0n');
 q.h.hp=4000;q.begin(0,'barrier');q.h.shield=100;q.rt.nativeGrant(q.h,q.h,'barrier',100,0);q.finish('barrier');
 q.rt.begin(100,q.e,'BASIC',q.events);q.h.shield=50;q.rt.nativeAbsorbed(100,q.e,q.h,'BASIC',50,100,true,q.events);q.rt.finish(q.e,'BASIC');assert.equal(q.h.hp,4000);
 q.rt.begin(200,q.e,'BASIC',q.events);q.h.shield=0;q.rt.nativeAbsorbed(200,q.e,q.h,'BASIC',50,50,true,q.events);q.rt.finish(q.e,'BASIC');assert.equal(q.h.hp,4075);
 assert.equal(q.h.healingDone,75); // Foundation Stones is the 1.5% Major, not its 3.5% Keystone proposal.
}
{
 const q=manual('IRONWARDEN','1:b2m');
 q.begin(0,'barrier');q.h.shield=100;q.rt.nativeGrant(q.h,q.h,'barrier',100,0);q.finish('barrier');
 q.rt.begin(100,q.e,'BASIC',q.events);q.h.shield=50;q.rt.nativeAbsorbed(100,q.e,q.h,'BASIC',50,100,true,q.events);q.rt.finish(q.e,'BASIC');
 q.begin(200,'BASIC');close(q.hit(200,'BASIC',true).crit,.07);q.finish('BASIC');
}
const supported=MAJOR_TALENT_DRAFTS.filter(r=>supportsTalentSoloReview(r.trigger,r.action));
assert.equal(supported.length,76);
for(const row of MAJOR_TALENT_DRAFTS){
 const input=fixture(row.classId),a=allocation(input,majorTalentNodeId(row));
 const chosen=new Set(a.selectedNodeIds);
 const allSupported=MAJOR_TALENT_DRAFTS.filter(r=>chosen.has(majorTalentNodeId(r))).every(r=>supportsTalentSoloReview(r.trigger,r.action));
 if(allSupported)assert.ok(issueTalentMitigationReviewAuthority(input,a),row.name);
 else assert.throws(()=>issueTalentMitigationReviewAuthority(input,a),/unsupported_selection/);
}
const scope=fixture('KNIFE_DANCER');
assert.throws(()=>issueTalentMitigationReviewAuthority(scope,allocation(scope,'KNIFE_DANCER:0:k')),/keystone_requires_gem_review/);
const ally=fixture('BASTION');
assert.throws(()=>issueTalentMitigationReviewAuthority(ally,allocation(ally,'BASTION:2:b0n')),/unsupported_selection/);
const gem=fixture('KNIFE_DANCER');gem.players[0].effectGems=[{familyId:'effect2_momentum',copies:1,resonance:1,totalValue:.05}];
assert.throws(()=>issueTalentMitigationReviewAuthority(gem,allocation(gem,'KNIFE_DANCER:0:b0n')),/actor_or_gem_scope/);
console.log('PASS: solo adapter action phases, 81 selection fences, critical charges, nature, spend, speed, healing, debuff and periodic identity');

// Matched actual-engine cases (same inputs/seeds, no gem or live data).
function matched(cls:ClassIdV2,id:string,abilities:AbilityDefinition[]){
 const input=fixture(cls,abilities),a=allocation(input,cls+':'+id),original=JSON.stringify(input);
 const baseline=simulateCombatWithServerAuthoritiesV2(input,{});
 const authority=issueTalentMitigationReviewAuthority(input,a);
 const actual=simulateCombatWithServerAuthoritiesV2(input,{talentMitigationReview:authority});
 assert.deepEqual(actual,simulateCombatWithServerAuthoritiesV2(input,{talentMitigationReview:authority}));
 assert.deepEqual(baseline,simulateCombatWithServerAuthoritiesV2(input,{}));assert.equal(JSON.stringify(input),original);
 return {baseline,actual};
}
{
 const {baseline,actual}=matched('WAYFINDER','1:b0n',[]);
 const hits=(r:typeof actual)=>r.events.filter(e=>e.type==='damage'&&e.actorId==='hero'&&e.abilityId==='BASIC');
 const a=hits(actual),b=hits(baseline);
 assert.ok(a.length>=b.length);assert.ok(a.some((e,i)=>i>0&&i<b.length&&e.atMs<b[i].atMs),'Speed shortens actual cadence');
 assert.ok(actual.events.some(e=>e.abilityId==='V2_MASTERY:WAYFINDER:1:b0n'));
}
{
 const {baseline,actual}=matched('KNIFE_DANCER','0:b0n',[strike]);
 assert.ok(actual.events.some(e=>e.type==='resource_spend'&&e.resourceBefore===5),'native full spender reached');
 assert.ok(actual.events.some(e=>e.abilityId==='V2_MASTERY:KNIFE_DANCER:0:b0n'),'critical charge consumed');
 assert.ok(actual.players[0].damageDone>baseline.players[0].damageDone);
}
{
 const {baseline,actual}=matched('HEXWEAVER','1:b0n',[dot]);
 const ticks=(r:typeof actual)=>r.events.filter(e=>e.type==='dot_tick'&&e.actorId==='hero'&&e.abilityId==='dot');
 const a=ticks(actual),b=ticks(baseline);
 assert.ok(a.length>=3);assert.equal(a.length,b.length);assert.equal(a[0].amount,b[0].amount);
 assert.ok(a.slice(1).some((e,i)=>e.amount!>b[i+1].amount!),'later tick receives ramp');
}
{
 const {baseline,actual}=matched('HEXWEAVER','2:b0n',[strike,dot]);
 const grants=actual.events.filter(e=>e.type==='shield'&&e.abilityId==='V2_MASTERY:HEXWEAVER:2:b0n');
 assert.ok(grants.length>0,'actual spend generated a talent barrier');
 assert.ok(actual.events.some(e=>e.detail?.startsWith('private_qa_mastery:barrier:absorbed:')),'actual enemy damage consumed the barrier');
 assert.ok(actual.players[0].damageTaken<baseline.players[0].damageTaken);
 assert.ok(!actual.events.some(e=>e.type==='resource_gain'&&e.abilityId?.startsWith('V2_MASTERY:')));
}
console.log('PASS: matched private engine speed, full-spend crit, periodic damage and barrier absorption');
