/** Private outcome writer: reload and independently replay a frozen source,
 * compare against the original reserved digest, and store only engine-issued
 * evidence. Ports are privileged review adapters, not deployed authorization.
 */
import {readCompiledGuildOwnedReviewV2,type GuildOwnedRosterReaderV2} from './guild-owned-roster-review';
import {readIssuedGuildReviewEvidenceV2} from './guild-owned-combat-review';
import type {GuildWeekScopeV2} from './guild-weekly-settlement-review';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
export interface ReservedGuildReviewV2 extends GuildWeekScopeV2{
 readonly requestId:string;readonly combatDigest:string;readonly focusCharacterId:string;
}
export interface DurableGuildOutcomeReviewV2 extends GuildWeekScopeV2{
 readonly requestId:string;readonly combatDigest:string;readonly resultDigest:string;
 readonly bossMaxHp:number;readonly bossFinalHp:number;
}
export interface GuildReservedRosterReaderV2{
 /** Resolve the exact frozen reservation, not the latest character build. */
 readFrozenReservation(reservation:ReservedGuildReviewV2):ReturnType<GuildOwnedRosterReaderV2['readFrozen']>;
}
export interface GuildOutcomeReviewStoreV2{
 /** Fetch the immutable server-owned reservation, not client build JSON. */
 readReservation(scope:GuildWeekScopeV2,requestId:string):Promise<ReservedGuildReviewV2|null>;
 /** Atomic first-write/identical-retry under account/week then boss lock.
  * Must recheck the original reservation and return the actual stored row. */
 recordVerified(row:DurableGuildOutcomeReviewV2):Promise<DurableGuildOutcomeReviewV2>;
}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const fail=(r:string):never=>{throw Error('guild_durable_outcome_review_'+r);};
export async function recordGuildDurableOutcomeReviewV2(input:{scope:GuildWeekScopeV2;requestId:string;reader:GuildReservedRosterReaderV2;store:GuildOutcomeReviewStoreV2},qaEnabled=false):Promise<DurableGuildOutcomeReviewV2>{
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 if(!input?.scope||![input.scope.accountId,input.scope.guildId,input.scope.encounterId,input.scope.weekKey,input.requestId].every(id)||typeof input.store?.readReservation!=='function'||typeof input.store?.recordVerified!=='function'||typeof input.reader?.readFrozenReservation!=='function')fail('invalid_scope');
 const scope={accountId:input.scope.accountId,guildId:input.scope.guildId,encounterId:input.scope.encounterId,weekKey:input.scope.weekKey},requestId=input.requestId;
 const reservation=await input.store.readReservation({...scope},requestId);
 if(!reservation||reservation.accountId!==scope.accountId||reservation.guildId!==scope.guildId||reservation.encounterId!==scope.encounterId||reservation.weekKey!==scope.weekKey||reservation.requestId!==requestId||!digest(reservation.combatDigest)||!id(reservation.focusCharacterId))return fail('reservation_mismatch');
 const frozenDigest=reservation.combatDigest,focus=reservation.focusCharacterId;
 const boundReader:GuildOwnedRosterReaderV2={readFrozen:s=>s.accountId===scope.accountId&&s.encounterId===scope.encounterId?input.reader.readFrozenReservation({...scope,requestId,combatDigest:frozenDigest,focusCharacterId:focus}):Promise.resolve(null)};
 const review=await readCompiledGuildOwnedReviewV2(boundReader,{accountId:scope.accountId,encounterId:scope.encounterId},focus,true);
 const e=readIssuedGuildReviewEvidenceV2(review);
 if(!e||e.accountId!==scope.accountId||e.guildId!==scope.guildId||e.encounterId!==scope.encounterId||e.combatDigest!==frozenDigest||!digest(e.resultDigest)||!Number.isSafeInteger(e.bossMaxHp)||e.bossMaxHp<=0||!Number.isFinite(e.bossFinalHp)||e.bossFinalHp<0||e.bossFinalHp>e.bossMaxHp)return fail('outcome_mismatch');
 const row:DurableGuildOutcomeReviewV2={...scope,requestId,combatDigest:frozenDigest,resultDigest:e.resultDigest,bossMaxHp:e.bossMaxHp,bossFinalHp:e.bossFinalHp};
 const stored=await input.store.recordVerified({...row});
 if(!stored||enemyV2SnapshotDigest(stored)!==enemyV2SnapshotDigest(row))return fail('invalid_readback');
 return {...row};
}
