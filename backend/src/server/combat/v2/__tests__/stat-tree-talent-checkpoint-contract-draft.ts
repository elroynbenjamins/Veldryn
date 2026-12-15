import assert from 'node:assert/strict';
import {TALENT_CHECKPOINT_SCHEMA,checkpointDigestDraft,validateTalentCheckpointDraft,validateTalentCheckpointAdvanceDraft,type TalentCheckpointBindingDraft,type DurableTalentCheckpointDraft} from '../stat-tree-talent-checkpoint-contract-draft';
const binding:TalentCheckpointBindingDraft={runId:'qa-run',buildDigest:checkpointDigestDraft({level:60,skills:['skill-a'],revision:4}),
 players:[{actorId:'hero',maxHp:1000,abilityIds:['skill-a']}],actors:[{actorId:'hero',nodes:[
  {nodeId:'survival',cooldownMs:0,once:true},{nodeId:'queue',cooldownMs:6000,once:false}]}]};
const cp:DurableTalentCheckpointDraft={schema:TALENT_CHECKPOINT_SCHEMA,runId:binding.runId,buildDigest:binding.buildDigest,
 completedRoom:0,receiptId:'room-0',previousReceiptId:null,durationMs:3000,
 actors:[{actorId:'hero',nodes:[{nodeId:'survival',remainingMs:0,used:true},{nodeId:'queue',remainingMs:4000,used:false}]}],
 players:{hero:{hp:1,downed:false,cooldownRemainingMs:{'skill-a':2000},basicAttackRemainingMs:500}}};
const next={...cp,completedRoom:1,receiptId:'room-1',previousReceiptId:'room-0'};
const validate=(raw:unknown)=>validateTalentCheckpointDraft(raw,binding);
assert.deepEqual(validate(JSON.parse(JSON.stringify(cp))),cp);
assert.notEqual(validate(cp),cp);
assert.equal(checkpointDigestDraft({a:1,b:[2,3]}),checkpointDigestDraft({b:[2,3],a:1}));
assert.notEqual(checkpointDigestDraft([1,2]),checkpointDigestDraft([2,1]));
assert.deepEqual(validateTalentCheckpointAdvanceDraft(null,cp,binding),cp);
assert.deepEqual(validateTalentCheckpointAdvanceDraft(cp,next,binding),next);
assert.throws(()=>validateTalentCheckpointAdvanceDraft(null,next,binding),/sequence/);
assert.throws(()=>validateTalentCheckpointAdvanceDraft(cp,{...next,completedRoom:2},binding),/sequence/);
assert.throws(()=>validateTalentCheckpointAdvanceDraft(cp,{...next,previousReceiptId:'foreign'},binding),/sequence/);
assert.throws(()=>validate({...cp,buildDigest:'0'.repeat(64)}),/scope/);
assert.throws(()=>validate({...cp,runId:'foreign'}),/scope/);
assert.throws(()=>validate({...cp,untrusted:true}),/scope/);
const nodes=cp.actors[0].nodes;
const withNodes=(rows:unknown[])=>({...cp,actors:[{actorId:'hero',nodes:rows}]});
assert.throws(()=>validate(withNodes([nodes[0],nodes[0]])),/node_duplicate/);
assert.throws(()=>validate(withNodes([nodes[0],{...nodes[1],remainingMs:6001}])),/node/);
assert.throws(()=>validate(withNodes([nodes[0],{...nodes[1],remainingMs:-1}])),/node/);
assert.throws(()=>validate(withNodes([nodes[0],{...nodes[1],used:true}])),/node/);
assert.throws(()=>validateTalentCheckpointAdvanceDraft(cp,{...next,actors:[{actorId:'hero',nodes:[{...nodes[0],used:false},nodes[1]]}]},binding),/survival_reset/);
assert.throws(()=>validate({...cp,players:{hero:{...cp.players.hero,hp:1001}}}),/player/);
assert.throws(()=>validate({...cp,players:{hero:{...cp.players.hero,hp:0}}}),/player/);
assert.throws(()=>validate({...cp,players:{hero:{...cp.players.hero,cooldownRemainingMs:{foreign:100}}}}),/player/);
assert.throws(()=>validate({...cp,players:{hero:{...cp.players.hero,basicAttackRemainingMs:1.5}}}),/player/);
assert.throws(()=>validate({...cp,players:{}}),/scope/);
console.log('PASS: durable checkpoint JSON round trip, identity, bounded cooldowns, sequence and consumed survival');
