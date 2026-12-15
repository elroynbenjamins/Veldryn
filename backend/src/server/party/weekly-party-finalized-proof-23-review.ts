/** Read-only V61 proof from actual V11/V14/V16/V17 rows and a dedicated
 * finalization receipt. No caller-supplied eligibility, current levels, or
 * V19/V23/V96 simulation results used as payout authority.
 * Caller owns a consistent transaction; no transaction/network writes. */
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {deriveVerifiedPartyChestEvidenceV61,type PrivatePartyRewardProofV61} from './weekly-party-event-proof-v61';
import {partyGearTierAtLevel23,PARTY_GEAR_TIER_POLICY_23} from './weekly-party-gear-tier-policy-23';
import type {PartyEnrollmentPlan23} from './weekly-party-enrollment-23-review';
import {recordPartyEarnedWeek23,type PartyEarnedProofReader23} from './weekly-party-earned-chests-23-review';
export const PARTY_FINALIZED_PROOF_23_RELEASED=false;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function fail(reason:string):never{throw Error('party_finalized_proof_23_'+reason);}
function integer(x:unknown,min:number,max:number){
 const n=typeof x==='string'&&/^\d+$/.test(x)?Number(x):x;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<min||n>max)fail('invalid_integer');
 return n;
}
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
type Family=PrivatePartyRewardProofV61['week']['family'];
type Difficulty=PrivatePartyRewardProofV61['week']['difficulty'];
interface Header extends Record<string,unknown>{
 id:string;party_id:string;character_id:string;family:Family;difficulty:Difficulty;
 variation:string;seed:string;status:string;active_stage:number;end_ms:string;
 settled_ms:string;now_ms:string;roster_size:number;plan_digest:string;plan:unknown;
 stored_plan_digest:string;finale_outcome:'not_attempted'|'defeat'|'victory';
 canonical_finale_receipt_id:string|null;canonical_finale_digest:string|null;canonical_finale_ruleset:string|null;
}
interface TierRow extends Record<string,unknown>{
 account_id:string;character_id:string;eligible_gear_tier:number;character_level:number;
 source_version:string;gear_tier_policy:string;tier_snapshot_digest:string;captured_ms:string;
}
interface MemberRow extends Record<string,unknown>{account_id:string;character_id:string;role:string;joined_ms:string}
interface StageRow extends Record<string,unknown>{stage:number;opened_ms:string;orders_hash:string|null;computed_hash:string|null;required_orders_count:number|null}
interface OrderRow extends Record<string,unknown>{
 id:string;stage:number;kind:string;category:string;item_id:string;target_quantity:number;
 donated_quantity:number;verified_total:string;invalid_donations:string;last_donation_ms:string|null;
}
type Goal='reinforced'|'provisions'|'specialist';
interface GoalRow extends Record<string,unknown>{id:string;preparation:Goal;completed_ms:string}
export interface FinalizedAuthoritySource23{
 readonly settlementId:string;readonly partyId:string;readonly weekStartMs:number;
 readonly settledAtMs:number;readonly planDigest:string;readonly family:Family;
 readonly outcome:'not_attempted'|'defeat'|'victory';
 readonly canonicalFinaleReceiptId:string|null;readonly canonicalFinaleDigest:string|null;
 readonly canonicalFinaleRuleset:string|null;
 readonly tiers:readonly {accountId:string;characterId:string;characterLevel:number;
  eligibleGearTier:number;capturedAtMs:number;tierSnapshotDigest:string}[];
}
export interface FinalizedProofPorts23{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 /** Independent future canonical finalizer receipt and level-policy reader,
  * not a check that a V23 attestation or this header exists. Must verify
  * the frozen terminal outcome (including no-finale disposition), and every
  * tier snapshot against approved sources in this transaction. Until such
  * a verifier exists, return false. No synthetic default. */
 verifyCanonicalFinalization(tx:ChestSqlV70,source:FinalizedAuthoritySource23):Promise<boolean>;
}
const orderKey=(o:{stage:number;kind:string;itemId:string})=>o.stage+':'+o.kind+':'+o.itemId;
export function createPartyFinalizedProofReader23(ports:FinalizedProofPorts23,qaEnabled=false):PartyEarnedProofReader23{
 if(!qaEnabled||PARTY_FINALIZED_PROOF_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(typeof ports?.verifyDisposableFixture!=='function'||typeof ports.verifyCanonicalFinalization!=='function')
  fail('missing_finalization_authority');
 return {async readCanonicalProof(tx,accountId,week){
  if(process.env.NODE_ENV==='production'||!uuid(accountId)||!Number.isSafeInteger(week)||
   week<1e12||week>9999999999999||week%86400000||new Date(week).getUTCDay()!==1||
   await ports.verifyDisposableFixture(tx)!==true)fail('invalid_scope');
  const when=new Date(week).toISOString();
  const headers=(await tx.query<Header>(
   'SELECT f.id::text AS id,w.party_id::text AS party_id,m.character_id::text AS character_id,w.family,w.difficulty,w.variation,w.seed::text AS seed,w.status,w.active_stage,'+
   'floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms,'+
   'floor(extract(epoch from f.settled_at)*1000)::bigint::text AS settled_ms,'+
   'floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS now_ms,f.roster_size,f.plan_digest,p.plan,p.plan_digest AS stored_plan_digest,'+
   'f.finale_outcome,f.canonical_finale_receipt_id::text AS canonical_finale_receipt_id,f.canonical_finale_digest,f.canonical_finale_ruleset '+
   'FROM private.party_event_roster_v11 m JOIN private.party_event_weeks_v11 w ON w.party_id=m.party_id AND w.event_starts_at=m.event_starts_at '+
   'JOIN private.party_event_finalized_weeks_23_review f ON f.party_id=w.party_id AND f.event_starts_at=w.event_starts_at '+
   'JOIN private.party_event_enrollment_plans_23_review p ON p.party_id=w.party_id AND p.event_starts_at=w.event_starts_at '+
   'WHERE m.account_id=$1::uuid AND m.event_starts_at=$2::timestamptz FOR SHARE OF m,w,f,p',[accountId,when])).rows;
  if(headers.length!==1)fail('missing_finalized_week');
  const h=headers[0],end=week+604800000,settled=integer(h.settled_ms,end+3600000,Number.MAX_SAFE_INTEGER);
  if(!uuid(h.id)||!uuid(h.party_id)||!uuid(h.character_id)||h.status!=='settled'||
   integer(h.end_ms,end,end)!==end||settled>integer(h.now_ms,0,Number.MAX_SAFE_INTEGER)||
   !sha(h.plan_digest)||h.stored_plan_digest!==h.plan_digest||
   !['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'].includes(h.family)||
   !['standard','veteran','heroic'].includes(h.difficulty)||
   !['not_attempted','defeat','victory'].includes(h.finale_outcome))fail('invalid_finalized_header');
  const activeStage=integer(h.active_stage,1,3);
  const rosterSize=integer(h.roster_size,2,4) as 2|3|4;
  if(h.finale_outcome==='not_attempted'){
   if(h.canonical_finale_receipt_id!==null||h.canonical_finale_digest!==null||h.canonical_finale_ruleset!==null)
    fail('unexpected_finale_source');
  }else if(activeStage!==3||!uuid(h.canonical_finale_receipt_id)||!sha(h.canonical_finale_digest)||
   h.canonical_finale_ruleset!=='party-event-canonical-finale-23')fail('missing_canonical_finale');
  const plan=decode<PartyEnrollmentPlan23>(h.plan);
  if(!plan||enemyV2SnapshotDigest(plan)!==h.plan_digest||plan.version!=='party-enrollment-23-review'||
   plan.partyId!==h.party_id||plan.eventStartsAtMs!==week||plan.eventEndsAtMs!==end||
   plan.family!==h.family||plan.difficulty!==h.difficulty||plan.variation!==h.variation||
   plan.seed!==integer(h.seed,0,Number.MAX_SAFE_INTEGER)||!Array.isArray(plan.roster)||
   plan.roster.length!==rosterSize||!Array.isArray(plan.orders)||!plan.orders.length||plan.orders.length>128)
   fail('frozen_enrollment_mismatch');
  const scope=[h.party_id,when] as const;
  const members=(await tx.query<MemberRow>(
   'SELECT account_id::text AS account_id,character_id::text AS character_id,role,'+
   'floor(extract(epoch from joined_at)*1000)::bigint::text AS joined_ms FROM private.party_event_roster_v11 '+
   'WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz ORDER BY account_id FOR SHARE',scope)).rows;
  if(members.length!==rosterSize||new Set(members.map(m=>m.account_id)).size!==rosterSize||
   new Set(members.map(m=>m.character_id)).size!==rosterSize||members.some(m=>
    !uuid(m.account_id)||!uuid(m.character_id)||!plan.roster.some(p=>p.accountId===m.account_id&&
    p.characterId===m.character_id&&p.role===m.role&&p.joinedAtMs===integer(m.joined_ms,week,end-1)))||
   members.filter(m=>m.account_id===accountId&&m.character_id===h.character_id).length!==1)
   fail('frozen_roster_mismatch');
  const tiers=(await tx.query<TierRow>(
   'SELECT account_id::text AS account_id,character_id::text AS character_id,eligible_gear_tier,character_level,source_version,gear_tier_policy,tier_snapshot_digest,'+
   'floor(extract(epoch from captured_at)*1000)::bigint::text AS captured_ms FROM private.party_event_finalized_member_tiers_23_review '+
   'WHERE settlement_id=$1::uuid AND party_id=$2::uuid AND event_starts_at=$3::timestamptz ORDER BY account_id FOR SHARE',
   [h.id,...scope])).rows;
  if(tiers.length!==rosterSize||new Set(tiers.map(t=>t.account_id)).size!==rosterSize||
   tiers.some(t=>t.source_version!=='server_level_snapshot_v2'||t.gear_tier_policy!==PARTY_GEAR_TIER_POLICY_23||!sha(t.tier_snapshot_digest)||
    t.eligible_gear_tier!==partyGearTierAtLevel23(h.family,integer(t.character_level,1,100))||
    !members.some(m=>m.account_id===t.account_id&&m.character_id===t.character_id&&
     integer(t.captured_ms,integer(m.joined_ms,week,end-1),Math.min(settled,end+3600000))>=Number(m.joined_ms))))
   fail('frozen_tier_roster_mismatch');
  const frozenTiers=tiers.map(t=>({accountId:t.account_id,characterId:t.character_id,
   characterLevel:integer(t.character_level,1,100),eligibleGearTier:integer(t.eligible_gear_tier,1,9),
   capturedAtMs:integer(t.captured_ms,week,end+3600000),tierSnapshotDigest:t.tier_snapshot_digest}));
  const myTier=frozenTiers.find(t=>t.accountId===accountId);
  if(!myTier)fail('missing_member_tier');
  const activity=(await tx.query<{activity_points:number;updated_ms:string}>(
   'SELECT activity_points,floor(extract(epoch from updated_at)*1000)::bigint::text AS updated_ms '+
   'FROM private.party_event_member_progress_v14 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND account_id=$3::uuid FOR SHARE',
   [...scope,accountId])).rows;
  const credits=(await tx.query<{points:string;invalid_count:string}>(
   'SELECT coalesce(sum(points_credited),0)::text AS points,count(*) FILTER(WHERE committed_at>to_timestamp($4::double precision/1000))::text AS invalid_count '+
   'FROM private.party_event_activity_credits_v14 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND account_id=$3::uuid',
   [...scope,accountId,settled])).rows;
  const activityPoints=integer(activity[0]?.activity_points??0,0,40);
  if(activity.length>1||credits.length!==1||integer(credits[0].points,0,40)!==activityPoints||
   integer(credits[0].invalid_count,0,Number.MAX_SAFE_INTEGER)!==0||
   (activity.length===1&&integer(activity[0].updated_ms,week,Number.MAX_SAFE_INTEGER)>settled))
   fail('activity_ledger_mismatch');
  // Match every opened stage and every actual order to the immutable plan.
  // V17 hash covers order identity and target, not mutable donation totals.
  const stages=(await tx.query<StageRow>(
   'SELECT s.stage,floor(extract(epoch from s.opened_at)*1000)::bigint::text AS opened_ms,z.orders_hash,z.required_orders_count,'+
   '(SELECT encode(sha256(convert_to(string_agg(concat_ws(\':\',o.stage,o.kind,o.category,o.item_id,o.target_quantity),\'|\' ORDER BY o.kind,o.category,o.item_id),\'UTF8\')),\'hex\') '+
   'FROM private.party_event_supply_orders_v16 o WHERE o.party_id=s.party_id AND o.event_starts_at=s.event_starts_at AND o.stage=s.stage) AS computed_hash '+
   'FROM private.party_event_stages_v11 s LEFT JOIN private.party_event_stage_seals_v17 z ON z.party_id=s.party_id AND z.event_starts_at=s.event_starts_at AND z.stage=s.stage '+
   'WHERE s.party_id=$1::uuid AND s.event_starts_at=$2::timestamptz ORDER BY s.stage FOR SHARE OF s',scope)).rows;
  if(stages.length!==activeStage||stages.some((s,i)=>s.stage!==i+1||!sha(s.orders_hash)||
    s.orders_hash!==s.computed_hash||s.required_orders_count!==plan.orders.filter(o=>o.stage===s.stage&&o.kind==='required').length||
    integer(s.opened_ms,week,end-1)<plan.openedAtMs))fail('stage_seal_mismatch');
  const expected=plan.orders.filter(o=>o.stage<=activeStage);
  if(new Set(plan.orders.map(orderKey)).size!==plan.orders.length)fail('duplicate_frozen_order');
  const orders=(await tx.query<OrderRow>(
   'SELECT o.id::text AS id,o.stage,o.kind,o.category,o.item_id,o.target_quantity,o.donated_quantity,'+
   'coalesce(d.total,0)::text AS verified_total,coalesce(d.bad,0)::text AS invalid_donations,d.last_ms AS last_donation_ms '+
   'FROM private.party_event_supply_orders_v16 o JOIN private.party_event_stages_v11 s ON s.party_id=o.party_id AND s.event_starts_at=o.event_starts_at AND s.stage=o.stage '+
   'LEFT JOIN LATERAL(SELECT sum(x.quantity) AS total,count(*) FILTER(WHERE x.party_id<>o.party_id OR x.event_starts_at<>o.event_starts_at OR x.item_id<>o.item_id OR '+
   'm.account_id IS NULL OR x.character_id<>m.character_id OR x.created_at<m.joined_at OR x.created_at<s.opened_at OR x.created_at>=o.event_starts_at+interval \'7 days\') AS bad,'+
   'floor(extract(epoch from max(x.created_at))*1000)::bigint::text AS last_ms '+
   'FROM private.party_event_supply_donations_v16 x LEFT JOIN private.party_event_roster_v11 m ON m.party_id=o.party_id AND m.event_starts_at=o.event_starts_at AND m.account_id=x.account_id WHERE x.order_id=o.id) d ON true '+
   'WHERE o.party_id=$1::uuid AND o.event_starts_at=$2::timestamptz FOR SHARE OF o',scope)).rows;
  if(orders.length!==expected.length||new Set(orders.map(o=>o.id)).size!==orders.length||
   expected.some(p=>orders.filter(o=>o.stage===p.stage&&o.kind===p.kind&&o.item_id===p.itemId&&
    o.category===p.category&&o.target_quantity===p.quantity).length!==1)||
   orders.some(o=>!uuid(o.id)||integer(o.donated_quantity,0,o.target_quantity)!==integer(o.verified_total,0,o.target_quantity)||
    integer(o.invalid_donations,0,Number.MAX_SAFE_INTEGER)!==0||
    (o.donated_quantity>0?(o.last_donation_ms===null||integer(o.last_donation_ms,week,end-1)>=end):o.last_donation_ms!==null)))
   fail('supply_burn_ledger_mismatch');
  const donations=(await tx.query<{id:string}>(
   'SELECT d.id::text AS id FROM private.party_event_supply_donations_v16 d JOIN private.party_event_supply_orders_v16 o ON o.id=d.order_id '+
   'WHERE d.party_id=$1::uuid AND d.event_starts_at=$2::timestamptz AND d.account_id=$3::uuid AND d.character_id=$4::uuid '+
   'AND o.party_id=d.party_id AND o.event_starts_at=d.event_starts_at ORDER BY d.created_at,d.id LIMIT 1 FOR SHARE OF d',
   [...scope,accountId,h.character_id])).rows;
  if(donations.length>1||donations.some(d=>!uuid(d.id)))fail('donation_identity_mismatch');
  const goalRows=(await tx.query<GoalRow>(
   'SELECT id::text AS id,preparation,floor(extract(epoch from completed_at)*1000)::bigint::text AS completed_ms '+
   'FROM private.party_event_finalized_optional_goals_23_review WHERE settlement_id=$1::uuid AND party_id=$2::uuid AND event_starts_at=$3::timestamptz ORDER BY completed_at,id FOR SHARE',
   [h.id,...scope])).rows;
  const goalTypes:readonly Goal[]=['reinforced','provisions','specialist'];
  const completeGoals=new Map<Goal,number>();
  for(const g of goalTypes){
   const planned=plan.orders.filter(o=>o.kind==='optional'&&o.preparation===g);
   if(!planned.length)fail('missing_optional_plan');
   const actual=planned.map(p=>orders.find(o=>o.stage===p.stage&&o.kind===p.kind&&o.item_id===p.itemId));
   if(actual.every(o=>o&&o.donated_quantity===o.target_quantity))
    completeGoals.set(g,Math.max(...actual.map(o=>integer(o!.last_donation_ms,week,end-1))));
  }
  if(goalRows.length!==completeGoals.size||new Set(goalRows.map(g=>g.preparation)).size!==goalRows.length||
   goalRows.some(g=>!uuid(g.id)||!completeGoals.has(g.preparation)||
    integer(g.completed_ms,completeGoals.get(g.preparation)!,end-1)<completeGoals.get(g.preparation)!))
   fail('optional_goal_receipt_mismatch');
  const authority:FinalizedAuthoritySource23={settlementId:h.id,partyId:h.party_id,weekStartMs:week,
   settledAtMs:settled,planDigest:h.plan_digest,family:h.family,outcome:h.finale_outcome,
   canonicalFinaleReceiptId:h.canonical_finale_receipt_id,canonicalFinaleDigest:h.canonical_finale_digest,
   canonicalFinaleRuleset:h.canonical_finale_ruleset,tiers:frozenTiers};
  const authorityDigest=enemyV2SnapshotDigest(authority);
  if(await ports.verifyCanonicalFinalization(tx,authority)!==true||enemyV2SnapshotDigest(authority)!==authorityDigest)
   fail('canonical_finalization_not_verified');
  const identity={partyId:h.party_id,accountId,eventStartsAtUtcMs:week};
  const proof:PrivatePartyRewardProofV61={
   source:'private_party_event_settlement_join_v61',
   week:{partyId:h.party_id,eventStartsAtUtcMs:week,eventEndsAtUtcMs:end,settledAtUtcMs:settled,
    status:'settled',family:h.family,difficulty:h.difficulty},
   roster:{...identity,rosterSize,frozenCharacterId:h.character_id},
   activity:{...identity,activityPoints,sourceVersion:'party_event_member_progress_v14'},
   preparation:donations.length?{...identity,committedDonationId:donations[0].id,
    optionalSupplyGoalReceiptId:goalRows[0]?.id??null,optionalGoalFrozen:goalRows.length>0}:null,
   finale:h.canonical_finale_receipt_id===null?null:{partyId:h.party_id,eventStartsAtUtcMs:week,
    canonicalFinaleReceiptId:h.canonical_finale_receipt_id,serverVerifiedVictory:h.finale_outcome==='victory'},
   tier:{...identity,eligibleGearTier:myTier.eligibleGearTier as PrivatePartyRewardProofV61['tier']['eligibleGearTier'],sourceVersion:'server_level_snapshot_v2'},
  };
  deriveVerifiedPartyChestEvidenceV61(proof,accountId);
  return proof;
 }};
}

/** Unmounted private settlement-worker entry point. The proof reader
 * rechecks all sources under V80's account and event locks. No claim,
 * payment, finalization write or scheduled background job. */
export async function recordFinalizedPartyEarnedWeek23(pool:ChestPoolV70,ports:FinalizedProofPorts23,
 input:{readonly authenticatedAccountId:string;readonly weekStartMs:number},qaEnabled=false){
 const reader=createPartyFinalizedProofReader23(ports,qaEnabled);
 return recordPartyEarnedWeek23(pool,reader,input,qaEnabled);
}
