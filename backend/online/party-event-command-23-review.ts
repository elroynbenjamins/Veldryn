import {extendPartyProgressStatus23} from './party-event-progress-status-23-review';
/**
 * Unmounted 2.3 command adapter for the existing V16–V18 SQL authorities.
 * Caller must be a server-authenticated disposable QA worker. No route,
 * service-role grants, client identity, direct EP credit or reward claim.
 */
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import {partyEventCadenceAt,type WeeklyPartyFamily} from '../src/server/party/weekly-party-events-v2';
import {partyEventFamilyDesignV8} from '../src/server/party/weekly-party-distinct-finales-v8';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {materializeEnrolledPartyStage23} from './party-event-enrollment-23-review';
import {PARTY_EVENT_READONLY_STATUS_SQL_V33,parsePartyEventReadOnlyStatusV33} from './party-event-readonly-status-v33';
import {parsePartyEventCommand23,PARTY_COMMAND_23_VERSION,type PartyCommandResult23} from '../../apps/mobile/src/core/party-event-command-23';
import {freezePartyEq2Selection23,type PartyFrozenEq2Ports23} from '../src/server/party/weekly-party-frozen-eq2-23-review';
export const PARTY_COMMAND_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_command_23_'+reason);}
const decode=(v:unknown):unknown=>typeof v==='string'?JSON.parse(v):v;
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
interface LockedEvent extends Record<string,unknown>{
 party_id:string;character_id:string;family:WeeklyPartyFamily;active_stage:number;status:string;
 start_ms:string;end_ms:string;now_ms:string;
}
interface CommandReceipt extends Record<string,unknown>{command_digest:string;}
export function createPartyEventCommandReview23(pool:ChestPoolV70,ports:{
 /** Auth is established by the host, never by the command payload. */
 authenticate(context:unknown):Promise<{accountId:string}|null>;
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 resolveEntropyKey?:(version:string)=>Uint8Array;
}&{readonly exactEq2ReviewPorts?:PartyFrozenEq2Ports23},qaEnabled=false){
 if(!qaEnabled||PARTY_COMMAND_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(typeof pool?.connect!=='function'||typeof ports?.authenticate!=='function'||
  typeof ports.verifyDisposableFixture!=='function')fail('missing_private_ports');
 return async(context:unknown,raw:unknown):Promise<PartyCommandResult23>=>{
  const auth=await ports.authenticate(context),command=parsePartyEventCommand23(raw);
  if(!auth||!uuid.test(auth.accountId)||!command)fail('invalid_authenticated_command');
  const accountId=auth.accountId,week=command.weekStartMs,when=new Date(week).toISOString();
  const requestKey='pe23:'+accountId+':'+command.requestId;
  const commandDigest=enemyV2SnapshotDigest(command);
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   // Capture may verify a previous event reward. Acquire its existing
   // account fence before week/save locks, in the same order as claims.
   if(command.kind==='save_loadout'){
    await tx.query('INSERT INTO private.chest_account_fence_v70(account_id) SELECT id FROM auth.users WHERE id=$1::uuid ON CONFLICT DO NOTHING',[accountId]);
    const fence=(await tx.query<{account_id:string}>('SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
    if(fence.length!==1||fence[0].account_id!==accountId)fail('missing_account_fence');
   }
   const events=(await tx.query<LockedEvent>(
    'SELECT w.party_id::text AS party_id,r.character_id::text AS character_id,w.family,w.active_stage,w.status,'+
    'floor(extract(epoch from w.event_starts_at)*1000)::bigint::text AS start_ms,'+
    'floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms,'+
    'floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS now_ms '+
    'FROM private.party_event_roster_v11 r JOIN private.party_event_weeks_v11 w '+
    'ON w.party_id=r.party_id AND w.event_starts_at=r.event_starts_at '+
    'WHERE r.account_id=$1::uuid AND r.event_starts_at=$2::timestamptz FOR UPDATE OF w,r',
    [accountId,when])).rows;
   if(events.length!==1||!uuid.test(events[0].party_id)||!uuid.test(events[0].character_id))fail('not_enrolled');
   const event=events[0],now=Number(event.now_ms);
   if(Number(event.start_ms)!==week||Number(event.end_ms)!==week+604800000||!Number.isSafeInteger(now))fail('invalid_event_scope');
   const previous=(await tx.query<CommandReceipt>(
    'SELECT command_digest FROM private.party_event_command_receipts_23_review '+
    'WHERE account_id=$1::uuid AND request_id=$2 FOR UPDATE',[accountId,command.requestId])).rows;
   if(previous.length>1||previous.length===1&&previous[0].command_digest!==commandDigest)fail('request_conflict');
   if(!previous.length){
    const cadence=partyEventCadenceAt(now);
    if(!cadence.active||cadence.eventStartsAtMs!==week||cadence.family!==event.family||
     event.status!=='active'||event.active_stage!==command.stage||now<week||now>=week+604800000)
     fail('stale_stage_or_closed');
    const owned=(await tx.query<{id:string}>(
     'SELECT id::text AS id FROM public.characters WHERE id=$1::uuid AND account_id=$2::uuid FOR KEY SHARE',
     [event.character_id,accountId])).rows;
    if(owned.length!==1)fail('character_not_owned');
    let result:unknown;
    const invoke=async(sql:string,args:readonly unknown[])=>{
     const rows=(await tx.query<{result:unknown}>(sql,args)).rows;
     if(rows.length!==1||!record(decode(rows[0].result)))fail('invalid_authority_receipt');
     return decode(rows[0].result);
    };
    switch(command.kind){
     case 'donate':{
      const orders=(await tx.query<{id:string;remaining:number}>(
       'SELECT id::text AS id,target_quantity-donated_quantity AS remaining FROM private.party_event_supply_orders_v16 '+
       'WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND stage=$3 AND item_id=$4 AND kind=$5 FOR UPDATE',
       [event.party_id,when,command.stage,command.itemId,command.orderKind])).rows;
      if(orders.length!==1||!uuid.test(orders[0].id)||command.quantity>Number(orders[0].remaining))
       fail('order_unavailable');
      result=await invoke('SELECT private.donate_party_event_supply_v16($1::uuid,$2::timestamptz,$3::uuid,$4::uuid,$5::integer,$6) AS result',
       [event.party_id,when,orders[0].id,accountId,command.quantity,requestKey]);
      break;
     }
     case 'vote':{
      const design=partyEventFamilyDesignV8(event.family);
      const choices=command.stage===2?design.stage2:design.stage3;
      if(!choices.some(c=>c.id===command.choice))fail('invalid_family_choice');
      result=await invoke('SELECT private.cast_party_event_ballot_v17($1::uuid,$2::timestamptz,$3::integer,$4::uuid,$5) AS result',
       [event.party_id,when,command.stage,accountId,command.choice]);
      break;
     }
     case 'resolve_vote':
      result=await invoke('SELECT private.resolve_party_event_ballot_v17($1::uuid,$2::timestamptz,$3::integer) AS result',
       [event.party_id,when,command.stage]);break;
     case 'advance':
      // V17 owns the EP, sealed supply, objective and vote gates. Any
      // enrolled member may request the same verified stage transition.
      result=await invoke('SELECT private.advance_party_event_stage_v17($1::uuid,$2::timestamptz,$3::integer,$4) AS result',
       [event.party_id,when,command.stage,requestKey]);
      // V16 requires an already opened stage. The original full-week
      // plan now materializes in the same transaction as the transition.
      // No new stage is visible with missing or rerolled supply orders.
      if(command.stage===1||command.stage===2)
       await materializeEnrolledPartyStage23(tx,event.party_id,week,command.stage===1?2:3);
      break;
     case 'save_loadout':
      // Only a published, owned, legal co-op loadout at exact revision.
      result=await invoke('SELECT private.save_party_event_boss_loadout_v18($1::uuid,$2::timestamptz,$3::uuid,$4,$5::bigint) AS result',
       [event.party_id,when,accountId,command.loadoutId,command.revision]);
      await freezePartyEq2Selection23(tx,ports.exactEq2ReviewPorts,{partyId:event.party_id,weekStartMs:week,accountId},true,ports.resolveEntropyKey);
      break;
    }
    await tx.query('INSERT INTO private.party_event_command_receipts_23_review '+
     '(account_id,request_id,party_id,event_starts_at,stage,command_kind,command_digest,result) '+
     'VALUES($1::uuid,$2,$3::uuid,$4::timestamptz,$5,$6,$7,$8::jsonb)',
     [accountId,command.requestId,event.party_id,when,command.stage,command.kind,commandDigest,JSON.stringify(result)]);
   }
   const rows=(await tx.query<{snapshot:unknown}>(PARTY_EVENT_READONLY_STATUS_SQL_V33,[accountId])).rows;
   if(rows.length>1)fail('ambiguous_status');
   const current=await extendPartyProgressStatus23(tx,accountId,rows.length===1?parsePartyEventReadOnlyStatusV33(decode(rows[0].snapshot)):null,true);
   // Historical exact retry: acknowledge the original durable receipt
   // without attaching a different event's status or mutating that event.
   const status=current&&Date.parse(current.eventStartsAt)===week?current:null;
   if(current&&!status&&!previous.length)fail('status_scope_mismatch');
   if(!previous.length&&!status)fail('missing_command_readback');
   const response:PartyCommandResult23={schema:PARTY_COMMAND_23_VERSION,requestId:command.requestId,
    accepted:true,reviewOnly:true,statusRaw:{schema:'party-event-status-http-v39',claimsEnabled:false,
     donationsEnabled:false,combatEnabled:false,event:status}};
   await tx.query('COMMIT');began=false;return response;
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}
  finally{tx.release();}
 };
}
