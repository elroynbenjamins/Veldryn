import {isPartyGearTierOffered23} from '../src/server/party/weekly-party-gear-tier-policy-23';
import {reconcilePartySigils23} from '../src/server/party/weekly-party-sigil-reconciliation-23-review';
/** Private account-bound rewards view and chest command. Unmounted.
 * Read reconciles both historical ledgers. Opening delegates to the existing
 * V69/V70 physical transaction, which rechecks proof independently. No RNG,
 * item or currency authority is accepted from the UI. */
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {FrozenChestReceiptV69} from '../src/server/loot/chest-reward-settlement-v69';
import {deriveVerifiedPartyChestEvidenceV61} from '../src/server/party/weekly-party-event-proof-v61';
import {PARTY_EVENT_CHESTS_V51,partyChestLootTableV68,previewVerifiedPartyChestsV51} from '../src/server/party/weekly-party-event-chests-v51';
import {partyEventGearForFamilyV51} from '../src/server/party/weekly-party-event-gear-v51';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {createPartyChestOpeningReview23,type PartyChestOpeningReviewPorts23} from './party-event-chest-opening-23-review';
import {parsePartyChestRequest23,PARTY_CHEST_VIEW_23,PARTY_CHEST_OPEN_23,
 PARTY_HISTORY_PAGE_SIZE_23,PARTY_HISTORY_SCHEMA_23,isPartyChestWeek23,
 type PartyHistoryPage23,type PartyHistoryRow23,type PartyChestView23,type PartyChestOpened23,type PartyChestKind23} from '../../apps/mobile/src/core/party-event-chest-claim-23';

export const PARTY_CHEST_CLAIM_HOST_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_chest_claim_host_23_'+reason);}
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
const digest=(v:unknown)=>enemyV2SnapshotDigest(JSON.parse(JSON.stringify(v)));
interface KeyRow extends Record<string,unknown>{source_key:string;account_id:string}
interface EarnedRow extends KeyRow{family:string;tier:number;proof_version:string;table_id:string;table_version:string;frozen_loot_table:unknown}
interface UnifiedRow extends KeyRow{receipt:unknown}
interface LegacyRow extends KeyRow{origin:string;party_sigils_delta:number}
interface FenceRow extends KeyRow{route:'v61'|'v70'}
type Scope={accountId:string;weekStartMs:number;family:PartyChestView23['family'];difficulty:PartyChestView23['difficulty'];characterId:string};
const key=(accountId:string,week:number,kind:PartyChestKind23)=>'party-event:'+week+':'+accountId+':'+kind;
function checkUnified(r:FrozenChestReceiptV69,scope:Scope,kind:PartyChestKind23){
 const table=partyChestLootTableV68({kind,family:scope.family,difficulty:scope.difficulty});
 if(!r||r.sourceKey!==key(scope.accountId,scope.weekStartMs,kind)||r.accountId!==scope.accountId||
  r.committed!==true||r.rulesVersion!=='chest-settlement-v69'||r.proofVersion!=='party-event-proof-v61'||
  r.tableId!==table.tableId||r.tableVersion!==table.version||
  digest(r.guaranteed)!==digest(table.guarantees)||!Array.isArray(r.groups)||r.groups.length!==1||
  !Array.isArray(r.drops)||r.drops.length>1)fail('invalid_unified_receipt');
 const g=r.groups[0],d=r.drops[0];
 if(g.groupId!=='equipment'||g.type!=='equipment'||g.chanceBps!==table.groups[0].chanceBps||
  (d?(r.equipmentDeliveryMode!=='character'||r.recipientCharacterId!==scope.characterId||
   d.type!=='equipment'||d.groupId!=='equipment'||d.quantity!==1||g.hit!==true||
   g.entryId!==d.entryId||g.quantity!==1||
   !partyEventGearForFamilyV51(scope.family).some(p=>p.id===d.entryId)):
   (r.equipmentDeliveryMode!==null||r.recipientCharacterId!==null||g.hit!==false||g.entryId!==null||g.quantity!==0)))
  fail('invalid_unified_drop');
 return d?.entryId??null;
}
export function createPartyChestClaimHostReview23(pool:ChestPoolV70,ports:PartyChestOpeningReviewPorts23&{
 authenticate(context:unknown):Promise<{accountId:string}|null>;
},chestSecret:Uint8Array,qaEnabled=false){
 if(!qaEnabled||PARTY_CHEST_CLAIM_HOST_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(typeof ports?.authenticate!=='function')fail('missing_auth');
 const open=createPartyChestOpeningReview23(pool,ports,chestSecret,true);
 async function read(accountId:string,weekStartMs:number){
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const proof=await ports.readCanonicalProof(tx,accountId,weekStartMs);
   const evidence=deriveVerifiedPartyChestEvidenceV61(proof,accountId);
   if(evidence.eligibleGearTier<=5&&!isPartyGearTierOffered23(evidence.family,evidence.eligibleGearTier))fail('skipped_family_tier');
   if(evidence.eventStartsAtUtcMs!==weekStartMs)fail('proof_week_mismatch');
   const scope:Scope={accountId,weekStartMs,family:evidence.family,difficulty:evidence.difficulty,
    characterId:proof.roster.frozenCharacterId};
   const enrolled=(await tx.query<{party_id:string;character_id:string;status:string;family:string;difficulty:string}>(
    'SELECT w.party_id::text AS party_id,m.character_id::text AS character_id,w.status,w.family,w.difficulty '+
    'FROM private.party_event_roster_v11 m JOIN private.party_event_weeks_v11 w ON w.party_id=m.party_id AND w.event_starts_at=m.event_starts_at '+
    'WHERE m.account_id=$1::uuid AND m.event_starts_at=to_timestamp($2::double precision/1000)',
    [accountId,weekStartMs])).rows;
   if(enrolled.length!==1||enrolled[0].party_id!==proof.week.partyId||enrolled[0].character_id!==scope.characterId||
    enrolled[0].status!=='settled'||enrolled[0].family!==scope.family||enrolled[0].difficulty!==scope.difficulty)
    fail('missing_settled_enrollment');
   const keys=PARTY_EVENT_CHESTS_V51.map(c=>key(accountId,weekStartMs,c.kind));
   const eligible=new Set(previewVerifiedPartyChestsV51(evidence).map(c=>c.chestId));
   const earned=(await tx.query<EarnedRow>(
    'SELECT source_key,account_id::text AS account_id,family,tier,proof_version,table_id,table_version,frozen_loot_table '+
    'FROM private.chest_earned_entitlements_v80 WHERE source_key=ANY($1::text[])',[keys])).rows;
   const unified=(await tx.query<UnifiedRow>(
    'SELECT source_key,account_id::text AS account_id,receipt FROM private.chest_reward_receipts_v70 WHERE source_key=ANY($1::text[])',[keys])).rows;
   const legacy=(await tx.query<LegacyRow>(
    'SELECT source_key,account_id::text AS account_id,origin,party_sigils_delta FROM private.party_event_reward_receipts_v61 WHERE source_key=ANY($1::text[])',[keys])).rows;
   const fences=(await tx.query<FenceRow>(
    'SELECT source_key,account_id::text AS account_id,route FROM private.party_event_claim_fence_23_review WHERE source_key=ANY($1::text[])',[keys])).rows;
   for(const rows of [earned,unified,legacy,fences])
    if(new Set(rows.map(r=>r.source_key)).size!==rows.length||
     rows.some(r=>r.account_id!==accountId||!eligible.has(r.source_key)))fail('conflicting_reward_history');
   const chests:PartyChestView23['chests'][number][]=PARTY_EVENT_CHESTS_V51.map(def=>{
    const source=key(accountId,weekStartMs,def.kind);
    const e=earned.find(r=>r.source_key===source),u=unified.find(r=>r.source_key===source),
     l=legacy.find(r=>r.source_key===source),f=fences.find(r=>r.source_key===source);
    if(u&&l||!!f!==!!(u||l)||f&&(u?f.route!=='v70':f.route!=='v61'))fail('claim_fence_mismatch');
    const table=partyChestLootTableV68({kind:def.kind,family:scope.family,difficulty:scope.difficulty});
    if(e&&(e.family!=='party_event'||e.tier!==evidence.eligibleGearTier||e.proof_version!=='party-event-proof-v61'||
     e.table_id!==table.tableId||e.table_version!==table.version||
     digest(decode(e.frozen_loot_table))!==digest(table)))fail('earned_table_mismatch');
    if(u){
     if(!e)fail('missing_unified_entitlement');
     checkUnified(decode<FrozenChestReceiptV69>(u.receipt),scope,def.kind);
     return {kind:def.kind,state:'claimed',route:'v70'};
    }
    if(l){
     if(l.origin!=='chest'||Number(l.party_sigils_delta)!==def.partySigils)fail('invalid_legacy_receipt');
     return {kind:def.kind,state:'claimed',route:'v61'};
    }
    return {kind:def.kind,state:!eligible.has(source)?'locked':!e?'awaiting_entitlement':
     e.tier>5?'future_tier':'earned',route:null};
   });
   const sigilsBalance=await reconcilePartySigils23(tx,accountId,true);
   const time=(await tx.query<{ms:string}>('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS ms')).rows;
   const serverTimeMs=Number(time[0]?.ms);
   if(time.length!==1||!Number.isSafeInteger(serverTimeMs)||serverTimeMs<proof.week.settledAtUtcMs)fail('invalid_clock');
   const view:PartyChestView23={schema:PARTY_CHEST_VIEW_23,accountId,weekStartMs,family:scope.family,
    difficulty:scope.difficulty,gearTier:evidence.eligibleGearTier,serverTimeMs,sigilsBalance,chests,reviewOnly:true};
   await tx.query('COMMIT');began=false;return {view,scope};
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 }
 /** A bounded history read uses the frozen event roster, not the current
  * social party or active event. It does not award entitlements or infer
  * eligibility from stage progress. Opening still uses read() and V70. */
 async function history(accountId:string,before:number|null):Promise<PartyHistoryPage23>{
  const tx=await pool.connect();let began=false;
  try{
   await tx.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');began=true;
   await tx.query("SET LOCAL statement_timeout='5s'");
   if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   const clock=(await tx.query<{ms:string}>('SELECT floor(extract(epoch from transaction_timestamp())*1000)::bigint::text AS ms')).rows;
   const serverTimeMs=Number(clock[0]?.ms);
   if(clock.length!==1||!Number.isSafeInteger(serverTimeMs))fail('history_clock_invalid');
   const enrolled=(await tx.query<{week_ms:string;end_ms:string;family:PartyChestView23['family'];
    difficulty:PartyChestView23['difficulty'];status:'closed'|'settled';character_id:string}>(
    'SELECT floor(extract(epoch from w.event_starts_at)*1000)::bigint::text AS week_ms,'+
    'floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms,w.family,w.difficulty,w.status,m.character_id::text AS character_id '+
    'FROM private.party_event_roster_v11 m JOIN private.party_event_weeks_v11 w '+
    'ON w.party_id=m.party_id AND w.event_starts_at=m.event_starts_at '+
    'WHERE m.account_id=$1::uuid AND w.status IN(\'closed\',\'settled\') '+
    'AND ($2::bigint IS NULL OR w.event_starts_at<to_timestamp($2::double precision/1000)) '+
    'ORDER BY w.event_starts_at DESC LIMIT $3',
    [accountId,before,PARTY_HISTORY_PAGE_SIZE_23+1])).rows;
   let last=before??Infinity;
   for(const w of enrolled){
    const week=Number(w.week_ms);
    if(!isPartyChestWeek23(week)||week>=last||Number(w.end_ms)!==week+604800000||
     Number(w.end_ms)>serverTimeMs||!uuid.test(w.character_id)||
     !['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'].includes(w.family)||
     !['standard','veteran','heroic'].includes(w.difficulty)||
     !['closed','settled'].includes(w.status)||(w.status==='settled'&&week+608400000>serverTimeMs))fail('history_week_invalid');
    last=week;
   }
   const page=enrolled.slice(0,PARTY_HISTORY_PAGE_SIZE_23);
   const keys=page.flatMap(w=>PARTY_EVENT_CHESTS_V51.map(c=>key(accountId,Number(w.week_ms),c.kind)));
   const earned=(await tx.query<EarnedRow>(
    'SELECT source_key,account_id::text AS account_id,family,tier,proof_version,table_id,table_version,frozen_loot_table '+
    'FROM private.chest_earned_entitlements_v80 WHERE source_key=ANY($1::text[])',[keys])).rows;
   const unified=(await tx.query<UnifiedRow>(
    'SELECT source_key,account_id::text AS account_id,receipt FROM private.chest_reward_receipts_v70 WHERE source_key=ANY($1::text[])',[keys])).rows;
   const legacy=(await tx.query<LegacyRow>(
    'SELECT source_key,account_id::text AS account_id,origin,party_sigils_delta FROM private.party_event_reward_receipts_v61 WHERE source_key=ANY($1::text[])',[keys])).rows;
   const fences=(await tx.query<FenceRow>(
    'SELECT source_key,account_id::text AS account_id,route FROM private.party_event_claim_fence_23_review WHERE source_key=ANY($1::text[])',[keys])).rows;
   for(const records of [earned,unified,legacy,fences])
    if(new Set(records.map(r=>r.source_key)).size!==records.length||
     records.some(r=>r.account_id!==accountId||!keys.includes(r.source_key)))fail('history_conflicting_source');
   const rows:PartyHistoryRow23[]=page.map(w=>{
    const weekStartMs=Number(w.week_ms),scope:Scope={accountId,weekStartMs,
     family:w.family,difficulty:w.difficulty,characterId:w.character_id};
    let recordedUnopened=0,recordedClaimed=0,futureTierUnopened=0,skippedTierRecords=0;
    for(const def of PARTY_EVENT_CHESTS_V51){
     const source=key(accountId,weekStartMs,def.kind);
     const e=earned.find(r=>r.source_key===source),u=unified.find(r=>r.source_key===source),
      l=legacy.find(r=>r.source_key===source),f=fences.find(r=>r.source_key===source);
     if((w.status==='closed'&&(e||u||l||f))||u&&l||!!f!==!!(u||l)||
      f&&(u?f.route!=='v70':f.route!=='v61'))fail('history_ledger_reconciliation_required');
     if(e){
      const table=partyChestLootTableV68({kind:def.kind,family:w.family,difficulty:w.difficulty});
      if(e.family!=='party_event'||!Number.isInteger(e.tier)||e.tier<1||e.tier>9||
       e.proof_version!=='party-event-proof-v61'||e.table_id!==table.tableId||
       e.table_version!==table.version||digest(decode(e.frozen_loot_table))!==digest(table))fail('history_entitlement_mismatch');
     }
     // Keep older review records visible without advertising a skipped tier
     // as claimable or silently converting its frozen reward.
     if(e&&e.tier<=5&&!isPartyGearTierOffered23(w.family,e.tier))skippedTierRecords++;
     if(u){
      if(!e)fail('history_missing_entitlement');
      checkUnified(decode<FrozenChestReceiptV69>(u.receipt),scope,def.kind);
      recordedClaimed++;
     }else if(l){
      if(l.origin!=='chest'||Number(l.party_sigils_delta)!==def.partySigils)fail('history_legacy_mismatch');
      recordedClaimed++;
     }else if(e){
      recordedUnopened++;if(e.tier>5)futureTierUnopened++;
     }
    }
    return {weekStartMs,family:w.family,difficulty:w.difficulty,status:w.status,
     recordedUnopened,recordedClaimed,futureTierUnopened,skippedTierRecords};
   });
   const result:PartyHistoryPage23={schema:PARTY_HISTORY_SCHEMA_23,accountId,beforeWeekStartMs:before,
    nextBeforeWeekStartMs:enrolled.length>PARTY_HISTORY_PAGE_SIZE_23?rows[rows.length-1].weekStartMs:null,
    serverTimeMs,rows,reviewOnly:true};
   await tx.query('COMMIT');began=false;return result;
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 }
 return async(context:unknown,raw:unknown):Promise<PartyChestView23|PartyChestOpened23|PartyHistoryPage23>=>{
  const auth=await ports.authenticate(context),request=parsePartyChestRequest23(raw);
  if(!auth||!uuid.test(auth.accountId)||!request)fail('invalid_authenticated_request');
  const accountId=auth.accountId;
  if(request.kind==='history')return history(accountId,request.beforeWeekStartMs);
  const week=request.weekStartMs;
  const {view,scope}=await read(accountId,week);
  if(request.kind==='read')return view;
  const chest=view.chests.find(c=>c.kind===request.chestKind);
  // A read is not a claim capability. The physical transaction independently
  // checks V61 proof, V80 table, account lock and existing V70 receipt.
  if(!chest||(chest.state!=='earned'&&!(chest.state==='claimed'&&chest.route==='v70')))
   fail('chest_not_openable');
  const opened=await open({authenticatedAccountId:accountId,sourceKey:key(accountId,week,request.chestKind)});
  const gearPieceId=checkUnified(opened.receipt,scope,request.chestKind);
  // Return committed result independently of a subsequent view refresh.
  // If the connection drops here, repeat the same account/week/kind.
  return {schema:PARTY_CHEST_OPEN_23,accountId,weekStartMs:week,chestKind:request.chestKind,
   family:scope.family,gearTier:view.gearTier,gearPieceId,replayed:opened.replayed,reviewOnly:true,committed:true};
 };
}
