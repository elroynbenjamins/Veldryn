/** Positive-path normalized-event coverage over every authored talent.
 * Actual graph/authority and runtime are used here; no live combat or DB.
 * Synthetic observations intentionally supply a qualifying trigger; this is
 * not evidence of authored-skill activation rate or comparative balance. */
import assert from 'node:assert/strict';
import {MASTERY_DRAFTS,masteryNodeId} from '../stat-tree-mastery-draft';
import {MAJOR_TALENT_DRAFTS,majorTalentNodeId} from '../stat-tree-major-talent-draft';
import {statTreeV2,statTreeRouteV2} from '../stat-tree-constellation.generated';
import {CONSTELLATION_POLICY_VERSION_V2 as CANDIDATE_MASTERY_POLICY,compileConstellationEffectFamiliesV2} from '../stat-tree-constellation-authority';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type CompiledTalentDraft,type TalentAuthorityDraft} from '../stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,type TalentEventDraft} from '../stat-tree-talent-runtime-draft';
import {RESOURCE_BY_CLASS_V2,RESOURCE_CAP_V2} from '../class-resource-policy-v2';
const catalogue=MAJOR_TALENT_DRAFTS.map(r=>({...r,nodeId:majorTalentNodeId(r)}));
const hero={id:'hero',hp:500,maxHp:1000},ally={id:'ally',hp:250,maxHp:1000},enemy={id:'enemy',hp:700,maxHp:1000};
const consumers:Partial<Record<CompiledTalentDraft['action'],TalentEventDraft['kind']>>={
 queued_damage:'offensive_cast',queued_crit_damage:'direct_hit',queued_spender_damage:'resource_spend',
 queued_heal_echo:'effective_heal',queued_nature_damage:'offensive_cast'};
function event(row:CompiledTalentDraft,kind:TalentEventDraft['kind']|'full_resource_spend',sequence:number,now:number,extra:Partial<TalentEventDraft>={}):TalentEventDraft{
 const cap=RESOURCE_CAP_V2[RESOURCE_BY_CLASS_V2[row.classId]];
 return {encounterId:'qa-coverage',actorId:'hero',sourceId:'native_skill',origin:'native',
  kind:kind==='full_resource_spend'?'resource_spend':kind,sequence,actionSequence:sequence,now,eligible:true,successful:true,hostile:true,
  owner:kind==='fatal_hit'?{...hero,hp:0}:hero,abilityId:'native_skill',
  target:kind==='effective_heal'||kind==='ally_low_hp'?ally:enemy,allies:[hero,ally],
  spent:cap,resourceBefore:cap,offensive:true,critical:true,element:'nature',effectId:'native-dot',tickIndex:sequence,
  absorbed:100,nativeShield:true,shieldRemaining:0,healthLoss:200,beforeHp:kind==='ally_low_hp'?350:500,afterHp:0,
  scripted:false,attemptedHeal:400,effectiveHeal:100,cooldowns:[{abilityId:'other',remainingMs:10000,nativeOffensive:true}],...extra};
}
function exercise(token:TalentAuthorityDraft,row:CompiledTalentDraft){
 const runtime=createTalentRuntimeDraft(token);
 const select=(rows:ReturnType<typeof runtime.dispatch>)=>rows.filter(r=>r.nodeId===row.nodeId);
 if(row.trigger==='build_projection'){
  const output=select(runtime.projection(1000,.35)),coverage=runtime.coverageSnapshot().find(n=>n.nodeId===row.nodeId)!;
  assert.equal(coverage.projectionAvailable,true);assert.equal(coverage.positiveIntents,0);
  return output;
 }
 const start=event(row,row.trigger,1,100);
 assert.deepEqual(select(runtime.dispatch({...start,origin:'gem',sequence:0})),[]);
 let result=select(runtime.dispatch(start));
 const consume=consumers[row.action];
 if(consume){
  assert.deepEqual(result,[]);
  assert.deepEqual(select(runtime.dispatch(event(row,consume,2,101,{actionSequence:1}))),[]);
  result=select(runtime.dispatch(event(row,consume,3,102)));
 }else if(row.action==='ramping_periodic_damage'){
  assert.deepEqual(result,[]);
  result=select(runtime.dispatch(event(row,'periodic_hit',2,1100)));
 }
 assert.deepEqual(select(runtime.dispatch(event(row,row.trigger,0,1101))),[]);
 const coverage=runtime.coverageSnapshot().find(n=>n.nodeId===row.nodeId)!;
 assert.equal(coverage.positiveIntents,1,row.nodeId);
 assert.ok(coverage.acceptedTriggers>0,row.nodeId);
 assert.equal(coverage.chargesConsumed,consume?1:0,row.nodeId);
 return result;
}
// Exercise each actual queued-critical node with the same legal fixture,
// not merely Perfect Shot. No change to amount, ICD or expiry.
function exerciseCriticalRetention(token:TalentAuthorityDraft,row:CompiledTalentDraft){
 const rt=createTalentRuntimeDraft(token);
 const own=(intents:ReturnType<typeof rt.dispatch>)=>intents.filter(x=>x.nodeId===row.nodeId);
 if(row.trigger==='build_projection')throw Error('unexpected_critical_projection');
 const start=event(row,row.trigger,1,100);
 assert.deepEqual(own(rt.dispatch(start)),[]);
 assert.deepEqual(own(rt.dispatch(event(row,'direct_hit',2,101,{critical:false}))),[]);
 assert.deepEqual(own(rt.dispatch(event(row,'direct_hit',3,102,{critical:true,successful:false}))),[]);
 assert.deepEqual(own(rt.dispatch(event(row,'direct_hit',4,103,{critical:true,origin:'gem'}))),[]);
 assert.equal(rt.coverageSnapshot().find(n=>n.nodeId===row.nodeId)?.chargesConsumed,0);
 const hit=own(rt.dispatch(event(row,'direct_hit',5,104,{critical:true})));
 assert.equal(hit.length,1,row.nodeId);assert.equal(hit[0].amount,row.value);
 assert.deepEqual(own(rt.dispatch(event(row,'direct_hit',6,105,{critical:true,actionSequence:5}))),[]);
 assert.equal(rt.coverageSnapshot().find(n=>n.nodeId===row.nodeId)?.chargesConsumed,1);
 const expired=createTalentRuntimeDraft(token);
 expired.dispatch(start);
 assert.deepEqual(own(expired.dispatch(event(row,'direct_hit',2,100+row.durationMs,{critical:true}))),[]);
}
// Use a fresh, real allocation token/runtime for each rejected observation.
// No rejected trigger may prime another selected node, advance its cooldown,
// or produce an intent, even when the remaining fields describe a valid hit.
const syntheticOrigins=['gem','talent','companion','passive','capstone','equipment','retaliation','script'] as const;
const syntheticSourceIds=['GEM:example','GEM_example','COMPANION_assist','V2_MASTERY:example','V2_PASSIVE:example',
 'V2_CAPSTONE:example','V2_TOTEM:example','V2_COUNTER:example','V2_LIFESTEAL:example','V2_EQUIPMENT:example',
 'V2_QA_GEM_example','V2_DUNGEON_REWARD:example','MASTERY_example'] as const;
let rejectedObservations=0;
function exerciseOriginIsolation(token:TalentAuthorityDraft,row:CompiledTalentDraft){
 if(row.trigger==='build_projection')return;
 const native=event(row,row.trigger,1,100);
 const rejected:readonly TalentEventDraft[]=[
  ...syntheticOrigins.map(origin=>({...native,origin})),
  ...syntheticSourceIds.map(sourceId=>({...native,sourceId})),
  {...native,eligible:false},
 ];
 for(const observation of rejected){
  const runtime=createTalentRuntimeDraft(token);
  const before=runtime.coverageSnapshot();
  assert.deepEqual(runtime.dispatch(observation),[],row.nodeId+' rejected observation');
  assert.deepEqual(runtime.coverageSnapshot(),before,row.nodeId+' rejected observation must not prime any node');
  // The rejected sequence is occupied. A new qualifying observation is not
  // blocked by an invented internal cooldown or consumed once-per-run flag.
  assert.deepEqual(runtime.dispatch(native),[]);
  const legitimate={...native,sequence:2,actionSequence:2,now:101};
  const reference=createTalentRuntimeDraft(token);
  assert.deepEqual(runtime.dispatch(legitimate),reference.dispatch(legitimate));
  assert.deepEqual(runtime.coverageSnapshot(),reference.coverageSnapshot());
  rejectedObservations++;
 }
}
let retainedCriticalNodes=0;
const seen=new Set<string>();
for(const authored of catalogue){
 const tree=statTreeV2(authored.classId);
 const selectedNodeIds=statTreeRouteV2(tree,new Set<string>(),authored.nodeId);
 assert.ok(selectedNodeIds.includes(authored.nodeId));
 const token=issueTalentAuthorityDraft({encounterId:'qa-coverage',actorId:'hero',characterId:'qa-char',accountId:'qa-account',
 classId:authored.classId,level:60,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds});
 const row=readTalentAuthorityDraft(token).talents.find(r=>r.nodeId===authored.nodeId);
 if(!row||row.trigger!==authored.trigger||row.action!==authored.action)throw Error('coverage_catalogue_identity:'+authored.nodeId);
 exerciseOriginIsolation(token,row);
 const result=exercise(token,row);
 assert.equal(result.length,1,row.nodeId);
 assert.ok(Number.isFinite(result[0].amount)&&result[0].amount>0,row.nodeId);
 assert.deepEqual(result,exercise(token,row),row.nodeId+' deterministic replay');
 if(row.action==='queued_crit_damage'){exerciseCriticalRetention(token,row);retainedCriticalNodes++;}
 seen.add(row.nodeId);
}
assert.equal(seen.size,81);
assert.equal(retainedCriticalNodes,catalogue.filter(row=>row.action==='queued_crit_damage').length);
// All 27 current Keystones retain their real gem families and cannot issue a second mechanic.
for(const authored of MASTERY_DRAFTS){
 const id=masteryNodeId(authored),tree=statTreeV2(authored.classId);
 const selectedNodeIds=statTreeRouteV2(tree,new Set<string>(),id);
 const allocation={encounterId:'qa-coverage',actorId:'hero',characterId:'qa-char',accountId:'qa-account',classId:authored.classId,level:60,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds};
 const node=tree.byId.get(id)!;
 assert.equal(node.kind,'keystone');assert.ok(node.effect);
 assert.ok(compileConstellationEffectFamiliesV2(authored.classId,60,selectedNodeIds).includes(node.effect!));
 assert.ok(!readTalentAuthorityDraft(issueTalentAuthorityDraft(allocation)).talents.some(row=>row.nodeId===id));
 assert.throws(()=>issueTalentAuthorityDraft({...allocation,selectedNodeIds:[id]}));
 assert.throws(()=>issueTalentAuthorityDraft({...allocation,selectedNodeIds:[...selectedNodeIds,id]}));
 assert.throws(()=>issueTalentAuthorityDraft({...allocation,policyVersion:'unapproved-mastery-policy'}));
}
assert.throws(()=>readTalentAuthorityDraft({} as TalentAuthorityDraft));
assert.equal(rejectedObservations,catalogue.filter(row=>row.trigger!=='build_projection').length*22);
console.log('PASS: '+rejectedObservations+' ineligible/synthetic observations cannot prime or consume a talent');
console.log('PASS: all '+seen.size+' authored talent positive paths with legal allocation authority and normalized events');
