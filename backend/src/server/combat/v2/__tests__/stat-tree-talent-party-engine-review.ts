/** Matched shared-engine party and verified native gem review fixtures.
 * Fixture callbacks bind synthetic persisted receipts, never production data. */
import assert from 'node:assert/strict';
import type {CombatInput,AbilityDefinition} from '../../types';
import type {ReadyCheckRecord,ReadyRosterMember} from '../../../coop/ready-checks';
import type {FrozenLoadoutSnapshot} from '../../../coop/loadout-snapshots';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import {ACTION_STREAM_RNG_QA_V2} from '../../deterministic-rng-v2-review';
import {CLASS_ROLES_V2,type ClassIdV2} from '../build-contract';
import {CLASS_NAMES_V2} from '../skill-catalog';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation.generated';
import type {TalentAllocationDraft} from '../stat-tree-talent-authority-draft';
import {issueTalentPartyReviewAuthority,issueTalentNativeGemReviewAuthority} from '../stat-tree-talent-mitigation-review';
import {issueNativeEffectGemAuthorityV2,assertNativeTalentGemScopeV2} from '../effect-gem-private-damage-authority';
import {NATIVE_EFFECT_GEM_POLICY_V2,MIXED_EFFECT_GEM_POLICY_V2} from '../native-effect-gem-channels';
import {enemyV2SnapshotDigest,issuePersistedPartyEnemyV2EngineAuthority} from '../enemy-engine-authority';
import {EQUIPMENT_V2_TRAIT_ENGINE_POLICY,issuePersistedPartyEquipmentV2TraitAuthority,type VerifiedV2EquipmentEffectSource} from '../equipment-trait-engine-authority';
import {reviewPartyV2RunBinding} from '../party-dungeon-persistence-review';
import {fixture} from './stat-tree-talent-solo-fixtures';
const classes:readonly ClassIdV2[]=['BASTION','WAYFINDER','KNIFE_DANCER','DAWNKEEPER'];
const selected=['2:b2m','1:b0n','1:b0n','2:b2m'];
const sweep:AbilityDefinition={id:'QA_SWEEP',name:'QA Sweep',cooldownMs:60000,castTimeMs:0,priority:100,target:'all_enemies',effects:[{kind:'damage',flat:3600,damageType:'physical'}]};
function setup(){
 const input:CombatInput=fixture('BASTION');
 input.players=classes.map((cls,i)=>{
  const def=fixture(cls).players[0];
  return {...def,id:'QA_ACTOR_'+i,classId:CLASS_NAMES_V2[cls],role:CLASS_ROLES_V2[cls],
   stats:{...def.stats,maxHp:i===0||i===3?10000:5000},basicAttackMs:500};
 });
 input.enemies[0].abilities=[sweep];input.enemies[0].stats.attackPower=1;
 input.seed='QA_TALENT_PARTY';input.maxDurationMs=5000;input.tickMs=10;
 const allocations=classes.map((cls,i):TalentAllocationDraft=>({encounterId:'QA_TALENT_RUN:ROOM',actorId:input.players[i].id,characterId:'QA_CHARACTER_'+i,accountId:'QA_ACCOUNT_'+i,classId:cls,level:60,revision:1,policyVersion:CONSTELLATION_POLICY_VERSION_V2,
  selectedNodeIds:statTreeRouteV2(statTreeV2(cls),new Set<string>(),cls+':'+selected[i])}));
 const empty=allocations.map(a=>({...a,selectedNodeIds:[]}));
 const sources:VerifiedV2EquipmentEffectSource[]=allocations.map((a,i)=>({
  source:'server-persisted-equipment-v2',policy:EQUIPMENT_V2_TRAIT_ENGINE_POLICY,revision:a.revision,accountId:a.accountId,characterId:a.characterId,actorId:a.actorId,
  ownedEquippedInstanceIds:['QA_ITEM_'+i,'QA_ITEM_EXTRA_'+i],equipmentReceiptDigest:enemyV2SnapshotDigest({actorId:a.actorId,revision:a.revision}),
  basicAttackDamagePct:0,abilityDamagePct:0,reflectDamagePct:0,traits:[]}));
 const roster:ReadyRosterMember[]=allocations.map((a,i)=>({accountId:a.accountId,characterId:a.characterId,ticketId:'QA_TICKET_'+i,role:CLASS_ROLES_V2[a.classId],originalEnqueuedAtMs:1,loadoutId:'QA_LOADOUT_'+i,loadoutRevision:a.revision,loadoutSnapshotHash:sources[i].equipmentReceiptDigest}));
 const readyCheck:ReadyCheckRecord={id:'QA_READY',partyId:'QA_PARTY',rosterRevision:1,roster,accepts:Object.fromEntries(roster.map(m=>[m.accountId,true])),status:'committed',openedAtMs:1,closesAtMs:1000};
 const frozenRoster=allocations.map((a,i)=>({accountId:a.accountId,characterId:a.characterId,classId:a.classId,loadoutId:roster[i].loadoutId,revision:a.revision,snapshotHash:roster[i].loadoutSnapshotHash,readiness:{role:roster[i].role}} as unknown as FrozenLoadoutSnapshot));
 const {binding}=reviewPartyV2RunBinding({runId:'QA_TALENT_RUN',nodeId:'ROOM',encounterRevision:1,stateRevision:1,contentVersion:'qa',balanceVersion:'qa',seed:input.seed,readyCheck,frozenRoster,actorCharacterIds:Object.fromEntries(allocations.map(a=>[a.actorId,a.characterId])),combatInput:input});
 const inputDigest=enemyV2SnapshotDigest(input),bindingDigest=enemyV2SnapshotDigest(binding),sourceDigest=enemyV2SnapshotDigest(sources);
 const equipmentTrait=issuePersistedPartyEquipmentV2TraitAuthority(input,sources,binding,(b,s,d)=>d===inputDigest&&enemyV2SnapshotDigest(b)===bindingDigest&&enemyV2SnapshotDigest(s)===sourceDigest);
 const enemy=issuePersistedPartyEnemyV2EngineAuthority(input,binding,input.enemies.map(e=>e.id),[],(b,d)=>d===inputDigest&&enemyV2SnapshotDigest(b)===bindingDigest);
 function gem(family:string,index=1,legacy=false){
  const source=sources[index];
  const p={policy:legacy?MIXED_EFFECT_GEM_POLICY_V2:NATIVE_EFFECT_GEM_POLICY_V2,accountId:source.accountId,actorId:source.actorId,revision:source.revision,equipmentDigest:source.equipmentReceiptDigest,wornIds:source.ownedEquippedInstanceIds,
   copies:[{instanceId:source.ownedEquippedInstanceIds[0],gemId:'gem:'+family+':g3',rollPercent:100},...(legacy?[{instanceId:source.ownedEquippedInstanceIds[1],gemId:'gem:effect_momentum:g3',rollPercent:100}]:[])],releaseEnabled:false as const};
  const digest=enemyV2SnapshotDigest(p);
  return issueNativeEffectGemAuthorityV2(input,p,(v,d)=>d===inputDigest&&enemyV2SnapshotDigest(v)===digest);
 }
 return {input,allocations,empty,sources,enemy,equipmentTrait,gem};
}
{
 const q=setup(),original=JSON.stringify(q.input);
 const talent=issueTalentPartyReviewAuthority(q.input,q.allocations);
 const baseline=simulateCombatWithServerAuthoritiesV2(q.input,{aiPolicy:'tactical'});
 const actual=simulateCombatWithServerAuthoritiesV2(q.input,{aiPolicy:'tactical',talentMitigationReview:talent});
 assert.deepEqual(actual,simulateCombatWithServerAuthoritiesV2(q.input,{aiPolicy:'tactical',talentMitigationReview:talent}));
 assert.equal(JSON.stringify(q.input),original);
 assert.ok(actual.events.some(e=>e.type==='shield'&&e.abilityId==='V2_MASTERY:BASTION:2:b2m'&&e.actorId!==e.targetId),'native hostile damage crossing activates ally rescue');
 assert.ok(actual.events.some(e=>e.type==='shield'&&e.abilityId==='V2_MASTERY:DAWNKEEPER:2:b2m'));
 assert.ok(actual.events.some(e=>e.abilityId==='V2_MASTERY:WAYFINDER:1:b0n'));
 assert.ok(!baseline.events.some(e=>e.abilityId?.startsWith('V2_MASTERY:')));
}
{
 const q=setup(),gem=q.gem('effect2_momentum');
 assertNativeTalentGemScopeV2(q.input,gem);
 const pair={gem,enemy:q.enemy,equipment:q.equipmentTrait};
 const authorities={enemy:q.enemy,equipmentTrait:q.equipmentTrait,privateDamageGem:gem,aiPolicy:'tactical' as const,rngReviewPolicy:ACTION_STREAM_RNG_QA_V2};
 const baseline=simulateCombatWithServerAuthoritiesV2(q.input,authorities);
 const empty=issueTalentNativeGemReviewAuthority(q.input,q.empty,pair);
 assert.deepEqual(simulateCombatWithServerAuthoritiesV2(q.input,{...authorities,talentMitigationReview:empty}),baseline,'empty mixed allocation must preserve gem-only replay exactly');
 const talent=issueTalentNativeGemReviewAuthority(q.input,q.allocations,pair);
 const actual=simulateCombatWithServerAuthoritiesV2(q.input,{...authorities,talentMitigationReview:talent});
 assert.deepEqual(actual,simulateCombatWithServerAuthoritiesV2(q.input,{...authorities,talentMitigationReview:talent}));
 assert.ok(actual.events.some(e=>e.detail==='private_qa_damage_gem:effect_momentum'));
 assert.ok(actual.events.some(e=>e.abilityId==='V2_MASTERY:WAYFINDER:1:b0n'));
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(q.input,{talentMitigationReview:talent}),/mixed_gem_identity/);
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(q.input,{...authorities,privateDamageGem:q.gem('effect2_momentum'),talentMitigationReview:talent}),/mixed_gem_identity/);
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(q.input,{...authorities,talentMitigationReview:issueTalentPartyReviewAuthority(q.input,q.allocations)}),/mixed_authority/);
 const wrong=issueTalentNativeGemReviewAuthority(q.input,q.allocations.map((a,i)=>i===1?{...a,revision:a.revision+1}:a),pair);
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(q.input,{...authorities,talentMitigationReview:wrong}),/mixed_gem_build_identity/);
 for(const family of ['effect2_aegis','effect2_mercy','effect2_retaliation','effect2_sustenance','effect2_execution','effect2_predator','effect2_ruin','effect2_bulwark','effect2_last_stand','effect2_benediction','effect2_guardians_gift','effect2_cadence','effect2_opportunist']){
  const native=q.gem(family);
  assert.doesNotThrow(()=>assertNativeTalentGemScopeV2(q.input,native));
  const arm={...authorities,privateDamageGem:native};
  const empty=issueTalentNativeGemReviewAuthority(q.input,q.empty,{...pair,gem:native});
  assert.deepEqual(simulateCombatWithServerAuthoritiesV2(q.input,{...arm,talentMitigationReview:empty}),simulateCombatWithServerAuthoritiesV2(q.input,arm),family+' zero-talent parity');
  const talents=issueTalentNativeGemReviewAuthority(q.input,q.allocations,{...pair,gem:native});
  const result=simulateCombatWithServerAuthoritiesV2(q.input,{...arm,talentMitigationReview:talents});
  assert.deepEqual(result,simulateCombatWithServerAuthoritiesV2(q.input,{...arm,talentMitigationReview:talents}),family+' deterministic');
 }
 const legacy=q.gem('effect2_momentum',1,true);
 assert.throws(()=>assertNativeTalentGemScopeV2(q.input,legacy),/talent_coexistence_scope/);
 const legacyTalent=issueTalentNativeGemReviewAuthority(q.input,q.allocations,{...pair,gem:legacy});
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(q.input,{...authorities,privateDamageGem:legacy,talentMitigationReview:legacyTalent}),/talent_coexistence_scope/);
}
console.log('PASS: matched private tactical party, native gem replay parity, mixed authority and family fences');
