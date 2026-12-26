/** Offline SQL policy generator inputs, rooted in the existing live v11 tables.
 * No runtime flags or probabilities are changed. */
import {PARTY_EVENT_PIECES} from '../../apps/mobile/src/content/party-event-equipment';
import {partyEventPreferredAffixV1} from '../../apps/mobile/src/content/party-event-gear-affix-v1';
import {weaponBonusConfig,weaponBonusRange,WEAPON_BONUS_ROLL_VERSION} from '../../apps/mobile/src/core/weapon-bonus-rolls';
import {equipmentBonusConfig,equipmentBonusRange,EQUIPMENT_BONUS_ROLL_VERSION} from '../../apps/mobile/src/core/equipment-bonus-rolls';
import type {ItemRarity} from '../../apps/mobile/src/core/item-rarity';
export const PARTY_GEAR_RARITIES_V2:readonly ItemRarity[]=['common','uncommon','rare','epic','legendary','mythic'];
export function partySigilGearPolicyV2(){
 if(WEAPON_BONUS_ROLL_VERSION!==11||EQUIPMENT_BONUS_ROLL_VERSION!==11)throw Error('party gear v11 policy requires explicit new review');
 const items=PARTY_EVENT_PIECES.map(p=>{const preferred=partyEventPreferredAffixV1(p.id);if(!preferred)throw Error('party gear affix missing:'+p.id);return {itemId:p.id,tier:p.tier,slot:p.slot,preferred};}).sort((a,b)=>a.itemId.localeCompare(b.itemId));
 const groups=new Map<string,{tier:number;slot:string;rarity:ItemRarity;rollCount:number;ranges:Record<string,readonly [number,number]>}>();
 for(const p of items)for(const rarity of PARTY_GEAR_RARITIES_V2){
  const cfg=p.slot==='weapon'?weaponBonusConfig(p.itemId,rarity,11):equipmentBonusConfig(p.itemId,rarity,11);
  if(!cfg||!cfg.pool.includes(p.preferred)||cfg.count<1)throw Error('party gear policy invalid:'+p.itemId);
  const ranges=Object.fromEntries(cfg.pool.map(stat=>{const range=p.slot==='weapon'?weaponBonusRange(p.tier,stat,11,rarity):equipmentBonusRange(p.tier,stat,p.slot,rarity,11);if(!range)throw Error('party gear range missing');return [stat,range];}));
  const key=`${p.tier}:${p.slot}:${rarity}`,row={tier:p.tier,slot:p.slot,rarity,rollCount:cfg.count,ranges};
  if(groups.has(key)&&JSON.stringify(groups.get(key))!==JSON.stringify(row))throw Error('party gear policy groups differ');groups.set(key,row);
 }
 return {items,ranges:[...groups.values()].sort((a,b)=>a.tier-b.tier||a.slot.localeCompare(b.slot)||a.rarity.localeCompare(b.rarity))};
}
