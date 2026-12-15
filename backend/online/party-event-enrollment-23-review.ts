/** Private 2.3 enrollment adapter for the existing social party roster.
 * Never creates or invites members itself. Only unanimous consent to the
 * same roster/difficulty revision can create a V11 event. Unmounted QA. */
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {partyEventCadenceAt,type VerifiedSupplyItem,type WeeklyPartyDifficulty,type WeeklyPartyStage} from '../src/server/party/weekly-party-events-v2';
import {planPartyEnrollment23,type PartyEnrollmentPlan23} from '../src/server/party/weekly-party-enrollment-23-review';
export const PARTY_ENROLLMENT_SQL_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_enrollment_sql_23_'+reason);}
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
interface Member extends Record<string,unknown>{accountId:string;characterId:string;classId:string;characterOwnerAccountId:string}
interface Proposal extends Record<string,unknown>{revision:number;leader_account_id:string;difficulty:WeeklyPartyDifficulty;roster:unknown;roster_digest:string}
interface PlanRow extends Record<string,unknown>{plan:unknown;plan_digest:string;revision:number}
const dig=(x:unknown)=>enemyV2SnapshotDigest(x);
const readPlanSql='SELECT plan,plan_digest,revision FROM private.party_event_enrollment_plans_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE';
function checkedPlan(row:PlanRow,partyId:string,week:number):PartyEnrollmentPlan23{
 const plan=decode<PartyEnrollmentPlan23>(row.plan);
 if(!plan||plan.version!=='party-enrollment-23-review'||plan.partyId!==partyId||
  plan.eventStartsAtMs!==week||plan.partyRevision!==row.revision||dig(plan)!==row.plan_digest)
  fail('invalid_frozen_plan');
 return plan;
}
/** Only the stage already opened by V11/V17 can own V16 order rows.
 * Later stages use the original frozen full-week plan, never reroll. */
export async function materializeEnrolledPartyStage23(tx:ChestSqlV70,partyId:string,week:number,stage:WeeklyPartyStage){
 if(process.env.NODE_ENV==='production'||PARTY_ENROLLMENT_SQL_23_RELEASED)fail('unreleased');
 const when=new Date(week).toISOString();
 const rows=(await tx.query<PlanRow>(readPlanSql,[partyId,when])).rows;
 if(rows.length!==1)fail('missing_frozen_plan');
 const plan=checkedPlan(rows[0],partyId,week);
 const expected=plan.orders.filter(o=>o.stage===stage);
 if(!expected.length||expected.some(o=>!Number.isInteger(o.quantity)||o.quantity<1||o.quantity>10000))fail('invalid_order_plan');
 for(const o of expected){
  const created=(await tx.query<{id:string}>(
   'SELECT private.freeze_party_event_supply_order_v16($1::uuid,$2::timestamptz,$3::integer,$4,$5,$6::integer)::text AS id',
   [partyId,when,stage,o.itemId,o.kind,o.quantity])).rows;
  if(created.length!==1||!uuid.test(created[0].id))fail('order_not_created');
 }
 const actual=(await tx.query<{item_id:string;category:string;kind:string;target_quantity:number}>(
  'SELECT item_id,category,kind,target_quantity FROM private.party_event_supply_orders_v16 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND stage=$3 FOR SHARE',
  [partyId,when,stage])).rows;
 if(actual.length!==expected.length||expected.some(o=>actual.filter(a=>a.item_id===o.itemId&&a.category===o.category&&a.kind===o.kind&&a.target_quantity===o.quantity).length!==1))
  fail('order_readback_mismatch');
 const seal=(await tx.query<{result:unknown}>(
  'SELECT private.seal_party_event_supplies_v17($1::uuid,$2::timestamptz,$3::integer) AS result',[partyId,when,stage])).rows;
 if(seal.length!==1||!seal[0].result)fail('missing_stage_seal');
}
type Request={kind:'status';partyId:string}|{kind:'propose';partyId:string;weekStartMs:number;difficulty:WeeklyPartyDifficulty}|
 {kind:'accept'|'enroll';partyId:string;weekStartMs:number;revision:number};
function parse(raw:unknown):Request{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('invalid_request');
 const r=raw as Record<string,unknown>;
 if(typeof r.partyId!=='string'||!uuid.test(r.partyId))fail('invalid_party');
 if(r.kind==='status'&&Object.keys(r).length===2)return {kind:r.kind,partyId:r.partyId};
 if(typeof r.weekStartMs!=='number'||!Number.isSafeInteger(r.weekStartMs)||r.weekStartMs<1_000_000_000_000||r.weekStartMs%86400000!==0||new Date(r.weekStartMs).getUTCDay()!==1)fail('invalid_event_week');
 if(r.kind==='propose'&&Object.keys(r).length===4&&
  (r.difficulty==='standard'||r.difficulty==='veteran'||r.difficulty==='heroic'))
  return {kind:r.kind,partyId:r.partyId,weekStartMs:r.weekStartMs,difficulty:r.difficulty};
 if((r.kind==='accept'||r.kind==='enroll')&&Object.keys(r).length===4&&typeof r.revision==='number'&&
  Number.isSafeInteger(r.revision)&&r.revision>=1&&r.revision<=2147483647)
  return {kind:r.kind,partyId:r.partyId,weekStartMs:r.weekStartMs,revision:r.revision};
 return fail('invalid_request');
}
export function createPartyEnrollmentSqlReview23(pool:ChestPoolV70,ports:{
 authenticate(context:unknown):Promise<{accountId:string}|null>;
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 /** Server-selected unlocked resource catalogue, independently evaluated
  * for the frozen roster. SQL checks all enabled item/category identities. */
 readTrustedCatalogue(tx:ChestSqlV70,roster:readonly Member[]):Promise<readonly VerifiedSupplyItem[]>;
},qaEnabled=false){
 if(!qaEnabled||PARTY_ENROLLMENT_SQL_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 return async(context:unknown,raw:unknown)=>{
  const request=parse(raw),auth=await ports.authenticate(context);
  if(!auth||!uuid.test(auth.accountId))fail('authentication_required');
  const accountId=auth.accountId,partyId=request.partyId,tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const clock=(await tx.query<{ms:string}>('SELECT floor(extract(epoch from now())*1000)::bigint::text AS ms')).rows;
   const now=Number(clock[0]?.ms),cadence=partyEventCadenceAt(now),week=cadence.eventStartsAtMs,when=new Date(week).toISOString();
   if(!Number.isSafeInteger(now)||!cadence.active)fail('rest_week');
   if(request.kind!=='status'&&request.weekStartMs!==week)fail('stale_event_week');
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('party-manage:'||$1::text,0))",[partyId]);
   const parties=(await tx.query<{leader:string;status:string}>(
    'SELECT leader_account_id::text AS leader,status FROM public.parties WHERE id=$1::uuid FOR UPDATE',[partyId])).rows;
   if(parties.length!==1||parties[0].status==='disbanded'||!uuid.test(parties[0].leader))fail('party_missing');
   const leader=parties[0].leader;
   const members=(await tx.query<Member>(
    'SELECT m.account_id::text AS "accountId",m.character_id::text AS "characterId",c.class_id AS "classId",c.account_id::text AS "characterOwnerAccountId" '+
    'FROM public.party_members m JOIN public.characters c ON c.id=m.character_id WHERE m.party_id=$1::uuid AND m.left_at IS NULL ORDER BY m.account_id FOR UPDATE OF m FOR SHARE OF c',
    [partyId])).rows;
   if(members.length<2||members.length>4||new Set(members.map(m=>m.accountId)).size!==members.length||
    new Set(members.map(m=>m.characterId)).size!==members.length||!members.some(m=>m.accountId===leader)||
    members.some(m=>!uuid.test(m.accountId)||!uuid.test(m.characterId)||m.characterOwnerAccountId!==m.accountId))
    fail('invalid_party_roster');
   const me=members.find(m=>m.accountId===accountId);
   if(!me)fail('not_party_member');
   const rosterDigest=dig(members);
   const plans=(await tx.query<PlanRow>(readPlanSql,[partyId,when])).rows;
   if(plans.length>1)fail('duplicate_enrollment');
   const existing=plans.length?checkedPlan(plans[0],partyId,week):null;
   const readProposal=async()=>{
    const r=(await tx.query<Proposal>(
     'SELECT revision,leader_account_id::text AS leader_account_id,difficulty,roster,roster_digest FROM private.party_event_proposals_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz ORDER BY revision DESC LIMIT 1 FOR SHARE',[partyId,when])).rows;
    if(r.length&&dig(decode(r[0].roster))!==r[0].roster_digest)fail('proposal_corrupt');
    return r[0]??null;
   };
   let proposal=await readProposal();
   const matches=()=>!!proposal&&proposal.leader_account_id===leader&&proposal.roster_digest===rosterDigest;
   const readConsents=async()=>proposal?(await tx.query<{account_id:string;character_id:string}>(
    'SELECT account_id::text AS account_id,character_id::text AS character_id FROM private.party_event_consents_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND revision=$3 ORDER BY account_id FOR SHARE',
    [partyId,when,proposal.revision])).rows:[];
   if(request.kind==='propose'){
    if(accountId!==leader||existing)fail('leader_required_or_enrolled');
    if(!matches()||proposal!.difficulty!==request.difficulty){
     const revision=(proposal?.revision??0)+1;
     await tx.query('INSERT INTO private.party_event_proposals_23_review(party_id,event_starts_at,revision,leader_account_id,difficulty,roster,roster_digest) VALUES($1::uuid,$2::timestamptz,$3,$4::uuid,$5,$6::jsonb,$7)',
      [partyId,when,revision,leader,request.difficulty,JSON.stringify(members),rosterDigest]);
     proposal=await readProposal();
    }
   }else if(request.kind==='accept'){
    if(existing||!matches()||proposal!.revision!==request.revision)fail('stale_proposal');
    await tx.query('INSERT INTO private.party_event_consents_23_review(party_id,event_starts_at,revision,account_id,character_id) VALUES($1::uuid,$2::timestamptz,$3,$4::uuid,$5::uuid) ON CONFLICT DO NOTHING',
     [partyId,when,request.revision,accountId,me.characterId]);
   }else if(request.kind==='enroll'){
    if(accountId!==leader||!matches()||proposal!.revision!==request.revision)fail('stale_or_foreign_proposal');
    if(existing){
     if(existing.partyRevision!==request.revision)fail('already_enrolled');
    }else{
     const consent=await readConsents();
     if(consent.length!==members.length||members.some(m=>!consent.some(c=>c.account_id===m.accountId&&c.character_id===m.characterId)))
      fail('awaiting_unanimous_consent');
     // Stable account-week locks serialize parties competing for a member.
     for(const m of members)await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('party-enroll:'||$1::text||':'||$2::text,0))",[m.accountId,String(week)]);
     const prior=(await tx.query<{accountId:string;partyId:string}>(
      'SELECT account_id::text AS "accountId",party_id::text AS "partyId" FROM private.party_event_roster_v11 WHERE event_starts_at=$1::timestamptz AND account_id=ANY($2::uuid[]) FOR SHARE',
      [when,members.map(m=>m.accountId)])).rows;
     const catalog=await ports.readTrustedCatalogue(tx,members);
     const enabled=(await tx.query<{item_id:string;category:string}>('SELECT item_id,category FROM private.party_event_supply_catalogue_v16 WHERE enabled FOR SHARE')).rows;
     if(!Array.isArray(catalog)||catalog.some(c=>c.unlocked&&!enabled.some(e=>e.item_id===c.itemId&&e.category===c.category)))
      fail('unaudited_supply_catalogue');
     const seed=parseInt(dig({partyId,week,version:'party-enrollment-23'}).slice(0,8),16);
     const plan=planPartyEnrollment23({partyId,leaderAccountId:leader,partyRevision:request.revision,
      difficulty:proposal!.difficulty,members:members.map(m=>({...m,acceptedRevision:request.revision})),
      existingEnrollments:prior,nowMs:now,seed,catalog},accountId,request.revision,true);
     if(plan.orders.some(o=>o.quantity>10000))fail('oversized_supply_order');
     await tx.query('INSERT INTO private.party_event_weeks_v11(party_id,event_starts_at,event_ends_at,family,variation,seed,difficulty) VALUES($1::uuid,$2::timestamptz,$3::timestamptz,$4,$5,$6,$7)',
      [partyId,when,new Date(plan.eventEndsAtMs).toISOString(),plan.family,plan.variation,plan.seed,plan.difficulty]);
     await tx.query("SELECT set_config('veldryn.party_enrollment_23_review','on',true)");
     for(const m of plan.roster)await tx.query('INSERT INTO private.party_event_roster_v11(party_id,event_starts_at,account_id,character_id,role,joined_at) VALUES($1::uuid,$2::timestamptz,$3::uuid,$4::uuid,$5,$6::timestamptz)',
      [partyId,when,m.accountId,m.characterId,m.role,new Date(m.joinedAtMs).toISOString()]);
     const captured=(await tx.query<{account_id:string;character_id:string;character_level:number;captured_ms:string}>(
      'SELECT account_id::text AS account_id,character_id::text AS character_id,character_level,floor(extract(epoch from captured_at)*1000)::bigint::text AS captured_ms FROM private.party_event_enrollment_levels_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',
      [partyId,when])).rows;
     if(captured.length!==plan.roster.length||captured.some(c=>!Number.isInteger(c.character_level)||c.character_level<1||c.character_level>100||
      !plan.roster.some(m=>m.accountId===c.account_id&&m.characterId===c.character_id&&m.joinedAtMs===Number(c.captured_ms))))
      fail('enrollment_level_readback_failed');
     await tx.query("SELECT set_config('veldryn.party_enrollment_23_review','off',true)");
     await tx.query('INSERT INTO private.party_event_stages_v11(party_id,event_starts_at,stage,opened_at) VALUES($1::uuid,$2::timestamptz,1,$3::timestamptz)',[partyId,when,new Date(plan.openedAtMs).toISOString()]);
     await tx.query('INSERT INTO private.party_event_enrollment_plans_23_review(party_id,event_starts_at,revision,plan,plan_digest) VALUES($1::uuid,$2::timestamptz,$3,$4::jsonb,$5)',
      [partyId,when,request.revision,JSON.stringify(plan),dig(plan)]);
     await materializeEnrolledPartyStage23(tx,partyId,week,1);
    }
   }
   const finalPlans=(await tx.query<PlanRow>(readPlanSql,[partyId,when])).rows;
   const enrolled=finalPlans.length===1;
   if(enrolled)checkedPlan(finalPlans[0],partyId,week);
   if(request.kind==='enroll'&&!enrolled)fail('missing_enrollment_readback');
   const valid=matches(),consents=valid?await readConsents():[];
   const result={schema:'party-event-enrollment-23-review' as const,partyId,weekStartMs:week,
    isLeader:accountId===leader,enrolled,proposal:valid?{revision:proposal!.revision,difficulty:proposal!.difficulty}:null,
    roster:members.map(m=>({accountId:m.accountId,characterId:m.characterId,classId:m.classId,
     accepted:consents.some(c=>c.account_id===m.accountId&&c.character_id===m.characterId)})),
    reviewOnly:true as const};
   await tx.query('COMMIT');began=false;return result;
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 };
}
