/** Private party boundary and ownership checks. No production data. */
import assert from 'node:assert/strict';
import type {CombatInput,CombatEvent,CombatantState} from '../../types';
import type {ClassIdV2} from '../build-contract';
import {RESOURCE_BY_CLASS_V2,RESOURCE_CAP_V2} from '../class-resource-policy-v2';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation.generated';
import {MAJOR_TALENT_DRAFTS,majorTalentNodeId} from '../stat-tree-major-talent-draft';
import {authorizeTalentMitigationReview,issueTalentPartyReviewAuthority,issueTalentMitigationReviewAuthority,issueTalentNativeGemReviewAuthority,authorizeTalentNativeGemPair,verifyTalentNativeGemEquipment,supportsTalentPartyReview} from '../stat-tree-talent-mitigation-review';
import {fixture,actor,strike,heal,barrier,debuff} from './stat-tree-talent-solo-fixtures';
import type {TalentAllocationDraft} from '../stat-tree-talent-authority-draft';
import type {PrivateDamageGemAuthorityV2} from '../effect-gem-private-damage-authority';
import type {EnemyV2EngineAuthority} from '../enemy-engine-authority';
import type {EquipmentV2TraitEngineAuthority,VerifiedV2EquipmentEffectSource} from '../equipment-trait-engine-authority';
const close=(a:number,b:number,msg?:string)=>assert.ok(Math.abs(a-b)<1e-8,msg??a+' != '+b);
function party(specs:readonly [string,ClassIdV2,string?][]){
 const input=fixture(specs[0][1],[strike,heal,barrier]);
 input.players=specs.map(([id,cls])=>({...fixture(cls,[strike,heal,barrier]).players[0],id}));
 const allocations=specs.map(([id,cls,node]):TalentAllocationDraft=>({encounterId:'party-qa',actorId:id,characterId:'char-'+id,accountId:'same-account',classId:cls,level:60,revision:1,policyVersion:CONSTELLATION_POLICY_VERSION_V2,
  selectedNodeIds:node?statTreeRouteV2(statTreeV2(cls),new Set<string>(),cls+':'+node):[]}));
 return {input,allocations};
}
function ready(specs:readonly [string,ClassIdV2,string?][],prepare?:(input:CombatInput,allocations:TalentAllocationDraft[])=>void){
 const {input,allocations}=party(specs);prepare?.(input,allocations);
 const token=issueTalentPartyReviewAuthority(input,allocations);
 const rt=authorizeTalentMitigationReview(input,token)!;
 const players=input.players.map(actor),enemy=actor(input.enemies[0]),events:CombatEvent[]=[];
 rt.bindActors([...players,enemy]);
 const get=(id:string)=>players.find(p=>p.definition.id===id)!;
 const spend=(owner:CombatantState,now:number,amount=RESOURCE_CAP_V2[owner.definition.combatV2!.resource])=>{
  rt.begin(now,owner,'strike',events);rt.spend(now,owner,strike,amount,RESOURCE_CAP_V2[owner.definition.combatV2!.resource],events);rt.finish(owner,'strike');
 };
 const hit=(target:CombatantState,now:number,loss:number)=>{
  rt.begin(now,enemy,'BASIC',events);const before=target.hp;target.hp=Math.max(0,before-loss);rt.after(now,enemy,target,'BASIC',before-target.hp,events);rt.finish(enemy,'BASIC');
 };
 return {input,allocations,token,rt,players,enemy,events,get,spend,hit};
}
for(const [cls,node,expected] of [['BASTION','2:b0n',150],['DAWNKEEPER','2:b0n',150],['STONECALLER','1:x2',200]] as const){
 const q=ready([['owner',cls,node],['z-low','WAYFINDER'],['a-low','RAVAGER'],['healthy','KNIFE_DANCER']]);
 const owner=q.get('owner'),a=q.get('a-low'),z=q.get('z-low');
 owner.hp=100;a.hp=z.hp=2000;
 q.spend(owner,0);
 close(q.rt.availableShield(0,a),expected,'lowest HP ratio, stable actor-ID tie break');
 close(q.rt.availableShield(0,z),0);close(q.rt.availableShield(0,owner),0);
 close(q.rt.availableShield(0,a,5000),0,'read excludes expired protection at future impact');
 assert.equal(a.shield,0);assert.equal(q.events.filter(e=>e.type==='shield'&&e.targetId==='a-low'&&e.actorId==='owner').length,1);
 q.spend(owner,1);close(q.rt.availableShield(1,a),expected,'cooldown blocks repeat');
 close(q.rt.absorbTalent(100,a,expected/2,q.events),expected/2);
 close(q.rt.availableShield(100,a),expected/2);close(q.rt.availableShield(100,z),0);
 assert.ok(!q.events.some(e=>e.type==='resource_gain'));
}
for(const [cls,node] of [['BASTION','2:b2m'],['DAWNKEEPER','2:b2m']] as const){
 const q=ready([['owner',cls,node],['target','RAVAGER'],['other','KNIFE_DANCER']]);
 const owner=q.get('owner'),target=q.get('target'),other=q.get('other');
 target.hp=1600;other.hp=100;
 q.hit(target,0,100);close(q.rt.availableShield(0,target),0,'exactly 30% is not below');
 q.hit(target,100,1);close(q.rt.availableShield(100,target),175);
 close(q.rt.availableShield(100,other),0,'crossing ally owns rescue, not already-low ally');
 q.hit(target,200,100);assert.equal(q.events.filter(e=>e.type==='shield').length,1);
 q.rt.tick(4100,owner,q.events);close(q.rt.availableShield(4100,target),0);
 target.hp=1600;q.hit(target,5000,200);close(q.rt.availableShield(5000,target),0,'rescue cooldown retained');
 target.hp=1600;q.hit(target,20200,200);close(q.rt.availableShield(20200,target),175);
}
{
 const q=ready([['a','BASTION','2:b0n'],['b','BASTION','2:b0n'],['c','DAWNKEEPER','2:b0n'],['target','RAVAGER']]);
 const target=q.get('target');target.hp=1000;
 for(const id of ['a','b','c'])q.spend(q.get(id),0);
 close(q.rt.availableShield(0,target),450,'same authored node on different characters is distinct');
 assert.equal(q.events.filter(e=>e.type==='shield'&&e.targetId==='target').length,3);
 target.alive=false;target.hp=0;q.rt.tick(100,q.get('a'),q.events);
 close(q.rt.availableShield(100,target),0);assert.equal(q.events.filter(e=>e.detail?.startsWith('private_qa_mastery:barrier:recipient_lost:')).length,3);
}
{
 const q=ready([['owner','BASTION','2:b2m'],['target','RAVAGER']]);
 const target=q.get('target');target.hp=1600;q.hit(target,0,1600);
 close(q.rt.availableShield(0,target),0);assert.ok(!q.events.some(e=>e.type==='shield'),'no lethal rescue');
}
{
 const q=ready([['owner','DAWNKEEPER','1:b2m'],['target','RAVAGER']]);
 const owner=q.get('owner'),target=q.get('target');target.hp=2000;
 q.rt.begin(0,owner,'heal',q.events);q.rt.spend(0,owner,heal,5,5,q.events);
 target.hp+=400;q.rt.healed(0,owner,target,'heal',400,400,q.events);q.rt.finish(owner,'heal');
 assert.equal(target.hp,2400);
 q.rt.begin(100,owner,'heal',q.events);target.hp+=400;q.rt.healed(100,owner,target,'heal',400,400,q.events);q.rt.finish(owner,'heal');
 assert.equal(target.hp,2832);assert.equal(owner.healingDone,32);assert.equal(target.healingDone,0);
 assert.equal(q.events.filter(e=>e.type==='heal'&&e.actorId==='owner'&&e.targetId==='target').length,1);
}
{
 const q=ready([['owner','IRONWARDEN','0:b0n'],['caster','BASTION']]);
 const owner=q.get('owner'),caster=q.get('caster');
 q.rt.begin(0,caster,'barrier',q.events);owner.shield=100;q.rt.nativeGrant(caster,owner,'barrier',100,0);q.rt.finish(caster,'barrier');
 q.rt.begin(100,q.enemy,'BASIC',q.events);owner.shield=50;q.rt.nativeAbsorbed(100,q.enemy,owner,'BASIC',50,100,true,q.events);q.rt.finish(q.enemy,'BASIC');
 q.rt.begin(200,q.enemy,'BASIC',q.events);close(q.rt.before(200,q.enemy,owner,'BASIC'),.04);close(q.rt.before(200,q.enemy,caster,'BASIC'),0);q.rt.finish(q.enemy,'BASIC');
}
{
 const q=ready([['a','DREADGUARD','1:b0n'],['b','DREADGUARD','1:b0n'],['target','RAVAGER']]);
 for(const id of ['a','b']){
  // The actual authored debuff is required; the fixture above has no debuff.
  // This is a negative provenance case, including an unbound fake actor.
  const owner=q.get(id);q.rt.begin(0,owner,'debuff',q.events);q.rt.debuff(0,owner,q.enemy,'debuff',q.events);q.rt.finish(owner,'debuff');
 }
 q.rt.begin(100,q.enemy,'BASIC',q.events);close(q.rt.before(100,q.enemy,q.get('target'),'BASIC'),0);q.rt.finish(q.enemy,'BASIC');
 const fake=actor(q.get('a').definition);
 q.rt.begin(200,fake,'strike',q.events);q.rt.spend(200,fake,strike,5,5,q.events);q.rt.finish(fake,'strike');
 assert.ok(!q.events.length);
}
{
 const q=ready([['a','BASTION','2:b2m'],['b','BASTION','2:b2m'],['c','BASTION','2:b2m'],['target','RAVAGER']],(_input,allocations)=>{
  const tree=statTreeV2('BASTION'),extra=statTreeRouteV2(tree,new Set<string>(), 'BASTION:2:b0n');
  for(let i=0;i<3;i++)allocations[i]={...allocations[i],selectedNodeIds:[...new Set([...allocations[i].selectedNodeIds,...extra])]};
 });
 const target=q.get('target');target.hp=1600;q.hit(target,0,200);
 close(q.rt.availableShield(0,target),525);
 q.spend(q.get('a'),100);close(q.rt.availableShield(100,target),600,'shared cap across distinct owners and triggers');
 q.spend(q.get('b'),200);q.spend(q.get('c'),200);close(q.rt.availableShield(200,target),600);
 q.rt.tick(4000,q.get('a'),q.events);close(q.rt.availableShield(4000,target),75,'only unexpired residual grant remains');
}
{
 const q=ready([['a','DREADGUARD','1:b0n'],['b','DREADGUARD','1:b0n'],['target','RAVAGER']],input=>{for(const p of input.players.slice(0,2))p.abilities.push(structuredClone(debuff));});
 for(const id of ['a','b']){const owner=q.get(id);q.rt.begin(0,owner,'debuff',q.events);q.rt.debuff(0,owner,q.enemy,'debuff',q.events);q.rt.finish(owner,'debuff');}
 q.rt.begin(100,q.enemy,'BASIC',q.events);
 close(q.rt.before(100,q.enemy,q.get('target'),'BASIC'),.0375,'distinct owner debuffs use diminishing shared reduction');
 close(q.rt.before(100,q.enemy,q.get('a'),'BASIC'),.0375);q.rt.finish(q.enemy,'BASIC');
}
{
 const q=ready([['owner','BASTION','2:b2m'],['first','RAVAGER'],['second','KNIFE_DANCER']]);
 const first=q.get('first'),second=q.get('second');first.hp=second.hp=1600;
 q.rt.begin(100,q.enemy,'BASIC',q.events);
 first.hp=1400;q.rt.after(100,q.enemy,first,'BASIC',200,q.events);
 second.hp=1300;q.rt.after(100,q.enemy,second,'BASIC',300,q.events);
 q.rt.finish(q.enemy,'BASIC');
 close(q.rt.availableShield(100,first),175);close(q.rt.availableShield(100,second),0,'one rescue per native action');
}
{
 // Pair binder only: synthetic opaque values are never accepted as real gem
 // or equipment authorities by the engine's independent issuers.
 const {input,allocations}=party([['a','BASTION'],['b','WAYFINDER'],['c','KNIFE_DANCER'],['d','DAWNKEEPER']]);
 const pair={gem:{} as PrivateDamageGemAuthorityV2,enemy:{} as EnemyV2EngineAuthority,equipment:{} as EquipmentV2TraitEngineAuthority};
 const token=issueTalentNativeGemReviewAuthority(input,allocations,pair);
 assert.equal(authorizeTalentNativeGemPair(input,token,pair.gem,pair.enemy,pair.equipment),true);
 assert.equal(authorizeTalentNativeGemPair(input,issueTalentPartyReviewAuthority(input,allocations),pair.gem,pair.enemy,pair.equipment),false);
 assert.throws(()=>authorizeTalentNativeGemPair(input,token,undefined,pair.enemy,pair.equipment),/mixed_gem_identity/);
 assert.throws(()=>authorizeTalentNativeGemPair({...input},token,pair.gem,pair.enemy,pair.equipment),/identity/);
 const gear=new Map(allocations.map(a=>[a.actorId,{accountId:a.accountId,characterId:a.characterId,revision:a.revision} as VerifiedV2EquipmentEffectSource]));
 verifyTalentNativeGemEquipment(token,gear);
 const first=allocations[0],source=gear.get(first.actorId)!;
 gear.set(first.actorId,{...source,revision:source.revision+1});
 assert.throws(()=>verifyTalentNativeGemEquipment(token,gear),/mixed_gem_build_identity/);
 gear.delete(first.actorId);assert.throws(()=>verifyTalentNativeGemEquipment(token,gear),/mixed_gem_scope/);
}
{
 // The protection sidecar is independently fed by verified gem runtime in
 // the shared engine. These fixtures isolate capacity and native HP phase math.
 const {input,allocations}=party([['a','BASTION','2:b2m'],['b','BASTION','2:b2m'],['c','DAWNKEEPER','2:b2m'],['target','IRONWARDEN','0:b0n']]);
 const pair={gem:{} as PrivateDamageGemAuthorityV2,enemy:{} as EnemyV2EngineAuthority,equipment:{} as EquipmentV2TraitEngineAuthority};
 const token=issueTalentNativeGemReviewAuthority(input,allocations,pair),rt=authorizeTalentMitigationReview(input,token)!;
 const players=input.players.map(actor),enemy=actor(input.enemies[0]),events:CombatEvent[]=[];
 rt.bindActors([...players,enemy]);
 const target=players[3];target.hp=1600;
 let occupied=50;
 rt.bindGemProtection((_now,recipient)=>recipient===target?occupied:0);
 assert.throws(()=>rt.bindGemProtection(()=>0),/mixed_gem_protection_scope/);
 rt.begin(0,enemy,'BASIC',events);target.hp=1400;rt.after(0,enemy,target,'BASIC',200,events);rt.finish(enemy,'BASIC');
 close(rt.availableShield(0,target),525);
 occupied=150;rt.reconcileBarrierCapacity(1,target,events);
 close(rt.availableShield(1,target),450);assert.equal(events.filter(e=>e.detail?.startsWith('private_qa_mastery:barrier:budget_limited:')).reduce((n,e)=>n+(e.amount??0),0),75);
 occupied=700;rt.reconcileBarrierCapacity(2,target,events);close(rt.availableShield(2,target),0);
 assert.ok(!events.some(e=>e.detail?.startsWith('private_qa_mastery:barrier:absorbed:')));
 occupied=0;rt.begin(100,enemy,'BASIC',events);
 rt.nativeAbsorbed(100,enemy,target,'BASIC',0,0,true,events,{amount:60,depleted:false});
 close(rt.before(100,enemy,target,'BASIC'),0);rt.finish(enemy,'BASIC');
 rt.begin(200,enemy,'BASIC',events);close(rt.before(200,enemy,target,'BASIC'),.04);rt.finish(enemy,'BASIC');
 // Bonus-only absorption neither primes the next window nor mints a resource.
 rt.begin(4000,enemy,'BASIC',events);rt.nativeAbsorbed(4000,enemy,target,'BASIC',0,0,true,events,{amount:0,depleted:false});
 close(rt.before(4000,enemy,target,'BASIC'),0);rt.finish(enemy,'BASIC');
}
assert.equal(MAJOR_TALENT_DRAFTS.filter(r=>supportsTalentPartyReview(r.trigger,r.action)).length,81);
for(const row of MAJOR_TALENT_DRAFTS){
 const {input,allocations}=party([['owner',row.classId,majorTalentNodeId(row).split(':').slice(1).join(':')],['ally','RAVAGER']]);
 assert.ok(issueTalentPartyReviewAuthority(input,allocations),row.name);
}
{
 const {input,allocations}=party([['owner','BASTION','2:b0n'],['ally','RAVAGER']]);
 assert.throws(()=>issueTalentPartyReviewAuthority(input,allocations.slice(0,1)),/allocation_roster/);
 assert.throws(()=>issueTalentPartyReviewAuthority(input,[allocations[0],allocations[0]]),/allocation_roster/);
 assert.throws(()=>issueTalentPartyReviewAuthority(input,[allocations[0],{...allocations[1],characterId:allocations[0].characterId}]),/allocation_roster/);
 assert.throws(()=>issueTalentPartyReviewAuthority(input,[allocations[0],{...allocations[1],encounterId:'wrong'}]),/allocation_roster/);
 assert.throws(()=>issueTalentPartyReviewAuthority(input,[allocations[0],{...allocations[1],level:59}]),/actor_or_gem_scope/);
 assert.throws(()=>issueTalentMitigationReviewAuthority(input,allocations[0]),/scope/);
 const token=issueTalentPartyReviewAuthority(input,allocations);
 assert.throws(()=>authorizeTalentMitigationReview({...input},token),/identity/);
 const rt=authorizeTalentMitigationReview(input,token)!;
 assert.throws(()=>rt.bindActors([actor(input.players[0]),actor(input.players[0]),actor(input.enemies[0])]),/state_roster/);
 rt.bindActors([...input.players.map(actor),actor(input.enemies[0])]);
 assert.throws(()=>rt.bindActors([...input.players.map(actor),actor(input.enemies[0])]),/state_roster/);
 input.players[0].stats.maxHp++;assert.throws(()=>authorizeTalentMitigationReview(input,token),/identity/);
}
console.log('PASS: all 81 party selection routes, five ally talents, roster fences, targeting, source ownership, expiry and cross-player effects');
