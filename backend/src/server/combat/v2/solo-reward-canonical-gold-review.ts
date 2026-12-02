/** PRIVATE, UNMOUNTED canonical Gold candidate. Not a complete reward adapter.
 * Requires reviewed schema and actual approved policy. No other reward kind is
 * accepted; an unsupported grant or Inbox error rolls back the outer store.
 * No table creation or public API. The callback must run on the store's pinned
 * transaction only, after locking the immutable solo encounter.
 */
import type {CombatV2RewardWriters} from './solo-reward-transactional-store';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ID=/^[A-Za-z0-9:_-]{1,128}$/;
const fail=(s:string):never=>{throw Error('combat_v2_canonical_gold_'+s);};
const object=(v:unknown):Record<string,unknown>=>{
 if(!v||typeof v!=='object'||Array.isArray(v))return fail('invalid_state');
 return v as Record<string,unknown>;
};
const safe=(v:unknown):number=>{
 if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail('invalid_gold');
 return v;
};
const decimal=(v:unknown):number=>{
 if(typeof v!=='string'||! /^(0|[1-9][0-9]*)$/.test(v))return fail('invalid_db_count');
 return safe(Number(v));
};
const one=<T>(rows:readonly T[],label:string):T=>{
 if(rows.length!==1)return fail(label);
 return rows[0]!;
};
type Scope={accountId:string;characterId:string;encounterId:string};
function checkScope(s:Scope){
 if(!s||!UUID.test(s.accountId)||!UUID.test(s.characterId)||!ID.test(s.encounterId))fail('invalid_scope');
}
export function projectCanonicalSoloGoldV2(input:{
 state:unknown;characterId:string;walletGold:string;characterGold:string;amount:number;
}){
 const state=object(input.state),character=object(state.character);
 if(character.id!==input.characterId||!UUID.test(input.characterId))fail('active_character_mismatch');
 const before=safe(character.gold);
 if(before!==decimal(input.walletGold)||before!==decimal(input.characterGold))fail('gold_sources_conflict');
 if(safe(input.amount)===0||before>Number.MAX_SAFE_INTEGER-input.amount)fail('invalid_grant_amount');
 const after=before+input.amount;
 const next=structuredClone(state);
 next.character={...object(next.character),gold:after};
 return {state:next,before,after};
}
type SaveRow={character_id:string;revision:string;state:unknown};
type GoldRow={gold:string};
type SourceRow={grant_source_id:string;account_id:string;character_id:string;amount:string};
type InboxRow={source_key:string;account_id:string;source_kind:string;claimed:boolean;attachments:unknown};
export function canonicalSoloGoldWritersReviewV2(enabled=false):CombatV2RewardWriters{
 if(!enabled)fail('disabled');
 return {
  async applyGrant(tx,scope,grant){
   checkScope(scope);
   // Only the single canonical Gold lane is available. The outer store rolls
   // back all earlier writes if any additional/unsupported grant is encountered.
   if(!grant||grant.kind!=='gold'||grant.resourceId!=='gold'||grant.grantSourceId!=='combat-v2:solo:'+scope.encounterId+':0'||!Number.isSafeInteger(grant.amount)||grant.amount<=0)
    fail('unsupported_grant');
   // Match existing Inbox claim lock order; lock account save before mirrors.
   await tx.query("select pg_advisory_xact_lock(hashtextextended('party-reward:'||$1::text,0))",[scope.accountId]);
   await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[scope.accountId]);
   const save=one((await tx.query<SaveRow>("select character_id::text,revision::text,state from public.online_game_states where account_id=$1::uuid for update",[scope.accountId])).rows,'save_missing');
   if(save.character_id!==scope.characterId)fail('active_character_mismatch');
   const revision=decimal(save.revision);
   if(revision>=Number.MAX_SAFE_INTEGER)fail('revision_overflow');
   const character=one((await tx.query<GoldRow>("select gold::text from public.characters where id=$1::uuid and account_id=$2::uuid for update",[scope.characterId,scope.accountId])).rows,'character_missing');
   const wallet=one((await tx.query<GoldRow>("select gold::text from public.character_wallets where character_id=$1::uuid for update",[scope.characterId])).rows,'wallet_missing');
   const plan=projectCanonicalSoloGoldV2({state:save.state,characterId:scope.characterId,walletGold:wallet.gold,characterGold:character.gold,amount:grant.amount});
   const source=one((await tx.query<SourceRow>("insert into private.combat_v2_canonical_gold_sources_review_v1(grant_source_id,account_id,character_id,amount) values ($1,$2::uuid,$3::uuid,$4::bigint) on conflict do nothing returning grant_source_id,account_id::text,character_id::text,amount::text",[grant.grantSourceId,scope.accountId,scope.characterId,String(grant.amount)])).rows,'source_exists_without_receipt');
   if(source.grant_source_id!==grant.grantSourceId||source.account_id!==scope.accountId||source.character_id!==scope.characterId||source.amount!==String(grant.amount))fail('source_readback');
   const params=[String(plan.after),scope.characterId,scope.accountId,String(plan.before)];
   const walletAfter=one((await tx.query<GoldRow>("update public.character_wallets set gold=$1::bigint,updated_at=now() where character_id=$2::uuid and gold=$4::bigint and exists(select 1 from public.characters where id=$2::uuid and account_id=$3::uuid) returning gold::text",params)).rows,'wallet_cas');
   const characterAfter=one((await tx.query<GoldRow>("update public.characters set gold=$1::bigint,updated_at=now() where id=$2::uuid and account_id=$3::uuid and gold=$4::bigint returning gold::text",params)).rows,'character_cas');
   const saveAfter=one((await tx.query<SaveRow>("update public.online_game_states set state=$1::jsonb,revision=revision+1,updated_at=now() where account_id=$2::uuid and character_id=$3::uuid and revision=$4::bigint returning character_id::text,revision::text,state",[JSON.stringify(plan.state),scope.accountId,scope.characterId,save.revision])).rows,'save_cas');
   if(walletAfter.gold!==String(plan.after)||characterAfter.gold!==String(plan.after)||saveAfter.character_id!==scope.characterId||saveAfter.revision!==String(revision+1)||enemyV2SnapshotDigest(saveAfter.state)!==enemyV2SnapshotDigest(plan.state))fail('balance_readback');
   return {grantSourceId:grant.grantSourceId,kind:grant.kind,resourceId:grant.resourceId,amount:grant.amount};
  },
  async appendInbox(tx,scope,receipt){
   checkScope(scope);
   if(!receipt||receipt.accountId!==scope.accountId||receipt.characterId!==scope.characterId||receipt.encounterId!==scope.encounterId||receipt.sourceKey!=='combat-v2:solo:'+scope.encounterId||!Array.isArray(receipt.grants)||receipt.grants.length!==1)fail('receipt_scope');
   const g=receipt.grants[0]!;
   if(g.kind!=='gold'||g.resourceId!=='gold'||g.grantSourceId!==receipt.sourceKey+':0'||!Number.isSafeInteger(g.amount)||g.amount<1)fail('unsupported_receipt');
   const source=one((await tx.query<SourceRow>("select grant_source_id,account_id::text,character_id::text,amount::text from private.combat_v2_canonical_gold_sources_review_v1 where grant_source_id=$1",[g.grantSourceId])).rows,'source_missing');
   if(source.grant_source_id!==g.grantSourceId||source.account_id!==scope.accountId||source.character_id!==scope.characterId||source.amount!==String(g.amount))fail('source_readback');
   const attachments=[{kind:'gold',resourceId:'gold',name:'Gold',quantity:g.amount}];
   // Deliberately new source kind, NOT disguised as a gift/dungeon claim.
   // Requires reviewed Inbox schema/client support. Already claimed prevents
   // a second payout through the ordinary Inbox claim route.
   const mail=one((await tx.query<InboxRow>("with identity as (select gen_random_uuid() as id) insert into private.reward_inbox_v1(id,account_id,source_key,source_kind,source_id,title,body,attachments,claimed_at) select id,$1::uuid,$2,'combat_v2_solo',id,'Combat reward','Gold has already been credited to your character.',$3::jsonb,now() from identity on conflict(account_id,source_key) do nothing returning source_key,account_id::text,source_kind,(claimed_at is not null) as claimed,attachments",[scope.accountId,receipt.sourceKey,JSON.stringify(attachments)])).rows,'inbox_exists_without_receipt');
   if(mail.source_key!==receipt.sourceKey||mail.account_id!==scope.accountId||mail.source_kind!=='combat_v2_solo'||mail.claimed!==true||enemyV2SnapshotDigest(mail.attachments)!==enemyV2SnapshotDigest(attachments))fail('inbox_readback');
   return {sourceKey:receipt.sourceKey,accountId:scope.accountId,characterId:scope.characterId};
  },
 };
}
