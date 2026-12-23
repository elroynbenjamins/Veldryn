import {WEAPON_BONUS_CURRENT_POOL,type WeaponBonusRoll,type WeaponBonusStat} from './weapon-bonus-rolls';

/** Presentation-only comparison of the *exact* current and candidate weapon receipts.
 * Never blends in gems, set bonuses, quality, or overall combat-power calculations. */
export interface WeaponBonusChange{
  /** The merged stat this row reports. */
  stat:WeaponBonusStat;
  /** The key each copy was minted under, for grading against its own range. Missing when
   * a copy has no such roll, or two that merged and so share no single range. */
  beforeStat?:WeaponBonusStat;
  afterStat?:WeaponBonusStat;
  beforeBps:number;
  afterBps:number;
  deltaBps:number;
}

/** Retired roll keys and the stat each merged into. Receipts keep their key; only the
 * comparison folds them, so swapping an old Evasion roll for a Speed roll reads as one row. */
const MERGED_STAT:Partial<Record<WeaponBonusStat,WeaponBonusStat>>={evasion:'haste',healingPower:'abilityDamage',potency:'abilityDamage',tenacity:'armor'};
export function mergedBonusStat(stat:WeaponBonusStat):WeaponBonusStat{return MERGED_STAT[stat]??stat;}

const DISPLAY_ORDER:readonly WeaponBonusStat[]=[...new Set<WeaponBonusStat>([...WEAPON_BONUS_CURRENT_POOL,'ward','penetration','abilityDamage'])];

export function weaponBonusComparisonRows(
  current?:readonly WeaponBonusRoll[],candidate?:readonly WeaponBonusRoll[],
):WeaponBonusChange[]{
  const collect=(rolls?:readonly WeaponBonusRoll[])=>{
    const totals=new Map<WeaponBonusStat,{bps:number;source?:WeaponBonusStat}>();
    for(const roll of rolls??[]){
      const stat=mergedBonusStat(roll.stat),held=totals.get(stat);
      totals.set(stat,held?{bps:held.bps+roll.basisPoints}:{bps:roll.basisPoints,source:roll.stat});
    }
    return totals;
  };
  const before=collect(current),after=collect(candidate);
  return DISPLAY_ORDER.filter(stat=>before.has(stat)||after.has(stat)).map(stat=>{
    const beforeBps=before.get(stat)?.bps??0,afterBps=after.get(stat)?.bps??0;
    return {stat,beforeStat:before.get(stat)?.source,afterStat:after.get(stat)?.source,beforeBps,afterBps,deltaBps:afterBps-beforeBps};
  });
}

/** A missing bonus uses an em dash; present values are positive percentages. */
export function weaponBonusDisplayPercent(bps:number):string{
  return bps===0?'—':'+'+(bps/100).toFixed(1)+'%';
}

/** Numeric difference between bonus percentages (shown with % by approved UI convention), not a relative percent increase. */
export function weaponBonusDisplayDelta(bps:number):string{
  return bps===0?'—':(bps>0?'+':'−')+(Math.abs(bps)/100).toFixed(1)+'%';
}
