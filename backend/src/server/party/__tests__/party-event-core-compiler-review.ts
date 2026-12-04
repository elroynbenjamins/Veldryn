import {readGuildBossViewerReviewV2} from '../../combat/v2/guild-boss-viewer-review';
import {recordGuildDurableOutcomeReviewV2,type DurableGuildOutcomeReviewV2} from '../../combat/v2/guild-durable-outcome-review';
import {readIssuedGuildReviewEvidenceV2} from '../../combat/v2/guild-owned-combat-review';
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

import {readCompiledGuildOwnedReviewV2,type FrozenGuildRosterReviewV2} from '../../combat/v2/guild-owned-roster-review';
import {readCompiledPartyVisualReviewV2} from '../weekly-party-visual-reader-review';
async function testGroupReaders(){
 const scope={accountId:'QA_OWNED_ACCOUNT',encounterId:'QA_OWNED_ROSTER'};
 const guildRows=(['IRONWARDEN','RAVAGER','DAWNKEEPER'] as const).map(classId=>{
  const f=setup(classId,0,bosses[0],profiles[1]);
  return {actor:f.actor,build:f.build,equipment:f.runtime,exactTraitReceipts:{...f.signedPort,accountId:scope.accountId}};
 });
 const focus=guildRows[0].equipment.characterId;
 const boss=setup('IRONWARDEN',0,bosses[0],profiles[1]).input.enemies[0];
 const frozen:FrozenGuildRosterReviewV2={...scope,guildId:'QA_GUILD',revision:1,seed:'QA_GUILD_READER_SEED',maxDurationMs:5000,boss,members:[guildRows[2],guildRows[0],guildRows[1]],verifyFrozen:()=>true};
 let reads=0;
 const reader={readFrozen:async(s:typeof scope)=>{reads++;assert.deepEqual(s,scope);return frozen;}};
 await assert.rejects(()=>readCompiledGuildOwnedReviewV2(reader,scope,focus),/unreleased/);assert.equal(reads,0);
 const result=await readCompiledGuildOwnedReviewV2(reader,scope,focus,true);
 assert.equal(reads,1);assert.equal(result.mode,'guild_owned');assert.equal(result.focusActorId,'ally-1');
 assert.deepEqual(result.actors.slice(0,3).map(a=>'role' in a?a.role:undefined),['tank','damage','support']);
 assert.ok(result.stateFrames?.length);assert.equal(result.claimable,false);assert.equal(result.rewardGranted,false);
 const changed=(row:FrozenGuildRosterReviewV2)=>({readFrozen:async()=>row});
 await assert.rejects(()=>readCompiledGuildOwnedReviewV2(changed({...frozen,accountId:'OTHER'}),scope,focus,true),/frozen_scope_invalid/);
 await assert.rejects(()=>readCompiledGuildOwnedReviewV2(changed({...frozen,members:[guildRows[0],guildRows[0]]}),scope,focus,true),/duplicate_or_foreign_roster/);
 await assert.rejects(()=>readCompiledGuildOwnedReviewV2(changed({...frozen,members:[{...guildRows[0],exactTraitReceipts:{...guildRows[0].exactTraitReceipts,accountId:'OTHER'}}]}),scope,focus,true),/source_mismatch/);
 await assert.rejects(()=>readCompiledGuildOwnedReviewV2(reader,scope,'OTHER',true),/focus_not_owned/);
 await assert.rejects(()=>readCompiledGuildOwnedReviewV2(changed({...frozen,verifyFrozen:()=>false}),scope,focus,true),/persisted_ledger_not_verified/);
 // Recompute the reserved encounter independently of the first displayed replay.
 const evidence=readIssuedGuildReviewEvidenceV2(result);assert.ok(evidence);
 const weekScope={...scope,guildId:frozen.guildId,weekKey:'QA_WEEK'};
 const reservation={...weekScope,requestId:'QA_DURABLE_REQUEST',combatDigest:evidence.combatDigest,focusCharacterId:focus};
 let stored:DurableGuildOutcomeReviewV2|undefined,recordCalls=0,reloads=0;
 const writer={scope:weekScope,requestId:reservation.requestId,reader:{readFrozenReservation:async(row:typeof reservation)=>{reloads++;assert.deepEqual(row,reservation);return frozen;}},store:{readReservation:async()=>reservation,recordVerified:async(row:DurableGuildOutcomeReviewV2)=>{recordCalls++;stored??={...row};return {...stored};}}};
 await assert.rejects(()=>recordGuildDurableOutcomeReviewV2(writer),/unreleased/);assert.equal(reloads,0);
 const durable=await recordGuildDurableOutcomeReviewV2(writer,true);
 assert.equal(durable.resultDigest,evidence.resultDigest);assert.equal(durable.bossFinalHp,evidence.bossFinalHp);
 assert.deepEqual(await recordGuildDurableOutcomeReviewV2(writer,true),durable);assert.equal(reloads,2);assert.equal(recordCalls,2);
 await assert.rejects(()=>recordGuildDurableOutcomeReviewV2({...writer,store:{...writer.store,readReservation:async()=>({...reservation,accountId:'FOREIGN'})}},true),/reservation_mismatch/);
 await assert.rejects(()=>recordGuildDurableOutcomeReviewV2({...writer,reader:{readFrozenReservation:async()=>({...frozen,seed:'QA_OTHER_SEED'})}},true),/outcome_mismatch/);
 await assert.rejects(()=>recordGuildDurableOutcomeReviewV2({...writer,reader:{readFrozenReservation:async()=>({...frozen,verifyFrozen:()=>false})}},true),/persisted_ledger_not_verified/);
 await assert.rejects(()=>recordGuildDurableOutcomeReviewV2({...writer,store:{...writer.store,recordVerified:async(row)=>({...row,resultDigest:row.resultDigest==='f'.repeat(64)?'e'.repeat(64):'f'.repeat(64)})}},true),/invalid_readback/);
 console.log('PASS: independently recompiled reservation outcome, exact digest, frozen source and readback fences');
 // Viewer scope is derived from a verified principal, never request JSON.
 const viewRow={...weekScope,requestId:reservation.requestId,state:'settled',creditedDamage:123,combatDigest:reservation.combatDigest};
 const viewer={...writer,encounterId:scope.encounterId,mode:'read' as const,port:{readVerifiedPrincipal:async()=>({accountId:scope.accountId}),resolveAttemptScope:async()=>weekScope,readScopedReceipt:async()=>viewRow}};
 const publicReceipt=await readGuildBossViewerReviewV2(viewer,true);
 assert.deepEqual(publicReceipt,{requestId:reservation.requestId,encounterId:scope.encounterId,state:'settled',creditedDamage:123,claimable:false,rewardGranted:false});
 await assert.rejects(()=>readGuildBossViewerReviewV2(viewer),/unreleased/);
 await assert.rejects(()=>readGuildBossViewerReviewV2({...viewer,port:{...viewer.port,readVerifiedPrincipal:async()=>null}},true),/unauthenticated/);
 await assert.rejects(()=>readGuildBossViewerReviewV2({...viewer,port:{...viewer.port,resolveAttemptScope:async()=>({...weekScope,accountId:'FOREIGN'})}},true),/not_available/);
 await assert.rejects(()=>readGuildBossViewerReviewV2({...viewer,port:{...viewer.port,readScopedReceipt:async()=>({...viewRow,guildId:'FOREIGN'})}},true),/not_available/);
 await assert.rejects(()=>readGuildBossViewerReviewV2({...viewer,port:{...viewer.port,readScopedReceipt:async()=>({...viewRow,state:'voided',creditedDamage:123})}},true),/invalid_receipt/);
 console.log('PASS: private verified viewer and exact receipt scope, no internal digest exposure');
 let partyReads=0;const emptyParty={readFrozen:async()=>{partyReads++;return null;}};
 await assert.rejects(()=>readCompiledPartyVisualReviewV2(emptyParty,scope),/unreleased/);assert.equal(partyReads,0);
 await assert.rejects(()=>readCompiledPartyVisualReviewV2(emptyParty,scope,true),/not_available/);assert.equal(partyReads,1);
 console.log('PASS: compiled same-account three-character roster reader and private delivery denial cases (synthetic privileged ports)');
}
void testGroupReaders().catch(error=>{console.error(error);process.exitCode=1;});
