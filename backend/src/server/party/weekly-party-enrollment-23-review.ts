/**
 * 2.3 private enrollment orchestration. The persistent Party, accepted member
 * selections and real owned characters must be loaded under one transaction.
 * This is NOT a deployed database adapter or client-facing enrollment route.
 * The V11 account/week uniqueness and roster ownership checks remain required.
 */
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {deriveRole} from '../coop/role-readiness';
import {
 partyEventCadenceAt,selectPartyEventVariation,weeklyPartyBudget,
 buildWeeklyPartySupplyOrders,
 type WeeklyPartyDifficulty,type WeeklyPartyFamily,type WeeklyPartyBudget,
 type PartySupplyOrder,type VerifiedSupplyItem,
} from './weekly-party-events-v2';

export const PARTY_ENROLLMENT_23_RELEASED=false;
const uuid=(v:unknown):v is string=>typeof v==='string'&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
// The explicit annotation is what lets control-flow analysis treat a fail()
// call as terminating, so the readback guards below actually narrow.
const fail:(reason:string)=>never=(reason:string)=>{throw Error('party_enrollment_23_'+reason);};

export interface PartyEnrollmentMember23 {
 readonly accountId:string;
 readonly characterId:string;
 readonly characterOwnerAccountId:string;
 readonly classId:string;
 readonly acceptedRevision:number;
}
export interface PartyEnrollmentLockedSource23 {
 readonly partyId:string;
 readonly leaderAccountId:string;
 readonly partyRevision:number;
 readonly difficulty:WeeklyPartyDifficulty;
 /** Current persistent party members who have explicitly accepted the
  * current roster, chosen character and difficulty revision. */
 readonly members:readonly PartyEnrollmentMember23[];
 readonly existingEnrollments:readonly {accountId:string;partyId:string}[];
 readonly nowMs:number;
 /** Server-pinned immutable seed, not client-selected. */
 readonly seed:number;
 readonly catalog:readonly VerifiedSupplyItem[];
}
export interface PartyEnrollmentPlan23 {
 readonly version:'party-enrollment-23-review';
 readonly partyId:string;
 readonly leaderAccountId:string;
 readonly partyRevision:number;
 readonly cycleIndex:number;
 readonly eventStartsAtMs:number;
 readonly eventEndsAtMs:number;
 readonly openedAtMs:number;
 readonly family:WeeklyPartyFamily;
 readonly variation:string;
 readonly seed:number;
 readonly difficulty:WeeklyPartyDifficulty;
 readonly roster:readonly {accountId:string;characterId:string;role:ReturnType<typeof deriveRole>;joinedAtMs:number}[];
 readonly budget:WeeklyPartyBudget;
 readonly orders:readonly PartySupplyOrder[];
 readonly stage:1;
 readonly status:'active';
}
export interface PartyEnrollmentReviewTransaction23 {
 /** Lock/read the persistent party, accepted selection revision, canonical
  * characters, existing account-week enrollments and catalog. Account locks
  * must be taken in stable order across different parties. */
 readLockedSource():Promise<PartyEnrollmentLockedSource23>;
 /** Prior review for the exact party/week, never a partial new roster. */
 readPrior():Promise<{plan:PartyEnrollmentPlan23;digest:string}|null>;
 /** QA store only. In future, map atomically to the V11 week+roster+stage
  * and V16 supply plan, checking affected rows and account/week uniqueness.
  * Any failure rolls the entire transaction back. */
 insertReviewOnce(plan:PartyEnrollmentPlan23,digest:string):Promise<void>;
}
export interface PartyEnrollmentReviewStore23 {
 withLockedParty<T>(partyId:string,work:(tx:PartyEnrollmentReviewTransaction23)=>Promise<T>):Promise<T>;
}
export function planPartyEnrollment23(
 source:PartyEnrollmentLockedSource23,authenticatedLeaderId:string,
 expectedRevision:number,qaEnabled=false,
):PartyEnrollmentPlan23{
 if(!qaEnabled||PARTY_ENROLLMENT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!source||!uuid(source.partyId)||!uuid(authenticatedLeaderId)||
  source.leaderAccountId!==authenticatedLeaderId||
  !Number.isSafeInteger(expectedRevision)||expectedRevision<1||
  source.partyRevision!==expectedRevision||
  !Number.isSafeInteger(source.nowMs)||source.nowMs<0||
  !Number.isSafeInteger(source.seed)||source.seed<0||
  !['standard','veteran','heroic'].includes(source.difficulty)||
  !Array.isArray(source.members)||source.members.length<2||source.members.length>4||
  !Array.isArray(source.existingEnrollments)||!Array.isArray(source.catalog)||
  source.catalog.length<3||source.catalog.length>512)fail('invalid_locked_source');
 const cadence=partyEventCadenceAt(source.nowMs);
 if(!cadence.active)fail('rest_week');
 if(new Set(source.members.map(m=>m.accountId)).size!==source.members.length||
  new Set(source.members.map(m=>m.characterId)).size!==source.members.length||
  !source.members.some(m=>m.accountId===authenticatedLeaderId))
  fail('invalid_party_roster');
 const roster=source.members.map(m=>{
  if(!uuid(m.accountId)||!uuid(m.characterId)||
   m.characterOwnerAccountId!==m.accountId||m.acceptedRevision!==expectedRevision)
   fail('unaccepted_or_foreign_character');
  if(source.existingEnrollments.some(e=>e.accountId===m.accountId))fail('account_already_enrolled');
  return {accountId:m.accountId,characterId:m.characterId,
   role:deriveRole(m.classId),joinedAtMs:source.nowMs};
 });
 const budget=weeklyPartyBudget(roster.length,source.difficulty);
 const orders=buildWeeklyPartySupplyOrders(cadence.family,budget,source.catalog,source.seed);
 return {version:'party-enrollment-23-review',partyId:source.partyId,
  leaderAccountId:source.leaderAccountId,partyRevision:source.partyRevision,
  cycleIndex:cadence.cycleIndex,eventStartsAtMs:cadence.eventStartsAtMs,
  eventEndsAtMs:cadence.eventEndsAtMs,openedAtMs:source.nowMs,
  family:cadence.family,variation:selectPartyEventVariation(cadence.family,source.seed),
  seed:source.seed,difficulty:source.difficulty,roster,budget,orders,stage:1,status:'active'};
}
/** Commit and read back an immutable QA enrollment. An exact retry is
 * recognized before the already-enrolled check. Never overwrite prior
 * enrollment due to a changed party, character, difficulty or revision. */
export async function rehearsePartyEnrollment23(input:{
 readonly authenticatedLeaderId:string;readonly partyId:string;
 readonly expectedRevision:number;readonly store:PartyEnrollmentReviewStore23;
},qaEnabled=false){
 if(!qaEnabled||PARTY_ENROLLMENT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!input||!uuid(input.partyId)||!uuid(input.authenticatedLeaderId)||
  !Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1||
  typeof input.store?.withLockedParty!=='function')fail('invalid_request');
 return input.store.withLockedParty(input.partyId,async tx=>{
  const source=await tx.readLockedSource();
  if(source.partyId!==input.partyId||source.leaderAccountId!==input.authenticatedLeaderId||
   source.partyRevision!==input.expectedRevision)fail('stale_or_foreign_party');
  const prior=await tx.readPrior();
  if(prior){
   const p=prior.plan,cadence=partyEventCadenceAt(source.nowMs);
   if(p.partyId!==input.partyId||p.leaderAccountId!==input.authenticatedLeaderId||
    p.partyRevision!==input.expectedRevision||p.difficulty!==source.difficulty||
    p.eventStartsAtMs!==cadence.eventStartsAtMs||!cadence.active||
    p.roster.length!==source.members.length||
    p.roster.some((m,i)=>m.accountId!==source.members[i].accountId||
     m.characterId!==source.members[i].characterId||
     m.accountId!==source.members[i].characterOwnerAccountId||
     source.members[i].acceptedRevision!==input.expectedRevision||
     m.role!==deriveRole(source.members[i].classId))||
    enemyV2SnapshotDigest(p)!==prior.digest)fail('existing_enrollment_conflict');
   return {plan:p,digest:prior.digest,replayed:true,liveEnrollment:false as const};
  }
  const plan=planPartyEnrollment23(source,input.authenticatedLeaderId,input.expectedRevision,true);
  const digest=enemyV2SnapshotDigest(plan);
  await tx.insertReviewOnce(plan,digest);
  const committed=await tx.readPrior();
  if(!committed||committed.digest!==digest||enemyV2SnapshotDigest(committed.plan)!==digest)
   fail('enrollment_readback_mismatch');
  return {plan:committed.plan,digest,replayed:false,liveEnrollment:false as const};
 });
}
