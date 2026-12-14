/**
 * Party Events 2.3: join the frozen enrollment, committed adventure
 * progression and Day 8 rehearsal. Internal only: no HTTP, scheduler,
 * production SQL, player rewards or substitute V87 certificate.
 *
 * The repository must independently load V11/V14/V15/V16/V17 records and
 * the last pre-close legal V92 loadouts. This file is not that repository.
 */
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {weeklyPartyBudget,partyEventCadenceAt,selectPartyEventVariation,
 type WeeklyPartyStage} from './weekly-party-events-v2';
import {evaluateWeeklyPartyStage} from './weekly-party-event-runtime-v2';
import {partyEventVoteClosesAt} from './weekly-party-finale-readiness-v3';
import {partyEventFamilyDesignV8} from './weekly-party-distinct-finales-v8';
import {PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,type VerifiedOrderProgress} from './weekly-party-boss-v2';
import type {PartyEnrollmentPlan23} from './weekly-party-enrollment-23-review';
import {reviewPartyFinaleSeries23,type PartyFinaleSeriesSource23,
 type PartyFinaleSeriesReview23} from './weekly-party-finale-series-23-review';

export const PARTY_LIFECYCLE_23_RELEASED=false;
const fail=(reason:string):never=>{throw Error('party_lifecycle_23_'+reason);};
const whole=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const sha=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const actions=['scout_route','secure_approach','support_expedition','prepare_finale'] as const;
type Action=typeof actions[number];
const stageFor:Record<Action,WeeklyPartyStage>={scout_route:1,secure_approach:2,support_expedition:2,prepare_finale:3};
interface ProgressMember23{
 readonly accountId:string;
 readonly activityPoints:number;
 /** Only committed unique special-credit rows; V11 zero-EP receipts alone
  * do not count as a V15 award. */
 readonly creditedActions:readonly Action[];
 readonly legalSavedLoadout:boolean;
}
interface StageRecord23{
 readonly stage:WeeklyPartyStage;
 readonly openedAtMs:number;
 readonly vote:null|{readonly choice:string;readonly lockedAtMs:number};
 /** V17 transition evidence, not an estimate from current EP. */
 readonly advancedAtMs:number|null;
 readonly verifiedPointsAtAdvance:number|null;
}
export interface PartyLifecycleSource23{
 readonly eventId:string;
 readonly enrollment:PartyEnrollmentPlan23;
 readonly enrollmentDigest:string;
 readonly stage:WeeklyPartyStage;
 readonly status:'active'|'closed'|'settled';
 readonly members:readonly ProgressMember23[];
 readonly orders:readonly VerifiedOrderProgress[];
 readonly stages:readonly StageRecord23[];
 readonly nowMs:number;
 /** Canonical ledger sealed after the close grace. Required for finale. */
 readonly seal:null|{readonly atMs:number;readonly digest:string};
 /** Actual independent durable result, NEVER a 2.3 review result. */
 readonly canonicalResult:null|{readonly receiptId:string;readonly tiersCleared:number};
}
type NextStep='earn_points'|'deliver_required_supplies'|'vote'|'advance_stage'|
 'save_loadout'|'await_close'|'await_grace'|'await_ledger_seal'|
 'partial_policy_review'|'frozen_loadout_exception'|'finale_review'|'canonical_settled';
function key(o:VerifiedOrderProgress):string{
 return JSON.stringify([o.stage,o.kind,o.preparation??null,o.category,o.tier,o.itemId]);
}
export function projectPartyLifecycle23(source:PartyLifecycleSource23,viewerAccountId:string,qaEnabled=false){
 if(!qaEnabled||PARTY_LIFECYCLE_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!source||!source.eventId||!whole(source.nowMs)||!sha(source.enrollmentDigest)||
  !source.enrollment||enemyV2SnapshotDigest(source.enrollment)!==source.enrollmentDigest||
  ![1,2,3].includes(source.stage)||!['active','closed','settled'].includes(source.status))
  fail('invalid_enrollment_or_scope');
 const p=source.enrollment;
 const cadence=partyEventCadenceAt(p.eventStartsAtMs);
 if(p.version!=='party-enrollment-23-review'||!cadence.active||
  cadence.eventStartsAtMs!==p.eventStartsAtMs||cadence.eventEndsAtMs!==p.eventEndsAtMs||
  cadence.family!==p.family||selectPartyEventVariation(p.family,p.seed)!==p.variation||
  source.nowMs<p.openedAtMs||p.openedAtMs<p.eventStartsAtMs||p.openedAtMs>=p.eventEndsAtMs||
  !Array.isArray(p.roster)||p.roster.length<2||p.roster.length>4||
  new Set(p.roster.map(m=>m.accountId)).size!==p.roster.length||
  new Set(p.roster.map(m=>m.characterId)).size!==p.roster.length||
  p.roster.filter(m=>m.accountId===viewerAccountId).length!==1)
  fail('invalid_frozen_enrollment');
 const budget=weeklyPartyBudget(p.roster.length,p.difficulty);
 if(enemyV2SnapshotDigest(budget)!==enemyV2SnapshotDigest(p.budget))
  fail('budget_mismatch');
 const closed=source.nowMs>=p.eventEndsAtMs;
 const graceEndsAtMs=p.eventEndsAtMs+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS;
 if((source.status==='active')===closed||
  (source.status==='settled')!==(source.canonicalResult!==null)||
  (source.status==='settled'&&source.nowMs<graceEndsAtMs))
  fail('inconsistent_lifecycle_status');
 if(source.canonicalResult&&(!source.canonicalResult.receiptId||
  !whole(source.canonicalResult.tiersCleared)||source.canonicalResult.tiersCleared>12))
  fail('invalid_canonical_result');

 if(!Array.isArray(source.members)||source.members.length!==p.roster.length||
  !Array.isArray(source.orders)||source.orders.length!==p.orders.length||
  !Array.isArray(source.stages)||source.stages.length!==source.stage)
  fail('incomplete_ledger');
 const memberMap=new Map(source.members.map(m=>[m.accountId,m]));
 if(memberMap.size!==p.roster.length)fail('duplicate_member_progress');
 let total=0,personalPoints=0,personalLoadout=false;
 const missingLoadoutAliases:string[]=[];
 for(const [i,row] of p.roster.entries()){
  const m=memberMap.get(row.accountId);
  if(!m||!whole(m.activityPoints)||m.activityPoints>40||
   !Array.isArray(m.creditedActions)||m.creditedActions.length>4||
   new Set(m.creditedActions).size!==m.creditedActions.length||
   m.creditedActions.some(a=>!actions.includes(a)||stageFor[a]>source.stage)||
   typeof m.legalSavedLoadout!=='boolean')fail('invalid_member_progress');
  const points=m.activityPoints+m.creditedActions.length*5;
  total+=points;
  if(!m.legalSavedLoadout)missingLoadoutAliases.push('ally-'+(i+1));
  if(m.accountId===viewerAccountId){personalPoints=points;personalLoadout=m.legalSavedLoadout;}
 }
 const actual=new Map(source.orders.map(o=>[key(o),o]));
 if(actual.size!==p.orders.length)fail('duplicate_supply_rows');
 const orders=p.orders.map(o=>{
  const found=actual.get(key({...o,donatedQuantity:0}));
  if(!found)throw Error('party_lifecycle_23_missing_order');
  const {donatedQuantity,...definition}=found;
  if(enemyV2SnapshotDigest(definition)!==enemyV2SnapshotDigest(o)||
   !whole(donatedQuantity)||donatedQuantity>o.quantity||
   (o.stage>source.stage&&donatedQuantity!==0))fail('invalid_order_progress');
  return {...o,donatedQuantity};
 });
 const family=partyEventFamilyDesignV8(p.family);
 for(const [i,s] of source.stages.entries()){
  const stage=i+1;
  const previous=source.stages[i-1];
  if(s.stage!==stage||!whole(s.openedAtMs)||s.openedAtMs<p.openedAtMs||
   s.openedAtMs>=p.eventEndsAtMs||s.openedAtMs>source.nowMs||
   (previous&&s.openedAtMs!==previous.advancedAtMs))fail('invalid_stage_history');
  if(stage===1&&s.vote!==null)fail('early_ballot');
  if(s.vote){
   const options=stage===2?family.stage2:family.stage3;
   if(!options.some(o=>o.id===s.vote!.choice)||!whole(s.vote.lockedAtMs)||
    s.vote.lockedAtMs<s.openedAtMs||s.vote.lockedAtMs>source.nowMs||
    s.vote.lockedAtMs>=p.eventEndsAtMs)fail('invalid_locked_vote');
  }
  if(stage<source.stage){
   const target=budget.stageProgressTargets.slice(0,stage).reduce((a,b)=>a+b,0);
   if(!whole(s.advancedAtMs)||s.advancedAtMs<s.openedAtMs||
    s.advancedAtMs>=p.eventEndsAtMs||s.advancedAtMs>source.nowMs||
    !whole(s.verifiedPointsAtAdvance)||s.verifiedPointsAtAdvance<target||
    s.verifiedPointsAtAdvance>total||(stage>1&&(!s.vote||s.vote.lockedAtMs>s.advancedAtMs))||
    orders.some(o=>o.stage===stage&&o.kind==='required'&&o.donatedQuantity!==o.quantity))
    fail('unproven_prior_stage');
  }else if(s.advancedAtMs!==null||s.verifiedPointsAtAdvance!==null)fail('unexpected_current_stage_transition');
 }
 const current=source.stages[source.stage-1];
 const evaluation=evaluateWeeklyPartyStage({stage:source.stage,
  totalEventPoints:Math.min(total,budget.progressTarget),budget,orders,
  voteResolved:current.vote!==null,finaleCleared:false,completed:false});
 const fullPreparation=source.stage===3&&evaluation.status==='awaiting_finale'&&
  source.stages[1]?.vote!==null&&source.stages[2]?.vote!==null&&
  orders.filter(o=>o.kind==='required').every(o=>o.donatedQuantity===o.quantity);
 // The digest must be computed from the exact complete immutable ledger
 // read after grace, not a caller's boolean or only the current stage.
 const ledgerDigest=enemyV2SnapshotDigest({eventId:source.eventId,
  enrollmentDigest:source.enrollmentDigest,stage:source.stage,
  members:p.roster.map(r=>memberMap.get(r.accountId)),orders,stages:source.stages});
 const sealed=source.seal!==null;
 if(sealed&&(!closed||!whole(source.seal!.atMs)||source.seal!.atMs<graceEndsAtMs||
  source.seal!.atMs>source.nowMs||source.seal!.digest!==ledgerDigest))fail('invalid_close_seal');
 let next:NextStep;
 if(source.canonicalResult)next='canonical_settled';
 else if(closed)next=source.nowMs<graceEndsAtMs?'await_grace':
  !sealed?'await_ledger_seal':!fullPreparation?'partial_policy_review':
  missingLoadoutAliases.length?'frozen_loadout_exception':'finale_review';
 else if(evaluation.status==='awaiting_progress')next='earn_points';
 else if(evaluation.status==='awaiting_supplies')next='deliver_required_supplies';
 else if(evaluation.status==='awaiting_vote')next='vote';
 else if(evaluation.canAdvance)next='advance_stage';
 else if(!personalLoadout||missingLoadoutAliases.length)next='save_loadout';
 else next='await_close';
 return {version:'party-lifecycle-23-review' as const,family:p.family,variation:p.variation,
  stage:source.stage,status:source.status,fullPreparation,closed,sealed,ledgerDigest,
  totalEventPoints:Math.min(total,budget.progressTarget),target:budget.progressTarget,
  personalPoints,personalLoadout,missingLoadoutAliases,stageProgress:evaluation,
  voteClosesAtMs:source.stage>1&&current.vote===null&&!closed?
   partyEventVoteClosesAt(current.openedAtMs,p.eventEndsAtMs):null,
  next,graceEndsAtMs,
  // At close, missing loadouts are exceptions, never permission to edit.
  canSaveLoadout:false as const,canClaim:false as const,canFight:false as const};
}
export interface PartyLifecycleReader23{
 /** Privileged consistent read; verify viewer membership in storage. */
 readLifecycle(scope:{accountId:string;eventId:string}):Promise<PartyLifecycleSource23|null>;
 /** Frozen server records only. Must use the same seal and exact roster. */
 readFinale(scope:{eventId:string;ledgerDigest:string}):Promise<PartyFinaleSeriesSource23|null>;
}
/** Full-preparation path only. Partial outcome/entitlement policy remains
 * unapproved. Do not equate QA victory with a settled canonical result. */
export async function rehearsePartyLifecycleFinale23(reader:PartyLifecycleReader23,
 scope:{accountId:string;eventId:string},visualTier:number|null=null,qaEnabled=false){
 if(!qaEnabled||PARTY_LIFECYCLE_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope?.accountId||!scope.eventId||typeof reader?.readLifecycle!=='function'||
  typeof reader.readFinale!=='function')fail('invalid_reader');
 const source=await reader.readLifecycle(scope);
 if(!source||source.eventId!==scope.eventId)throw Error('party_lifecycle_23_not_available');
 const progress=projectPartyLifecycle23(source,scope.accountId,true);
 if(progress.next!=='finale_review')return {progress,finale:null,reviewDigest:null};
 const input=await reader.readFinale({eventId:scope.eventId,ledgerDigest:progress.ledgerDigest});
 const p=source.enrollment;
 if(!input||!input.preparation||!input.tiers.length)throw Error('party_lifecycle_23_missing_frozen_finale');
 const prep=input.preparation;
 if(prep.eventId!==source.eventId||prep.partyId!==p.partyId||
  prep.weekStartsAtMs!==p.eventStartsAtMs||prep.weekEndsAtMs!==p.eventEndsAtMs||
  prep.sealedAtMs!==source.seal?.atMs||prep.seed!==p.seed||prep.variation!==p.variation||
  prep.stage2Choice!==source.stages[1]?.vote?.choice||prep.stage3Choice!==source.stages[2]?.vote?.choice||
  enemyV2SnapshotDigest([...prep.orders].sort((a,b)=>key(a).localeCompare(key(b))))!==
  enemyV2SnapshotDigest([...source.orders].sort((a,b)=>key(a).localeCompare(key(b)))))
  fail('finale_preparation_mismatch');
 for(const {witness:w} of input.tiers){
  if(w.eventId!==scope.eventId||w.partyId!==p.partyId||w.family!==p.family||
   w.difficulty!==p.difficulty||w.weekStartsAtMs!==p.eventStartsAtMs||
   w.weekEndsAtMs!==p.eventEndsAtMs||w.frozenAtMs<p.openedAtMs||
   w.settlementAtMs>source.nowMs||w.roster.length!==p.roster.length||
   w.roster.some((r,i)=>r.accountId!==p.roster[i].accountId||r.characterId!==p.roster[i].characterId))
   fail('finale_roster_mismatch');
 }
 const finale:PartyFinaleSeriesReview23=reviewPartyFinaleSeries23({...input,
  visualSelection:visualTier===null?undefined:{tier:visualTier,focusAccountId:scope.accountId}},true);
 const reviewDigest=enemyV2SnapshotDigest({version:finale.version,ledgerDigest:progress.ledgerDigest,
  preparationDigest:finale.preparation?.digest??null,status:finale.status,
  tiers:finale.tiers.map(t=>({tier:t.tier,replayDigest:t.replayDigest,detailsDigest:t.detailsDigest}))});
 return {progress,finale,reviewDigest};
}

/** Small durable QA record, not a reward receipt. No account IDs, visual
 * frames, per-player performance, currency, or ownership data in this row. */
export interface PartyFinaleLifecycleReceipt23 {
 readonly version:'party-finale-lifecycle-23-review';
 readonly eventId:string;
 readonly ledgerDigest:string;
 readonly reviewDigest:string;
 readonly preparationDigest:string;
 readonly result:'stopped_at_defeat'|'cleared_all_tiers';
 readonly tiersCleared:number;
 readonly highestTierAttempted:number;
 readonly tierDigests:readonly {tier:number;replayDigest:string;detailsDigest:string}[];
 readonly claimable:false;
 readonly rewardGranted:false;
}
export interface PartyFinaleLifecycleTransaction23 extends PartyLifecycleReader23{
 /** Scoped to the immutable event, not to the viewing account. */
 readReviewReceipt():Promise<PartyFinaleLifecycleReceipt23|null>;
 /** Insert only, unique by event ID. A differing ledger must conflict.
  * The implementation must rollback if subsequent readback fails. */
 insertReviewReceiptOnce(row:PartyFinaleLifecycleReceipt23):Promise<void>;
}
export interface PartyFinaleLifecycleStore23{
 /** QA implementation only: lock event, roster, ledger and receipt identity.
  * A real service must also coordinate account deletion and privacy fences. */
 withLockedEvent<T>(eventId:string,work:(tx:PartyFinaleLifecycleTransaction23)=>Promise<T>):Promise<T>;
}
function checkReviewReceipt23(row:PartyFinaleLifecycleReceipt23,eventId:string,ledgerDigest:string){
 if(!row||row.version!=='party-finale-lifecycle-23-review'||row.eventId!==eventId||
  row.ledgerDigest!==ledgerDigest||!sha(row.reviewDigest)||!sha(row.preparationDigest)||
  row.claimable!==false||row.rewardGranted!==false||
  !whole(row.tiersCleared)||!whole(row.highestTierAttempted)||
  row.highestTierAttempted<1||row.highestTierAttempted>12||
  (row.result==='cleared_all_tiers'?(row.tiersCleared!==12||row.highestTierAttempted!==12):
   row.result==='stopped_at_defeat'?row.highestTierAttempted!==row.tiersCleared+1:true)||
  !Array.isArray(row.tierDigests)||row.tierDigests.length!==row.highestTierAttempted||
  row.tierDigests.some((t,i)=>t.tier!==i+1||!sha(t.replayDigest)||!sha(t.detailsDigest)))
  fail('invalid_terminal_review_receipt');
 const expected=enemyV2SnapshotDigest({version:'party-finale-series-23-review',
  ledgerDigest,preparationDigest:row.preparationDigest,status:row.result,tiers:row.tierDigests});
 if(expected!==row.reviewDigest)fail('terminal_review_digest_mismatch');
}
/** Record only a terminal review under an event lock. Exact retries read
 * the original immutable record without running the ladder again. A prefix,
 * partial preparation, changed ledger or missing saved loadout cannot create
 * a terminal record. This intentionally cannot set the event to settled. */
export async function recordPartyLifecycleFinaleReview23(
 store:PartyFinaleLifecycleStore23,scope:{accountId:string;eventId:string},qaEnabled=false,
){
 if(!qaEnabled||PARTY_LIFECYCLE_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope?.accountId||!scope.eventId||typeof store?.withLockedEvent!=='function')fail('invalid_store');
 return store.withLockedEvent(scope.eventId,async tx=>{
  const source=await tx.readLifecycle(scope);
  if(!source||source.eventId!==scope.eventId)throw Error('party_lifecycle_23_not_available');
  const progress=projectPartyLifecycle23(source,scope.accountId,true);
  const existing=await tx.readReviewReceipt();
  if(existing){
   if(progress.next!=='finale_review'&&progress.next!=='canonical_settled')fail('receipt_without_frozen_ledger');
   checkReviewReceipt23(existing,scope.eventId,progress.ledgerDigest);
   return {progress,receipt:existing,replayed:true,settledByReview:false as const};
  }
  if(progress.next!=='finale_review')
   return {progress,receipt:null,replayed:false,settledByReview:false as const};
  // Reuse the already loaded snapshot to keep the rehearsal bound to the
  // same locked read. Do not copy prototype methods via object spread.
  const rehearsal=await rehearsePartyLifecycleFinale23({
   readLifecycle:async()=>source,
   readFinale:s=>tx.readFinale(s),
  },scope,null,true);
  const finale=rehearsal.finale;
  if(!finale||!rehearsal.reviewDigest||!finale.preparation||
   finale.status==='incomplete_prefix')return {progress,receipt:null,replayed:false,settledByReview:false as const};
  const receipt:PartyFinaleLifecycleReceipt23={
   version:'party-finale-lifecycle-23-review',eventId:scope.eventId,
   ledgerDigest:progress.ledgerDigest,reviewDigest:rehearsal.reviewDigest,
   preparationDigest:finale.preparation.digest,result:finale.status,
   tiersCleared:finale.tiersCleared,highestTierAttempted:finale.highestTierAttempted,
   tierDigests:finale.tiers.map(t=>({tier:t.tier,replayDigest:t.replayDigest,detailsDigest:t.detailsDigest})),
   claimable:false,rewardGranted:false,
  };
  checkReviewReceipt23(receipt,scope.eventId,progress.ledgerDigest);
  // Re-read independent sources before writing; no accepting a changed seal
  // or newly committed canonical result during simulation.
  const current=await tx.readLifecycle(scope);
  if(!current||current.eventId!==scope.eventId)throw Error('party_lifecycle_23_lost_event');
  const rechecked=projectPartyLifecycle23(current,scope.accountId,true);
  if(rechecked.next!=='finale_review'||rechecked.ledgerDigest!==progress.ledgerDigest)
   fail('ledger_changed_during_review');
  await tx.insertReviewReceiptOnce(receipt);
  const committed=await tx.readReviewReceipt();
  if(!committed||enemyV2SnapshotDigest(committed)!==enemyV2SnapshotDigest(receipt))
   fail('terminal_review_readback_mismatch');
  return {progress:rechecked,receipt:committed,replayed:false,settledByReview:false as const};
 });
}
