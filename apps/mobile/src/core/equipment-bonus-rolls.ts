import {CLASSES} from '../content/classes';
import {itemDef} from '../content/items';
import {deterministicCraftRarityRoll} from './crafted-gear-rarity';
import {weaponBonusRange,WEAPON_BONUS_LABELS,LAUNCH_SAFE_BONUS_STATS,LAUNCH_SAFE_ROLE_POOL,ABILITY_POWER_BONUS_STATS,type WeaponBonusStat} from './weapon-bonus-rolls';
import {rarityAdjustedBonusRange} from './bonus-roll-rarity';
import type {ItemRarity} from './item-rarity';
import type {GearSlot} from './types';

/** T1–T9 non-weapon bonus rolls, stored on the immutable crafted-copy receipt. */
export type EquipmentBonusStat=WeaponBonusStat;
export interface EquipmentBonusRoll{stat:EquipmentBonusStat;basisPoints:number;}
/** v7 (2.0): v6 pool plus Ability Damage and Healing Power, from the weapon v8 ranges. */
export const EQUIPMENT_BONUS_ROLL_VERSION=7 as const;
export type EquipmentBonusRollVersion=1|2|3|4|5|6|7;

const HIGH_RARITIES:readonly ItemRarity[]=['epic','legendary','mythic'];
const LEGACY_ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly EquipmentBonusStat[]>>={
  Tank:['maxHp','armor','ward','tenacity','evasion','haste'],
  Damage:['critRate','critDamage','haste','penetration','accuracy','evasion'],
  Support:['potency','haste','ward','maxHp','tenacity','critRate'],
};
/** Preserve prior v2 receipts, including Ability Damage when originally forged. */
const V2_ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly EquipmentBonusStat[]>>={
  Tank:['maxHp','armor','ward','tenacity','evasion','haste'],
  Damage:['critRate','critDamage','abilityDamage','haste','penetration','accuracy','evasion'],
  Support:['healingPower','potency','haste','ward','maxHp','tenacity','critRate'],
};
/** Keep v3 equipment minted before the Tenacity deferral readable. */
const V3_ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly EquipmentBonusStat[]>>={
  Tank:['maxHp','armor','ward','tenacity','evasion','haste'],
  Damage:['critRate','critDamage','haste','penetration','accuracy','evasion'],
  Support:['healingPower','potency','haste','ward','maxHp','tenacity','critRate'],
};
/** Historical v4: keep previous mint-time pools for already-owned receipts. */
const ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly EquipmentBonusStat[]>>={
  Tank:['maxHp','armor','ward','evasion','haste'],
  Damage:['critRate','critDamage','haste','penetration','accuracy','evasion'],
  Support:['healingPower','potency','haste','ward','maxHp','critRate'],
};
const EXTRA_RANGES:Readonly<Record<2|3|5|7|9,Readonly<Record<'evasion'|'critDamage',readonly [number,number]>>>>={
  2:{evasion:[20,70],critDamage:[50,160]},
  3:{evasion:[40,120],critDamage:[100,300]},
  5:{evasion:[60,150],critDamage:[150,400]},
  7:{evasion:[80,180],critDamage:[200,450]},
  9:{evasion:[100,200],critDamage:[250,500]},
};
const BONUS_LABELS:Readonly<Record<EquipmentBonusStat,string>>={
  ...WEAPON_BONUS_LABELS,
};
const STEP_BPS=10;
const ELIGIBLE_SLOTS:ReadonlySet<GearSlot>=new Set(['helmet','chest','gloves','legs','boots','offhand','cape','amulet','ring']);
function bandForTier(tier:number):2|3|5|7|9|undefined{
  return tier>=9?9:tier>=7?7:tier>=5?5:tier>=3?3:tier===2?2:undefined;
}

/** Any eligible T1–T9 non-weapon set slot rolls from the same class-neutral, live-combat-safe pool. */
export function equipmentBonusConfig(itemId:string,rarity:ItemRarity,version:EquipmentBonusRollVersion=EQUIPMENT_BONUS_ROLL_VERSION){
  let item:ReturnType<typeof itemDef>;
  try{item=itemDef(itemId);}catch{return undefined;}
  const tier=Number(/^T([1-9])_/.exec(item.equipmentSetId??'')?.[1]??item.equipmentTier??0);
  const role=CLASSES.find(c=>c.id===item.classRestriction)?.role;
  if(item.type!=='gear'||!item.slot||!ELIGIBLE_SLOTS.has(item.slot)||tier<1||tier>9||(tier===1&&version!==5&&version!==6&&version!==7)||(version!==6&&version!==7&&!role))return undefined;
  const count=tier>=5||((version===6||version===7||tier>=3)&&HIGH_RARITIES.includes(rarity))?2:1;
  const pool:readonly EquipmentBonusStat[]=version===7?ABILITY_POWER_BONUS_STATS:version===6?LAUNCH_SAFE_BONUS_STATS:version===1?LEGACY_ROLE_POOL[role!]:version===2?V2_ROLE_POOL[role!]:version===3?V3_ROLE_POOL[role!]:version===4?ROLE_POOL[role!]:LAUNCH_SAFE_ROLE_POOL[role!];
  return {tier,role,slot:item.slot,count,pool};
}

/** Smaller per-slot percentages than weapons, guarding against nine-slot stacking. */
export function equipmentBonusRange(tier:number,stat:EquipmentBonusStat,slot:GearSlot,rarity:ItemRarity='uncommon',version:EquipmentBonusRollVersion=EQUIPMENT_BONUS_ROLL_VERSION):readonly [number,number]|undefined{
  const band=tier===1&&(version===5||version===6||version===7)?2:bandForTier(tier);
  if(band===undefined||tier<1||tier>9||!ELIGIBLE_SLOTS.has(slot)||(version!==1&&version!==2&&version!==3&&version!==4&&version!==5&&version!==6&&version!==7))return undefined;
  if(tier===1&&version!==5&&version!==6&&version!==7)return undefined;
  if(version===7&&!ABILITY_POWER_BONUS_STATS.includes(stat))return undefined;
  if((version===5||version===6)&&!LAUNCH_SAFE_BONUS_STATS.includes(stat))return undefined;
  if((version===3||version===4||version===5||version===6)&&stat==='abilityDamage')return undefined;
  if((version===4||version===5||version===6||version===7)&&stat==='tenacity')return undefined;
  const base=version===1
    ?stat==='evasion'||stat==='critDamage'
      ?EXTRA_RANGES[band][stat]:weaponBonusRange(tier,stat,2)
    :weaponBonusRange(tier,stat,version===7?8:version===6?7:version===5?6:3,'uncommon');
  if(!base)return undefined;
  const factor=slot==='offhand'?.8:slot==='amulet'||slot==='ring'?.7:.55;
  const min=Math.max(STEP_BPS,Math.ceil(base[0]*factor/STEP_BPS)*STEP_BPS);
  const max=Math.max(min+STEP_BPS,Math.floor(base[1]*factor/STEP_BPS)*STEP_BPS);
  return version===1?[min,max]:rarityAdjustedBonusRange([min,max],rarity);
}

/** Repeating the same trusted Forge claim returns exactly the same two unique stats. */
export function rollEquipmentBonuses(itemId:string,rarity:ItemRarity,receiptKey:string,trustedRoll:number):EquipmentBonusRoll[]|undefined{
  if(!Number.isFinite(trustedRoll)||trustedRoll<0||trustedRoll>=1)throw new Error('Invalid trusted equipment roll');
  const cfg=equipmentBonusConfig(itemId,rarity);
  if(!cfg)return undefined;
  const available=[...cfg.pool],result:EquipmentBonusRoll[]=[];
  const seed=`${trustedRoll.toFixed(12)}:${receiptKey}:${itemId}`;
  for(let index=0;index<cfg.count;index++){
    const choice=deterministicCraftRarityRoll(`equipment-affix:v7:stat:${seed}:${index}`);
    const [stat]=available.splice(Math.min(available.length-1,Math.floor(choice*available.length)),1);
    const [minimum,maximum]=equipmentBonusRange(cfg.tier,stat,cfg.slot,rarity)!;
    const steps=(maximum-minimum)/STEP_BPS;
    const roll=deterministicCraftRarityRoll(`equipment-affix:v7:value:${seed}:${index}`);
    result.push({stat,basisPoints:minimum+STEP_BPS*Math.min(steps,Math.floor(roll*(steps+1)))});
  }
  return result;
}

/** Missing receipts remain unrolled. Reject any malformed/version-mismatched stat set. */
export function normalizeEquipmentBonuses(itemId:string,rarity:ItemRarity,raw:unknown,version:unknown):EquipmentBonusRoll[]|undefined{
  if(version!==1&&version!==2&&version!==3&&version!==4&&version!==5&&version!==6&&version!==7)return undefined;
  const cfg=equipmentBonusConfig(itemId,rarity,version);
  if(!cfg||!Array.isArray(raw)||raw.length!==cfg.count)return undefined;
  const seen=new Set<EquipmentBonusStat>(),result:EquipmentBonusRoll[]=[];
  for(const entry of raw){
    if(!entry||typeof entry!=='object')return undefined;
    const {stat,basisPoints}=entry as Partial<EquipmentBonusRoll>;
    if(!stat||!cfg.pool.includes(stat)||seen.has(stat))return undefined;
    const range=equipmentBonusRange(cfg.tier,stat,cfg.slot,rarity,version);
    if(!range||typeof basisPoints!=='number'||!Number.isInteger(basisPoints)
      ||basisPoints<range[0]||basisPoints>range[1]||(basisPoints-range[0])%STEP_BPS!==0)return undefined;
    seen.add(stat);
    result.push({stat,basisPoints:basisPoints!});
  }
  return result;
}
export function equipmentBonusStrength(itemId:string,rarity:ItemRarity,bonus:EquipmentBonusRoll,version:EquipmentBonusRollVersion=EQUIPMENT_BONUS_ROLL_VERSION){
  const cfg=equipmentBonusConfig(itemId,rarity,version);
  const range=cfg?.pool.includes(bonus.stat)?equipmentBonusRange(cfg.tier,bonus.stat,cfg.slot,rarity,version):undefined;
  if(!range)return 0;
  return Math.max(0,Math.min(100,Math.round(100*(bonus.basisPoints-range[0])/(range[1]-range[0]))));
}
export function equipmentBonusCompactLine(bonus:EquipmentBonusRoll){
  return `+${(bonus.basisPoints/100).toFixed(1)}% ${BONUS_LABELS[bonus.stat]}`;
}
export function equipmentBonusLine(itemId:string,rarity:ItemRarity,bonus:EquipmentBonusRoll,version:EquipmentBonusRollVersion=EQUIPMENT_BONUS_ROLL_VERSION){
  const cfg=equipmentBonusConfig(itemId,rarity,version);
  const range=cfg?.pool.includes(bonus.stat)?equipmentBonusRange(cfg.tier,bonus.stat,cfg.slot,rarity,version):undefined;
  if(!range)return '';
  return `${equipmentBonusCompactLine(bonus)} · Range ${(range[0]/100).toFixed(1)}–${(range[1]/100).toFixed(1)}% · ${equipmentBonusStrength(itemId,rarity,bonus,version)}/100 roll`;
}
