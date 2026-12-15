/** Private deadline decision after source cutoff + exact activity drain.
 * Never writes a simulated pre-close seal timestamp. Distinguish an
 * incomplete adventure from missing/corrupt authoritative evidence.
 */
import type {ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest as digest} from '../combat/v2/enemy-engine-authority';
import type {PartyEnrollmentPlan23} from './weekly-party-enrollment-23-review';
import {readFrozenPartyEq2Roster23} from './weekly-party-frozen-eq2-23-review';
import {partyEventFamilyDesignV8} from './weekly-party-distinct-finales-v8';
import {auditPartyActivityDrain23} from './weekly-party-activity-drain-audit-23-review';
type Scope={partyId:string;weekStartMs:number};
type Reason='ready'|'stage_incomplete'|'required_supplies'|'event_points'|'objective_missing'|'loadout_missing';
interface Decision extends Record<string,unknown>{outcome:'finale_ready'|'incomplete';reason:Reason;finale_hash:string|null;effective_frozen_at:string|null}
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function fail(reason:string):never{throw Error('party_deadline_seal_23_'+reason);}
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
interface Order extends Record<string,unknown>{stage:number;kind:string;category:string;item_id:string;target_quantity:number;donated_quantity:number;total:string;bad:string}
export async function decidePartyDeadline23(tx:ChestSqlV70,scope:Scope,qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 await tx.query("SET LOCAL timezone='UTC'");
 const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const,end=scope.weekStartMs+604800000;
 const weeks=(await tx.query<{status:string;stage:number;end_ms:string;plan:unknown;plan_digest:string;verified:boolean;certified:boolean}>(
  "SELECT w.status,w.active_stage AS stage,floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms,p.plan,p.plan_digest,"+
  "private.verify_party_event_source_cutoff_23_review(w.party_id,w.event_starts_at) AS verified,"+
  "EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review c WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at) AS certified "+
  "FROM private.party_event_weeks_v11 w JOIN private.party_event_enrollment_plans_23_review p USING(party_id,event_starts_at) WHERE w.party_id=$1::uuid AND w.event_starts_at=$2::timestamptz FOR UPDATE OF w",params)).rows;
 const w=weeks[0],plan=decode<PartyEnrollmentPlan23>(w?.plan);
 if(weeks.length!==1||w.status!=='closed'||!w.verified||w.certified||Number(w.end_ms)!==end||
  ![1,2,3].includes(w.stage)||!plan||plan.partyId!==scope.partyId||plan.eventStartsAtMs!==scope.weekStartMs||
  plan.eventEndsAtMs!==end||!sha(w.plan_digest)||digest(plan)!==w.plan_digest)fail('invalid_closed_scope');
 const audit=await auditPartyActivityDrain23(tx,scope,true);
 if(!audit.drained||audit.stageCount!==w.stage)fail('activity_drain_required');
 const old=(await tx.query<Decision>('SELECT outcome,reason,finale_hash,effective_frozen_at::text AS effective_frozen_at FROM private.party_event_deadline_decisions_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',params)).rows;
 if(old.length>1)fail('ambiguous_decision');
 const seals=(await tx.query<{finale_hash:string;loadout_hash:string;sealed_at:string}>('SELECT finale_hash,loadout_hash,sealed_at::text AS sealed_at FROM private.party_event_finale_seals_v18 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR SHARE',params)).rows;
 if(seals.length>1)fail('ambiguous_seal');
 if(old.length){
  const d=old[0];
  if(d.outcome==='finale_ready'?(seals.length!==1||d.finale_hash!==seals[0].finale_hash||!d.effective_frozen_at):
   (d.outcome!=='incomplete'||seals.length!==0||d.finale_hash!==null||d.effective_frozen_at!==null))fail('decision_seal_mismatch');
  return d;
 }
 const orders=(await tx.query<Order>(
  "SELECT o.stage,o.kind,o.category,o.item_id,o.target_quantity,o.donated_quantity,coalesce(d.total,0)::text AS total,coalesce(d.bad,0)::text AS bad "+
  "FROM private.party_event_supply_orders_v16 o JOIN private.party_event_stages_v11 s USING(party_id,event_starts_at,stage) "+
  "LEFT JOIN LATERAL(SELECT sum(x.quantity) AS total,count(*) FILTER(WHERE x.party_id<>o.party_id OR x.event_starts_at<>o.event_starts_at OR x.item_id<>o.item_id OR m.account_id IS NULL OR x.character_id<>m.character_id OR x.created_at<greatest(m.joined_at,s.opened_at) OR x.created_at>=o.event_starts_at+interval '7 days') AS bad "+
  "FROM private.party_event_supply_donations_v16 x LEFT JOIN private.party_event_roster_v11 m ON m.party_id=o.party_id AND m.event_starts_at=o.event_starts_at AND m.account_id=x.account_id WHERE x.order_id=o.id) d ON true "+
  "WHERE o.party_id=$1::uuid AND o.event_starts_at=$2::timestamptz FOR SHARE OF o",params)).rows;
 const expected=plan.orders.filter(o=>o.stage<=w.stage);
 if(orders.length!==expected.length||expected.some(p=>orders.filter(o=>o.stage===p.stage&&o.kind===p.kind&&o.category===p.category&&o.item_id===p.itemId&&o.target_quantity===p.quantity).length!==1)||
  orders.some(o=>Number(o.bad)!==0||Number(o.total)!==o.donated_quantity||o.donated_quantity<0||o.donated_quantity>o.target_quantity))
  fail('invalid_supply_ledger');
 const stages=(await tx.query<{stage:number;orders_hash:string;computed_hash:string;required_orders_count:number;vote_choice:string|null;valid_vote:boolean}>(
  "SELECT s.stage,f.orders_hash,f.required_orders_count,(SELECT encode(sha256(convert_to(string_agg(concat_ws(':',o.stage,o.kind,o.category,o.item_id,o.target_quantity),'|' ORDER BY o.kind,o.category,o.item_id),'UTF8')),'hex') FROM private.party_event_supply_orders_v16 o WHERE o.party_id=s.party_id AND o.event_starts_at=s.event_starts_at AND o.stage=s.stage) AS computed_hash,s.vote_choice,(s.stage=1 OR (s.vote_choice IS NOT NULL AND s.vote_locked_at<=w.event_ends_at)) AS valid_vote FROM private.party_event_stages_v11 s JOIN private.party_event_weeks_v11 w USING(party_id,event_starts_at) LEFT JOIN private.party_event_stage_seals_v17 f USING(party_id,event_starts_at,stage) WHERE s.party_id=$1::uuid AND s.event_starts_at=$2::timestamptz ORDER BY s.stage FOR SHARE OF s",params)).rows;
 const family=partyEventFamilyDesignV8(plan.family);
 if(stages.length!==w.stage||stages.some((s,i)=>s.stage!==i+1||!sha(s.orders_hash)||s.computed_hash!==s.orders_hash||
  s.required_orders_count!==expected.filter(o=>o.stage===s.stage&&o.kind==='required').length||!s.valid_vote||
  (s.stage===1?s.vote_choice!==null:!(s.stage===2?family.stage2:family.stage3).some(c=>c.id===s.vote_choice))))fail('invalid_stage_evidence');
 const rd=(await tx.query<{result:unknown}>('SELECT private.party_event_stage_readiness_v17($1::uuid,$2::timestamptz) AS result',params)).rows;
 const ready=decode<Record<string,unknown>>(rd[0]?.result);
 if(rd.length!==1||!ready||ready.stage!==w.stage||ready.memberCount!==audit.memberCount||ready.stageSupplyPlanSealed!==true||ready.voteLocked!==true||
  !Number.isSafeInteger(ready.verifiedTotalEventPoints)||Number(ready.verifiedTotalEventPoints)<0||Number(ready.verifiedTotalEventPoints)>audit.memberCount*60||
  ready.progressTarget!==({2:100,3:135,4:170} as Record<number,number>)[audit.memberCount]||
  !Number.isSafeInteger(ready.missingRequiredObjectives)||Number(ready.missingRequiredObjectives)<0||Number(ready.missingRequiredObjectives)>2)fail('invalid_readiness');
 const members=(await tx.query<{account_id:string;character_id:string;selected:boolean;captured:boolean;late:boolean}>(
  "SELECT m.account_id::text AS account_id,m.character_id::text AS character_id,l.account_id IS NOT NULL AS selected,f.account_id IS NOT NULL AS captured,coalesce(l.saved_at>=w.event_ends_at,false) AS late "+
  "FROM private.party_event_roster_v11 m JOIN private.party_event_weeks_v11 w USING(party_id,event_starts_at) LEFT JOIN private.party_event_boss_loadouts_v18 l ON l.party_id=m.party_id AND l.event_starts_at=m.event_starts_at AND l.account_id=m.account_id AND l.character_id=m.character_id "+
  "LEFT JOIN private.party_event_frozen_eq2_23_review f ON f.party_id=l.party_id AND f.event_starts_at=l.event_starts_at AND f.account_id=l.account_id AND f.character_id=l.character_id AND f.loadout_id=l.loadout_id AND f.loadout_revision=l.revision AND f.snapshot_hash=l.snapshot_hash AND f.saved_at=l.saved_at "+
  "WHERE m.party_id=$1::uuid AND m.event_starts_at=$2::timestamptz ORDER BY m.account_id FOR SHARE OF m",params)).rows;
 if(members.length!==audit.memberCount||members.some(m=>m.late||m.selected&&!m.captured))fail('missing_or_late_snapshot_evidence');
 let reason:Reason=w.stage!==3?'stage_incomplete':
  orders.some(o=>o.kind==='required'&&o.donated_quantity!==o.target_quantity)?'required_supplies':
  Number(ready.verifiedTotalEventPoints)<Number(ready.progressTarget)?'event_points':
  Number(ready.missingRequiredObjectives)!==0?'objective_missing':
  members.some(m=>!m.selected)?'loadout_missing':'ready';
 let hash:string|null=null,effective:string|null=null;
 if(seals.length){
  // Existing manually sealed review adventures may retain their original
  // earlier snapshot. Never rewrite a seal or replace its reservation.
  if(reason!=='ready'||!sha(seals[0].finale_hash)||!sha(seals[0].loadout_hash)||Date.parse(seals[0].sealed_at)>=end)fail('legacy_seal_conflict');
  await readFrozenPartyEq2Roster23(tx,scope,true);
  hash=seals[0].finale_hash;effective=seals[0].sealed_at;
 }else if(reason==='ready'){
  const frozen=await readFrozenPartyEq2Roster23(tx,scope,true);
  if(frozen.length!==members.length||frozen.some((m,i)=>m.binding.accountId!==members[i].account_id||m.binding.characterId!==members[i].character_id||Date.parse(m.binding.savedAt)>=end))fail('frozen_roster_mismatch');
  // The final valid millisecond represents the exclusive close boundary.
  // All saved timestamps were independently checked strictly before end.
  effective=new Date(end-1).toISOString();
  const loadout=(await tx.query<{hash:string}>(
   "SELECT encode(sha256(convert_to(string_agg(concat_ws(':',account_id,character_id,loadout_id,revision,content_version,snapshot_hash),'|' ORDER BY account_id),'UTF8')),'hex') AS hash FROM private.party_event_boss_loadouts_v18 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz",params)).rows;
  if(loadout.length!==1||!sha(loadout[0].hash))fail('invalid_loadout_hash');
  hash=digest({version:'party-deadline-seal-23-review',...scope,loadoutHash:loadout[0].hash,ordersHash:stages[2].orders_hash,
   vote:stages[2].vote_choice,points:ready.verifiedTotalEventPoints,effectiveFrozenAt:effective});
  await tx.query('INSERT INTO private.party_event_finale_seals_v18(party_id,event_starts_at,finale_hash,loadout_hash,member_count,verified_points,stage3_orders_hash,stage3_vote_choice,sealed_at) VALUES($1::uuid,$2::timestamptz,$3,$4,$5,$6,$7,$8,clock_timestamp())',
   [...params,hash,loadout[0].hash,members.length,ready.verifiedTotalEventPoints,stages[2].orders_hash,stages[2].vote_choice]);
 }
 const outcome=reason==='ready'?'finale_ready':'incomplete';
 await tx.query('INSERT INTO private.party_event_deadline_decisions_23_review(party_id,event_starts_at,outcome,reason,finale_hash,effective_frozen_at) VALUES($1::uuid,$2::timestamptz,$3,$4,$5,$6::timestamptz)',[...params,outcome,reason,hash,effective]);
 const read=(await tx.query<Decision>('SELECT outcome,reason,finale_hash,effective_frozen_at::text AS effective_frozen_at FROM private.party_event_deadline_decisions_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz',params)).rows;
 if(read.length!==1||read[0].outcome!==outcome||read[0].reason!==reason||read[0].finale_hash!==hash||
  (effective===null?read[0].effective_frozen_at!==null:Date.parse(read[0].effective_frozen_at??'')!==Date.parse(effective)))fail('decision_readback_failed');
 return read[0];
}
