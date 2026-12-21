/** The Stat Tree family grant: keystones reach the Gems 2.0 effect runtime
 * without a socket, roll or equipment receipt, and stay dark until
 * STAT_TREE_EFFECT_GEM_AUTHORITY is set. */
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {calculateStatTreeEffectChannelsV2,calculateNativeEffectChannelsV2} from '../../../equipment/gems/native-effect-channel-math-v2';
import {issueStatTreeEffectGemAuthorityV2,isStatTreeEffectGemAuthorityV2,combineStatTreeGrantsV2,
 authorizePrivateDamageGemReviewV2,STAT_TREE_EFFECT_GEM_POLICY_V2} from '../effect-gem-private-damage-authority';
import {statTreeV2} from '../stat-tree-constellation.generated';
import {RESOURCE_BY_CLASS_V2} from '../resource-runtime';
import {launchPlayer,rootboundHeartBoss} from '../../content/launch-combat';
import {simulateCombat} from '../../engine';
import type {CombatInput} from '../../types';

// A keystone grant must be worth exactly one equipped copy of the same family
// and grade at a neutral roll, including the secondary-channel ratio cap.
for(const grade of [1,3,5] as const){
 const tree=calculateStatTreeEffectChannelsV2(['effect2_momentum'],grade);
 const socket=calculateNativeEffectChannelsV2(
  [{instanceId:'i1',gemId:'gem:effect2_momentum:g'+grade,rollPercent:100}],['i1']);
 assert.deepEqual(tree.groups,socket.groups,'grade '+grade+' must match one equipped copy at a 100% roll');
}
assert.equal(calculateStatTreeEffectChannelsV2(['effect2_momentum'],3).copyCount,1);
// Momentum carries a secondary channel, so one keystone yields two channels.
assert.deepEqual(calculateStatTreeEffectChannelsV2(['effect2_momentum'],3).groups.map(g=>g.familyId).sort(),
 ['effect_critical_surge','effect_momentum']);
assert.ok(calculateStatTreeEffectChannelsV2(['effect2_momentum'],3).groups.every(g=>g.copies===1&&g.resonance===1));

assert.throws(()=>calculateStatTreeEffectChannelsV2([],3),/stat_tree_effect_scope/);
assert.throws(()=>calculateStatTreeEffectChannelsV2(['effect2_momentum','effect2_momentum'],3),/stat_tree_effect_scope/);
assert.throws(()=>calculateStatTreeEffectChannelsV2(['effect2_momentum'],0 as never),/stat_tree_effect_grade/);
assert.throws(()=>calculateStatTreeEffectChannelsV2(['effect_momentum'],3),/stat_tree_effect_unknown_family/);
assert.throws(()=>calculateStatTreeEffectChannelsV2(['effect2_not_a_family'],3),/stat_tree_effect_unknown_family/);

// Every authored keystone family must project, so no live build can compile a
// tree the grant cannot execute.
const authored=new Set<string>();
for(const classId of ['WAYFINDER','RAVAGER','DAWNKEEPER','IRONWARDEN','BASTION','STONECALLER','DREADGUARD','HEXWEAVER','KNIFE_DANCER'] as const){
 for(const node of statTreeV2(classId).nodes)if(node.kind==='keystone'&&node.effect)authored.add(node.effect);
}
assert.ok(authored.size>0,'the constellation must author keystone families');
for(const familyId of authored)
 assert.doesNotThrow(()=>calculateStatTreeEffectChannelsV2([familyId],3),'unprojectable keystone family: '+familyId);

// launchPlayer builds legacy actors; the grant is a 2.0 path, so opt each in.
const players=(['Ironwarden','Wayfinder','Ravager','Dawnkeeper'] as const).map(id=>({
 ...launchPlayer(id,60),
 combatV2:{version:2 as const,resource:RESOURCE_BY_CLASS_V2[id.toUpperCase() as keyof typeof RESOURCE_BY_CLASS_V2],specializationId:'QA'}}));
const input:CombatInput={seed:'stat-tree-grant',players,enemies:[rootboundHeartBoss()],maxDurationMs:20000};
const digest=createHash('sha256').update('build').digest('hex');
const projection={policy:STAT_TREE_EFFECT_GEM_POLICY_V2,actorId:players[0].id,buildDigest:digest,
 families:['effect2_momentum'],grade:3,releaseEnabled:false} as const;

// Dark by default: no gate, no authority, whatever the caller supplies.
delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;
assert.throws(()=>issueStatTreeEffectGemAuthorityV2(input,projection,()=>true),/stat_tree_gate/);
assert.equal(isStatTreeEffectGemAuthorityV2(undefined),false);

process.env.STAT_TREE_EFFECT_GEM_AUTHORITY='true';
try{
 assert.throws(()=>issueStatTreeEffectGemAuthorityV2(input,{...projection,releaseEnabled:true as never},()=>true),/stat_tree_scope/);
 assert.throws(()=>issueStatTreeEffectGemAuthorityV2(input,{...projection,actorId:'NOT_IN_INPUT'},()=>true),/stat_tree_scope/);
 assert.throws(()=>issueStatTreeEffectGemAuthorityV2(input,projection,()=>false),/stat_tree_not_verified/);
 assert.throws(()=>issueStatTreeEffectGemAuthorityV2(input,{...projection,families:['effect2_not_a_family']},()=>true),
  /stat_tree_effect_unknown_family/);

 const authority=issueStatTreeEffectGemAuthorityV2(input,projection,()=>true);
 assert.equal(isStatTreeEffectGemAuthorityV2(authority),true);

 // No equipment map at all: a tree grant carries no receipt to bind.
 const runtime=authorizePrivateDamageGemReviewV2(input,authority,new Map());
 assert.ok(runtime,'a tree grant must authorize without equipment sources');

 // The engine accepts it without the equipment-gem review scope, and the
 // granted family actually executes.
 const granted=simulateCombat(input,undefined,undefined,undefined,undefined,undefined,undefined,undefined,authority);
 const control=simulateCombat(input);
 const gemEvents=granted.events.filter(e=>e.type==='gem_state');
 assert.ok(gemEvents.length>0,'the granted keystone family must emit effect-gem events');
 assert.equal(control.events.filter(e=>e.type==='gem_state').length,0,'no grant means no effect-gem events');
 assert.notDeepEqual(granted.events,control.events,'a granted keystone must change the encounter');

 // A party is four saved builds, not one: every member with keystones gets a
 // grant, and the combined token executes all of them. Each wearer keeps its
 // own stacks over one shared barrier ledger, exactly as equipped gems do.
 const second=issueStatTreeEffectGemAuthorityV2(input,{...projection,actorId:players[1].id,
  families:['effect2_predator']},()=>true);
 const party=combineStatTreeGrantsV2(input,[authority,second]);
 assert.equal(isStatTreeEffectGemAuthorityV2(party),true,'a combined party grant is still a tree grant');
 assert.ok(authorizePrivateDamageGemReviewV2(input,party,new Map()),'a party grant needs no equipment sources');
 const partyRun=simulateCombat(input,undefined,undefined,undefined,undefined,undefined,undefined,undefined,party);
 assert.ok(partyRun.events.filter(e=>e.type==='gem_state').length>gemEvents.length,
  'a second member\u2019s keystones must execute alongside the first\u2019s');

 // The same member twice, a stale token and an equipment token are all refused.
 assert.throws(()=>combineStatTreeGrantsV2(input,[authority,authority]),/multi_stat_tree_owner/);
 assert.throws(()=>combineStatTreeGrantsV2(input,[authority]),/multi_stat_tree_scope/);
 assert.throws(()=>combineStatTreeGrantsV2(input,[authority,{} as never]),/multi_stat_tree_token/);
 assert.throws(()=>combineStatTreeGrantsV2({...input,seed:'other'},[authority,second]),/multi_stat_tree_token/);
}finally{delete process.env.STAT_TREE_EFFECT_GEM_AUTHORITY;}
// The combiner is behind the same gate as the issuer that mints its inputs.
assert.throws(()=>combineStatTreeGrantsV2(input,[]),/stat_tree_gate/);

console.log('PASS stat tree effect-gem grant: '+authored.size+' authored keystone families project, grant matches one equipped copy, dark without the gate');
