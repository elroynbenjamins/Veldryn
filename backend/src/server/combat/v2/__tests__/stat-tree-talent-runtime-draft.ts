import {CANDIDATE_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
import assert from 'node:assert/strict';
import type {ClassIdV2} from '../build-contract';
import {statTreeV2,statTreeRouteV2} from '../stat-tree-constellation.generated';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAuthorityDraft} from '../stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,talentGemHeadroomDraft,type TalentEventDraft} from '../stat-tree-talent-runtime-draft';

import {TALENT_CHANNEL_CAPS,talentSynergyTotalDraft} from '../stat-tree-talent-synergy-draft';

const input=(classId:ClassIdV2,selectedNodeIds:readonly string[])=>({
 encounterId:'encounter-1',actorId:'hero',accountId:'account',characterId:'character',
 classId,level:60,revision:7,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds,
});
/** Exact 12-point connected allocation: six trunk nodes, a five-node branch
 * including its first Major, and the Keystone. No bridge counts.
 */
function invested(classId:ClassIdV2,path:number):string[]{
 const prefix=classId+':'+path+':';
 return ['t1','t2','t3','t4','t5','t6','b0a','b0b','b0c','b0n','b0f','k'].map(x=>prefix+x);
}
const token=(classId:ClassIdV2,path:number)=>issueTalentAuthorityDraft(input(classId,invested(classId,path)));
const run=(classId:ClassIdV2,path:number)=>createTalentRuntimeDraft(token(classId,path));
const hero={id:'hero',hp:500,maxHp:1000};
const event=(kind:TalentEventDraft['kind'],sequence:number,now:number,extra:Partial<TalentEventDraft>={}):TalentEventDraft=>({
 encounterId:'encounter-1',actorId:'hero',sourceId:'native_skill',origin:'native',
 kind,sequence,actionSequence:sequence,now,eligible:true,successful:true,hostile:true,
 owner:hero,abilityId:'native_skill',...extra,
});
assert.throws(()=>readTalentAuthorityDraft({} as TalentAuthorityDraft),/unissued_authority/);
assert.throws(()=>issueTalentAuthorityDraft({...input('IRONWARDEN',[]),policyVersion:'unknown'}),/identity_or_revision/);
const root=statTreeV2('IRONWARDEN').nodes.find(n=>n.root)!;
assert.throws(()=>issueTalentAuthorityDraft(input('IRONWARDEN',[root.id,root.id])),/node_identity/);
assert.throws(()=>issueTalentAuthorityDraft(input('IRONWARDEN',['WAYFINDER:0:t1'])),/node_identity/);
const under=statTreeRouteV2(statTreeV2('IRONWARDEN'),new Set(),'IRONWARDEN:0:k',false);
assert.throws(()=>issueTalentAuthorityDraft(input('IRONWARDEN',under)),/mastery_investment/);
assert.equal(readTalentAuthorityDraft(token('IRONWARDEN',2)).talents.length,2);
assert.equal(run('IRONWARDEN',2).projection(10000,0)[0].amount,.06);
assert.equal(run('KNIFE_DANCER',0).projection(0,1)[0].amount,.15);

// Attack stacks: duplicate observations, duplicate cast identities, secondary
// sources, foreign encounters, and cooldown windows must not build stacks.
const speed=run('WAYFINDER',1);
assert.equal(speed.dispatch(event('direct_hit',1,0))[0].amount,.01);
assert.deepEqual(speed.dispatch(event('direct_hit',1,0)),[]);
assert.deepEqual(speed.dispatch(event('direct_hit',2,1000,{actionSequence:1})),[]);
assert.deepEqual(speed.dispatch(event('direct_hit',3,1000,{origin:'gem'})),[]);
assert.deepEqual(speed.dispatch(event('direct_hit',4,1000,{encounterId:'foreign'})),[]);
assert.deepEqual(speed.dispatch(event('direct_hit',4,1000,{sourceId:'V2_MASTERY:fake'})),[]);
assert.equal(speed.dispatch(event('direct_hit',5,1000))[0].amount,.02);
assert.ok(Math.abs(speed.speedBonus(1000)-.0225)<1e-10,'Windrunner and Fleetstep both contribute');
assert.equal(speed.speedBonus(6000),0);

// Full Threads spend primes a later cast only, not the spending cast.
const arcane=run('HEXWEAVER',0);
assert.deepEqual(arcane.dispatch(event('resource_spend',1,0,{spent:4,resourceBefore:5})),[]);
assert.deepEqual(arcane.dispatch(event('offensive_cast',2,0)),[]);
assert.deepEqual(arcane.dispatch(event('resource_spend',3,10,{spent:5,resourceBefore:5})),[]);
assert.deepEqual(arcane.dispatch(event('offensive_cast',4,10,{actionSequence:3})),[]);
assert.equal(arcane.dispatch(event('offensive_cast',5,20))[0].amount,.14);
assert.deepEqual(arcane.dispatch(event('offensive_cast',6,30)),[]);
assert.deepEqual(arcane.dispatch(event('resource_spend',7,100,{spent:5,resourceBefore:5})),[]);
assert.deepEqual(arcane.dispatch(event('offensive_cast',8,110)),[]);
const expired=run('HEXWEAVER',0);
expired.dispatch(event('resource_spend',1,0,{spent:5,resourceBefore:5}));
assert.deepEqual(expired.dispatch(event('offensive_cast',2,8000)),[]);

// Periodic identity and tick-index dedup; refreshed application starts over.
const hex=run('HEXWEAVER',1);
assert.deepEqual(hex.dispatch(event('periodic_hit',1,0,{effectId:'dot-1',tickIndex:1})),[]);
assert.equal(hex.dispatch(event('periodic_hit',2,1000,{effectId:'dot-1',tickIndex:2}))[0].amount,.025);
assert.deepEqual(hex.dispatch(event('periodic_hit',3,1000,{effectId:'dot-1',tickIndex:2})),[]);
assert.deepEqual(hex.dispatch(event('periodic_hit',4,2000,{effectId:'dot-2',tickIndex:1})),[]);
assert.equal(hex.dispatch(event('periodic_hit',5,3000,{effectId:'dot-2',tickIndex:99}))[0].amount,.15);

// Overheal plans preserve separate sources for bounded channel resolution.
const dawn=run('DAWNKEEPER',1),ally={id:'ally',hp:1000,maxHp:1000};
const healed=event('effective_heal',1,0,{target:ally,allies:[ally],attemptedHeal:400,effectiveHeal:0});
const shields=dawn.dispatch(healed);
assert.equal(shields.length,2);assert.equal(shields[0].amount,80);assert.equal(shields[0].targetId,'ally');
assert.equal(shields[0].secondary,true);
assert.deepEqual(dawn.dispatch(event('effective_heal',2,1,{target:ally,allies:[ally],attemptedHeal:400,effectiveHeal:0})),[]);
assert.deepEqual(dawn.dispatch(event('effective_heal',3,10000,{target:ally,allies:[ally],attemptedHeal:400,effectiveHeal:0,origin:'talent'})),[]);
assert.deepEqual(dawn.dispatch(event('effective_heal',4,10000,{target:ally,attemptedHeal:400,effectiveHeal:0})),[]);

// Ally targeting uses health ratio and deterministic ID tie break, not order.
const bastion=run('BASTION',2),a={id:'a',hp:200,maxHp:1000},b={id:'b',hp:200,maxHp:1000};
const guard=bastion.dispatch(event('resource_spend',1,0,{spent:3,resourceBefore:3,allies:[b,a,hero]}));
assert.equal(guard.length,2);assert.ok(guard.every(row=>row.targetId==='a'));assert.equal(guard[0].amount,75);
const blood=run('DREADGUARD',0);
assert.equal(blood.dispatch(event('resource_spend',1,0,{spent:5,resourceBefore:5}))[0].amount,62);

// Fatal survival is once per encounter, never for a scripted defeat.
const ravager=run('RAVAGER',2),dead={id:'hero',hp:0,maxHp:1000};
assert.deepEqual(ravager.dispatch(event('fatal_hit',1,0,{owner:dead,beforeHp:100,afterHp:0,scripted:true})),[]);
const survival=ravager.dispatch(event('fatal_hit',2,1,{owner:dead,beforeHp:100,afterHp:0,scripted:false}));
assert.equal(survival.length,1);assert.equal(survival[0].unit,'survival');assert.equal(survival[0].amount,1);
assert.deepEqual(ravager.dispatch(event('fatal_hit',3,60000,{owner:dead,beforeHp:100,afterHp:0,scripted:false})),[]);

// Cooldown reduction picks a native offensive ability other than the spender.
const dancer=run('KNIFE_DANCER',1);
const cooldowns=[{abilityId:'native_skill',remainingMs:10000,nativeOffensive:true},
 {abilityId:'CAPSTONE',remainingMs:10000,nativeOffensive:true},{abilityId:'heal',remainingMs:9000,nativeOffensive:false},
 {abilityId:'z',remainingMs:4000,nativeOffensive:true},{abilityId:'a',remainingMs:4000,nativeOffensive:true}];
const reduced=dancer.dispatch(event('resource_spend',1,0,{spent:5,resourceBefore:5,cooldowns}));
assert.equal(reduced.length,1);assert.equal(reduced[0].abilityId,'a');assert.equal(reduced[0].amount,600);

assert.ok(Math.abs(talentGemHeadroomDraft(.15,.12,.20)-.08)<1e-10);
assert.equal(talentGemHeadroomDraft(.15,.25,.20),0);
assert.equal(talentGemHeadroomDraft(NaN,.12,.20),0);
const replay=[event('direct_hit',1,0),event('direct_hit',2,1000),event('direct_hit',3,2000)];
const one=run('WAYFINDER',1),two=run('WAYFINDER',1);
assert.deepEqual(replay.map(e=>one.dispatch(e)),replay.map(e=>two.dispatch(e)));
assert.ok(Math.abs(talentSynergyTotalDraft(shields,120)-97.5)<1e-10,'Major retains half-strength shield contribution');
assert.ok(Math.abs(talentSynergyTotalDraft(guard,120)-90)<1e-10,'Bastion ally shield Major adds value');
assert.ok(TALENT_CHANNEL_CAPS.outgoing_damage===.25);
console.log('PASS: isolated talent authority, deterministic trigger plans, queue/cooldown/replay and safety boundaries');

// A completed basic attack cannot consume Arcane Overload's spell-only charge.
const spell=run('HEXWEAVER',0);
spell.dispatch(event('resource_spend',1,0,{spent:5,resourceBefore:5,offensive:true}));
const basic=spell.dispatch(event('offensive_cast',2,100,{abilityId:'BASIC',sourceId:'BASIC'}));
assert.ok(!basic.some(r=>r.nodeId==='HEXWEAVER:0:k'));
assert.equal(spell.dispatch(event('offensive_cast',3,200)).find(r=>r.nodeId==='HEXWEAVER:0:k')?.amount,.14);
// Refresh while the previous Perfect Shot is still ready. The current
// spending action consumes only the previous charge, the later action
// consumes only the new charge, and multi-target hits cannot consume twice.
const shot=run('WAYFINDER',0);
const perfect=(rows:ReturnType<typeof shot.dispatch>)=>rows.filter(r=>r.nodeId==='WAYFINDER:0:k');
shot.dispatch(event('resource_spend',1,0,{spent:3,resourceBefore:3,offensive:true}));
shot.dispatch(event('resource_spend',2,5000,{spent:3,resourceBefore:3,offensive:true}));
assert.equal(perfect(shot.dispatch(event('direct_hit',3,5000,{actionSequence:2,critical:true})))[0]?.amount,.20);
assert.equal(perfect(shot.dispatch(event('direct_hit',4,5000,{actionSequence:2,critical:true}))).length,0);
assert.equal(perfect(shot.dispatch(event('direct_hit',5,5001,{critical:true})))[0]?.amount,.20);
assert.equal(perfect(shot.dispatch(event('direct_hit',6,5002,{critical:true}))).length,0);
const nature=run('WAYFINDER',2);
nature.dispatch(event('direct_hit',1,0,{element:'nature'}));
const spender=(rows:ReturnType<typeof nature.dispatch>)=>rows.filter(r=>r.nodeId==='WAYFINDER:2:k');
assert.equal(spender(nature.dispatch(event('resource_spend',2,100,{spent:1,resourceBefore:1,offensive:false}))).length,0);
assert.equal(spender(nature.dispatch(event('resource_spend',3,200,{spent:1,resourceBefore:1,offensive:true})))[0]?.amount,.04);
const rejected=run('WAYFINDER',1);
assert.deepEqual(rejected.dispatch(event('direct_hit',1,0,{sourceId:'V2_QA_FAKE'})),[]);
assert.deepEqual(rejected.dispatch(event('direct_hit',2,1,{sourceId:'V2_DUNGEON_REWARD:fake'})),[]);
assert.equal(rejected.speedBonus(1),0);
console.log('PASS: Arcane spell eligibility, charge refresh, spender scope and synthetic-source rejection');

const natureCoverage=run('WAYFINDER',2);
const natureBank=(rows:ReturnType<typeof natureCoverage.dispatch>)=>rows.filter(r=>r.nodeId==='WAYFINDER:2:k'||r.nodeId==='WAYFINDER:2:b0n');
assert.equal(natureBank(natureCoverage.dispatch(event('direct_hit',1,0,{element:'physical'}))).length,0);
assert.equal(natureBank(natureCoverage.dispatch(event('resource_spend',2,100,{spent:1,resourceBefore:1,offensive:true}))).length,0,'physical hit does not bank nature damage');
natureCoverage.dispatch(event('direct_hit',3,200,{element:'nature'}));
natureCoverage.dispatch(event('direct_hit',4,200,{element:'nature',actionSequence:3}));
assert.equal(natureBank(natureCoverage.dispatch(event('resource_spend',5,300,{spent:1,resourceBefore:1,offensive:true,actionSequence:3}))).length,0,'same action cannot use its new bank');
const natureSpend=natureBank(natureCoverage.dispatch(event('resource_spend',6,400,{spent:1,resourceBefore:1,offensive:true})));
assert.equal(natureSpend.find(r=>r.nodeId==='WAYFINDER:2:k')?.amount,.04);
assert.equal(natureSpend.find(r=>r.nodeId==='WAYFINDER:2:b0n')?.amount,.015);
console.log('PASS: Wayfinder nature hit bank and multi-hit isolation');

// Coverage distinguishes earned charges from emitted effects. Ordinary hits
// and misses now preserve Perfect Shot until a successful critical hit.
const diagnostic=run('WAYFINDER',0);
const perfectCoverage=()=>diagnostic.coverageSnapshot().find(n=>n.nodeId==='WAYFINDER:0:k')!;
assert.equal(perfectCoverage().acceptedTriggers,0);
diagnostic.dispatch(event('resource_spend',1,0,{spent:3,resourceBefore:3,offensive:true}));
const earnedCoverage=perfectCoverage();
assert.equal(earnedCoverage.acceptedTriggers,1);
assert.equal(earnedCoverage.chargesConsumed,0);
assert.equal(earnedCoverage.positiveIntents,0);
diagnostic.dispatch(event('direct_hit',2,100,{critical:false}));
assert.equal(perfectCoverage().chargesConsumed,0);
assert.equal(perfectCoverage().positiveIntents,0);
diagnostic.dispatch(event('direct_hit',3,200,{critical:true,successful:false}));
assert.equal(perfectCoverage().chargesConsumed,0);
assert.equal(diagnostic.dispatch(event('direct_hit',4,300,{critical:true})).find(r=>r.nodeId==='WAYFINDER:0:k')?.amount,.20);
assert.equal(perfectCoverage().chargesConsumed,1);
assert.equal(perfectCoverage().positiveIntents,1);
assert.ok(!diagnostic.dispatch(event('direct_hit',5,301,{critical:true})).some(r=>r.nodeId==='WAYFINDER:0:k'));
assert.equal(earnedCoverage.chargesConsumed,0);
assert.ok(Object.isFrozen(earnedCoverage));
assert.equal(run('WAYFINDER',0).coverageSnapshot().find(n=>n.nodeId==='WAYFINDER:0:k')?.acceptedTriggers,0);
