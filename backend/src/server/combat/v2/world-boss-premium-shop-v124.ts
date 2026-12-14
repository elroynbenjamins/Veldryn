/** Account-wide cosmetic shop candidate. Premium Currency is NOT World Sigils.
 * Reserved IDs must be certified by the real wardrobe/art catalogue before
 * spending is enabled. No paid currency, no real-money checkout. */
import type {WorldBossPgV110} from './world-boss-store-pg-v110';
import type {WorldBossSqlV110} from './world-boss-roster-live-v110';
import {TARGET_COSMETIC_SET_PREMIUM_PRICE_V121} from './world-boss-contribution-policy-v121';
import {WORLD_SIGIL_COLLECTIBLES_V108} from './world-boss-sigil-shop-v108';
import type {WorldBossIdV108} from './world-boss-season-v108';
export const WORLD_BOSS_PREMIUM_SHOP_LIVE_V124=false as const;
export type PremiumCosmeticSlotV124='icon'|'border'|'background'|'pet';
export type PremiumCosmeticSetV124={
 readonly id:string;readonly name:string;readonly bossId:WorldBossIdV108;readonly price:number;
 readonly pieces:readonly {readonly id:string;readonly name:string;readonly slot:PremiumCosmeticSlotV124}[];
};
const labels={hollowroot:'Heartwood Sanctuary',sunscar:'Scorched Dominion',frostmarch:'Frozen Citadel'} as const;
export const WORLD_BOSS_PREMIUM_SETS_V124:readonly PremiumCosmeticSetV124[]=(['hollowroot','sunscar','frostmarch'] as const).map(bossId=>({
 id:'WB_PREMIUM_'+bossId.toUpperCase(),name:labels[bossId],bossId,price:TARGET_COSMETIC_SET_PREMIUM_PRICE_V121,
 pieces:WORLD_SIGIL_COLLECTIBLES_V108.filter(p=>p.bossId===bossId).map(p=>({id:p.itemId,name:p.name,slot:p.slot})),
}));
export interface PremiumShopAccountV124{readonly balance:number;readonly ownedIds:readonly string[];}
export interface PremiumPurchaseReceiptV124{
 readonly requestId:string;readonly setId:string;readonly premiumSpent:number;readonly balanceBefore:number;readonly balanceAfter:number;
 readonly grantedIds:readonly string[];readonly characterId:string;readonly gameRevision:number;
}
export interface PremiumCosmeticPortV124{
 /** Server-owned readiness check for exact ids, native art, and equip support. */
 ready(set:PremiumCosmeticSetV124):boolean;
 read(sql:WorldBossSqlV110,accountId:string):Promise<PremiumShopAccountV124>;
 /** Called under the canonical account lock, in the purchase transaction. */
 purchase(sql:WorldBossSqlV110,accountId:string,set:PremiumCosmeticSetV124,requestId:string):Promise<PremiumPurchaseReceiptV124>;
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REQUEST=/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/;
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const whole=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const json=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
const owned=(a:PremiumShopAccountV124,set:PremiumCosmeticSetV124)=>set.pieces.every(p=>a.ownedIds.includes(p.id));
const lock=async(tx:WorldBossSqlV110,accountId:string)=>{
 if(!UUID.test(accountId))return fail('invalid_scope');
 await tx.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
};
function assertAccount(a:PremiumShopAccountV124){
 if(!a||!whole(a.balance)||!Array.isArray(a.ownedIds)||a.ownedIds.some(x=>typeof x!=='string'))return fail('invalid_premium_account');
 return a;
}
export function createPremiumCosmeticShopV124(pg:WorldBossPgV110,port:PremiumCosmeticPortV124){
 return {
  async overview(accountId:string){
   return pg.transaction(async tx=>{
    await lock(tx,accountId);
    const a=assertAccount(await port.read(tx,accountId));
    return {currency:'premium_currency',balance:a.balance,sets:WORLD_BOSS_PREMIUM_SETS_V124.map(set=>({...set,
     ownedPieces:set.pieces.filter(p=>a.ownedIds.includes(p.id)).length,
     status:owned(a,set)?'owned':!port.ready(set)?'coming_soon':a.balance<set.price?'insufficient_premium':'available'}))};
   });
  },
  async buy(accountId:string,setId:string,requestId:string){
   if(!REQUEST.test(requestId))return fail('invalid_request');
   const set=WORLD_BOSS_PREMIUM_SETS_V124.find(s=>s.id===setId);
   if(!set)return fail('unknown_cosmetic_set');
   return pg.transaction(async tx=>{
    await lock(tx,accountId);
    const old=(await tx.query<{receipt:unknown}>('select receipt from world_boss_v110.premium_cosmetic_purchases where account_id=$1::uuid and request_id=$2',[accountId,requestId])).rows[0];
    if(old){
     const receipt=json<PremiumPurchaseReceiptV124>(old.receipt);
     if(receipt.setId!==setId)return fail('request_reused');
     return {receipt,repeated:true};
    }
    const a=assertAccount(await port.read(tx,accountId));
    if(owned(a,set))return fail('cosmetic_set_owned');
    if(!port.ready(set))return fail('cosmetic_set_not_ready');
    if(a.balance<set.price)return fail('insufficient_premium');
    const receipt=await port.purchase(tx,accountId,set,requestId);
    const expected=set.pieces.filter(p=>!a.ownedIds.includes(p.id)).map(p=>p.id).sort();
    if(!receipt||receipt.requestId!==requestId||receipt.setId!==set.id||receipt.premiumSpent!==set.price||
     receipt.balanceBefore!==a.balance||receipt.balanceAfter!==a.balance-set.price||!UUID.test(receipt.characterId)||
     !whole(receipt.gameRevision)||receipt.gameRevision<2||!Array.isArray(receipt.grantedIds)||
     JSON.stringify([...receipt.grantedIds].sort())!==JSON.stringify(expected))return fail('invalid_cosmetic_purchase_receipt');
    const after=assertAccount(await port.read(tx,accountId));
    if(after.balance!==receipt.balanceAfter||!owned(after,set))return fail('cosmetic_purchase_readback_failed');
    const write=await tx.query<{request_id:string}>('insert into world_boss_v110.premium_cosmetic_purchases(account_id,request_id,set_id,receipt) values($1::uuid,$2,$3,$4::jsonb) returning request_id',
     [accountId,requestId,setId,JSON.stringify(receipt)]);
    if(write.rows.length!==1)return fail('cosmetic_purchase_write_failed');
    return {receipt,repeated:false};
   });
  },
 };
}
