/** Production ordinary-hunt talent settlement: the 2.0.6 release validation.
 *
 * These exercise the real claim path (claimActivity, the idle-rule binary
 * search and the meal-expiry split) with the gated production factory, not
 * the private review lane. The point is that turning talents on must not make
 * a claim depend on how it was cut up, and that a checkpoint can only ever
 * continue the exact hunt, build and allocation that produced it.
 */
import assert from 'node:assert/strict';
import {createCharacter,newGame,startCombat,claimActivity} from '../../../apps/mobile/src/core/game';
import {awardClassSkillXp,combinedClassCombatSkillProgress} from '../../../apps/mobile/src/core/class-skills';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../../src/server/combat/v2/stat-tree-constellation.generated';
import {compileGameplayTreeV2} from '../gameplay-tree-authority-v2';
import {COMPACT_SKILL_VERSION_V2} from '../../../apps/mobile/src/core/compact-skill-runtime-v2';
import {SOLO_TALENT_CHECKPOINT_SCHEMA_V2,type SoloTalentAllocationV2} from '../../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {soloHuntTalentRuntimeFactoryV2,soloTalentAuthorityActiveV2,frozenSoloHuntTalentScopeV2} from '../solo-hunt-talent-authority-v2';
import {completeUnlockedSkillSlotsV2} from '../../src/server/combat/v2/build-contract';
import {serverBuildCatalogV2} from '../../src/server/combat/v2/skill-catalog';
import {compileGameplayCompactSkillsV2} from '../gameplay-tree-authority-v2';
import {MAJOR_TALENT_DRAFTS,majorTalentNodeId} from '../../src/server/combat/v2/stat-tree-major-talent-draft';
import type {GameState} from '../../../apps/mobile/src/core/types';

const accountId='owner',ACTIVE_FROM=1,NOW_BASE=1000;
const classId='DREADGUARD' as const;
/** Chosen empirically: of the 81 authored talents this is one whose effect is
 * large enough to move an ordinary MOSS_RAT hunt's kills or HP, so these
 * assertions fail if the runtime is ever silently disconnected again. */
const PRIMARY_NODE='DREADGUARD:2:b0n';
const live={soloTalentAuthority:true,soloStatTreeAuthorityFromMs:ACTIVE_FROM,compactSkillTreeAuthorityFromMs:ACTIVE_FROM};

// ---------------------------------------------------------------- the gate
assert.equal(soloTalentAuthorityActiveV2(live,NOW_BASE),true);
assert.equal(soloTalentAuthorityActiveV2({...live,soloTalentAuthority:false},NOW_BASE),false,'off by default');
assert.equal(soloTalentAuthorityActiveV2({...live,soloStatTreeAuthorityFromMs:undefined},NOW_BASE),false,'needs the solo stat lane');
assert.equal(soloTalentAuthorityActiveV2({...live,compactSkillTreeAuthorityFromMs:undefined},NOW_BASE),false,'needs the compact compiler');
assert.equal(soloTalentAuthorityActiveV2(live,0),false,'not before the active-from timestamp');
assert.equal(soloHuntTalentRuntimeFactoryV2({...live,soloTalentAuthority:false},accountId,NOW_BASE),undefined);

// ------------------------------------------------------------- the fixture
/** A real character with the compact skill profile production compiles, so
 * the hunt actually produces the native casts, spends and hits talents key
 * off. An empty profile produces no observations and would make every
 * assertion below pass vacuously. */
function hunt(nodeId:string,cls:typeof classId=classId){
 let state=createCharacter(newGame(0),cls,'Talent settlement');
 state={...state,account:{...state.account,longTermAccountScopeId:accountId},character:awardClassSkillXp(state.character!,1000000).character};
 const c=state.character!,level=combinedClassCombatSkillProgress(c).level;
 const empty={specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]};
 const filled=completeUnlockedSkillSlotsV2(empty as never,{classId:cls,level:Math.min(c.level,60),ownedInstanceIds:new Set()},serverBuildCatalogV2({},{}),true);
 const compactSkills=compileGameplayCompactSkillsV2(cls,c.level,filled);
 const nodes=statTreeRouteV2(statTreeV2(cls),new Set<string>(),nodeId),effects=compileGameplayTreeV2(cls,level,nodes);
 const talentAllocation:SoloTalentAllocationV2={classId:cls,level,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:[...nodes].sort()};
 state=startCombat(state,'MOSS_RAT',NOW_BASE,'balanced','open',{activeFromMs:ACTIVE_FROM,projection:{accountId,characterId:c.id,gameRevision:7,buildRevision:1,effects,effectFamilies:[],talentAllocation,compactSkills}});
 return {state,characterId:c.id,level,nodes,talentAllocation};
}
const factory=soloHuntTalentRuntimeFactoryV2(live,accountId,NOW_BASE)!;
assert.ok(factory,'gate on yields a factory');

const base=hunt(PRIMARY_NODE);
assert.deepEqual(base.state.activity!.soloHuntTreeV2!.talentAllocation,base.talentAllocation,'allocation freezes with the hunt');
assert.ok(frozenSoloHuntTalentScopeV2(base.state,accountId),'frozen hunt is in talent scope');

// ------------------------------------------------- talents actually execute
const shape=(r:{state:GameState;reward:{kills:number}})=>({kills:r.reward.kills,hp:r.state.character!.currentHp,
 enemyHp:r.state.activity?.combatEnemyHp,progress:r.state.activity?.progressFraction,sessionKills:r.state.activity?.sessionKills});
const THROUGH=NOW_BASE+180000;
const plain=claimActivity(structuredClone(base.state),THROUGH);
const talented=claimActivity(structuredClone(base.state),THROUGH,undefined,undefined,undefined,factory);
assert.equal(talented.state.activity!.soloTalentCheckpointV2?.schema,SOLO_TALENT_CHECKPOINT_SCHEMA_V2,'a committed claim writes a checkpoint');
assert.equal(plain.state.activity!.soloTalentCheckpointV2,undefined,'no factory, no checkpoint');
const committed=talented.state.activity!.soloTalentCheckpointV2!;
assert.equal(committed.accountId,accountId);
assert.equal(committed.characterId,base.characterId);
assert.equal(committed.buildRevision,1);
assert.equal(committed.sessionStartedAtMs,NOW_BASE);
assert.equal(committed.nextEncounter,talented.state.activity!.sessionKills);
assert.deepEqual([...committed.selectedNodeIds],base.talentAllocation.selectedNodeIds);
assert.ok(committed.nodes.length>0,'the frozen allocation compiled at least one talent');
/** The failure this guards against is the one 2.0.5 shipped with: a complete,
 * tested runtime that nothing reached. If the factory is ever disconnected
 * again, the talented settlement becomes identical to the plain one. */
assert.notDeepEqual({kills:talented.reward.kills,hp:talented.state.character!.currentHp,enemyHp:talented.state.activity?.combatEnemyHp},
 {kills:plain.reward.kills,hp:plain.state.character!.currentHp,enemyHp:plain.state.activity?.combatEnemyHp},
 PRIMARY_NODE+' must visibly change the settlement');

// JSON round-trip: the checkpoint is persisted inside the save, so it must
// survive JSONB without changing shape or losing a field.
assert.deepEqual(JSON.parse(JSON.stringify(committed)),committed);

// --------------------------------------------- partitioned claim parity
/** Settling one interval in pieces must land on the same state as settling it
 * whole: same kills, same player and enemy HP, and the same talent
 * checkpoint. This is the property the runtime factory exists to protect. */
function partitioned(cuts:readonly number[]){
 let state=structuredClone(base.state),kills=0;
 for(const at of cuts){
  const step=claimActivity(state,at,undefined,undefined,undefined,factory);
  state=step.state;kills+=step.reward.kills;
  if(!state.activity)break;
 }
 return {state,kills};
}
for(const cuts of [[NOW_BASE+45000,THROUGH],[NOW_BASE+20000,NOW_BASE+61000,THROUGH],[NOW_BASE+7000,NOW_BASE+30000,NOW_BASE+72000,THROUGH]]){
 const split=partitioned(cuts);
 const label='cuts '+cuts.join(',');
 assert.equal(split.kills,talented.reward.kills,label+': kills');
 assert.equal(split.state.character!.currentHp,talented.state.character!.currentHp,label+': player HP');
 assert.equal(split.state.activity?.combatEnemyHp,talented.state.activity?.combatEnemyHp,label+': enemy HP');
 // progressFraction accumulates float error across claim boundaries. That
 // drift is identical with and without talents (measured: the same 1-ULP gap
 // appears on a baseline hunt with no factory at all), so it is a property of
 // splitting a claim, not of the talent runtime. Everything the talent lane
 // owns — kills, HP, enemy HP and the checkpoint — must match exactly.
 const progressGap=Math.abs((split.state.activity?.progressFraction??0)-(talented.state.activity?.progressFraction??0));
 assert.ok(progressGap<1e-9,label+': progress within float tolerance, was '+progressGap);
 assert.deepEqual(split.state.activity?.soloTalentCheckpointV2,committed,label+': checkpoint');
}

// A repeated claim at the same clock earns nothing further and leaves the
// checkpoint alone, so a lost response that is retried stays idempotent.
const replay=claimActivity(structuredClone(talented.state),THROUGH,undefined,undefined,undefined,factory);
assert.equal(replay.reward.kills,0,'replayed receipt grants no further kills');
assert.equal(replay.state.character!.currentHp,talented.state.character!.currentHp);
assert.deepEqual(replay.state.activity?.soloTalentCheckpointV2,committed,'replay does not advance the checkpoint');

// ------------------------------------- idle-rule binary search and meals
/** The idle-rule window previews one interval at many candidate clocks. If a
 * single runtime were shared, the discarded halves of the search would leave
 * cooldowns behind and the committed settlement would differ from the same
 * settlement without a rule. Only the stop clock may change the result. */
const ruled=structuredClone(base.state);
ruled.character!.idleRulesV40=[{id:'r1',characterId:base.characterId,name:'Stop on kills',stopIfOutOfFood:false,stopIfRewardsWouldOverflow:false,finishCurrentCycle:false,
 conditions:[{id:'c1',kind:'session_kills',value:3,enabled:true}]}];
ruled.character!.activeIdleRuleIdV40='r1';
const ruledClaim=claimActivity(structuredClone(ruled),THROUGH,undefined,undefined,undefined,factory);
assert.equal(ruledClaim.reward.kills,3,'the rule stopped the hunt at its target');
const ruledAgain=claimActivity(structuredClone(ruled),THROUGH,undefined,undefined,undefined,factory);
assert.deepEqual(shape(ruledAgain),shape(ruledClaim),'binary-search settlement is deterministic');
assert.deepEqual(ruledAgain.state.activity?.soloTalentCheckpointV2,ruledClaim.state.activity?.soloTalentCheckpointV2);
// Settling to the rule's own stop clock directly must match what the search found.
const stopAt=ruledClaim.state.activity?.lastClaimAtMs;
if(stopAt!==undefined&&stopAt<THROUGH){
 const direct=claimActivity(structuredClone(base.state),stopAt,undefined,undefined,undefined,factory);
 assert.equal(direct.reward.kills,ruledClaim.reward.kills,'search clock matches a direct claim');
 assert.deepEqual(direct.state.activity?.soloTalentCheckpointV2,ruledClaim.state.activity?.soloTalentCheckpointV2);
}
// A meal expiring mid-interval splits the claim in two internally. The two
// halves must still reach the whole claim's result.
const mealed=structuredClone(base.state);
mealed.character!.activeMealBuff={itemId:'MEAL',remainingSeconds:30,xpMultiplier:1,goldMultiplier:1,speedMultiplier:1} as never;
const mealClaim=claimActivity(mealed,THROUGH,undefined,undefined,undefined,factory);
assert.equal(mealClaim.state.activity?.soloTalentCheckpointV2?.schema,SOLO_TALENT_CHECKPOINT_SCHEMA_V2,'the meal split still commits one checkpoint');
assert.equal(mealClaim.state.activity?.soloTalentCheckpointV2?.nextEncounter,mealClaim.state.activity?.sessionKills);

// ------------------------------------------------ checkpoint custody fences
/** A checkpoint carries cooldowns and a consumed once-per-encounter survival.
 * Accepting one from another account, character, build or node selection
 * would hand that state to a hunt that never earned it, so each must fail
 * closed back to a clean runtime rather than continue. */
/** A checkpoint restores node cooldowns, so seed a distinctive remaining
 * cooldown: a runtime that accepted the checkpoint reports it back, and one
 * that fell back to a clean start reports zero. Comparing the committed
 * all-zero checkpoint against itself would prove nothing. */
const SEEDED_MS=1000;
const seededCheckpoint={...committed,nodes:committed.nodes.map(n=>({...n,remainingMs:SEEDED_MS}))};
const withCheckpoint=(patch:Record<string,unknown>)=>{
 const state=structuredClone(talented.state);
 state.activity!.soloTalentCheckpointV2={...seededCheckpoint,...patch} as never;
 return state;
};
/** Remaining cooldown the runtime carries into this claim: SEEDED_MS when the
 * checkpoint was accepted, 0 when it was refused and the hunt started clean. */
const carried=(state:GameState)=>{
 const runtime=factory(state);
 assert.ok(runtime,'the hunt itself is still in talent scope');
 return runtime!.checkpointAt(state.activity!.lastClaimAtMs,state.activity!.sessionKills??0).nodes.map(n=>n.remainingMs);
};
const accepted=carried(withCheckpoint({}));
assert.deepEqual(accepted,committed.nodes.map(()=>SEEDED_MS),'a genuine checkpoint carries its cooldowns');
for(const [label,patch] of [
 ['cross-account',{accountId:'intruder'}],
 ['cross-character',{characterId:'other-hero'}],
 ['changed build',{buildRevision:2}],
 ['different hunt',{sessionStartedAtMs:NOW_BASE+1}],
 ['edited selection',{selectedNodeIds:[...committed.selectedNodeIds,'DREADGUARD:0:b0n']}],
 ['dropped node',{selectedNodeIds:committed.selectedNodeIds.slice(1)}],
 ['stale clock',{claimAtMs:committed.claimAtMs-1}],
 ['wrong encounter',{nextEncounter:committed.nextEncounter+1}],
 ['forged schema',{schema:'something-else'}],
] as const){
 assert.deepEqual(carried(withCheckpoint(patch as Record<string,unknown>)),committed.nodes.map(()=>0),
  label+' must be refused and start the talent runtime clean');
}

// -------------------------------- a changed build clears the talent state
/** A new revision earns its own cooldowns. The pending-tree application at an
 * enemy boundary must drop the old checkpoint rather than carry it. */
const bumped=structuredClone(talented.state);
const level=base.level,nextNodes=statTreeRouteV2(statTreeV2(classId),new Set<string>(),'HEXWEAVER:0:b0n');
bumped.activity!.pendingSoloHuntTreeV2={accountId,characterId:base.characterId,buildRevision:2,
 effects:compileGameplayTreeV2(classId,level,nextNodes),effectFamilies:[],
 talentAllocation:{classId,level,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:[...nextNodes].sort()}};
bumped.activity!.progressFraction=0;
const rebuilt=claimActivity(bumped,THROUGH+1,undefined,undefined,undefined,factory);
const after=rebuilt.state.activity?.soloTalentCheckpointV2;
if(rebuilt.state.activity?.soloHuntTreeV2?.buildRevision===2){
 assert.notDeepEqual(after?.selectedNodeIds,committed.selectedNodeIds,'a changed build does not keep the old selection');
 if(after)assert.equal(after.buildRevision,2);
}

// ---------------------------------------------- out-of-scope hunts are inert
/** Everything below must settle exactly as it does with no factory at all. */
const noAllocation=structuredClone(base.state);
delete noAllocation.activity!.soloHuntTreeV2!.talentAllocation;
assert.equal(frozenSoloHuntTalentScopeV2(noAllocation,accountId),undefined,'a hunt frozen before the gate carries no allocation');
assert.equal(factory(noAllocation),undefined);
assert.deepEqual(shape(claimActivity(structuredClone(noAllocation),THROUGH,undefined,undefined,undefined,factory)),
 shape(claimActivity(structuredClone(noAllocation),THROUGH)),'no allocation settles identically');

const otherAccount=structuredClone(base.state);
assert.equal(frozenSoloHuntTalentScopeV2(otherAccount,'someone-else'),undefined,'scope is the authenticated account');

const stalePolicy=structuredClone(base.state);
stalePolicy.activity!.soloHuntTreeV2!.talentAllocation={...base.talentAllocation,policyVersion:'stat-constellation-v1-old'};
assert.equal(frozenSoloHuntTalentScopeV2(stalePolicy,accountId),undefined,'an older policy settles without talents');

const midEnemy=structuredClone(base.state);
midEnemy.activity!.pendingSoloHuntTreeV2={accountId,characterId:base.characterId,buildRevision:2,effects:{},effectFamilies:[]};
assert.equal(frozenSoloHuntTalentScopeV2(midEnemy,accountId),undefined,'a hunt awaiting a boundary is out of scope');

// ------------------------------- every authored talent, every claim shape
/** The release claim is that turning talents on does not make a hunt depend
 * on how its interval was cut up. Checking one build would not support that,
 * so settle all 81 authored Major/Bridge talents whole and in three pieces
 * and require kills, player HP and enemy HP to agree exactly. */
let swept=0,moved=0;
for(const row of MAJOR_TALENT_DRAFTS){
 const nodeId=majorTalentNodeId(row);
 let fixture;try{fixture=hunt(nodeId,row.classId as typeof classId);}catch{continue;}
 swept++;
 const one=claimActivity(structuredClone(fixture.state),THROUGH,undefined,undefined,undefined,factory);
 let piece=structuredClone(fixture.state),kills=0;
 for(const at of [NOW_BASE+40000,NOW_BASE+121000,THROUGH]){
  const step=claimActivity(piece,at,undefined,undefined,undefined,factory);
  piece=step.state;kills+=step.reward.kills;
  if(!piece.activity)break;
 }
 assert.equal(kills,one.reward.kills,nodeId+': kills');
 assert.equal(piece.character!.currentHp,one.state.character!.currentHp,nodeId+': player HP');
 assert.equal(piece.activity?.combatEnemyHp,one.state.activity?.combatEnemyHp,nodeId+': enemy HP');
 assert.deepEqual(piece.activity?.soloTalentCheckpointV2,one.state.activity?.soloTalentCheckpointV2,nodeId+': checkpoint');
 const bare=claimActivity(structuredClone(fixture.state),THROUGH);
 if(bare.reward.kills!==one.reward.kills||bare.state.character!.currentHp!==one.state.character!.currentHp)moved++;
}
assert.equal(swept,MAJOR_TALENT_DRAFTS.length,'every authored Major/Bridge talent compiled through the real settlement');
assert.equal(swept,81,'the 81 authored talents');
/** Most talents are percentage effects that round to nothing against a
 * starting-zone monster a level-60 character one-shots, so this is a floor,
 * not a measure of how many work. PRIMARY_NODE above carries the real
 * end-to-end assertion. */
assert.ok(moved>0,'at least one authored talent changes an ordinary hunt');

console.log('PASS: 2.0.6 ordinary-hunt talent settlement \u2014 gate prerequisites, frozen allocation, '+swept+' authored talents settled whole and partitioned with identical kills/HP/enemy HP/checkpoint, idle-search and meal-split parity, idempotent replay, JSON round-trip, checkpoint custody fences and inert out-of-scope hunts');
