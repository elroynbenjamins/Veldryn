/** V124: persist the exact V96 roll already selected by the earned chest.
 * No second entropy stream, no fabricated Forge receipt, no wearable grant.
 * The private entitlement remains unclaimed until a custody writer can
 * atomically bind it to a real gathering equipment slot. */
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {WORLD_BOSS_GATHERING_RARITY_V65,worldBossGatheringPiecesV64} from '../world-boss-gathering-loot-v64';
import {WORLD_BOSS_CHEST_POLICY_V96,WORLD_BOSS_GATHERING_BONUS_RANGES_V96,worldBossChestLootTableV96,type rollWorldBossGatheringSlotV96} from '../world-boss-chest-policy-v96';
import type {WorldBossChestReceiptV109} from './world-boss-service-v109';
import {WORLD_SIGIL_EQUIPMENT_CHEST_V150,WORLD_SIGIL_SHOP_CATALOG_VERSION_V108} from './world-boss-sigil-shop-v108';
import type {WorldBossSqlV110} from './world-boss-roster-live-v110';
type Roll=ReturnType<typeof rollWorldBossGatheringSlotV96>;
export type WorldBossGatheringEntitlementV124={
 readonly instanceId:string;readonly eventId:string;readonly accountId:string;readonly sourceKey:string;
 readonly bossId:WorldBossChestReceiptV109['bossId'];readonly roll:Roll;readonly rollDigest:string;
 readonly chestDigest:string;readonly name:string;readonly status:'unclaimed';
};
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
export function gatheringEntitlementV124(input:{eventId:string;accountId:string;receipt:WorldBossChestReceiptV109}):WorldBossGatheringEntitlementV124{
 const {eventId,accountId,receipt}=input,g=receipt.gear;
 if(!g||!receipt.sourceKey.startsWith('wb108:'+eventId+':'+accountId+':')||
  g.instanceId!=='wbgear:'+receipt.sourceKey.toLowerCase())return fail('invalid_gathering_source');
 if(receipt.kind==='shop_equipment'){
  const p=receipt.purchase,item=WORLD_SIGIL_EQUIPMENT_CHEST_V150;
  if(receipt.sourceKey!=='wb108:'+eventId+':'+accountId+':shop_equipment'||!p||
   p.eventId!==eventId||p.itemId!==item.itemId||p.price!==item.price||p.catalogVersion!==WORLD_SIGIL_SHOP_CATALOG_VERSION_V108||
   p.atMs!==receipt.openedAtMs||!Number.isSafeInteger(p.balanceAfter)||p.balanceAfter<0||
   !/^[A-Za-z0-9][A-Za-z0-9:._-]{7,127}$/.test(p.requestId)||
   (p.optionId!==null&&p.optionId!==item.options[0].optionId)||
   p.grant?.kind!=='equipment_chest'||p.grant.quantity!==1)return fail('invalid_gathering_purchase_origin');
 }else if(receipt.purchase!==undefined)return fail('invalid_gathering_purchase_origin');
 const piece=worldBossGatheringPiecesV64(receipt.bossId).find(p=>p.slot===g.slot&&p.itemId===g.itemId);
 const rarity=WORLD_BOSS_GATHERING_RARITY_V65.find(r=>r.rarity===g.rarity);
 const {instanceId,name,...raw}=g;
 const roll=raw as unknown as Roll;
 if(!piece||!rarity||name!==piece.name||roll.setId!==piece.setId||roll.skill!==piece.skill||
  roll.rollVersion!==96||roll.primaryStat!=='gathering_speed'||roll.source!=='world_boss_chest_only'||roll.combatPowerBonus!==0||
  !Number.isInteger(roll.quality)||roll.quality<0||roll.quality>100||
  roll.gatheringSpeedBasisPoints!==Math.round(WORLD_BOSS_CHEST_POLICY_V96.innateGatheringSpeedBaseBps*rarity.multiplier*(.75+roll.quality*.005))||
  !Array.isArray(roll.bonusStats)||roll.bonusStats.length!==(['epic','legendary','mythic'].includes(roll.rarity)?2:1))return fail('invalid_gathering_roll');
 const seen=new Set<string>();
 for(const a of roll.bonusStats){
  if(!a||!Object.prototype.hasOwnProperty.call(WORLD_BOSS_GATHERING_BONUS_RANGES_V96,a.stat)||seen.has(a.stat)||a.skill!==piece.skill||
   !Number.isSafeInteger(a.bonusBasisPoints))return fail('invalid_gathering_affix');
  const [low,high]=WORLD_BOSS_GATHERING_BONUS_RANGES_V96[a.stat];
  if(a.bonusBasisPoints<Math.round(low*rarity.affixScale)||a.bonusBasisPoints>Math.round(high*rarity.affixScale))return fail('invalid_gathering_affix');
  seen.add(a.stat);
 }
 const expected=worldBossChestLootTableV96(receipt.bossId,receipt.kind).guarantees.map(r=>({itemId:r.id,quantity:r.quantity}));
 if(!Array.isArray(receipt.resources)||enemyV2SnapshotDigest(receipt.resources.map(r=>({itemId:r.itemId,quantity:r.quantity})))!==enemyV2SnapshotDigest(expected))return fail('invalid_gathering_chest');
 return {instanceId,eventId,accountId,sourceKey:receipt.sourceKey,bossId:receipt.bossId,roll:structuredClone(roll),
  rollDigest:enemyV2SnapshotDigest(roll),chestDigest:enemyV2SnapshotDigest(receipt),name:piece.name,status:'unclaimed'};
}
export async function persistGatheringEntitlementV124(sql:WorldBossSqlV110,input:Parameters<typeof gatheringEntitlementV124>[0]){
 const item=gatheringEntitlementV124(input);
 const result=await sql.query<{instance_id:string}>('insert into world_boss_v110.gathering_entitlements(instance_id,account_id,event_id,source_key,boss_id,slot,doc) values($1,$2::uuid,$3,$4,$5,$6,$7::jsonb) returning instance_id',
  [item.instanceId,item.accountId,item.eventId,item.sourceKey,item.bossId,item.roll.slot,JSON.stringify(item)]);
 if(result.rows.length!==1||result.rows[0].instance_id!==item.instanceId)return fail('gathering_entitlement_write_failed');
 return item;
}
