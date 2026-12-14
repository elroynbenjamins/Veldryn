/**
 * Party Events 2.3 — private, nonpaying Day 8 ladder rehearsal.
 *
 * Consolidates the existing EQ2 / Skills 2.0 compiler, V90 boss kits and
 * V96 deterministic replay verifier across one frozen party's tier sequence.
 * The caller must be an internal QA harness with independently loaded
 * frozen records. No HTTP, DB adapter, scheduler, wallet or claim integration.
 * Never use this projection as a V87 certificate or a settlement input.
 */
import type {CombatantDefinition} from '../combat/types';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {PARTY_EVENT_BOSS_MAX_TIERS} from './weekly-party-boss-v2';
import {
 prepareFullyEquippedPartyV92,
 PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,
 type FrozenPartyEventV92Witness,
 type TrustedPartyV92BuildInput,
 type VerifiedPartyEventV92Ports,
} from './weekly-party-event-eq2-traits-v92';
import {
 reviewFrozenPartyEventReplayV96,
 isIntactIssuedPartyReviewV96,
} from './weekly-party-event-replay-v96';

export const PARTY_FINALE_SERIES_23_RELEASED=false;
export const PARTY_FINALE_SERIES_23_VERSION='party-finale-series-23-review' as const;

export interface PartyFinaleTierSource23 {
 readonly witness:FrozenPartyEventV92Witness;
 readonly boss:CombatantDefinition;
 readonly ports:VerifiedPartyEventV92Ports;
}
export interface PartyFinaleSeriesSource23 {
 /** Exactly the same frozen members, order and equipment for every tier.
  * The V92 compiler checks the canonical skill and exact item receipts. */
 readonly members:readonly TrustedPartyV92BuildInput[];
 /** Contiguous attempted prefix from tier one, no entries after a defeat.
  * Each tier has its own persisted encounter identity and verifier. */
 readonly tiers:readonly PartyFinaleTierSource23[];
}
export interface PartyFinaleSeriesReview23 {
 readonly version:typeof PARTY_FINALE_SERIES_23_VERSION;
 readonly status:'incomplete_prefix'|'stopped_at_defeat'|'cleared_all_tiers';
 readonly family:FrozenPartyEventV92Witness['family'];
 readonly difficulty:FrozenPartyEventV92Witness['difficulty'];
 readonly rosterSize:number;
 readonly tiersCleared:number;
 readonly highestTierAttempted:number;
 readonly nextTier:number|null;
 readonly totalCombatDurationMs:number;
 readonly tiers:readonly {
  readonly tier:number;
  readonly result:'victory'|'wipe'|'timeout';
  readonly durationMs:number;
  readonly replayDigest:string;
 }[];
 readonly independentlyCertified:false;
 readonly claimable:false;
 readonly rewardGranted:false;
}
const fail=(reason:string):never=>{throw Error('party_finale_series_23_'+reason);};

/** Compare the frozen scope, not the per-tier encounter, seed or revision.
 * Revision is included in the member rows: changing a saved equipped copy
 * between fights is not allowed. The persisted verifier still checks each
 * complete individual witness, boss and source digest. */
function frozenScope(w:FrozenPartyEventV92Witness):string {
 return enemyV2SnapshotDigest({
  source:w.source,ruleset:w.ruleset,phaseKitVersion:w.phaseKitVersion,
  mode:w.mode,eventId:w.eventId,partyId:w.partyId,family:w.family,
  difficulty:w.difficulty,weekStartsAtMs:w.weekStartsAtMs,
  weekEndsAtMs:w.weekEndsAtMs,frozenAtMs:w.frozenAtMs,roster:w.roster,
 });
}

/**
 * Execute a bounded sequence using the SAME compiled actors, rather than
 * compiling each tier with a potentially updated loadout. V96 runs each
 * fight twice and rejects nondeterminism. No client-side stats or locally
 * estimated damage are used. A missing next tier is incomplete, not a loss.
 *
 * This first 2.3 pass deliberately preserves the existing V92/V90 tuning.
 * Verified donation modifiers and route-choice effects require a versioned
 * frozen source contract before they can be included in this engine path.
 */
export function reviewPartyFinaleSeries23(
 input:PartyFinaleSeriesSource23,
 qaEnabled=false,
):PartyFinaleSeriesReview23 {
 if(!qaEnabled||PARTY_FINALE_SERIES_23_RELEASED||
  process.env.NODE_ENV==='production')fail('unreleased');
 if(!input||!Array.isArray(input.members)||!Array.isArray(input.tiers)||
  input.members.length<2||input.members.length>4||
  input.tiers.length<1||input.tiers.length>PARTY_EVENT_BOSS_MAX_TIERS)
  fail('invalid_source');
 const first=input.tiers[0]?.witness;
 if(!first||!Array.isArray(first.roster)||
  first.roster.length!==input.members.length)fail('invalid_frozen_roster');

 const scope=frozenScope(first);
 const encounterIds=new Set<string>();
 const seeds=new Set<string>();
 // Validate the entire sequence before calling the compiler or simulation.
 for(let i=0;i<input.tiers.length;i++){
  const tier=input.tiers[i];
  const w=tier?.witness;
  if(!w||!tier.boss||typeof tier.ports?.verifyPersisted!=='function'||
   w.tier!==i+1||!w.encounterId||encounterIds.has(w.encounterId)||
   !w.seed||seeds.has(w.seed)||frozenScope(w)!==scope||
   (i>0&&w.settlementAtMs<input.tiers[i-1].witness.settlementAtMs))
   fail('tier_scope_or_order_mismatch');
  encounterIds.add(w.encounterId);
  seeds.add(w.seed);
 }

 const prepared=prepareFullyEquippedPartyV92(input.members,true);
 const equipmentDigest=enemyV2SnapshotDigest(prepared);
 if(!prepared.sources.every((s,i)=>{
  const row=first.roster[i];
  return s.accountId===row.accountId&&s.characterId===row.characterId&&
   s.actorId===row.actorId&&s.revision===row.receiptRevision&&
   s.equipmentReceiptDigest===row.equipmentReceiptDigest;
 }))fail('compiled_roster_mismatch');

 const summaries:PartyFinaleSeriesReview23['tiers'][number][]=[];
 let duration=0;
 let cleared=0;
 for(const {witness,boss,ports} of input.tiers){
  if(summaries.length!==cleared)fail('tier_after_defeat');
  if(frozenScope(witness)!==scope||
   enemyV2SnapshotDigest(prepared)!==equipmentDigest)
   fail('frozen_source_modified');
  const review=reviewFrozenPartyEventReplayV96({
   witness,
   combat:{seed:witness.seed,players:[...prepared.players],
    enemies:[boss],maxDurationMs:PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS},
   sources:prepared.sources,ports,
  },true);
  if(!isIntactIssuedPartyReviewV96(review)||
   review.audit.tier!==witness.tier||
   review.audit.encounterId!==witness.encounterId||
   enemyV2SnapshotDigest(prepared)!==equipmentDigest||
   frozenScope(witness)!==scope)
   fail('invalid_replay_review');
  summaries.push({
   tier:witness.tier,result:review.audit.reason,
   durationMs:review.audit.durationMs,replayDigest:review.audit.resultDigest,
  });
  duration+=review.audit.durationMs;
  if(review.audit.reason==='victory')cleared++;
 }
 const highest=summaries.length;
 const status=cleared<highest?'stopped_at_defeat':
  cleared===PARTY_EVENT_BOSS_MAX_TIERS?'cleared_all_tiers':'incomplete_prefix';
 return {
  version:PARTY_FINALE_SERIES_23_VERSION,status,
  family:first.family,difficulty:first.difficulty,rosterSize:first.roster.length,
  tiersCleared:cleared,highestTierAttempted:highest,
  nextTier:status==='incomplete_prefix'?highest+1:null,
  totalCombatDurationMs:duration,tiers:summaries,
  independentlyCertified:false,claimable:false,rewardGranted:false,
 };
}
