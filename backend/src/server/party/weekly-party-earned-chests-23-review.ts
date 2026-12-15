import {isPartyGearTierOffered23} from './weekly-party-gear-tier-policy-23';
/**
 * Party Events 2.3: atomic, account-week earned-chest batch.
 * Uses real V11/V14 SQL identity/progress and the independent V61 proof
 * reader. It freezes V80 entitlements only, never opens or pays them.
 * Requires the private 23 shared claim fence draft, V61, V70 and V80.
 */
import type {ChestPoolV70,ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {recordEarnedChestEntitlementV80,type EarnedChestEntitlementV80} from '../loot/chest-earned-entitlement-v80';
import {deriveVerifiedPartyChestEvidenceV61,type PrivatePartyRewardProofV61} from './weekly-party-event-proof-v61';
import {previewVerifiedPartyChestsV51,PARTY_EVENT_CHESTS_V51} from './weekly-party-event-chests-v51';
import {resolveTrustedPartyChestSourceV77} from './weekly-party-event-chest-source-v77';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';

export const PARTY_EARNED_BATCH_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_earned_batch_23_'+reason);}
export interface PartyEarnedProofReader23{
 /** Independent V61 evidence assembled on the supplied connection: frozen
  * character/tier, donation burn, optional goal, canonical finale receipt,
  * and settled time. Never use V96/V97 or 23 review receipts as victory. */
 readCanonicalProof(tx:ChestSqlV70,accountId:string,weekStartMs:number):Promise<PrivatePartyRewardProofV61>;
}
interface LockedWeek extends Record<string,unknown>{
 party_id:string;character_id:string;family:string;difficulty:string;
 status:string;end_ms:string|number;
}
interface SourceRow extends Record<string,unknown>{source_key:string;account_id:string;}
interface FenceRow extends SourceRow{route:'v61'|'v70'}
const rosterSql=
 'SELECT r.party_id::text AS party_id,r.character_id::text AS character_id,w.family,w.difficulty,w.status,'+
 'floor(extract(epoch from w.event_ends_at)*1000)::bigint::text AS end_ms '+
 'FROM private.party_event_roster_v11 r JOIN private.party_event_weeks_v11 w '+
 'ON w.party_id=r.party_id AND w.event_starts_at=r.event_starts_at '+
 'WHERE r.account_id=$1::uuid AND r.event_starts_at=to_timestamp($2::double precision/1000) FOR UPDATE OF r,w';
export async function recordPartyEarnedWeek23(pool:ChestPoolV70,reader:PartyEarnedProofReader23,
 input:{readonly authenticatedAccountId:string;readonly weekStartMs:number},qaEnabled=false){
 if(!qaEnabled||PARTY_EARNED_BATCH_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 const accountId=input?.authenticatedAccountId,week=input?.weekStartMs;
 if(typeof accountId!=='string'||!uuid.test(accountId)||!Number.isSafeInteger(week)||
  week<1_000_000_000_000||week>9_999_999_999_999||week%86400000!==0||
  new Date(week).getUTCDay()!==1||typeof pool?.connect!=='function'||
  typeof reader?.readCanonicalProof!=='function')fail('invalid_authenticated_week');
 const tx=await pool.connect();let began=false;
 try{
  await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
  await tx.query("SET LOCAL lock_timeout='5s'");
  await tx.query('INSERT INTO private.chest_account_fence_v70(account_id) '+
   'SELECT id FROM auth.users WHERE id=$1::uuid ON CONFLICT DO NOTHING',[accountId]);
  const accountLock=(await tx.query<{account_id:string}>(
   'SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
  if(accountLock.length!==1||accountLock[0].account_id!==accountId)fail('missing_account');
  const weeks=(await tx.query<LockedWeek>(rosterSql,[accountId,week])).rows;
  if(weeks.length!==1||weeks[0].status!=='settled'||!uuid.test(weeks[0].party_id)||
   !uuid.test(weeks[0].character_id)||Number(weeks[0].end_ms)!==week+604800000)
   fail('missing_settled_week');
  const w=weeks[0];
  const roster=(await tx.query<{account_id:string;character_id:string}>(
   'SELECT account_id::text AS account_id,character_id::text AS character_id FROM private.party_event_roster_v11 '+
   'WHERE party_id=$1::uuid AND event_starts_at=to_timestamp($2::double precision/1000) ORDER BY account_id FOR SHARE',
   [w.party_id,week])).rows;
  if(roster.length<2||roster.length>4||roster.filter(r=>r.account_id===accountId&&r.character_id===w.character_id).length!==1)
   fail('invalid_frozen_roster');
  const activity=(await tx.query<{activity_points:number}>(
   'SELECT activity_points FROM private.party_event_member_progress_v14 WHERE party_id=$1::uuid '+
   'AND event_starts_at=to_timestamp($2::double precision/1000) AND account_id=$3::uuid FOR SHARE',
   [w.party_id,week,accountId])).rows;
  if(activity.length>1)fail('ambiguous_activity');
  const proof=await reader.readCanonicalProof(tx,accountId,week);
  const evidence=deriveVerifiedPartyChestEvidenceV61(proof,accountId);
  if(evidence.eligibleGearTier<=5&&!isPartyGearTierOffered23(evidence.family,evidence.eligibleGearTier))fail('skipped_family_tier');
  if(proof.week.partyId!==w.party_id||evidence.eventStartsAtUtcMs!==week||
   proof.week.eventEndsAtUtcMs!==Number(w.end_ms)||proof.week.family!==w.family||
   proof.week.difficulty!==w.difficulty||proof.roster.frozenCharacterId!==w.character_id||
   proof.roster.rosterSize!==roster.length||evidence.personalPoints!==Number(activity[0]?.activity_points??0))
   fail('proof_disagrees_with_locked_sources');
  const earned=previewVerifiedPartyChestsV51(evidence);
  const allKeys=PARTY_EVENT_CHESTS_V51.map(c=>'party-event:'+week+':'+accountId+':'+c.kind);
  // A prior receipt in either settlement route is a historical record,
  // never an instruction to reopen a chest in the newer route.
  const legacy=(await tx.query<SourceRow>(
   'SELECT source_key,account_id::text AS account_id FROM private.party_event_reward_receipts_v61 '+
   'WHERE source_key=ANY($1::text[]) FOR SHARE',[allKeys])).rows;
  const unified=(await tx.query<SourceRow>(
   'SELECT source_key,account_id::text AS account_id FROM private.chest_reward_receipts_v70 '+
   'WHERE source_key=ANY($1::text[]) FOR SHARE',[allKeys])).rows;
  const fence=(await tx.query<FenceRow>(
   'SELECT source_key,account_id::text AS account_id,route FROM private.party_event_claim_fence_23_review '+
   'WHERE source_key=ANY($1::text[]) FOR SHARE',[allKeys])).rows;
  const historical=new Map<string,'v61'|'v70'>();
  for(const [route,rows] of [['v61',legacy],['v70',unified]] as const){
   for(const row of rows){
    if(row.account_id!==accountId||!allKeys.includes(row.source_key)||historical.has(row.source_key)||
     !earned.some(c=>c.chestId===row.source_key))fail('conflicting_historical_receipt');
    historical.set(row.source_key,route);
   }
  }
  if(fence.length!==historical.size||new Set(fence.map(f=>f.source_key)).size!==fence.length||
   fence.some(f=>f.account_id!==accountId||historical.get(f.source_key)!==f.route))
   fail('claim_fence_reconciliation_required');
  const prior=(await tx.query<SourceRow>(
   'SELECT source_key,account_id::text AS account_id FROM private.chest_earned_entitlements_v80 '+
   'WHERE source_key=ANY($1::text[]) FOR UPDATE',[allKeys])).rows;
  if(prior.some(r=>r.account_id!==accountId||!earned.some(c=>c.chestId===r.source_key))||
   new Set(prior.map(r=>r.source_key)).size!==prior.length)fail('conflicting_prior_entitlement');
  const entitlements:EarnedChestEntitlementV80[]=[];
  for(const chest of earned){
   if(historical.has(chest.chestId))continue;
   const source=resolveTrustedPartyChestSourceV77({authenticatedAccountId:accountId,sourceKey:chest.chestId,proof});
   const expectedDigest=enemyV2SnapshotDigest(source.lootTable);
   const frozen=await recordEarnedChestEntitlementV80({
    authenticatedAccountId:accountId,sourceKey:chest.chestId,
   },tx,{
    readCanonicalSource:async(connection,id,key)=>{
     if(connection!==tx||id!==accountId||key!==chest.chestId)fail('cross_transaction_source');
     return source;
    },
    readApprovedEquipmentContext:async(connection,s)=>{
     if(connection!==tx||s!==source)fail('cross_transaction_tier');
     return {tier:evidence.eligibleGearTier};
    },
   },true);
   if(frozen.sourceKey!==chest.chestId||frozen.accountId!==accountId||
    frozen.tier!==evidence.eligibleGearTier||frozen.proofVersion!==source.proofVersion||
    frozen.tableVersion!==source.lootTable.version||enemyV2SnapshotDigest(frozen.frozenLootTable)!==expectedDigest)
    fail('immutable_earned_table_conflict');
   entitlements.push(frozen);
  }
  const result={version:'party-earned-week-23-review' as const,weekStartMs:week,
   earnedCount:earned.length,entitlements,
   historicalReceipts:[...historical].map(([sourceKey,route])=>({sourceKey,route})),
   payoutPerformed:false as const,claimEnabled:false as const};
  await tx.query('COMMIT');began=false;return result;
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}
 finally{tx.release();}
}
