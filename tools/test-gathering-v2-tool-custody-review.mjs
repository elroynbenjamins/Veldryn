import assert from 'node:assert/strict';
import {TOOL_CANDIDATES} from './gathering-v2-modifier-review.mjs';
import {catalogue} from './gathering-v2-resource-review.mjs';
import {makeReviewSnapshot,previewClaim} from './gathering-v2-settlement-review.mjs';
import {candidateCustodyDigest as digest,reviewCandidateToolCustody,makeOwnedCandidateGatheringSnapshot} from './gathering-v2-tool-custody-review.mjs';
const skills=['mining','woodcutting','fishing','herbalism'],secret='candidate-fixture-not-live';
const fixture=(skill,mask=31,kind='xp')=>{
 const templates=TOOL_CANDIDATES.filter(t=>t.skill===skill);
 const copies=templates.flatMap((t,i)=>{
  const make=(place,suffix)=>({definitionId:t.id,copyId:skill+'_'+t.tier+'_'+suffix,receiptId:'receipt_'+skill+'_'+t.tier+'_'+suffix,
   holderId:place==='bank'?null:'c1',place,roll:{kind,value:t.ranges[kind][1]}});
  return [make(mask&(1<<i)?'active':'bank','main'),make('reserve','reserve')];
 });
 return {accountId:'qa',characterId:'c1',revision:7,skill,level:100,ownedCharacterIds:['c1','c2'],copies,
  receipts:copies.map(c=>({receiptId:c.receiptId,copyId:c.copyId,definitionId:c.definitionId,accountId:'qa',crafterId:'c1',sourceRevision:6,committed:true,roll:structuredClone(c.roll)}))};
};
const inspect=x=>{const before=digest(x);return reviewCandidateToolCustody(x,(a,r,d)=>a==='qa'&&r===7&&d===before,true)};
let subsets=0,settlements=0;
for(const skill of skills){
 for(let mask=0;mask<32;mask++){
  const input=fixture(skill,mask),before=digest(input),result=inspect(input);
  assert.equal(result.reason,'review_only');assert.equal(result.activeTools.length,input.copies.filter(c=>c.place==='active').length);
  assert.equal(result.modifiers.bonusesBps.xp,input.copies.filter(c=>c.place==='active').reduce((n,c)=>n+c.roll.value*100,0));
  assert.equal(result.mayEquip,false);assert.equal(digest(input),before);subsets++;
 }
 assert.equal(inspect(fixture(skill)).modifiers.bonusesBps.xp,3200);
 for(const r of catalogue.resources.filter(r=>r.skill===skill&&r.tier===5&&r.source.kind==='targeted_node')){
  const loc=r.source.authoredLocation??r.source.locationCandidate;
  const scope={accountId:'qa',characterId:'c1',activityId:'qa_'+skill,nodeId:r.source.candidateNodeId,skillId:skill,zoneId:loc.zoneId,areaId:loc.areaId,startedAtMs:1000,revision:7,professionLevel:100,method:'balanced'};
  const input=fixture(skill,31,'speed'),before=digest(input);
  const review=makeOwnedCandidateGatheringSnapshot(input,scope,(a,v,d)=>a==='qa'&&v===7&&d===before,secret,true);
  assert.ok(review.snapshot);assert.equal(review.sourceVerified,false);
  const plain=makeReviewSnapshot(scope,secret).snapshot;
  assert.ok(review.snapshot.cycleMs<plain.cycleMs);
  const result=previewClaim(review.snapshot,3601000);
  assert.equal(result.mayGrant,false);assert.ok(result.actions>=previewClaim(plain,3601000).actions);
  const part=previewClaim(review.snapshot,1801000),rest=previewClaim(part.next,3601000);
  assert.equal(part.actions+rest.actions,result.actions);assert.equal(rest.next.remainderMs,result.next.remainderMs);
  assert.equal(digest(input),before);settlements++;
  assert.equal(makeOwnedCandidateGatheringSnapshot(input,{...scope,activeTools:[]},()=>true,secret,true).reason,'scope_mismatch');
 }
}
const hand=fixture('herbalism',0),neutral=inspect(hand);
assert.equal(neutral.modifiers.bonusesBps.speed,0);assert.equal(neutral.modifiers.bonusesBps.xp,0);
const bad=(change,reason)=>{const s=fixture('herbalism');change(s);assert.equal(inspect(s).reason,reason)};
bad(s=>s.copies.push(structuredClone(s.copies[0])),'invalid_copy');
bad(s=>s.copies[1].place='active','duplicate_slot');
bad(s=>s.copies[0].roll.value=99,'receipt_mismatch');
bad(s=>{s.copies[0].roll.value=99;s.receipts[0].roll.value=99},'invalid_roll');
bad(s=>s.receipts[0].sourceRevision=8,'invalid_receipt');
bad(s=>s.receipts[0].accountId='foreign','invalid_receipt');
bad(s=>s.copies[0].holderId='foreign','invalid_holder');
bad(s=>s.receipts[0].crafterId='c2','cross_character_roll_pending');
bad(s=>s.copies.pop(),'unlocated_copy');
bad(s=>s.copies[0].definitionId='COPPER_PICKAXE','invalid_copy');
bad(s=>s.level=1,'tool_identity');
assert.equal(reviewCandidateToolCustody(fixture('herbalism'),()=>false,true).reason,'unverified_custody');
assert.equal(reviewCandidateToolCustody(fixture('herbalism'),()=>true).reason,'disabled');
assert.equal(subsets,128);assert.equal(settlements,16);
console.log('PASS: 128 candidate tool subsets, 16 T5 one-hour split-claim fixtures, 4 professions and 11 negative custody cases');
