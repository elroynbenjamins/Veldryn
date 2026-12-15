/** Private runtime and engine continuation regressions. No DB or live routes. */
import assert from 'node:assert/strict';
import type {CombatInput,CombatantDefinition} from '../../types';
import type {ClassIdV2} from '../build-contract';
import {RESOURCE_BY_CLASS_V2} from '../class-resource-policy-v2';
import {CANDIDATE_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
import {issueTalentAuthorityDraft} from '../stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,type TalentRoomCheckpointDraft,type TalentEventDraft} from '../stat-tree-talent-runtime-draft';
import {issueTalentEngineReviewAuthority,prepareTalentNextRoomDraft,exportDurableTalentRoomDraft,prepareDurableTalentNextRoomDraft} from '../stat-tree-talent-engine-review';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
const allocation=(classId:ClassIdV2,path:number)=>({encounterId:'qa-run',actorId:'hero',accountId:'qa',characterId:'qa-hero',
 classId,level:60,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,
 selectedNodeIds:['t1','t2','t3','t4','t5','t6','b0a','b0b','b0c','b0n','b0f','k'].map(x=>classId+':'+path+':'+x)});
const event=(kind:TalentEventDraft['kind'],sequence:number,now:number,extra:Partial<TalentEventDraft>={}):TalentEventDraft=>({
 encounterId:'qa-run',actorId:'hero',sourceId:'native_skill',origin:'native',kind,sequence,actionSequence:sequence,
 now,eligible:true,successful:true,hostile:true,owner:{id:'hero',hp:500,maxHp:1000},abilityId:'native_skill',...extra});
const fatal=(sequence:number,now:number)=>event('fatal_hit',sequence,now,{owner:{id:'hero',hp:0,maxHp:1000},beforeHp:100,afterHp:0,scripted:false});
const survivalToken=issueTalentAuthorityDraft(allocation('RAVAGER',2));
const first=createTalentRuntimeDraft(survivalToken);
assert.equal(first.dispatch(fatal(1,100)).filter(r=>r.action==='survive_at_one_hp').length,1);
const saved=first.checkpointRoom(500);
assert.throws(()=>first.checkpointRoom(99),/room_boundary_time/);
assert.throws(()=>createTalentRuntimeDraft(survivalToken,{} as TalentRoomCheckpointDraft),/room_checkpoint_identity/);
assert.throws(()=>createTalentRuntimeDraft(issueTalentAuthorityDraft(allocation('RAVAGER',2)),saved),/room_checkpoint_identity/);
const second=createTalentRuntimeDraft(survivalToken,saved);
assert.equal(second.dispatch(fatal(1,0)).filter(r=>r.action==='survive_at_one_hp').length,0);
const third=createTalentRuntimeDraft(survivalToken,second.checkpointRoom(10000));
assert.equal(third.dispatch(fatal(1,20000)).filter(r=>r.action==='survive_at_one_hp').length,0);
assert.equal(createTalentRuntimeDraft(issueTalentAuthorityDraft(allocation('RAVAGER',2))).dispatch(fatal(1,0)).filter(r=>r.action==='survive_at_one_hp').length,1);
const arcaneToken=issueTalentAuthorityDraft(allocation('HEXWEAVER',0));
const arcane=createTalentRuntimeDraft(arcaneToken);
const fullSpend=(sequence:number,now:number)=>event('resource_spend',sequence,now,{spent:5,resourceBefore:5,offensive:true});
const cast=(sequence:number,now:number)=>event('offensive_cast',sequence,now);
arcane.dispatch(fullSpend(1,1000));
const resumed=createTalentRuntimeDraft(arcaneToken,arcane.checkpointRoom(3000));
const overload=(rows:ReturnType<typeof resumed.dispatch>)=>rows.filter(r=>r.nodeId==='HEXWEAVER:0:k');
assert.equal(overload(resumed.dispatch(cast(1,0))).length,0,'temporary queue does not cross rooms');
resumed.dispatch(fullSpend(2,3999));
assert.equal(overload(resumed.dispatch(cast(3,3999))).length,0,'remaining cooldown cannot be bypassed');
resumed.dispatch(fullSpend(4,4000));
assert.equal(overload(resumed.dispatch(cast(5,4001)))[0]?.amount,.14,'cooldown resumes at exact boundary');
const speedToken=issueTalentAuthorityDraft(allocation('WAYFINDER',1)),speed=createTalentRuntimeDraft(speedToken);
speed.dispatch(event('direct_hit',1,100));
assert.ok(speed.speedBonus(100)>0);
const nextSpeed=createTalentRuntimeDraft(speedToken,speed.checkpointRoom(200));
assert.equal(nextSpeed.speedBonus(0),0);
assert.equal(nextSpeed.dispatch(event('direct_hit',1,899)).filter(r=>r.nodeId==='WAYFINDER:1:k').length,0);
assert.equal(nextSpeed.dispatch(event('direct_hit',2,900)).find(r=>r.nodeId==='WAYFINDER:1:k')?.amount,.01);
const stats={maxHp:5000,attackPower:10000,healingPower:0,defense:100,accuracy:140000,evasion:0,critChance:0,critMultiplier:1.5,haste:0};
const hero:CombatantDefinition={id:'hero',classId:'RAVAGER',team:'players',role:'damage',name:'Review hero',level:60,
 combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2.RAVAGER,specializationId:'review'},stats,abilities:[],basicAttackMs:1000,basicAttackCoeff:1};
const foe=(id:string):CombatantDefinition=>({id,team:'enemies',role:'enemy',name:'Review enemy',level:60,
 stats:{...stats,maxHp:1,attackPower:1,defense:0},abilities:[],basicAttackMs:2000,basicAttackCoeff:1});
const room=(index:number):CombatInput=>({seed:'qa-room-'+index,players:[structuredClone(hero)],enemies:[foe('enemy-'+index)],tickMs:10,maxDurationMs:5000});
const initial=room(0),authority=issueTalentEngineReviewAuthority(initial,[allocation('RAVAGER',2)]);
const win=simulateCombatWithServerAuthoritiesV2(initial,{talentReview:authority});
assert.equal(win.victory,true);
assert.throws(()=>prepareTalentNextRoomDraft(structuredClone(win),room(1)),/room_continuation_scope/);
assert.throws(()=>prepareTalentNextRoomDraft(win,{...room(1),initialPlayerState:{}}),/room_continuation_scope/);
const changed=room(1);changed.players[0].stats.attackPower+=1;
assert.throws(()=>prepareTalentNextRoomDraft(win,changed),/room_continuation_scope/);
const continuation=prepareTalentNextRoomDraft(win,room(1));
assert.equal(continuation.roomIndex,1);
assert.equal(continuation.input.initialPlayerState?.hero.hp,win.players[0].hp);
assert.throws(()=>prepareTalentNextRoomDraft(win,room(2)),/room_continuation_scope/);
assert.throws(()=>issueTalentEngineReviewAuthority(continuation.input,[allocation('RAVAGER',2)]),/stat_talent_engine_review_scope/);
const wonAgain=simulateCombatWithServerAuthoritiesV2(continuation.input,{talentReview:continuation.authority});
assert.equal(wonAgain.victory,true);
assert.deepEqual(wonAgain,simulateCombatWithServerAuthoritiesV2(continuation.input,{talentReview:continuation.authority}));
assert.equal(prepareTalentNextRoomDraft(wonAgain,room(2)).roomIndex,2);
console.log('PASS: room checkpoints, encounter-once survival, remaining cooldowns, cleared transient queues and immutable room authority');

const exported=exportDurableTalentRoomDraft(win,'receipt-0',null);
const recovered=prepareDurableTalentNextRoomDraft(room(1),[allocation('RAVAGER',2)],
 JSON.parse(JSON.stringify(exported.checkpoint)),{runId:exported.binding.runId,completedRoom:0,receiptId:'receipt-0',buildDigest:exported.binding.buildDigest});
assert.equal(recovered.roomIndex,1);
assert.deepEqual(recovered.input.initialPlayerState,continuation.input.initialPlayerState);
assert.deepEqual(simulateCombatWithServerAuthoritiesV2(recovered.input,{talentReview:recovered.authority}),wonAgain);
assert.throws(()=>prepareDurableTalentNextRoomDraft(room(1),[{...allocation('RAVAGER',2),revision:2}],exported.checkpoint,
 {runId:exported.binding.runId,completedRoom:0,receiptId:'receipt-0',buildDigest:exported.binding.buildDigest}),/checkpoint_scope/);
assert.throws(()=>prepareDurableTalentNextRoomDraft(room(1),[allocation('RAVAGER',2)],exported.checkpoint,
 {runId:exported.binding.runId,completedRoom:1,receiptId:'receipt-0',buildDigest:exported.binding.buildDigest}),/room_checkpoint_sequence/);
