/** Read-only private 2.3 status extension. The ordinary V33 contract is
 * unchanged. All counts describe recorded server rows, not a claim grant.
 * The caller owns a consistent transaction and authenticated identity. */
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {PartyEventReadOnlyStatusV33} from './party-event-readonly-status-v33';
function fail(reason:string):never{throw Error('party_progress_status_23_'+reason);}
export async function extendPartyProgressStatus23(tx:ChestSqlV70,accountId:string,event:PartyEventReadOnlyStatusV33|null,qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 if(!event)return null;
 const rows=(await tx.query<{details:unknown}>(`
 SELECT jsonb_build_object(
 'readiness',private.party_event_stage_readiness_v17(w.party_id,w.event_starts_at),
 'personalActivityPoints',coalesce((SELECT p.activity_points FROM private.party_event_member_progress_v14 p
  WHERE p.party_id=w.party_id AND p.event_starts_at=w.event_starts_at AND p.account_id=r.account_id),0),
 'savedLoadouts',(SELECT count(*)::integer FROM private.party_event_boss_loadouts_v18 l
  JOIN private.party_event_frozen_eq2_23_review f ON f.party_id=l.party_id AND f.event_starts_at=l.event_starts_at
   AND f.account_id=l.account_id AND f.character_id=l.character_id AND f.loadout_id=l.loadout_id
   AND f.loadout_revision=l.revision AND f.snapshot_hash=l.snapshot_hash AND f.saved_at=l.saved_at
  WHERE l.party_id=w.party_id AND l.event_starts_at=w.event_starts_at AND l.saved_at<w.event_ends_at),
 'myLoadoutSaved',EXISTS(SELECT 1 FROM private.party_event_boss_loadouts_v18 l
  JOIN private.party_event_frozen_eq2_23_review f ON f.party_id=l.party_id AND f.event_starts_at=l.event_starts_at
   AND f.account_id=l.account_id AND f.character_id=l.character_id AND f.loadout_id=l.loadout_id
   AND f.loadout_revision=l.revision AND f.snapshot_hash=l.snapshot_hash AND f.saved_at=l.saved_at
  WHERE l.party_id=w.party_id AND l.event_starts_at=w.event_starts_at AND l.account_id=r.account_id AND l.saved_at<w.event_ends_at),
 'sourceClosed',EXISTS(SELECT 1 FROM private.party_event_source_cutoffs_23_review c
  WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at),
 'reserved',EXISTS(SELECT 1 FROM private.party_event_day8_reservations_v18 a
  WHERE a.party_id=w.party_id AND a.event_starts_at=w.event_starts_at),
 'recordedTiers',(SELECT count(*)::integer FROM private.party_event_combat_executions_23_review e
  WHERE e.party_id=w.party_id AND e.event_starts_at=w.event_starts_at),
 'clearedTiers',(SELECT count(*)::integer FROM private.party_event_combat_executions_23_review e
  WHERE e.party_id=w.party_id AND e.event_starts_at=w.event_starts_at AND e.outcome='victory'),
 'certificateRecorded',EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review c
  WHERE c.party_id=w.party_id AND c.event_starts_at=w.event_starts_at)
 ) AS details FROM private.party_event_roster_v11 r JOIN private.party_event_weeks_v11 w USING(party_id,event_starts_at)
 WHERE r.account_id=$1::uuid AND w.event_starts_at=$2::timestamptz`,[accountId,event.eventStartsAt])).rows;
 if(rows.length!==1)fail('missing_progress_scope');
 const d=(typeof rows[0].details==='string'?JSON.parse(rows[0].details):rows[0].details) as Record<string,unknown>;
 const b=d?.readiness as Record<string,unknown>;
 const whole=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
 if(!b||b.stage!==event.stage||b.memberCount!==event.rosterSize||
  !whole(b.verifiedTotalEventPoints,0,240)||!whole(b.cumulativeStageTarget,1,170)||
  !whole(b.missingRequiredObjectives,0,2)||typeof b.requiredSuppliesVerified!=='boolean'||
  typeof b.stageSupplyPlanSealed!=='boolean'||typeof b.voteLocked!=='boolean'||typeof b.stageReadyToAdvance!=='boolean'||
  !whole(d.personalActivityPoints,0,40)||!whole(d.savedLoadouts,0,event.rosterSize)||typeof d.myLoadoutSaved!=='boolean'||
  (d.myLoadoutSaved&&d.savedLoadouts===0)||typeof d.sourceClosed!=='boolean'||typeof d.reserved!=='boolean'||
  !whole(d.recordedTiers,0,12)||!whole(d.clearedTiers,0,d.recordedTiers)||typeof d.certificateRecorded!=='boolean'||
  (d.recordedTiers>0&&!d.reserved))fail('invalid_progress');
 const expired=Date.parse(event.serverTime)>=Date.parse(event.eventEndsAt);
 // The producer grace intentionally leaves the ledger active for late
 // eligible settlements. It is not an open player preparation window.
 const status=expired&&event.status==='active'?'closed' as const:event.status;
 return {...event,status,progress23:{schema:'party-progress-status-23-review' as const,
  totalPoints:b.verifiedTotalEventPoints,stageTarget:b.cumulativeStageTarget,
  personalActivityPoints:d.personalActivityPoints,missingObjectives:b.missingRequiredObjectives,
  suppliesReady:b.requiredSuppliesVerified&&b.stageSupplyPlanSealed,voteLocked:b.voteLocked,
  canAdvance:status==='active'&&b.stageReadyToAdvance,savedLoadouts:d.savedLoadouts,myLoadoutSaved:d.myLoadoutSaved,
  sourceClosed:d.sourceClosed,reserved:d.reserved,recordedTiers:d.recordedTiers,clearedTiers:d.clearedTiers,
  certificateRecorded:d.certificateRecorded,reviewOnly:true as const}};
}
