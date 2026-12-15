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
import {
 PARTY_EVENT_BOSS_MAX_TIERS,applyVerifiedPartyPreparation,
 deriveVerifiedPartyBossPreparation,
 type PartyBossPreparation,type VerifiedOrderProgress,
} from './weekly-party-boss-v2';
import {
 buildWeeklyPartySupplyOrders,weeklyPartyBudget,partyEventCadenceAt,
 selectPartyEventVariation,type VerifiedSupplyItem,
} from './weekly-party-events-v2';
import {partyEventFamilyDesignV8} from './weekly-party-distinct-finales-v8';
import type {PartyObjectiveReview23} from './weekly-party-family-objective-23-review';
import {
 prepareFullyEquippedPartyV92,
 PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS,
 type FrozenPartyEventV92Witness,
 type TrustedPartyV92BuildInput,
 type VerifiedPartyEventV92Ports,
} from './weekly-party-event-eq2-traits-v92';
import {
 reviewPartyFinaleTierDetail23,
 isIntactIssuedPartyReviewV96,
 type PartyFinaleCue23,
} from './weekly-party-event-replay-v96';

export const PARTY_FINALE_SERIES_23_RELEASED=false;
export const PARTY_FINALE_SERIES_23_VERSION='party-finale-series-23-review' as const;

export interface PartyFinaleTierSource23 {
 readonly witness:FrozenPartyEventV92Witness;
 readonly boss:CombatantDefinition;
 readonly ports:VerifiedPartyEventV92Ports;
}
export const PARTY_FINALE_PREPARATION_23_VERSION='party-finale-preparation-23-review' as const;
/** Private frozen ledger input, not a request DTO. The verifier must read
 * the complete plan, committed burns and resolved ballots independently. */
export interface PartyFinalePreparationSource23 {
 readonly eventId:string;
 readonly partyId:string;
 readonly weekStartsAtMs:number;
 readonly weekEndsAtMs:number;
 readonly sealedAtMs:number;
 readonly seed:number;
 readonly variation:string;
 readonly stage2Choice:string;
 readonly stage3Choice:string;
 readonly catalog:readonly VerifiedSupplyItem[];
 readonly orders:readonly VerifiedOrderProgress[];
 readonly verifyPersistedPreparation:(digest:string)=>boolean;
}
type RouteModifier23={outgoing:number;incoming:number;healing:number;shielding:number};
export interface PartyFinalePreparationReview23 {
 readonly version:typeof PARTY_FINALE_PREPARATION_23_VERSION;
 readonly digest:string;
 readonly variation:string;
 readonly stage2Choice:string;
 readonly stage3Choice:string;
 readonly supplies:PartyBossPreparation;
 /** Provisional QA tradeoffs, not calibrated or approved balance. */
 readonly route:RouteModifier23;
}
export interface PartyFinaleSeriesSource23 {
 /** Exactly the same frozen members, order and equipment for every tier.
  * The V92 compiler checks the canonical skill and exact item receipts. */
 readonly members:readonly TrustedPartyV92BuildInput[];
 /** Contiguous attempted prefix from tier one, no entries after a defeat.
  * Each tier has its own persisted encounter identity and verifier. */
 readonly tiers:readonly PartyFinaleTierSource23[];
 /** Optional only to preserve the original baseline-only review. */
 readonly preparation?:PartyFinalePreparationSource23;
 /** Optional private viewer selection; capture only one tier per review. */
 readonly visualSelection?:PartyFinaleSeriesVisualSelection23;
}
type FinaleTierDetail23=ReturnType<typeof reviewPartyFinaleTierDetail23>;
export interface PartyFinaleSeriesVisualSelection23 {
 readonly tier:number;
 readonly focusAccountId:string;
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
 /** Separate challenge outcome; does not change canonical ladder victory. */
 readonly objectiveClears:number|null;
 readonly preparation:PartyFinalePreparationReview23|null;
 readonly visual:FinaleTierDetail23['visual'];
 readonly visualTier:number|null;
 readonly contributions:readonly FinaleTierDetail23['details']['contributions'][number][];
 readonly tiers:readonly {
  readonly tier:number;
  readonly result:'victory'|'wipe'|'timeout';
  readonly durationMs:number;
  readonly replayDigest:string;
  readonly detailsDigest:string;
  readonly bossMaxHp:number;
  readonly bossRemainingHp:number;
  readonly cues:readonly PartyFinaleCue23[];
  readonly objective:PartyObjectiveReview23|null;
  readonly contributions:readonly FinaleTierDetail23['details']['contributions'][number][];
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

/** A complete plan must include even the zero-donation rows. Missing rows
 * must not turn a partially filled stage into a completed stage. */
function orderKey(o:VerifiedOrderProgress):string{
 return JSON.stringify([o.stage,o.kind,o.preparation??null,o.category,o.tier,o.itemId]);
}
export function projectRoute23(
 family:FrozenPartyEventV92Witness['family'],aggressive2:boolean,aggressive3:boolean,
):RouteModifier23{
 // Small, intentionally provisional actor-side tradeoffs. These do not
 // overwrite the exact V90 boss or claim to implement the V8 objective meter.
 // A cautious route trades offense for defense/sustain; an aggressive
 // route trades safety for damage. No mandatory role or equipment trait.
 const r:RouteModifier23={outgoing:1,incoming:1,healing:1,shielding:1};
 switch(family){
 case 'broken_caravan':
  r.outgoing*=aggressive2?1.03:.99;r.incoming*=aggressive2?1.03:.97;
  r.outgoing*=aggressive3?1.03:.99;r.shielding*=aggressive3?.98:1.04;
  break;
 case 'nightfall_hunt':
  r.outgoing*=aggressive2?1.025:.99;r.incoming*=aggressive2?1.025:.98;
  r.outgoing*=aggressive3?1.035:.99;r.incoming*=aggressive3?1.035:.97;
  break;
 case 'broken_wards':
  r.outgoing*=aggressive2?1.03:.99;r.shielding*=aggressive2?.98:1.04;
  r.outgoing*=aggressive3?1.035:.99;r.incoming*=aggressive3?1.035:.97;
  break;
 case 'lost_reliquary':
  r.outgoing*=aggressive2?1.025:.99;r.healing*=aggressive2?.98:1.04;
  r.outgoing*=aggressive3?1.04:.99;r.incoming*=aggressive3?1.04:.97;
  break;
 default:fail('unknown_route_family');
 }
 return r;
}
function prepareFrozenPlan23(
 source:PartyFinalePreparationSource23,w:FrozenPartyEventV92Witness,
):PartyFinalePreparationReview23{
 if(!source||source.eventId!==w.eventId||source.partyId!==w.partyId||
  source.weekStartsAtMs!==w.weekStartsAtMs||source.weekEndsAtMs!==w.weekEndsAtMs||
  !Number.isSafeInteger(source.sealedAtMs)||
  source.sealedAtMs<w.weekEndsAtMs+3_600_000||source.sealedAtMs>w.settlementAtMs||
  !Number.isSafeInteger(source.seed)||source.seed<0||
  !Array.isArray(source.catalog)||source.catalog.length<3||source.catalog.length>512||
  !Array.isArray(source.orders)||source.orders.length<1||source.orders.length>120||
  typeof source.verifyPersistedPreparation!=='function')
  fail('invalid_preparation_scope');
 const cadence=partyEventCadenceAt(w.weekStartsAtMs);
 if(!cadence.active||cadence.eventStartsAtMs!==w.weekStartsAtMs||
  cadence.eventEndsAtMs!==w.weekEndsAtMs||cadence.family!==w.family||
  selectPartyEventVariation(w.family,source.seed)!==source.variation)
  fail('preparation_variation_mismatch');
 const family=partyEventFamilyDesignV8(w.family);
 const route2=family.stage2.findIndex(o=>o.id===source.stage2Choice);
 const route3=family.stage3.findIndex(o=>o.id===source.stage3Choice);
 if(route2<0||route3<0)fail('unresolved_or_foreign_route');
 const expected=buildWeeklyPartySupplyOrders(w.family,
  weeklyPartyBudget(w.roster.length,w.difficulty),source.catalog,source.seed);
 const actual=new Map<string,VerifiedOrderProgress>();
 for(const o of source.orders){
  const key=orderKey(o);
  if(actual.has(key)||!Number.isSafeInteger(o.donatedQuantity)||
   o.donatedQuantity<0||o.donatedQuantity>o.quantity)fail('invalid_donation_row');
  actual.set(key,o);
 }
 if(actual.size!==expected.length)fail('incomplete_supply_plan');
 const orders:VerifiedOrderProgress[]=expected.map(order=>{
  const key=orderKey({...order,donatedQuantity:0});
  const found=actual.get(key);
  if(!found)throw Error('party_finale_series_23_missing_supply_order');
  const {donatedQuantity,...definition}=found;
  if(enemyV2SnapshotDigest(definition)!==enemyV2SnapshotDigest(order))
   fail('supply_definition_mismatch');
  return {...order,donatedQuantity};
 });
 const supplies=deriveVerifiedPartyBossPreparation(orders);
 const route=projectRoute23(w.family,route2===1,route3===1);
 const payload={
  version:PARTY_FINALE_PREPARATION_23_VERSION,scope:frozenScope(w),
  sealedAtMs:source.sealedAtMs,seed:source.seed,variation:source.variation,
  stage2Choice:source.stage2Choice,stage3Choice:source.stage3Choice,
  catalog:source.catalog,orders,supplies,route,
 };
 const digest=enemyV2SnapshotDigest(payload);
 if(source.verifyPersistedPreparation(digest)!==true||
  enemyV2SnapshotDigest(payload)!==digest)fail('unverified_preparation');
 return {version:PARTY_FINALE_PREPARATION_23_VERSION,digest,
  variation:payload.variation,stage2Choice:payload.stage2Choice,
  stage3Choice:payload.stage3Choice,supplies,route};
}
function applyFrozenPlan23(actor:CombatantDefinition,plan:PartyFinalePreparationReview23):CombatantDefinition{
 const buffed=applyVerifiedPartyPreparation(actor,plan.supplies);
 const m=buffed.alchemyModifiers;
 return {...buffed,alchemyModifiers:{
  ...m,outgoing:(m?.outgoing??1)*plan.route.outgoing,
  incoming:(m?.incoming??1)*plan.route.incoming,
  healing:(m?.healing??1)*plan.route.healing,
  shielding:(m?.shielding??1)*plan.route.shielding,
 }};
}

/**
 * Execute a bounded sequence using the SAME compiled actors, rather than
 * compiling each tier with a potentially updated loadout. V96 runs each
 * fight twice and rejects nondeterminism. No client-side stats or locally
 * estimated damage are used. A missing next tier is incomplete, not a loss.
 *
 * Optional preparation is bound to the frozen plan before combat. The V92
 * verifier still independently checks the exact modified combat digest for
 * each tier. Boss stats/kit and legacy baseline reviews stay unchanged.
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

 const selection=input.visualSelection;
 if(selection&&(!Number.isSafeInteger(selection.tier)||selection.tier<1||
  selection.tier>input.tiers.length||
  first.roster.filter(row=>row.accountId===selection.focusAccountId).length!==1))
  fail('invalid_visual_selection');
 const selectedTier=selection?.tier??null;
 const selectedAccount=selection?.focusAccountId??null;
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

 const preparation=input.preparation?prepareFrozenPlan23(input.preparation,first):null;
 if(frozenScope(first)!==scope)fail('frozen_source_modified');
 const prepared=prepareFullyEquippedPartyV92(input.members,true);
 const equipmentDigest=enemyV2SnapshotDigest(prepared);
 if(!prepared.sources.every((s,i)=>{
  const row=first.roster[i];
  return s.accountId===row.accountId&&s.characterId===row.characterId&&
   s.actorId===row.actorId&&s.revision===row.receiptRevision&&
   s.equipmentReceiptDigest===row.equipmentReceiptDigest;
 }))fail('compiled_roster_mismatch');

 const actors=prepared.players.map(actor=>preparation?applyFrozenPlan23(actor,preparation):actor);
 const actorDigest=enemyV2SnapshotDigest(actors);
 const preparationDigest=enemyV2SnapshotDigest(preparation);
 const summaries:PartyFinaleSeriesReview23['tiers'][number][]=[];
 let duration=0;
 let cleared=0;
 let objectiveClears=0;
 let visual:FinaleTierDetail23['visual']=null;
 const contributions:FinaleTierDetail23['details']['contributions']=actors.map((a,i)=>{
  if(a.role==='enemy')throw Error('party_finale_series_23_invalid_role');
  return {allyId:'ally-'+(i+1),role:a.role,damageDone:0,healingDone:0,
   shieldsCreated:0,damageTaken:0,interrupts:0};
 });
 for(const {witness,boss,ports} of input.tiers){
  if(summaries.length!==cleared)fail('tier_after_defeat');
  if(frozenScope(witness)!==scope||
   enemyV2SnapshotDigest(prepared)!==equipmentDigest||
   enemyV2SnapshotDigest(actors)!==actorDigest||
   enemyV2SnapshotDigest(preparation)!==preparationDigest)
   fail('frozen_source_modified');
  const detail=reviewPartyFinaleTierDetail23({
   witness,
   combat:{seed:witness.seed,players:[...actors],
    enemies:[boss],maxDurationMs:PARTY_EVENT_EQ2_TRAIT_V92_MAX_MS},
   sources:prepared.sources,ports,
  },witness.tier===selectedTier?selectedAccount:null,true,preparation?{
   variation:preparation.variation,stage2Choice:preparation.stage2Choice,stage3Choice:preparation.stage3Choice,
  }:undefined);
  const {review,details}=detail;
  if(!isIntactIssuedPartyReviewV96(review)||
   review.audit.tier!==witness.tier||
   review.audit.encounterId!==witness.encounterId||
   enemyV2SnapshotDigest(prepared)!==equipmentDigest||
   enemyV2SnapshotDigest(actors)!==actorDigest||
   enemyV2SnapshotDigest(preparation)!==preparationDigest||
   frozenScope(witness)!==scope)
   fail('invalid_replay_review');
  summaries.push({
   tier:witness.tier,result:review.audit.reason,
   durationMs:review.audit.durationMs,replayDigest:review.audit.resultDigest,
   detailsDigest:detail.detailsDigest,bossMaxHp:details.bossMaxHp,
   bossRemainingHp:details.bossRemainingHp,cues:details.cues,
   contributions:details.contributions,objective:details.objective??null,
  });
  if(details.objective?.combinedClear)objectiveClears++;
  if(detail.visual!==null)visual=detail.visual;
  for(const [i,row] of details.contributions.entries()){
   const total=contributions[i];
   if(!total||total.allyId!==row.allyId||total.role!==row.role)fail('contribution_roster_mismatch');
   total.damageDone+=row.damageDone;total.healingDone+=row.healingDone;
   total.shieldsCreated+=row.shieldsCreated;total.damageTaken+=row.damageTaken;
   total.interrupts+=row.interrupts;
  }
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
  totalCombatDurationMs:duration,preparation,tiers:summaries,
  objectiveClears:preparation?objectiveClears:null,
  visual,visualTier:visual===null?null:selectedTier,contributions,
  independentlyCertified:false,claimable:false,rewardGranted:false,
 };
}
