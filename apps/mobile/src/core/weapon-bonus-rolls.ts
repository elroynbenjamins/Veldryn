import {CLASSES} from '../content/classes';
import {itemDef} from '../content/items';
import {deterministicCraftRarityRoll} from './crafted-gear-rarity';
import type {ItemRarity} from './item-rarity';
import {rarityAdjustedBonusRange} from './bonus-roll-rarity';

/** Basis points: 100 = +1.0 percentage point. One decimal place is displayed. */
type LegacyWeaponBonusStat='maxHp'|'armor'|'ward'|'tenacity'|'critRate'|'haste'|'penetration'|'accuracy'|'potency';
export type WeaponBonusStat=LegacyWeaponBonusStat|'evasion'|'critDamage'|'abilityDamage'|'healingPower';
type NewBonusStat=Exclude<WeaponBonusStat,LegacyWeaponBonusStat>;
export interface WeaponBonusRoll{stat:WeaponBonusStat;basisPoints:number;}
export const WEAPON_BONUS_ROLL_VERSION=11;
export type WeaponBonusRollVersion=1|2|3|4|5|6|7|8|9|10|11;
/** The one check for a stored version. It follows the mint version, so a new version can never
 * be minted and then dropped by a reader that kept its own list. */
export const isWeaponBonusRollVersion=(version:unknown):version is WeaponBonusRollVersion=>
  typeof version==='number'&&Number.isInteger(version)&&version>=1&&version<=WEAPON_BONUS_ROLL_VERSION;
export const WEAPON_BONUS_LABELS:Readonly<Record<WeaponBonusStat,string>>={
  maxHp:'Max HP',armor:'Armor',ward:'Ward',tenacity:'Armor',
  critRate:'Crit Rate',haste:'Speed',penetration:'Penetration',
  accuracy:'Accuracy',potency:'Ability Power',evasion:'Speed',critDamage:'Crit Damage',
  abilityDamage:'Ability Power',healingPower:'Ability Power',
};
const LEGACY_ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly LegacyWeaponBonusStat[]>>={
  Tank:['armor','maxHp','ward','tenacity'],
  Damage:['critRate','haste','penetration','accuracy'],
  Support:['potency','haste','ward','maxHp'],
};
/** Minted v3 receipts retain their original full pool; never silently reroll them. */
const V3_ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly WeaponBonusStat[]>>={
  Tank:['armor','maxHp','ward','tenacity','evasion','haste'],
  Damage:['critRate','critDamage','abilityDamage','haste','penetration','accuracy','evasion'],
  Support:['healingPower','potency','haste','ward','maxHp','tenacity','critRate'],
};
/** Preserve v4 minted development copies. Ability Damage was deferred,
 * but v4 could still roll Tenacity; reinterpreting old stats would lose items. */
const V4_ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly WeaponBonusStat[]>>={
  Tank:['armor','maxHp','ward','tenacity','evasion','haste'],
  Damage:['critRate','critDamage','haste','penetration','accuracy','evasion'],
  Support:['healingPower','potency','haste','ward','maxHp','tenacity','critRate'],
};
/** Early-release v5: Ability Damage and Tenacity need real combat outcome parity in 2.0. */
const ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly WeaponBonusStat[]>>={
  Tank:['armor','maxHp','ward','evasion','haste'],
  Damage:['critRate','critDamage','haste','penetration','accuracy','evasion'],
  Support:['healingPower','potency','haste','ward','maxHp','critRate'],
};
/** A deliberately narrow, live-combat-safe pool: each stat changes hunts, bosses and frozen dungeon loadouts. */
export const LAUNCH_SAFE_BONUS_STATS:readonly WeaponBonusStat[]=['maxHp','armor','critRate','critDamage','accuracy','evasion','haste'];
/** 2.0 v8: the seven v7 stats plus Ability Damage (class-skill damage in hunts, the
 * Fallen Knight and dungeons) and Healing Power (class-skill healing). Each is
 * capped at +50% in total (equipment-set-runtime), and only scales the class-skill
 * share of output (20-35%), so a full stack is worth at most share x 50%. */
export const ABILITY_POWER_BONUS_STATS:readonly WeaponBonusStat[]=[...LAUNCH_SAFE_BONUS_STATS,'abilityDamage','healingPower'];
/** v9's mint pool, pinned. v9 receipts may hold an Evasion roll and must stay readable. */
export const WEAPON_BONUS_V9_POOL:readonly WeaponBonusStat[]=[...ABILITY_POWER_BONUS_STATS,'ward','penetration'];
/** Pool newly minted weapons and equipment roll from. v7 receipts used LAUNCH_SAFE_BONUS_STATS.
 *
 * v10 completes the Combat 2.0 Haste + Evasion -> Speed merge in bonus rolls. Everywhere
 * else had already made it: equipment-v2-sets retires both names to Speed, the stat tree
 * folds hasteBps and evasionBps into one speedBps axis, and the v8 shared-offhand pool
 * already filtered Evasion out. Only this pool still offered the two as separate rollable
 * stats, so one item could roll what is, after the merge, the same stat twice.
 *
 * Done the way v8 set out ("persist canonical Speed under the existing haste key, never
 * roll aliases twice") and the way v10 of the Ability Power merge did it: ONE key stays
 * mintable, the other stays readable. Evasion leaves the mint pool; its key, its ranges
 * and its receipts are untouched, and both keys now read as "Speed". No range moves, so a
 * v9 Haste roll and a v10 Speed roll of the same basis points are the same item.
 *
 * v11 completes the Ability Power merge: healingPower leaves the mint pool, abilityDamage
 * becomes the sole canonical key for "Ability Power". Healing Power receipts from v8-v10
 * remain readable and their ranges stay intact. The abilityDamage label is now "Ability
 * Power" to match the sets system. */
export const WEAPON_BONUS_V10_POOL:readonly WeaponBonusStat[]=WEAPON_BONUS_V9_POOL.filter(stat=>stat!=='evasion');
export const WEAPON_BONUS_CURRENT_POOL:readonly WeaponBonusStat[]=WEAPON_BONUS_V10_POOL.filter(stat=>stat!=='healingPower');
/** Ability Damage and Healing Power ranges for v8: 3x the Haste range at the same band.
 * 1% of either moves 0.2-0.35% of output (the class-skill share), so 3x keeps a roll's
 * value in line with a Haste roll and a full stack in line with a full Haste stack. */
export const ABILITY_POWER_BPS_BY_BAND:Readonly<Record<2|3|5|7|9,readonly [number,number]>>={
  2:[120,330],3:[240,600],5:[360,750],7:[450,900],9:[600,1050],
};
export const LAUNCH_SAFE_ROLE_POOL:Readonly<Record<'Tank'|'Damage'|'Support',readonly WeaponBonusStat[]>>={
  Tank:['maxHp','armor','evasion','haste'],
  Damage:['critRate','critDamage','accuracy','evasion','haste'],
  Support:['maxHp','armor','accuracy','evasion','haste'],
};
/** Stat-sensitive ranges in basis points, grouped by weapon tier.
 * HP and Tenacity have wider budgets than combat tempo/crit/avoidance stats. */
type WeaponTierBand=2|3|5|7|9;
export const WEAPON_BONUS_BPS_BY_BAND:Readonly<Record<WeaponTierBand,Readonly<Record<LegacyWeaponBonusStat,readonly [number,number]>>>>={
  2:{
    maxHp:[100,250],armor:[80,180],ward:[30,90],tenacity:[100,240],
    critRate:[30,80],haste:[40,110],penetration:[50,130],accuracy:[30,90],potency:[80,200],
  },
  3:{
    maxHp:[200,400],armor:[150,300],ward:[50,150],tenacity:[200,400],
    critRate:[50,150],haste:[80,200],penetration:[100,250],accuracy:[50,150],potency:[150,350],
  },
  5:{
    maxHp:[300,550],armor:[200,400],ward:[80,200],tenacity:[300,500],
    critRate:[80,200],haste:[120,250],penetration:[150,300],accuracy:[80,200],potency:[250,450],
  },
  7:{
    maxHp:[400,700],armor:[250,450],ward:[100,250],tenacity:[400,600],
    critRate:[100,250],haste:[150,300],penetration:[200,350],accuracy:[100,250],potency:[300,550],
  },
  9:{
    maxHp:[500,800],armor:[300,500],ward:[150,300],tenacity:[500,700],
    critRate:[150,300],haste:[200,350],penetration:[250,400],accuracy:[150,300],potency:[400,650],
  },
};
/** Additional equipment 2.0 attributes. The seven player-selected T5
 * baseline ranges are used without a rarity multiplier for Uncommon. */
const V3_EXTRA_BPS_BY_BAND:Readonly<Record<WeaponTierBand,Readonly<Record<NewBonusStat,readonly [number,number]>>>>={
  2:{evasion:[20,70],critDamage:[100,280],abilityDamage:[80,200],healingPower:[80,200]},
  3:{evasion:[40,120],critDamage:[200,450],abilityDamage:[120,300],healingPower:[120,300]},
  5:{evasion:[60,150],critDamage:[300,700],abilityDamage:[200,500],healingPower:[200,500]},
  7:{evasion:[80,180],critDamage:[400,850],abilityDamage:[260,600],healingPower:[260,600]},
  9:{evasion:[100,200],critDamage:[500,1000],abilityDamage:[320,700],healingPower:[320,700]},
};
/** Version 1 is retained for any older test/staging receipts. Never reinterpret a
 * previously minted percentage under a newly tuned range. */
const V1_RANGE_BY_BAND:Readonly<Partial<Record<WeaponTierBand,readonly [number,number]>>>={
  3:[100,300],5:[200,400],7:[300,500],9:[400,600],
};
/** The maximum of a stat is independent of the other stat on a dual-roll weapon. */
export function weaponBonusRange(
  tier:number,stat:WeaponBonusStat,version:WeaponBonusRollVersion=WEAPON_BONUS_ROLL_VERSION,rarity:ItemRarity='uncommon',
):readonly [number,number]|undefined{
  // v11 merges Healing Power into Ability Power. Pool change only, ranges unchanged.
  if(version===11)return weaponBonusRange(tier,stat,10,rarity);
  // v10 merges Haste and Evasion into Speed. It changes the mint pool and the labels and
  // nothing else, so every v10 range is v9's and no minted value is reinterpreted.
  if(version===10)return weaponBonusRange(tier,stat,9,rarity);
  // v9 adds Ward and Penetration at the existing stat-specific budget.
  // Delegate every historical stat to v8 unchanged.
  if(version===9&&stat!=='ward'&&stat!=='penetration')return weaponBonusRange(tier,stat,8,rarity);
  const band:WeaponTierBand|undefined=tier===1&&(version===6||version===7||version===8||version===9)?2:tier===9?9:tier>=7&&tier<=8?7:tier>=5&&tier<=6?5:tier>=3&&tier<=4?3:tier===2?2:undefined;
  if(band===undefined||(tier===1&&version!==6&&version!==7&&version!==8&&version!==9))return undefined;
  if((version===6||version===7)&&!LAUNCH_SAFE_BONUS_STATS.includes(stat))return undefined;
  if(version===8&&!ABILITY_POWER_BONUS_STATS.includes(stat))return undefined;
  const legacy=(WEAPON_BONUS_BPS_BY_BAND[band] as Partial<Record<WeaponBonusStat,readonly [number,number]>>)[stat];
  if(version===1)return V1_RANGE_BY_BAND[band];
  if(version===2)return legacy;
  if(version!==3&&version!==4&&version!==5&&version!==6&&version!==7&&version!==8&&version!==9)return undefined;
  // Historical v1-v6 ranges remain untouched; newly minted v7 uses only seven universally useful stats.
  if((version===4||version===5||version===6||version===7)&&stat==='abilityDamage')return undefined;
  if((version===5||version===6||version===7||version===8)&&stat==='tenacity')return undefined;
  const baseline=version===8&&(stat==='abilityDamage'||stat==='healingPower')?ABILITY_POWER_BPS_BY_BAND[band]:legacy??V3_EXTRA_BPS_BY_BAND[band][stat as NewBonusStat];
  if(!baseline)return undefined;
  if(tier===1){
    // T1 receives one smaller roll. Quantize before rarity scaling; never exceed T2 base strength.
    const low=Math.max(10,Math.round(baseline[0]/20)*10);
    const high=Math.max(low+10,Math.round(baseline[1]/20)*10);
    return rarityAdjustedBonusRange([low,high],rarity);
  }
  return rarityAdjustedBonusRange(baseline,rarity);
}
const HIGH_RARITIES:readonly ItemRarity[]=['epic','legendary','mythic'];
const STEP_BPS=10;

export function weaponBonusConfig(itemId:string,rarity:ItemRarity,version:WeaponBonusRollVersion=WEAPON_BONUS_ROLL_VERSION){
  // Retired recipe IDs on legacy saves must not invalidate all combat statistics.
  let item:ReturnType<typeof itemDef>;
  try{item=itemDef(itemId);}catch{return undefined;}
  const tier=Number(/^T([1-9])_/.exec(item.equipmentSetId??'')?.[1]??item.equipmentTier??0);
  const role=CLASSES.find(c=>c.id===item.classRestriction)?.role;
  if(item.type!=='gear'||item.slot!=='weapon'||tier<1||tier>9||(tier===1&&version!==6&&version!==7&&version!==8&&version!==9&&version!==10&&version!==11)||(version!==7&&version!==8&&version!==9&&version!==10&&version!==11&&!role))return undefined;
  const count=tier>=5||((version===7||version===8||version===9||version===10||version===11||tier>=3)&&HIGH_RARITIES.includes(rarity))?2:1;
  const pool:readonly WeaponBonusStat[]=version===11?WEAPON_BONUS_CURRENT_POOL:version===10?WEAPON_BONUS_V10_POOL:version===9?WEAPON_BONUS_V9_POOL:version===8?ABILITY_POWER_BONUS_STATS:version===7?LAUNCH_SAFE_BONUS_STATS:version===6?LAUNCH_SAFE_ROLE_POOL[role!]:version===5?ROLE_POOL[role!]:version===4?V4_ROLE_POOL[role!]:version===3?V3_ROLE_POOL[role!]:LEGACY_ROLE_POOL[role!];
  return {tier,role,count,pool};
}

/** Trusted claim-roll + receipt seeded; independent of rarity/quality and stable across retries. */
export function rollWeaponBonuses(itemId:string,rarity:ItemRarity,receiptKey:string,trustedRoll:number,preferred?:WeaponBonusStat):WeaponBonusRoll[]|undefined{
  if(!Number.isFinite(trustedRoll)||trustedRoll<0||trustedRoll>=1)throw new Error('Invalid trusted weapon roll');
  const cfg=weaponBonusConfig(itemId,rarity);
  if(!cfg)return undefined;
  if(preferred!==undefined&&!cfg.pool.includes(preferred))throw new Error('Invalid preferred weapon affix');
  const pool=[...cfg.pool],out:WeaponBonusRoll[]=[];
  const seed=`${trustedRoll.toFixed(12)}:${receiptKey}:${itemId}`;
  for(let index=0;index<cfg.count;index++){
    const statUnit=deterministicCraftRarityRoll(`weapon-affix:v9:stat:${seed}:${index}`);
    const position=index===0&&preferred!==undefined?pool.indexOf(preferred):Math.min(pool.length-1,Math.floor(statUnit*pool.length));
    const [stat]=pool.splice(position,1); // Two bonuses must have different stat types.
    const valueUnit=deterministicCraftRarityRoll(`weapon-affix:v9:value:${seed}:${index}`);
    const range=weaponBonusRange(cfg.tier,stat,WEAPON_BONUS_ROLL_VERSION,rarity)!;
    const steps=(range[1]-range[0])/STEP_BPS;
    out.push({stat,basisPoints:range[0]+STEP_BPS*Math.min(steps,Math.floor(valueUnit*(steps+1)))});
  }
  return out;
}

/** Missing bonuses remain missing on legacy copies; malformed values never grant stats. */
export function normalizeWeaponBonuses(itemId:string,rarity:ItemRarity,raw:unknown,version:WeaponBonusRollVersion=WEAPON_BONUS_ROLL_VERSION):WeaponBonusRoll[]|undefined{
  const cfg=weaponBonusConfig(itemId,rarity,version);
  if(!cfg||!Array.isArray(raw)||raw.length!==cfg.count)return undefined;
  const seen=new Set<WeaponBonusStat>(),out:WeaponBonusRoll[]=[];
  for(const entry of raw){
    if(!entry||typeof entry!=='object')return undefined;
    const {stat,basisPoints}=entry as Partial<WeaponBonusRoll>;
    const range=typeof stat==='string'&&cfg.pool.includes(stat as WeaponBonusStat)
      ?weaponBonusRange(cfg.tier,stat as WeaponBonusStat,version,rarity):undefined;
    if(!range||seen.has(stat as WeaponBonusStat)
      ||typeof basisPoints!=='number'||!Number.isInteger(basisPoints)
      ||basisPoints<range[0]||basisPoints>range[1]
      ||(basisPoints-range[0])%STEP_BPS!==0)return undefined;
    seen.add(stat as WeaponBonusStat);
    out.push({stat:stat as WeaponBonusStat,basisPoints});
  }
  return out;
}

export function weaponBonusStrength(itemId:string,rarity:ItemRarity,bonus:WeaponBonusRoll,version:WeaponBonusRollVersion=WEAPON_BONUS_ROLL_VERSION){
  const cfg=weaponBonusConfig(itemId,rarity,version);
  const range=cfg?.pool.includes(bonus.stat)?weaponBonusRange(cfg.tier,bonus.stat,version,rarity):undefined;
  if(!range)return 0;
  if(range[1]<=range[0])return 100;
  return Math.max(0,Math.min(100,Math.round(100*(bonus.basisPoints-range[0])/(range[1]-range[0]))));
}
/** Quick, glanceable equipment label; explanatory range lives in the detailed tooltip. */
export function weaponBonusCompactLine(bonus:WeaponBonusRoll){
  return `+${(bonus.basisPoints/100).toFixed(1)}% ${WEAPON_BONUS_LABELS[bonus.stat]}`;
}
export type WeaponBonusRollGrade='Perfect'|'Excellent'|'Strong'|'Standard';
export function weaponBonusRollGrade(strength:number):WeaponBonusRollGrade{
  return strength===100?'Perfect':strength>=90?'Excellent':strength>=70?'Strong':'Standard';
}

export function weaponBonusLine(itemId:string,rarity:ItemRarity,bonus:WeaponBonusRoll,version:WeaponBonusRollVersion=WEAPON_BONUS_ROLL_VERSION){
  const cfg=weaponBonusConfig(itemId,rarity,version);
  const range=cfg?.pool.includes(bonus.stat)?weaponBonusRange(cfg.tier,bonus.stat,version,rarity):undefined;
  if(!range)return '';
  return `${weaponBonusCompactLine(bonus)} · Range ${(range[0]/100).toFixed(1)}–${(range[1]/100).toFixed(1)}% · ${weaponBonusStrength(itemId,rarity,bonus,version)}/100 roll`;
}
