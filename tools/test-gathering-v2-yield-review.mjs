import assert from 'node:assert/strict';
import {settleFractionalYield} from './gathering-v2-yield-review.mjs';
import {makeReviewSnapshot,makeFixtureLedger,previewClaim} from './gathering-v2-settlement-review.mjs';
import {catalogue} from './gathering-v2-resource-review.mjs';
for(const bonus of [0,1,50,100,500,2500,10000]){
 for(const base of [1,2,3]){
  let carry=0,units=0;
  for(let i=0;i<1000;i++){const r=settleFractionalYield(base,10000+bonus,carry);units+=r.quantity;carry=r.remainderBps;}
  const one=settleFractionalYield(base*1000,10000+bonus);
  assert.deepEqual({quantity:units,remainderBps:carry},one);
 }
}
let carry=0;const sequence=[];
for(let i=0;i<8;i++){const r=settleFractionalYield(1,12500,carry);sequence.push(r.quantity);carry=r.remainderBps;}
assert.deepEqual(sequence,[1,1,1,2,1,1,1,2]);assert.equal(carry,0);
assert.deepEqual(settleFractionalYield(200,10050),{quantity:201,remainderBps:0});
assert.deepEqual(settleFractionalYield(0,12500,7500),{quantity:0,remainderBps:7500});
assert.deepEqual(settleFractionalYield(1,9000,7500),{quantity:1,remainderBps:6500});
for(const args of [[-1,12500,0],[1,1.5,0],[1,12500,10000],[1,12500,-1],[Infinity,10000,0],[Number.MAX_SAFE_INTEGER,20000,0]])assert.throws(()=>settleFractionalYield(...args));
const secret='fixture-yield-review-secret';
const request=(id,activityId,overrides={})=>{
 const r=catalogue.resources.find(x=>x.itemId===id),loc=r.source.authoredLocation??r.source.locationCandidate;
 return {accountId:'accountA',characterId:'charA',activityId,nodeId:r.source.candidateNodeId,skillId:r.skill,zoneId:loc.zoneId,areaId:loc.areaId,professionLevel:100,season:'spring',startedAtMs:1000,revision:0,...overrides};
};
for(const [a,b] of [['COPPER_ORE','GREENWOOD_LOG'],['DEWLEAF','MOSS_FIBER'],['MEADOW_PERCH','SILVERFIN']]){
 const s=makeReviewSnapshot(request(a,'first'),secret).snapshot;assert.ok(s);
 const ledger=makeFixtureLedger(s),at=s.startedAtMs+s.cycleMs;
 const first=ledger.previewAndAdvance(0,at);assert.ok(first.next.yieldRemainder>0);
 const oldCarry=first.next.yieldRemainder;
 const wrong=ledger.previewAndSwitch(1,at,request(b,'second',{characterId:'other'}));assert.equal(wrong.reason,'activity_identity');assert.equal(ledger.read(),first.next);
 const invalid=ledger.previewAndSwitch(1,at,request(b,'second',{nodeId:'FAKE'}));assert.equal(invalid.reason,'unknown_node');assert.equal(ledger.read(),first.next);
 const moved=ledger.previewAndSwitch(1,at,request(b,'second'));assert.equal(moved.next.yieldRemainder,0);
 const bAt=at+moved.next.cycleMs;
 const bClaim=ledger.previewAndAdvance(2,bAt);assert.ok(bClaim.next.yieldRemainder>0);
 assert.equal(ledger.previewAndSwitch(3,bAt,request(a,'first')).reason,'activity_identity');
 assert.equal(ledger.previewAndSwitch(2,bAt,request(a,'third')).reason,'stale_revision');
 const restored=ledger.previewAndSwitch(3,bAt,request(a,'third',{season:'autumn'}));
 assert.equal(restored.next.yieldRemainder,oldCarry);assert.equal(restored.next.yieldBp,10300);
 assert.equal(restored.mayGrant,false);assert.equal(restored.mayCommit,false);
 const other=makeFixtureLedger(makeReviewSnapshot(request(a,'independent',{characterId:'charB'}),secret).snapshot);
 assert.equal(other.read().yieldRemainder,0);
 const next=previewClaim(restored.next,bAt+restored.next.cycleMs);assert.ok(next.next);assert.equal(next.next.ordinal,1);
}
console.log('Fixed-point yield, single-ore cadence, split conservation and resource-specific carry across switches passed.');
