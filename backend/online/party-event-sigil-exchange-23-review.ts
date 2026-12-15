import {isPartyGearTierOffered23} from '../src/server/party/weekly-party-gear-tier-policy-23';
import {reconcilePartySigils23} from '../src/server/party/weekly-party-sigil-reconciliation-23-review';
import {partyEventSaveDigest23} from './party-event-save-digest-23';
/** Disposable QA only. Targeted purchase is NOT a chest. V61 owns the
 * one-per-week receipt, V65 the debit, and the 23 exchange delivery journal
 * the exact copy. All three and the GameState CAS share one transaction. */
import {randomUUID} from 'node:crypto';
import type {GameState} from '../../apps/mobile/src/core/types';
import {craftedGearInstances} from '../../apps/mobile/src/core/crafted-gear-instances';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {partyEquipmentDefinition23} from '../../apps/mobile/src/content/party-event-equipment-catalog-23';
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import {deriveVerifiedPartyChestEvidenceV61,type PrivatePartyRewardProofV61} from '../src/server/party/weekly-party-event-proof-v61';
import {previewVerifiedPartyChestsV51,quotePartyGearExchangeV51} from '../src/server/party/weekly-party-event-chests-v51';
import {partyEventGearForFamilyV51} from '../src/server/party/weekly-party-event-gear-v51';
import {fingerprintPartyExchangeRoll23,reviewPartyExchangeRoll23,type PartyExactRollReview23} from '../src/server/party/weekly-party-equipment-roll-23-review';
import type {PartyQuarantinedGear23} from '../src/server/party/weekly-party-equipment-custody-23-review';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {preparePartyEventPhysicalDelivery23} from './party-event-equipment-delivery-23-review';
import type {PartyChestOpeningReviewPorts23} from './party-event-chest-opening-23-review';
export const PARTY_SIGIL_EXCHANGE_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sha=/^[a-f0-9]{64}$/;
function fail(reason:string):never{throw Error('party_sigil_exchange_23_'+reason);}
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
const digest=(v:unknown)=>enemyV2SnapshotDigest(JSON.parse(JSON.stringify(v)));
const integer=(v:unknown)=>{const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)fail('invalid_integer');return n;};
const key=(a:string,w:number)=>'party-event:'+w+':'+a+':exchange';
type Request={kind:'read';weekStartMs:number}|{kind:'exchange';weekStartMs:number;pieceId:string};
function parse(v:unknown):Request{
 if(!v||typeof v!=='object'||Array.isArray(v))fail('invalid_request');
 const r=v as Record<string,unknown>,w=r.weekStartMs;
 if(typeof w!=='number'||!Number.isSafeInteger(w)||w<1e12||w>9999999999999||w%86400000||new Date(w).getUTCDay()!==1)fail('invalid_week');
 if(r.kind==='read'&&Object.keys(r).length===2)return {kind:'read',weekStartMs:w};
 if(r.kind==='exchange'&&Object.keys(r).length===3&&typeof r.pieceId==='string'&&/^PE_[A-Z0-9_]{3,100}$/.test(r.pieceId))return {kind:'exchange',weekStartMs:w,pieceId:r.pieceId};
 return fail('invalid_request');
}
interface Delivery extends Record<string,unknown>{
 source_key:string;account_id:string;instance_id:string;owner_character_id:string;
 piece_id:string;item_id:string;template_key:string;tier:number;entropy_key_version:string;
 frozen_proof:unknown;roll:unknown;roll_digest:string;source_revision:string|number;
 committed_revision:string|number;location:string;candidate_state_digest:string;
 receipt:unknown;delta:number;ledger_account:string;
}
const deliverySql='SELECT d.*,d.account_id::text AS account_id,d.instance_id::text AS instance_id,d.owner_character_id::text AS owner_character_id,r.receipt,l.delta,l.account_id::text AS ledger_account '+
 'FROM private.party_event_exchange_delivery_23_review d JOIN private.party_event_reward_receipts_v61 r ON r.source_key=d.source_key '+
 'JOIN private.party_sigils_ledger_v65 l ON l.source_key=d.source_key WHERE d.source_key=$1 AND d.account_id=$2::uuid FOR SHARE OF d,r,l';
/** Read-only proof of an exchange copy, including the original debit and
 * deterministic roll. No current inventory requirement on historical replay. */
export async function readPartyExchangeDelivery23(tx:ChestSqlV70,accountId:string,sourceKey:string,
 resolveEntropyKey:(version:string)=>Uint8Array){
 if(process.env.NODE_ENV==='production'||PARTY_SIGIL_EXCHANGE_23_RELEASED)fail('unreleased');
 if(!uuid.test(accountId)||!/^party-event:[0-9]{13}:[0-9a-f-]{36}:exchange$/.test(sourceKey)||!sourceKey.includes(':'+accountId+':'))fail('invalid_source');
 const rows=(await tx.query<Delivery>(deliverySql,[sourceKey,accountId])).rows;
 if(rows.length!==1)fail('missing_exchange_delivery');
 const d=rows[0],proof=decode<PrivatePartyRewardProofV61>(d.frozen_proof),roll=decode<PartyExactRollReview23>(d.roll);
 const e=deriveVerifiedPartyChestEvidenceV61(proof,accountId);
 if(!isPartyGearTierOffered23(e.family,e.eligibleGearTier))fail('skipped_exchange_tier');
 const source={accountId,proof,pieceId:d.piece_id,entropyKeyVersion:d.entropy_key_version};
 const sourceDigest=fingerprintPartyExchangeRoll23(source,true);
 const expected=reviewPartyExchangeRoll23({...source,verifyPersistedSource:h=>h===sourceDigest},resolveEntropyKey(d.entropy_key_version),true);
 const receipt=decode<Record<string,unknown>>(d.receipt);
 const exact={itemInstanceId:d.instance_id,pieceId:d.piece_id,tier:e.eligibleGearTier,exactItemReceiptVersion:'party-event-exchange-roll-23-review'};
 const itemId='EQ2_PE_T'+e.eligibleGearTier+'_'+d.piece_id.slice(3);
 if(d.source_key!==sourceKey||sourceKey!==key(accountId,e.eventStartsAtUtcMs)||d.account_id!==accountId||
  !uuid.test(d.instance_id)||d.owner_character_id!==proof.roster.frozenCharacterId||d.tier!==e.eligibleGearTier||
  d.template_key!==expected.templateKey||d.item_id!==itemId||d.roll_digest!==expected.snapshotDigest||
  digest(roll)!==digest(expected)||d.delta!==-60||d.ledger_account!==accountId||
  integer(d.committed_revision)!==integer(d.source_revision)+1||!sha.test(d.candidate_state_digest)||
  !['equipment_pouch','inventory'].includes(d.location)||
  receipt.sourceKey!==sourceKey||receipt.accountId!==accountId||receipt.weekStartMs!==e.eventStartsAtUtcMs||
  receipt.origin!=='exchange'||receipt.chestKind!==null||receipt.pieceId!==d.piece_id||
  receipt.rulesVersion!=='party-event-reward-v60'||receipt.partySigilsDelta!==-60||
  receipt.gold!==0||receipt.gemDust!==0||receipt.companionEssence!==0||digest(receipt.frozenGear)!==digest(exact))fail('exchange_receipt_mismatch');
 return {delivery:d,roll};
}
export function createPartySigilExchangeReview23(pool:ChestPoolV70,ports:PartyChestOpeningReviewPorts23&{
 authenticate(context:unknown):Promise<{accountId:string}|null>;
},qaEnabled=false){
 if(!qaEnabled||PARTY_SIGIL_EXCHANGE_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 return async(context:unknown,raw:unknown)=>{
  const request=parse(raw),auth=await ports.authenticate(context);
  if(!auth||!uuid.test(auth.accountId))fail('invalid_auth');
  const accountId=auth.accountId,week=request.weekStartMs,sourceKey=key(accountId,week),tx=await pool.connect();let began=false;
  const resolve=(v:string)=>ports.resolveEntropyKey(v);
  try{
   await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
   await tx.query("SET LOCAL lock_timeout='5s'");
   if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
   await tx.query('INSERT INTO private.chest_account_fence_v70(account_id) SELECT id FROM auth.users WHERE id=$1::uuid ON CONFLICT DO NOTHING',[accountId]);
   const fence=(await tx.query<{account_id:string}>('SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
   if(fence.length!==1||fence[0].account_id!==accountId)fail('missing_account_fence');
   const roster=(await tx.query<{party_id:string;character_id:string;status:string;family:string;difficulty:string}>(
    'SELECT w.party_id::text AS party_id,m.character_id::text AS character_id,w.status,w.family,w.difficulty FROM private.party_event_roster_v11 m '+
    'JOIN private.party_event_weeks_v11 w ON w.party_id=m.party_id AND w.event_starts_at=m.event_starts_at '+
    'WHERE m.account_id=$1::uuid AND m.event_starts_at=to_timestamp($2::double precision/1000) FOR UPDATE OF w,m',[accountId,week])).rows;
   const proof=await ports.readCanonicalProof(tx,accountId,week),e=deriveVerifiedPartyChestEvidenceV61(proof,accountId);
   if(e.eligibleGearTier<=5&&!isPartyGearTierOffered23(e.family,e.eligibleGearTier))fail('skipped_exchange_tier');
   if(roster.length!==1||roster[0].status!=='settled'||roster[0].party_id!==proof.week.partyId||
    roster[0].character_id!==proof.roster.frozenCharacterId||roster[0].family!==e.family||roster[0].difficulty!==e.difficulty||
    e.eventStartsAtUtcMs!==week)fail('invalid_settled_week');
   const previous=(await tx.query<{source_key:string;piece_id:string;exact_item_receipt_version:string}>(
    'SELECT source_key,piece_id,exact_item_receipt_version FROM private.party_event_reward_receipts_v61 WHERE account_id=$1::uuid '+
    'AND event_starts_at=to_timestamp($2::double precision/1000) AND origin=\'exchange\' FOR UPDATE',[accountId,week])).rows;
   if(previous.length>1||previous.length&&previous[0].source_key!==sourceKey)fail('conflicting_exchange');
   const poolPieces=partyEventGearForFamilyV51(e.family),eligible=previewVerifiedPartyChestsV51(e).some(c=>c.kind==='participation');
   const purchased=previous[0]?.piece_id??null;
   if(purchased&&!poolPieces.some(p=>p.id===purchased))fail('invalid_prior_piece');
   if(request.kind==='exchange'&&previous.length){
    if(purchased!==request.pieceId||previous[0].exact_item_receipt_version!=='party-event-exchange-roll-23-review')fail('weekly_exchange_already_used');
    await readPartyExchangeDelivery23(tx,accountId,sourceKey,resolve);
    await tx.query('COMMIT');began=false;
    return {schema:'party-sigil-exchanged-23-review' as const,accountId,weekStartMs:week,pieceId:purchased,replayed:true,reviewOnly:true as const};
   }
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
   const gameRows=(await tx.query<{state:unknown;revision:number|string;character_id:string}>(
    'SELECT state,revision,character_id::text AS character_id FROM public.online_game_states WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
   if(gameRows.length!==1)fail('missing_game');
   const row=gameRows[0],state=decode<GameState>(row.state),revision=integer(row.revision);
   if(state.character?.id!==row.character_id||state.account.longTermAccountScopeId!==accountId)fail('invalid_save_scope');
   const audit=auditCraftedGearOwnership(state),copies=craftedGearInstances(state);
   if(!audit.consistent||copies.length!==(state.account.craftedGearInstances??[]).length)fail('collection_reconciliation_required');
   const owned=new Set<string>();
   for(const c of copies){
    const definition=partyEquipmentDefinition23(c.itemId);
    if(!definition)continue;
    const origin=c.partyEventOrigin;
    if(c.acquireSource!=='party_event'||!origin||!audit.linked.some(x=>x.instanceId===c.id&&x.itemId===c.itemId))fail('missing_copy_provenance');
    if(origin.sourceKey.endsWith(':exchange')){
     const {delivery,roll}=await readPartyExchangeDelivery23(tx,accountId,origin.sourceKey,resolve);
     if(delivery.instance_id!==c.id||delivery.item_id!==c.itemId||roll.snapshotDigest!==origin.snapshotDigest||
      roll.rarity!==c.rarity||roll.quality!==c.quality||digest(roll.affixes)!==digest(c.equipmentBonuses))fail('exchange_copy_mismatch');
    }else{
     const delivered=(await tx.query<{instance_id:string}>(
      'SELECT instance_id::text AS instance_id FROM private.party_event_physical_delivery_23_review WHERE instance_id=$1::uuid AND account_id=$2::uuid AND source_key=$3 AND item_id=$4 AND roll_digest=$5 FOR SHARE',
      [c.id,accountId,origin.sourceKey,c.itemId,origin.snapshotDigest])).rows;
     if(delivered.length!==1)fail('chest_copy_without_delivery');
    }
    // A lower-tier copy is a different collection entry, not ownership
    // of the exact item currently offered by the event's frozen pool.
    if(definition.tier===e.eligibleGearTier)owned.add(definition.pieceId);
   }
   const wallets=(await tx.query<{balance:string}>('SELECT balance::text AS balance FROM private.party_sigils_wallet_v65 WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
   const balance=integer(wallets[0]?.balance??0);
   if(wallets.length>1||balance>2147483647)fail('invalid_wallet');
   if(await reconcilePartySigils23(tx,accountId,true)!==balance)fail('wallet_reconciliation_failed');
   if(request.kind==='read'){
    const view={schema:'party-sigil-exchange-view-23-review' as const,accountId,weekStartMs:week,
     family:e.family,gearTier:e.eligibleGearTier,eligible,balance,cost:60 as const,purchased,
     pieces:poolPieces.map(p=>({pieceId:p.id,owned:owned.has(p.id)})),reviewOnly:true as const};
    await tx.query('COMMIT');began=false;return view;
   }
   const quote=quotePartyGearExchangeV51({family:e.family,requestedPieceId:request.pieceId,trustedBalance:balance,
    alreadyExchangedThisEvent:false,ownedPieceIds:[...owned]});
   if(!eligible||!isPartyGearTierOffered23(e.family,e.eligibleGearTier)||!quote.available||!quote.collectionMissing||previous.length)fail('exchange_unavailable');
   const owner=proof.roster.frozenCharacterId;
   const characters=(await tx.query<{id:string}>('SELECT id::text AS id FROM public.characters WHERE id=$1::uuid AND account_id=$2::uuid FOR KEY SHARE',[owner,accountId])).rows;
   if(characters.length!==1||characters[0].id!==owner)fail('recipient_not_owned');
   const source={accountId,proof,pieceId:request.pieceId,entropyKeyVersion:ports.entropyKeyVersion};
   const sourceDigest=fingerprintPartyExchangeRoll23(source,true);
   const roll=reviewPartyExchangeRoll23({...source,verifyPersistedSource:h=>h===sourceDigest},resolve(source.entropyKeyVersion),true);
   const instanceId=randomUUID();
   const q:PartyQuarantinedGear23={itemInstanceId:instanceId,roll,custody:'quarantined_character',alreadyRecorded:false,wearable:false,claimable:false};
   const clock=(await tx.query<{ms:string}>('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS ms')).rows;
   if(clock.length!==1)fail('clock_unavailable');
   const createdAtMs=integer(clock[0].ms);
   const frozenDigest=partyEventSaveDigest23({accountId,revision,state,instanceId,roll,createdAtMs});
   const candidate=preparePartyEventPhysicalDelivery23({accountId,revision,state,quarantined:q,createdAtMs,
    verifyFrozenSource:h=>h===frozenDigest},true);
   if(candidate.status!=='candidate'||!candidate.receipt)fail('equipment_storage_unavailable');
   const d=candidate.receipt;
   const exact={itemInstanceId:instanceId,pieceId:roll.pieceId,tier:roll.tier,exactItemReceiptVersion:'party-event-exchange-roll-23-review'};
   const receipt={sourceKey,accountId,weekStartMs:week,origin:'exchange',chestKind:null,pieceId:roll.pieceId,
    frozenGear:exact,partySigilsDelta:-60,gold:0,gemDust:0,companionEssence:0,rulesVersion:'party-event-reward-v60'};
   await tx.query('INSERT INTO private.party_event_reward_receipts_v61(source_key,party_id,event_starts_at,account_id,origin,chest_kind,piece_id,item_instance_id,exact_item_receipt_version,party_sigils_delta,gold,gem_dust,companion_essence,rules_version,canonical_proof_version,receipt) '+
    'VALUES($1,$2::uuid,to_timestamp($3::double precision/1000),$4::uuid,\'exchange\',NULL,$5,$6::uuid,$7,-60,0,0,0,\'party-event-reward-v60\',\'party-event-proof-v61\',$8::jsonb)',
    [sourceKey,proof.week.partyId,week,accountId,roll.pieceId,instanceId,exact.exactItemReceiptVersion,JSON.stringify(receipt)]);
   const debit=(await tx.query<{result:unknown}>('SELECT private.apply_party_sigils_from_receipt_v65($1::uuid,$2) AS result',[accountId,sourceKey])).rows;
   const paid=decode<Record<string,unknown>>(debit[0]?.result);
   if(debit.length!==1||paid?.sourceKey!==sourceKey||paid.accountId!==accountId||paid.delta!==-60||paid.replayed!==false||
    integer(paid.balanceAfter)!==balance-60)fail('debit_readback_mismatch');
   if(await reconcilePartySigils23(tx,accountId,true)!==balance-60)fail('wallet_debit_reconciliation_failed');
   const updated=(await tx.query<{revision:number|string}>(
    'UPDATE public.online_game_states SET state=$2::jsonb,revision=revision+1,updated_at=now() WHERE account_id=$1::uuid AND revision=$3::bigint AND character_id=$4::uuid RETURNING revision',
    [accountId,JSON.stringify(candidate.state),String(revision),row.character_id])).rows;
   if(updated.length!==1||integer(updated[0].revision)!==revision+1)fail('save_cas_failed');
   await tx.query('INSERT INTO private.party_event_exchange_delivery_23_review(source_key,account_id,instance_id,owner_character_id,piece_id,item_id,template_key,tier,entropy_key_version,frozen_proof,roll,roll_digest,source_revision,committed_revision,location,candidate_state_digest) '+
    'VALUES($1,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13::bigint,$14::bigint,$15,$16)',
    [sourceKey,accountId,instanceId,owner,roll.pieceId,d.itemId,roll.templateKey,roll.tier,source.entropyKeyVersion,
     JSON.stringify(proof),JSON.stringify(roll),roll.snapshotDigest,String(revision),String(revision+1),d.location,d.candidateStateDigest]);
   const written=await readPartyExchangeDelivery23(tx,accountId,sourceKey,resolve);
   const readback=(await tx.query<{state:unknown;revision:number|string}>('SELECT state,revision FROM public.online_game_states WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
   if(written.delivery.instance_id!==instanceId||written.delivery.candidate_state_digest!==d.candidateStateDigest||
    readback.length!==1||integer(readback[0].revision)!==revision+1||partyEventSaveDigest23(decode(readback[0].state))!==d.candidateStateDigest)
    fail('delivery_readback_failed');
   await tx.query('COMMIT');began=false;
   return {schema:'party-sigil-exchanged-23-review' as const,accountId,weekStartMs:week,pieceId:roll.pieceId,replayed:false,reviewOnly:true as const};
  }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
 };
}
