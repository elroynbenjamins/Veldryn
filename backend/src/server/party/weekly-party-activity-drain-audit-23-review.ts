/** Private 2.3 source-time settlement audit.
 * An empty queue is NOT proof that all eligible activity was credited.
 * Compare eligible canonical receipts against V14 and the two outboxes,
 * including zero-point credits after a player's recurring EP cap.
 * Read-only; no late-credit patch, entitlement or automatic acknowledgement.
 * Caller must hold a consistent event transaction and independently ensure
 * all source producers have closed their pre-cutoff transactions.
 */
import type {ChestSqlV70} from '../loot/chest-postgres-store-v70';
export const PARTY_ACTIVITY_DRAIN_AUDIT_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_activity_drain_23_'+reason);}
function count(v:unknown):number{
 if(typeof v!=='string'||!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))fail('invalid_count');
 return Number(v);
}
/** Deliberately mirrors V49's latest V14 source eligibility but resolves
 * the stage at the source's occurrence, not at worker dispatch time.
 * This detects missing V50 actor enqueues and wrong-stage delayed credits.
 * Catalogue changes during a week may require manual reconciliation.
 */
const PARTY_ACTIVITY_ELIGIBLE_CTE_23=`
WITH week AS (
 SELECT party_id,event_starts_at,event_ends_at,status
 FROM private.party_event_weeks_v11
 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz
), members AS (
 SELECT r.* FROM private.party_event_roster_v11 r JOIN week w USING(party_id,event_starts_at)
), intervals AS (
 SELECT s.stage,s.opened_at,s.vote_locked_at,lead(s.opened_at,1,w.event_ends_at) OVER(ORDER BY s.stage) AS closes_at
 FROM private.party_event_stages_v11 s JOIN week w USING(party_id,event_starts_at)
), eligible AS (
 SELECT 'idle'::text AS kind,r.claim_id AS source_ref,NULL::text AS node_id,m.account_id,
  1 AS stage,'idle:'||r.claim_id::text AS source_event_id,r.elapsed_sec AS seconds,r.created_at AS occurred_at
 FROM members m JOIN public.idle_claim_receipts r ON r.character_id=m.character_id
 JOIN private.party_event_gathering_activities_v13 g ON g.activity_id=r.activity_id AND g.enabled
 JOIN intervals s ON s.stage=1 AND r.created_at>=s.opened_at AND r.created_at<s.closes_at
 WHERE r.created_at-make_interval(secs=>r.elapsed_sec)>=greatest(m.joined_at,s.opened_at)
  AND r.elapsed_sec>=g.min_elapsed_sec AND r.elapsed_sec BETWEEN 60 AND 86400
  AND r.resource_amount>0 AND r.xp_amount>=0
 UNION ALL
 SELECT 'craft',r.receipt_id,NULL::text,m.account_id,s.stage,'craft:'||r.receipt_id::text,
  least(3600::numeric,greatest(1::numeric,ceil(r.quantity*g.units_per_action*60)))::integer,r.created_at
 FROM members m JOIN public.craft_receipts r ON r.character_id=m.character_id
 JOIN public.party_activity_weights_v16 g ON g.kind='crafting' AND g.content_id=r.recipe_id AND g.units_per_action>0
 JOIN intervals s ON s.stage IN(2,3) AND r.created_at>=s.opened_at AND r.created_at<s.closes_at
 WHERE r.created_at>=m.joined_at AND r.quantity BETWEEN 1 AND 100000
 UNION ALL
 SELECT 'coop_node',a.run_id,a.node_id,m.account_id,2,
  'coop:'||encode(sha256(convert_to(a.run_id::text||':'||a.node_id||':'||a.account_id::text,'UTF8')),'hex'),900,a.node_committed_at
 FROM members m JOIN private.party_event_coop_node_actors_v49 a
  ON a.account_id=m.account_id AND a.character_id=m.character_id AND a.node_committed_at>=m.joined_at
 JOIN public.coop_node_results n ON n.run_id=a.run_id AND n.node_id=a.node_id
  AND n.success AND n.committed_at=a.node_committed_at
  AND n.fencing_generation=a.fencing_generation AND n.start_state_hash=a.start_state_hash
 JOIN intervals s ON s.stage=2 AND a.node_committed_at>=s.opened_at AND a.node_committed_at<s.closes_at
 WHERE (SELECT count(DISTINCT cohort.account_id)
  FROM private.party_event_coop_node_actors_v49 cohort JOIN members other
   ON other.account_id=cohort.account_id AND other.character_id=cohort.character_id
    AND other.joined_at<=cohort.node_committed_at
  WHERE cohort.run_id=a.run_id AND cohort.node_id=a.node_id
   AND cohort.node_committed_at=a.node_committed_at)>=2
), objective_sources AS (
 SELECT e.*,CASE WHEN e.stage=1 THEN 'scout_route'
  WHEN e.stage=2 AND e.kind='coop_node' THEN 'secure_approach'
  WHEN e.stage=2 AND e.kind='craft' THEN 'support_expedition'
  WHEN e.stage=3 AND e.kind='craft' THEN 'prepare_finale' END AS action_id
 FROM eligible e JOIN intervals s ON s.stage=e.stage
 WHERE e.stage=1 OR (s.vote_locked_at IS NOT NULL AND e.occurred_at>=s.vote_locked_at)
), expected_objectives AS (
 SELECT DISTINCT account_id,stage,action_id FROM objective_sources
)` as const;
export const PARTY_ACTIVITY_DRAIN_SQL_23=PARTY_ACTIVITY_ELIGIBLE_CTE_23+`, credit AS (
 SELECT c.* FROM private.party_event_activity_credits_v14 c JOIN week w USING(party_id,event_starts_at)
), examined AS (
 SELECT e.*,c.id AS credit_id,
  (c.id IS NOT NULL AND c.source_type=e.kind AND c.source_ref=e.source_ref
   AND c.node_id IS NOT DISTINCT FROM e.node_id AND c.account_id=e.account_id
   AND c.stage=e.stage AND c.verified_seconds=e.seconds) AS exact_credit,
  CASE WHEN e.kind='coop_node' THEN q.state ELSE o.state END AS queue_state
 FROM eligible e LEFT JOIN credit c ON c.source_event_id=e.source_event_id
 LEFT JOIN private.party_event_source_outbox_v46 o ON o.source_type=e.kind AND o.source_ref=e.source_ref
 LEFT JOIN private.party_event_coop_actor_outbox_v50 q ON e.kind='coop_node'
  AND q.run_id=e.source_ref AND q.node_id=e.node_id AND q.account_id=e.account_id
), totals AS (
 SELECT m.account_id,coalesce(p.activity_points,0) AS points,
  coalesce((SELECT sum(c.points_credited) FROM credit c WHERE c.account_id=m.account_id),0) AS ledger_points
 FROM members m LEFT JOIN private.party_event_member_progress_v14 p
  ON p.party_id=m.party_id AND p.event_starts_at=m.event_starts_at AND p.account_id=m.account_id
)
SELECT (SELECT count(*) FROM week)::text AS week_count,
 (SELECT count(*) FROM members)::text AS member_count,
 (SELECT count(*) FROM intervals)::text AS stage_count,
 (SELECT count(*) FROM examined)::text AS eligible_count,
 (SELECT count(*) FROM examined WHERE credit_id IS NULL)::text AS missing_credit_count,
 (SELECT count(*) FROM examined WHERE credit_id IS NOT NULL AND exact_credit IS DISTINCT FROM true)::text AS mismatched_credit_count,
 (SELECT count(*) FROM examined WHERE queue_state IS NULL)::text AS missing_queue_count,
 (SELECT count(*) FROM examined WHERE queue_state IS NOT NULL AND queue_state<>'complete')::text AS unresolved_queue_count,
 (SELECT count(*) FROM credit c WHERE NOT EXISTS(SELECT 1 FROM eligible e WHERE e.source_event_id=c.source_event_id))::text AS unexpected_credit_count,
 (SELECT count(*) FROM totals WHERE points<>ledger_points)::text AS progress_mismatch_count,
 (SELECT count(*)-count(DISTINCT source_event_id) FROM eligible)::text AS duplicate_source_count,
 (SELECT count(*) FROM expected_objectives e CROSS JOIN week w
  WHERE NOT EXISTS(SELECT 1 FROM private.party_event_receipts_v11 r
   JOIN private.party_event_special_credits_v15 p ON p.receipt_id=r.id
   JOIN objective_sources s ON s.source_event_id=r.source_event_id AND s.account_id=e.account_id AND s.stage=e.stage AND s.action_id=e.action_id
   WHERE r.party_id=w.party_id AND r.event_starts_at=w.event_starts_at AND r.account_id=e.account_id AND r.stage=e.stage AND r.action_id=e.action_id
    AND p.party_id=r.party_id AND p.event_starts_at=r.event_starts_at AND p.account_id=r.account_id AND p.stage=r.stage AND p.action_id=r.action_id AND p.points_credited=5
  ))::text AS missing_objective_count,
 (SELECT count(*) FROM private.party_event_special_credits_v15 p JOIN week w USING(party_id,event_starts_at)
  WHERE NOT EXISTS(SELECT 1 FROM private.party_event_receipts_v11 r
   JOIN objective_sources s ON s.source_event_id=r.source_event_id AND s.account_id=r.account_id AND s.stage=r.stage AND s.action_id=r.action_id
   WHERE r.id=p.receipt_id AND r.party_id=p.party_id AND r.event_starts_at=p.event_starts_at AND r.account_id=p.account_id
    AND r.stage=p.stage AND r.action_id=p.action_id AND p.points_credited=5))::text AS unexpected_objective_count
` as const;
interface AuditRow extends Record<string,unknown>{
 week_count:string;member_count:string;stage_count:string;eligible_count:string;
 missing_credit_count:string;mismatched_credit_count:string;missing_queue_count:string;
 unresolved_queue_count:string;unexpected_credit_count:string;progress_mismatch_count:string;duplicate_source_count:string;missing_objective_count:string;unexpected_objective_count:string;
}
export async function auditPartyActivityDrain23(tx:ChestSqlV70,scope:{partyId:string;weekStartMs:number},qaEnabled=false){
 if(!qaEnabled||PARTY_ACTIVITY_DRAIN_AUDIT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope||!uuid.test(scope.partyId)||!Number.isSafeInteger(scope.weekStartMs)||scope.weekStartMs<1e12||
  scope.weekStartMs>9999999999999||scope.weekStartMs%86400000||new Date(scope.weekStartMs).getUTCDay()!==1)fail('invalid_scope');
 const rows=(await tx.query<AuditRow>(PARTY_ACTIVITY_DRAIN_SQL_23,[scope.partyId,new Date(scope.weekStartMs).toISOString()])).rows;
 if(rows.length!==1)fail('missing_audit_result');
 const r=rows[0],memberCount=count(r.member_count),stageCount=count(r.stage_count);
 if(count(r.week_count)!==1||memberCount<2||memberCount>4||stageCount<1||stageCount>3)fail('invalid_event_scope');
 const issues={
  missingCredits:count(r.missing_credit_count),mismatchedCredits:count(r.mismatched_credit_count),
  missingQueueRows:count(r.missing_queue_count),unresolvedQueueRows:count(r.unresolved_queue_count),
  unexpectedCredits:count(r.unexpected_credit_count),progressMismatches:count(r.progress_mismatch_count),
  duplicateSources:count(r.duplicate_source_count),
  missingObjectives:count(r.missing_objective_count),unexpectedObjectives:count(r.unexpected_objective_count),
 };
 return {version:'party-activity-drain-audit-23-review' as const,...scope,memberCount,stageCount,
  eligibleSources:count(r.eligible_count),issues,drained:Object.values(issues).every(x=>x===0),
  sourceProducersClosed:false as const,rewardAuthority:false as const};
}

/** Bounded recovery of missing queue rows only. Never changes an existing
 * lease, terminal state or credit; dispatchers still own credit and ACK.
 * Use inside a serializable private transaction with the week lock held.
 * A terminal certificate prevents any new recovery enqueue. */
export async function recoverMissingPartyActivityQueues23(tx:ChestSqlV70,scope:{partyId:string;weekStartMs:number},
 limit=25,qaEnabled=false){
 if(!qaEnabled||PARTY_ACTIVITY_DRAIN_AUDIT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope||!uuid.test(scope.partyId)||!Number.isSafeInteger(scope.weekStartMs)||scope.weekStartMs<1e12||
  scope.weekStartMs>9999999999999||scope.weekStartMs%86400000||new Date(scope.weekStartMs).getUTCDay()!==1||
  !Number.isSafeInteger(limit)||limit<1||limit>100)fail('invalid_recovery_scope');
 const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
 const weeks=(await tx.query<{status:string}>(
  'SELECT status FROM private.party_event_weeks_v11 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR UPDATE',params)).rows;
 if(weeks.length!==1||!['active','closed'].includes(weeks[0].status))fail('week_not_recoverable');
 const terminal=(await tx.query<{exists:boolean}>(
  'SELECT EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz) AS exists',params)).rows;
 if(terminal.length!==1||terminal[0].exists!==false)fail('certification_fence_closed');
 const rows=(await tx.query<{regular_count:string;coop_count:string}>(
  PARTY_ACTIVITY_ELIGIBLE_CTE_23+`, missing AS (
   SELECT e.* FROM eligible e WHERE
    (e.kind IN('idle','craft') AND NOT EXISTS(SELECT 1 FROM private.party_event_source_outbox_v46 o WHERE o.source_type=e.kind AND o.source_ref=e.source_ref))
    OR (e.kind='coop_node' AND NOT EXISTS(SELECT 1 FROM private.party_event_coop_actor_outbox_v50 q
     WHERE q.run_id=e.source_ref AND q.node_id=e.node_id AND q.account_id=e.account_id))
   ORDER BY e.stage,e.source_event_id LIMIT $3::integer
  ), regular AS (
   INSERT INTO private.party_event_source_outbox_v46(source_type,source_ref,source_occurred_at)
   SELECT m.kind,m.source_ref,CASE WHEN m.kind='idle' THEN i.created_at ELSE c.created_at END
   FROM missing m LEFT JOIN public.idle_claim_receipts i ON m.kind='idle' AND i.claim_id=m.source_ref
   LEFT JOIN public.craft_receipts c ON m.kind='craft' AND c.receipt_id=m.source_ref
   WHERE m.kind IN('idle','craft')
   ON CONFLICT(source_type,source_ref) DO NOTHING RETURNING source_ref
  ), coop AS (
   INSERT INTO private.party_event_coop_actor_outbox_v50(run_id,node_id,account_id)
   SELECT source_ref,node_id,account_id FROM missing WHERE kind='coop_node'
   ON CONFLICT(run_id,node_id,account_id) DO NOTHING RETURNING run_id
  )
  SELECT (SELECT count(*) FROM regular)::text AS regular_count,
   (SELECT count(*) FROM coop)::text AS coop_count`,[...params,limit])).rows;
 if(rows.length!==1)fail('missing_recovery_readback');
 const regular=count(rows[0].regular_count),coop=count(rows[0].coop_count);
 if(regular+coop>limit)fail('recovery_limit_exceeded');
 return {regular,coop,queued:regular+coop,creditsGranted:false as const,rewardsGranted:false as const};
}

/** Repair one-time objective slots from existing exact recurring receipts.
 * Requires disposable transaction and week lock; no synthetic activity,
 * no lease changes, no reward authorization. Process at most four slots
 * per roster member; legacy receipts must use their exact original source.
 */
export async function recoverMissingPartyObjectives23(tx:ChestSqlV70,scope:{partyId:string;weekStartMs:number},
 limit=16,qaEnabled=false){
 if(!qaEnabled||PARTY_ACTIVITY_DRAIN_AUDIT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope||!uuid.test(scope.partyId)||!Number.isSafeInteger(scope.weekStartMs)||scope.weekStartMs<1e12||
  scope.weekStartMs>9999999999999||scope.weekStartMs%86400000||new Date(scope.weekStartMs).getUTCDay()!==1||
  !Number.isSafeInteger(limit)||limit<1||limit>16)fail('invalid_objective_recovery_scope');
 const params=[scope.partyId,new Date(scope.weekStartMs).toISOString()] as const;
 const weeks=(await tx.query<{status:string}>(
  'SELECT status FROM private.party_event_weeks_v11 WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz FOR UPDATE',params)).rows;
 if(weeks.length!==1||!['active','closed'].includes(weeks[0].status))fail('week_not_recoverable');
 const terminal=(await tx.query<{exists:boolean}>(
  'SELECT EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz) AS exists',params)).rows;
 if(terminal.length!==1||terminal[0].exists!==false)fail('certification_fence_closed');
 const rows=(await tx.query<{credit_id:string;action_id:string;account_id:string}>(
  PARTY_ACTIVITY_ELIGIBLE_CTE_23+`, candidates AS (
   SELECT DISTINCT ON(s.account_id,s.action_id) c.id::text AS credit_id,s.action_id,s.account_id::text AS account_id
   FROM objective_sources s CROSS JOIN week w
   JOIN private.party_event_activity_credits_v14 c ON c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at
   LEFT JOIN private.party_event_receipts_v11 r ON r.party_id=w.party_id AND r.event_starts_at=w.event_starts_at
    AND r.account_id=s.account_id AND r.action_id=s.action_id
   LEFT JOIN private.party_event_special_credits_v15 p ON p.receipt_id=r.id
   WHERE c.source_event_id=s.source_event_id AND c.account_id=s.account_id AND c.stage=s.stage AND c.source_type=s.kind
    AND c.source_ref=s.source_ref AND c.node_id IS NOT DISTINCT FROM s.node_id AND c.verified_seconds=s.seconds
    AND p.receipt_id IS NULL AND (r.id IS NULL OR r.source_event_id=s.source_event_id)
   ORDER BY s.account_id,s.action_id,s.occurred_at,s.source_event_id
  ) SELECT credit_id,action_id,account_id FROM candidates ORDER BY account_id,action_id LIMIT $3::integer`,[...params,limit])).rows;
 if(rows.length>limit||new Set(rows.map(r=>r.account_id+':'+r.action_id)).size!==rows.length)fail('objective_recovery_scope_mismatch');
 let recovered=0;
 for(const row of rows){
  if(!uuid.test(row.credit_id)||!uuid.test(row.account_id)||!['scout_route','secure_approach','support_expedition','prepare_finale'].includes(row.action_id))
   fail('invalid_objective_recovery_candidate');
  const results=(await tx.query<{result:unknown}>('SELECT private.credit_party_event_verified_objective_23_review($1::uuid) AS result',[row.credit_id])).rows;
  const raw=results[0]?.result;
  const value=typeof raw==='string'?JSON.parse(raw):raw;
  if(results.length!==1||!value||value.actionId!==row.action_id||
   !['completed','already_completed'].includes(value.status)||!uuid.test(value.receiptId)||
   (value.pointsAdded!==0&&value.pointsAdded!==5))fail('objective_recovery_readback_failed');
  if(value.pointsAdded===5)recovered++;
 }
 return {examined:rows.length,recovered,pointsAdded:recovered*5,rewardsGranted:false as const};
}
