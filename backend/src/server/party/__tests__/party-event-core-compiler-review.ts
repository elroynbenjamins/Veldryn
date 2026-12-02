import {strict as assert} from 'node:assert';
import {bosses,profiles,setup} from '../../combat/v2/__tests__/ten-slot-boss-fixture';
import {preparePartyEventEquipmentActorReviewV2} from '../../combat/v2/unified-equipment-encounter';
import {prepareFullyEquippedPartyV92} from '../weekly-party-event-eq2-traits-v92';
const rows=(['IRONWARDEN','RAVAGER'] as const).map(classId=>{
 const f=setup(classId,0,bosses[0],profiles[1]);
 return {actor:f.actor,build:f.build,equipment:f.runtime,exactTraitReceipts:f.signedPort};
});
const first=rows[0];
assert.throws(()=>preparePartyEventEquipmentActorReviewV2(first.actor,first.build,first.equipment),/review_disabled/);
assert.throws(()=>prepareFullyEquippedPartyV92(rows),/unreleased/);
const prepared=prepareFullyEquippedPartyV92(rows,true);
assert.equal(prepared.players.length,2);
assert.equal(prepared.sources.length,2);
assert.equal(prepared.evidence.length,2);
assert.equal(new Set(prepared.sources.flatMap(s=>s.ownedEquippedInstanceIds)).size,20);
assert.deepEqual(prepared,prepareFullyEquippedPartyV92(rows,true));
assert.throws(()=>prepareFullyEquippedPartyV92([first,first],true),/duplicate_equipment_party_owner|duplicate_party_equipment_copy/);
assert.throws(()=>prepareFullyEquippedPartyV92([{...first,actor:{...first.actor}},rows[1]],true),/untrusted_complete_item_build/);
const previous=process.env.NODE_ENV;
try{
 process.env.NODE_ENV='production';
 assert.throws(()=>preparePartyEventEquipmentActorReviewV2(first.actor,first.build,first.equipment,true),/review_disabled/);
 assert.throws(()=>prepareFullyEquippedPartyV92(rows,true),/unreleased/);
}finally{
 if(previous===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previous;
}
console.log('PASS: consolidated Party Event exact ten-slot actor compilation, distinct copy ownership and production denial');
