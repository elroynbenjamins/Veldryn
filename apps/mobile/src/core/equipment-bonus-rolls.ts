import {EQ2_SHARED_OFFHAND_CANDIDATES} from '../content/equipment-v2-shared-offhand-contract';
import {CLASSES} from '../content/classes';
import {itemDef} from '../content/items';
import {deterministicCraftRarityRoll} from './crafted-gear-rarity';
import {weaponBonusRange,WEAPON_BONUS_LABELS,LAUNCH_SAFE_BONUS_STATS,LAUNCH_SAFE_ROLE_POOL,ABILITY_POWER_BONUS_STATS,WEAPON_BONUS_BPS_BY_BAND,WEAPON_BONUS_V9_POOL,WEAPON_BONUS_V10_POOL,WEAPON_BONUS_CURRENT_POOL,type WeaponBonusStat} from './weapon-bonus-rolls';
import {rarityAdjustedBonusRange} from './bonus-roll-rarity';
import type {ItemRarity} from './item-rarity';
import type {GearSlot} from './types';

/** T1–T9 non-weapon bonus rolls, stored on the immutable crafted-copy receipt. */
export type EquipmentBonusStat=WeaponBonusStat;
export interface EquipmentBonusRoll{stat:EquipmentBonusStat;basisPoints:number;}
/** v7 (2.0): v6 pool plus Ability Damage and Healing Power, from the weapon v8 ranges. */
/** v11 (Combat 2.0): v10 with Healing Power merged into Ability Power. See
 * WEAPON_BONUS_CURRENT_POOL for why, and for what stays readable. */
export const EQUIPMENT_BONUS_ROLL_VERSION=11 as const;
export type EquipmentBonusRollVersion=1|2|3|4|5|6|7|8|9|10|11;
/** The one check for a stored version; it follows the mint version (see isWeaponBonusRollVersion). */
export const isEquipmentBonusRollVersion=(version:unknown):version is EquipmentBonusRollVersion=>
  typeof version==='number'&&Number.isInteger(version)&&version>=1&&version<=EQUIPMENT_BONUS_ROLL_VERSION;
const TIER_ONE_BONUS_ROLL_VERSIONS:readonly EquipmentBonusRollVersion[]=[5,6,7,9,10,11];
export const SHARED_OFFHAND_BONUS_ROLL_VERSION=8 as const;
const sharedCandidates=new Map(EQ2_SHARED_OFFHAND_CANDIDATES.map(p=>[p.id,p] as const));
export function equipmentBonusMintVersion(itemId:string):EquipmentBonusRollVersion{return sharedCandidates.has(itemId)?SHARED_OFFHAND_BONUS_ROLL_VERSION:EQUIPMENT_BONUS_ROLL_VERSION;}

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

/** New offhand-only v8: one guaranteed preferred stat, then at most one
 * additional roll. Persist canonical Speed/Ability Power under the existing
 * haste/abilityDamage keys, never roll aliases twice. Ward/Penetration are
 * available only as the relevant archetype's preferred stat.
 */
export function sharedOffhandBonusConfig(itemId:string,rarity:ItemRarity){
  const piece=sharedCandidates.get(itemId);if(!piece)return undefined;
  const preferred:EquipmentBonusStat=piece.preferredStat;
  const pool:readonly EquipmentBonusStat[]=[...new Set<EquipmentBonusStat>([preferred,...ABILITY_POWER_BONUS_STATS.filter(stat=>stat!=='evasion'&&stat!=='healingPower')])];
  return {tier:piece.tier,role:undefined,slot:'offhand' as const,count:piece.tier>=5||HIGH_RARITIES.includes(rarity)?2:1,pool,preferred};
}

/** Any eligible T1–T9 non-weapon set slot rolls from the same class-neutral, live-combat-safe pool. */
export function equipmentBonusConfig(itemId:string,rarity:ItemRarity,version:EquipmentBonusRollVersion=equipmentBonusMintVersion(itemId)){
  let item:ReturnType<typeof itemDef>;
  try{item=itemDef(itemId);}catch{return undefined;}
  if(version===8)return item.type==='gear'&&item.slot==='offhand'?sharedOffhandBonusConfig(itemId,rarity):undefined;
  if(sharedCandidates.has(itemId))return undefined;
  const tier=Number(/^T([1-9])_/.exec(item.equipmentSetId??'')?.[1]??item.equipmentTier??0);
  const role=CLASSES.find(c=>c.id===item.classRestriction)?.role;
  if(item.type!=='gear'||!item.slot||!ELIGIBLE_SLOTS.has(item.slot)||tier<1||tier>9||(tier===1&&!TIER_ONE_BONUS_ROLL_VERSIONS.includes(version))||(version!==6&&version!==7&&version!==9&&version!==10&&version!==11&&!role))return undefined;
  const count=tier>=5||((version===6||version===7||version===9||version===10||version===11||tier>=3)&&HIGH_RARITIES.includes(rarity))?2:1;
  const pool:readonly EquipmentBonusStat[]=version===11?WEAPON_BONUS_CURRENT_POOL:version===10?WEAPON_BONUS_V10_POOL:version===9?WEAPON_BONUS_V9_POOL:version===7?ABILITY_POWER_BONUS_STATS:version===6?LAUNCH_SAFE_BONUS_STATS:version===1?LEGACY_ROLE_POOL[role!]:version===2?V2_ROLE_POOL[role!]:version===3?V3_ROLE_POOL[role!]:version===4?ROLE_POOL[role!]:LAUNCH_SAFE_ROLE_POOL[role!];
  return {tier,role,slot:item.slot,count,pool};
}

/** Smaller per-slot percentages than weapons, guarding against nine-slot stacking. */
export function equipmentBonusRange(tier:number,stat:EquipmentBonusStat,slot:GearSlot,rarity:ItemRarity='uncommon',version:EquipmentBonusRollVersion=EQUIPMENT_BONUS_ROLL_VERSION):readonly [number,number]|undefined{
  // v11 is the Healing Power -> Ability Power merge: mint pool only, no range moves.
  if(version===11)return equipmentBonusRange(tier,stat,slot,rarity,10);
  // v10 is the Haste/Evasion -> Speed merge: mint pool and labels only, no range moves.
  if(version===10)return equipmentBonusRange(tier,stat,slot,rarity,9);
  if(version===9){
    // Historical v7 values and alias semantics are identical; v8 remains
    // reserved for the shared offhand preferred-roll receipt.
    if(stat!=='ward'&&stat!=='penetration')return equipmentBonusRange(tier,stat,slot,rarity,7);
    if(!ELIGIBLE_SLOTS.has(slot))return undefined;
    const base=weaponBonusRange(tier,stat,9,'uncommon');if(!base)return undefined;
    const factor=slot==='offhand'?.8:slot==='amulet'||slot==='ring'?.7:.55;
    const min=Math.max(STEP_BPS,Math.ceil(base[0]*factor/STEP_BPS)*STEP_BPS);
    const max=Math.max(min+STEP_BPS,Math.floor(base[1]*factor/STEP_BPS)*STEP_BPS);
    return rarityAdjustedBonusRange([min,max],rarity);
  }
  if(version===8){
    if(slot!=='offhand'||!Number.isInteger(tier)||tier<1||tier>5||stat==='evasion'||stat==='healingPower')return undefined;
    if(stat!=='ward'&&stat!=='penetration')return equipmentBonusRange(tier,stat,slot,rarity,7);
    const band=tier<=2?2:tier<=4?3:5;
    const baseline=WEAPON_BONUS_BPS_BY_BAND[band][stat];
    const raw=tier===1?[Math.max(10,Math.round(baseline[0]/20)*10),Math.max(Math.max(10,Math.round(baseline[0]/20)*10)+10,Math.round(baseline[1]/20)*10)] as const:baseline;
    const base=rarityAdjustedBonusRange(raw,'uncommon');
    const min=Math.max(STEP_BPS,Math.ceil(base[0]*.8/STEP_BPS)*STEP_BPS);
    const max=Math.max(min+STEP_BPS,Math.floor(base[1]*.8/STEP_BPS)*STEP_BPS);
    return rarityAdjustedBonusRange([min,max],rarity);
  }
  const band=tier===1&&(version===5||version===6||version===7)?2:bandForTier(tier);
  if(band===undefined||tier<1||tier>9||!ELIGIBLE_SLOTS.has(slot)||(version!==1&&version!==2&&version!==3&&version!==4&&version!==5&&version!==6&&version!==7&&version!==9&&version!==10))return undefined;
  // Membership, not a chain of !==: the chain narrowed 9 away before its own
  // clause could test for it, leaving that clause dead. Tier 1 stays limited to
  // the versions that authored it.
  if(tier===1&&!TIER_ONE_BONUS_ROLL_VERSIONS.includes(version))return undefined;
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
export function rollEquipmentBonuses(itemId:string,rarity:ItemRarity,receiptKey:string,trustedRoll:number,preferred?:EquipmentBonusStat):EquipmentBonusRoll[]|undefined{
  if(!Number.isFinite(trustedRoll)||trustedRoll<0||trustedRoll>=1)throw new Error('Invalid trusted equipment roll');
  const version=equipmentBonusMintVersion(itemId);
  const cfg=equipmentBonusConfig(itemId,rarity,version);
  if(!cfg)return undefined;
  if(preferred!==undefined&&(!cfg.pool.includes(preferred)||version===8))throw new Error('Invalid preferred equipment affix');
  if(version===8)return rollSharedOffhandBonuses(itemId,rarity,receiptKey,trustedRoll);
  const available=[...cfg.pool],result:EquipmentBonusRoll[]=[];
  const seed=`${trustedRoll.toFixed(12)}:${receiptKey}:${itemId}`;
  for(let index=0;index<cfg.count;index++){
    const choice=deterministicCraftRarityRoll(`equipment-affix:v9:stat:${seed}:${index}`);
    const [stat]=available.splice(index===0&&preferred!==undefined?available.indexOf(preferred):Math.min(available.length-1,Math.floor(choice*available.length)),1);
    const [minimum,maximum]=equipmentBonusRange(cfg.tier,stat,cfg.slot,rarity,version)!;
    const steps=(maximum-minimum)/STEP_BPS;
    const roll=deterministicCraftRarityRoll(`equipment-affix:v9:value:${seed}:${index}`);
    result.push({stat,basisPoints:minimum+STEP_BPS*Math.min(steps,Math.floor(roll*(steps+1)))});
  }
  return result;
}

/** Pure candidate roll, also used by the registered-item mint path after activation. */
export function rollSharedOffhandBonuses(itemId:string,rarity:ItemRarity,receiptKey:string,trustedRoll:number):EquipmentBonusRoll[]|undefined{
  if(!Number.isFinite(trustedRoll)||trustedRoll<0||trustedRoll>=1)throw new Error('Invalid trusted equipment roll');
  const cfg=sharedOffhandBonusConfig(itemId,rarity);if(!cfg)return undefined;
  const available=cfg.pool.filter(stat=>stat!==cfg.preferred);
  const seed=`${trustedRoll.toFixed(12)}:${receiptKey}:${itemId}`;
  const result:EquipmentBonusRoll[]=[];
  for(let index=0;index<cfg.count;index++){
    const choice=deterministicCraftRarityRoll(`equipment-affix:v8:stat:${seed}:${index}`);
    const stat=index===0?cfg.preferred:available.splice(Math.min(available.length-1,Math.floor(choice*available.length)),1)[0];
    const range=equipmentBonusRange(cfg.tier,stat,cfg.slot,rarity,8);if(!range)throw new Error('shared_offhand_bonus_range_missing');
    const steps=(range[1]-range[0])/STEP_BPS;
    const roll=deterministicCraftRarityRoll(`equipment-affix:v8:value:${seed}:${index}`);
    result.push({stat,basisPoints:range[0]+STEP_BPS*Math.min(steps,Math.floor(roll*(steps+1)))});
  }
  return result;
}

/** Missing receipts remain unrolled. Reject any malformed/version-mismatched stat set. */
export function normalizeEquipmentBonuses(itemId:string,rarity:ItemRarity,raw:unknown,version:unknown):EquipmentBonusRoll[]|undefined{
  if(!isEquipmentBonusRollVersion(version))return undefined;
  const cfg=equipmentBonusConfig(itemId,rarity,version);
  if(!cfg||!Array.isArray(raw)||raw.length!==cfg.count)return undefined;
  if(version===8&&raw[0]?.stat!==sharedOffhandBonusConfig(itemId,rarity)?.preferred)return undefined;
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
