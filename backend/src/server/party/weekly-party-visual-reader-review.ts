/** Private read-only adapter for an authenticated Party Event viewer.
 * The repository is a required privileged frozen-record reader, not an
 * HTTP handler or a database implementation. Never accept client build data.
 */
import type {CombatantDefinition} from '../combat/types';
import {prepareFullyEquippedPartyV92,PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,type TrustedPartyV92BuildInput,type FrozenPartyEventV92Witness,type VerifiedPartyEventV92Ports} from './weekly-party-event-eq2-traits-v92';
import {reviewPartyEventVisualReplayV2} from './weekly-party-event-replay-v96';
export interface FrozenPartyVisualSourceV2{
 readonly witness:FrozenPartyEventV92Witness;
 readonly boss:CombatantDefinition;
 readonly members:readonly TrustedPartyV92BuildInput[];
 readonly ports:VerifiedPartyEventV92Ports;
}
export interface PartyVisualReaderV2{
 /** Read immutable encounter, frozen roster, independently verified item
  * and build receipts. Enforce authenticated viewer access in storage. */
 readonly readFrozen:(scope:{accountId:string;encounterId:string})=>Promise<FrozenPartyVisualSourceV2|null>;
}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
export async function readCompiledPartyVisualReviewV2(reader:PartyVisualReaderV2,scope:{accountId:string;encounterId:string},qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')throw Error('party_visual_reader_v2_unreleased');
 if(!reader||typeof reader.readFrozen!=='function'||!scope||!id(scope.accountId)||!id(scope.encounterId))throw Error('party_visual_reader_v2_invalid_scope');
 const row=await reader.readFrozen({accountId:scope.accountId,encounterId:scope.encounterId});
 if(!row||row.witness?.encounterId!==scope.encounterId||!Array.isArray(row.witness.roster)||
  row.witness.roster.filter(m=>m.accountId===scope.accountId).length!==1||
  !Array.isArray(row.members)||row.members.length!==row.witness.roster.length||
  !row.boss||typeof row.ports?.verifyPersisted!=='function')throw Error('party_visual_reader_v2_not_available');
 const prepared=prepareFullyEquippedPartyV92(row.members,true);
 // Do not reorder an already committed frozen party; the V92 witness binds
 // each compiled member and exact receipt revision to its original position.
 if(prepared.sources.some((s,i)=>s.accountId!==row.witness.roster[i].accountId||
  s.characterId!==row.witness.roster[i].characterId||s.actorId!==row.witness.roster[i].actorId||
  s.revision!==row.witness.roster[i].receiptRevision||s.equipmentReceiptDigest!==row.witness.roster[i].equipmentReceiptDigest))
  throw Error('party_visual_reader_v2_roster_mismatch');
 return reviewPartyEventVisualReplayV2({witness:row.witness,combat:{seed:row.witness.seed,players:[...prepared.players],enemies:[row.boss],maxDurationMs:PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS},sources:prepared.sources,ports:row.ports},scope.accountId,true);
}
