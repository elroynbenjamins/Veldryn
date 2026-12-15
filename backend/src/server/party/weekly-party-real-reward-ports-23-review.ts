import {reconcilePartySigils23} from './weekly-party-sigil-reconciliation-23-review';
/**
 * Private V70 reward ports for gear-MISS Party chests. Real SQL against
 * existing V65 Sigils wallet, character wallet and account game state.
 * Gear hits abort before any credit; no quarantine row is playable inventory.
 * Requires the 23 review-only claim fence, Sigils and resource journals.
 */
import type {ChestSqlV70,ChestPhysicalPortsV70,ChestLedgerLegV70} from '../loot/chest-postgres-store-v70';
import type {FrozenChestReceiptV69} from '../loot/chest-reward-settlement-v69';
import {PARTY_EVENT_CHESTS_V51,partyChestGearChanceV51,type PartyEventChestKindV51} from './weekly-party-event-chests-v51';
import {createPartyChestInboxHistoryPortsV80} from './weekly-party-event-inbox-v80';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import type {WeeklyPartyDifficulty} from './weekly-party-events-v2';
import {partyEventGearPieceV51} from './weekly-party-event-gear-v51';

export const PARTY_REAL_REWARD_PORTS_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sourcePattern=/^party-event:(\d{13}):([0-9a-f-]{36}):(participation|preparation|finale)$/;
function fail(reason:string):never{throw Error('party_real_reward_23_'+reason);}
function integer(x:unknown){
 const n=typeof x==='string'&&/^\d+$/.test(x)?Number(x):x;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)fail('invalid_balance');
 return n;
}
function decode(x:unknown):unknown{return typeof x==='string'?JSON.parse(x):x;}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
interface Bag {capacity:number;stacks:Array<{itemId:string;quantity:number;[key:string]:unknown}>}
interface State {character:{id:string;gold:number};account:{companionEssence?:number};inventory:Bag;bank:Bag;[key:string]:unknown}
interface GameRow extends Record<string,unknown>{character_id:string;revision:number|string;state:unknown}
type Custody='character_wallet'|'account_state'|'inventory'|'bank';
interface Audit extends Record<string,unknown>{
 id:string;source_key:string;account_id:string;character_id:string;ordinal:number;reward_id:string;
 quantity:number;balance_before:string|number;balance_after:string|number;custody:Custody;
}
interface SigilAudit extends Record<string,unknown>{source_key:string;account_id:string;delta:number;balance_before:string|number;balance_after:string|number}
const gameSql='SELECT character_id::text AS character_id,revision,state FROM public.online_game_states WHERE account_id=$1::uuid FOR UPDATE';
const walletSql='SELECT gold::text AS gold FROM public.character_wallets WHERE character_id=$1::uuid FOR UPDATE';
const sigilSql='SELECT source_key,account_id::text AS account_id,delta,balance_before::text AS balance_before,balance_after::text AS balance_after '+
 'FROM private.party_sigils_unified_grants_23_review WHERE source_key=$1 AND account_id=$2::uuid';
const auditSql='SELECT id::text AS id,source_key,account_id::text AS account_id,character_id::text AS character_id,ordinal,reward_id,quantity,'+
 'balance_before::text AS balance_before,balance_after::text AS balance_after,custody FROM private.party_event_resource_grants_23_review '+
 'WHERE source_key=$1 AND account_id=$2::uuid ORDER BY ordinal';
function state(raw:unknown):State{
 const s=decode(raw);
 if(!obj(s)||!obj(s.character)||!obj(s.account)||!obj(s.inventory)||!obj(s.bank)||
  typeof s.character.id!=='string'||!uuid.test(s.character.id))fail('invalid_game_state');
 integer(s.character.gold);integer(s.account.companionEssence??0);
 for(const bag of [s.inventory,s.bank]){
  if(!Array.isArray(bag.stacks)||integer(bag.capacity)<bag.stacks.length||
   bag.stacks.some(x=>!obj(x)||typeof x.itemId!=='string'||integer(x.quantity)<1))
   fail('invalid_inventory');
 }
 return structuredClone(s) as unknown as State;
}
function dustCount(s:State,custody:'inventory'|'bank'){
 const matches=s[custody].stacks.filter(x=>x.itemId==='GEM_DUST');
 if(matches.length>1)fail('ambiguous_dust_stack');
 return integer(matches[0]?.quantity??0);
}
function addDust(s:State,quantity:number){
 for(const custody of ['inventory','bank'] as const){
  const before=dustCount(s,custody);
  if(before>0){const after=before+quantity;if(after>2147483647)fail('dust_overflow');
   s[custody].stacks.find(x=>x.itemId==='GEM_DUST')!.quantity=after;
   return {custody,before,after};}
 }
 for(const custody of ['inventory','bank'] as const){
  if(s[custody].stacks.length<s[custody].capacity){
   s[custody].stacks.push({itemId:'GEM_DUST',quantity});return {custody,before:0,after:quantity};
  }
 }
 return fail('inventory_and_bank_full');
}
async function checkReceipt(tx:ChestSqlV70,r:FrozenChestReceiptV69,allowGear=false){
 const match=sourcePattern.exec(r?.sourceKey??'');
 if(!r||!match||!uuid.test(r.accountId)||match[2]!==r.accountId||r.committed!==true||
  r.rulesVersion!=='chest-settlement-v69'||r.proofVersion!=='party-event-proof-v61'||
  r.tableId!=='party_event_chest'||r.groups.length!==1||r.groups[0].groupId!=='equipment'||
  r.groups[0].type!=='equipment')fail('invalid_receipt');
 const g=r.groups[0],hit=r.drops.length===1;
 if(hit){
  const d=r.drops[0];
  if(!allowGear||!r.recipientCharacterId||!uuid.test(r.recipientCharacterId)||r.equipmentDeliveryMode!=='character'||
   d.type!=='equipment'||d.groupId!=='equipment'||d.quantity!==1||g.hit!==true||
   g.entryId!==d.entryId||g.quantity!==1||!partyEventGearPieceV51(d.entryId))
   fail('unsupported_gear_hit_or_receipt');
 }else if(r.drops.length!==0||r.recipientCharacterId!==null||r.equipmentDeliveryMode!==null||
  g.hit!==false||g.entryId!==null||g.quantity!==0)fail('invalid_miss_receipt');
 const kind=match[3] as PartyEventChestKindV51,week=Number(match[1]);
 if(week%86400000!==0||new Date(week).getUTCDay()!==1)fail('invalid_week');
 const def=PARTY_EVENT_CHESTS_V51.find(c=>c.kind===kind)!;
 const expected=[{id:'party_sigils',quantity:def.partySigils},{id:'gold',quantity:def.gold},
  {id:'gem_dust',quantity:def.gemDust},{id:'companion_essence',quantity:def.companionEssence}];
 if(enemyV2SnapshotDigest(expected)!==enemyV2SnapshotDigest(r.guaranteed))fail('noncanonical_guarantees');
 const stored=(await tx.query<{receipt:unknown;family:string;difficulty:WeeklyPartyDifficulty;status:string;character_id:string}>(
  'SELECT c.receipt,w.family,w.difficulty,w.status,m.character_id::text AS character_id FROM private.chest_reward_receipts_v70 c '+
  'JOIN private.party_event_claim_fence_23_review f ON f.source_key=c.source_key AND f.account_id=c.account_id AND f.route=\'v70\' '+
  'JOIN private.party_event_roster_v11 m ON m.account_id=c.account_id AND m.event_starts_at=to_timestamp($3::double precision/1000) '+
  'JOIN private.party_event_weeks_v11 w ON w.party_id=m.party_id AND w.event_starts_at=m.event_starts_at '+
  'WHERE c.source_key=$1 AND c.account_id=$2::uuid FOR SHARE OF c,f,m,w',
  [r.sourceKey,r.accountId,week])).rows;
 if(stored.length!==1||stored[0].status!=='settled'||
  r.tableVersion!=='party_event_v51_'+stored[0].family+'_'+kind+'_'+stored[0].difficulty||
  r.groups[0].chanceBps!==partyChestGearChanceV51(kind,stored[0].difficulty)||
  (hit&&(stored[0].character_id!==r.recipientCharacterId||partyEventGearPieceV51(r.drops[0].entryId)?.family!==stored[0].family))||
  enemyV2SnapshotDigest(decode(stored[0].receipt))!==enemyV2SnapshotDigest(r))fail('canonical_receipt_mismatch');
}
async function lockedGame(tx:ChestSqlV70,accountId:string){
 await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
 const rows=(await tx.query<GameRow>(gameSql,[accountId])).rows;
 if(rows.length!==1||!uuid.test(rows[0].character_id))fail('active_character_missing');
 const row=rows[0],game=state(row.state);
 if(game.character.id!==row.character_id)fail('active_character_mismatch');
 const owned=(await tx.query<{id:string}>('SELECT id::text AS id FROM public.characters WHERE id=$1::uuid AND account_id=$2::uuid FOR KEY SHARE',
  [row.character_id,accountId])).rows;
 if(owned.length!==1||owned[0].id!==row.character_id)fail('foreign_character');
 return {row,game};
}
function sigilId(r:FrozenChestReceiptV69){return 'pe23:sigils:'+r.sourceKey;}
/** Extra verifier must prove the equipment delivery receipt, exact roll and
 * actual save custody on fresh settlement, without reminting on replay. */
export interface PartyGearRewardReview23 {
 verifyGear(tx:ChestSqlV70,r:FrozenChestReceiptV69,leg:ChestLedgerLegV70,phase:'fresh'|'replay'):Promise<boolean>;
}
export function createPartyRealRewardPorts23(qaEnabled=false,gearReview?:PartyGearRewardReview23):
 Pick<ChestPhysicalPortsV70,'creditGuaranteed'|'grantDrop'|'grantInbox'|'verifyPhysical'>{
 const gate=()=>{if(!qaEnabled||PARTY_REAL_REWARD_PORTS_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');};
 const inbox=createPartyChestInboxHistoryPortsV80(qaEnabled,gearReview!==undefined);
 return {
  async creditGuaranteed(tx,r,index){
   gate();await checkReceipt(tx,r,gearReview!==undefined);
   if(!Number.isInteger(index)||index<0||index>3)fail('invalid_ordinal');
   const g=r.guaranteed[index];
   if(index===0){
    const priorBalance=await reconcilePartySigils23(tx,r.accountId,true);
    const rows=(await tx.query<{applied:unknown}>(
     'SELECT private.apply_party_sigils_from_unified_receipt_23_review($1::uuid,$2) AS applied',[r.accountId,r.sourceKey])).rows;
    const a=decode(rows[0]?.applied);
    if(rows.length!==1||!obj(a)||a.accountId!==r.accountId||a.sourceKey!==r.sourceKey||
     a.delta!==g.quantity||integer(a.balanceAfter)-integer(a.balanceBefore)!==g.quantity)
     fail('sigil_grant_readback');
    if(integer(a.balanceBefore)!==priorBalance||await reconcilePartySigils23(tx,r.accountId,true)!==priorBalance+g.quantity)
     fail('sigil_wallet_reconciliation_failed');
    return {grantId:sigilId(r),itemInstanceId:null};
   }
   const {row,game}=await lockedGame(tx,r.accountId);
   let before:number,after:number,custody:Custody;
   if(g.id==='gold'){
    const wallet=(await tx.query<{gold:string}>(walletSql,[row.character_id])).rows;
    if(wallet.length!==1)fail('wallet_missing');
    before=integer(wallet[0].gold);after=before+g.quantity;
    if(!Number.isSafeInteger(after)||game.character.gold!==before)fail('wallet_mirror_mismatch');
    const changed=(await tx.query<{gold:string}>('UPDATE public.character_wallets SET gold=$2::bigint,updated_at=now() '+
     'WHERE character_id=$1::uuid AND gold=$3::bigint RETURNING gold::text AS gold',
     [row.character_id,String(after),String(before)])).rows;
    if(changed.length!==1||integer(changed[0].gold)!==after)fail('gold_cas_failed');
    game.character.gold=after;custody='character_wallet';
   }else if(g.id==='gem_dust'){
    ({before,after,custody}=addDust(game,g.quantity));
   }else if(g.id==='companion_essence'){
    before=integer(game.account.companionEssence??0);after=before+g.quantity;
    if(after>2147483647)fail('essence_overflow');
    game.account.companionEssence=after;custody='account_state';
   }else return fail('unknown_reward');
   const revision=integer(row.revision);
   const changed=(await tx.query<{revision:number|string}>('UPDATE public.online_game_states SET state=$2::jsonb,revision=revision+1,updated_at=now() '+
    'WHERE account_id=$1::uuid AND revision=$3 AND character_id=$4::uuid RETURNING revision',
    [r.accountId,JSON.stringify(game),revision,row.character_id])).rows;
   if(changed.length!==1||integer(changed[0].revision)!==revision+1)fail('game_state_cas_failed');
   const written=(await tx.query<{id:string}>('INSERT INTO private.party_event_resource_grants_23_review '+
    '(source_key,account_id,character_id,ordinal,reward_id,quantity,balance_before,balance_after,custody) '+
    'VALUES($1,$2::uuid,$3::uuid,$4,$5,$6,$7::bigint,$8::bigint,$9) RETURNING id::text AS id',
    [r.sourceKey,r.accountId,row.character_id,index,g.id,g.quantity,String(before),String(after),custody])).rows;
   if(written.length!==1||!uuid.test(written[0].id))fail('resource_grant_missing');
   return {grantId:'pe23:'+written[0].id,itemInstanceId:null};
  },
  async grantDrop(){gate();return fail('gear_issuer_not_ready');},
  async grantInbox(tx,r){gate();await checkReceipt(tx,r,gearReview!==undefined);return inbox.grantInbox(tx,r);},
  async verifyPhysical(tx,r,legs:readonly ChestLedgerLegV70[],phase){
   gate();await checkReceipt(tx,r,gearReview!==undefined);
   if((phase!=='fresh'&&phase!=='replay')||legs.length!==5+r.drops.length||
    legs.some(l=>l.sourceKey!==r.sourceKey||l.accountId!==r.accountId||
     (l.kind!=='drop'&&l.itemInstanceId!==null)))return false;
   if(r.drops.length){
    const drops=legs.filter(l=>l.kind==='drop');
    if(!gearReview||drops.length!==1||drops[0].ordinal!==0||
     drops[0].rewardId!==r.drops[0].entryId||drops[0].quantity!==1||
     !uuid.test(drops[0].itemInstanceId??'')||
     !await gearReview.verifyGear(tx,r,drops[0],phase))return false;
   }else if(legs.some(l=>l.kind==='drop'))return false;
   const matches=(ordinal:number,id:string)=>legs.filter(l=>l.kind==='guarantee'&&l.ordinal===ordinal&&
    l.rewardId===r.guaranteed[ordinal].id&&l.quantity===r.guaranteed[ordinal].quantity&&l.grantId===id).length===1;
   const sigils=(await tx.query<SigilAudit>(sigilSql,[r.sourceKey,r.accountId])).rows;
   if(sigils.length!==1||sigils[0].source_key!==r.sourceKey||sigils[0].account_id!==r.accountId||
    integer(sigils[0].delta)!==r.guaranteed[0].quantity||
    integer(sigils[0].balance_after)-integer(sigils[0].balance_before)!==r.guaranteed[0].quantity||
    !matches(0,sigilId(r)))return false;
   const audit=(await tx.query<Audit>(auditSql,[r.sourceKey,r.accountId])).rows;
   if(audit.length!==3||!uuid.test(audit[0].character_id))return false;
   const character=audit[0].character_id;
   const fresh=phase==='fresh'?await lockedGame(tx,r.accountId):null;
   if(fresh){
    const balances=(await tx.query<{balance:string}>('SELECT balance::text AS balance FROM private.party_sigils_wallet_v65 WHERE account_id=$1::uuid FOR UPDATE',[r.accountId])).rows;
    if(balances.length!==1||integer(balances[0].balance)!==integer(sigils[0].balance_after)||
     fresh.row.character_id!==character)return false;
   }
   for(let i=1;i<=3;i++){
    const a=audit[i-1],g=r.guaranteed[i];
    if(!uuid.test(a.id)||a.source_key!==r.sourceKey||a.account_id!==r.accountId||a.character_id!==character||
     integer(a.ordinal)!==i||a.reward_id!==g.id||integer(a.quantity)!==g.quantity||
     integer(a.balance_after)-integer(a.balance_before)!==g.quantity||!matches(i,'pe23:'+a.id)||
     (i===1?a.custody!=='character_wallet':i===2?!['inventory','bank'].includes(a.custody):a.custody!=='account_state'))return false;
    if(!fresh)continue;
    let actual:number;
    if(i===1){
     const wallet=(await tx.query<{gold:string}>(walletSql,[character])).rows;
     if(wallet.length!==1)return false;
     actual=integer(wallet[0].gold);if(fresh.game.character.gold!==actual)return false;
    }else if(i===2){actual=dustCount(fresh.game,a.custody as 'inventory'|'bank');}
    else actual=integer(fresh.game.account.companionEssence??0);
    if(actual!==integer(a.balance_after))return false;
   }
   const history=legs.filter(l=>l.kind==='inbox'&&l.ordinal===0&&l.rewardId==='inbox:'+r.sourceKey&&l.quantity===1);
   return history.length===1&&await inbox.verifyInbox(tx,r,history[0].grantId);
  },
 };
}
