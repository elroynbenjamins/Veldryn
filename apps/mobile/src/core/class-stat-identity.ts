import type {ClassId} from './types';

/**
 * Long-term Attack share of an equally split Attack/Defense equipment budget.
 * These are role-identity targets, NOT caps on a player's resulting stats.
 * Stat gems, set multipliers, class training and other specializations still
 * apply after this equipment conversion.
 */
export const CLASS_EQUIPMENT_ATTACK_SHARE:Readonly<Record<ClassId,number>>=Object.freeze({
  IRONWARDEN:.45,
  BASTION:.40,
  DREADGUARD:.50,
  WAYFINDER:.60,
  RAVAGER:.65,
  HEXWEAVER:.60,
  KNIFE_DANCER:.65,
  DAWNKEEPER:.45,
  STONECALLER:.55,
});

/**
 * Apply class identity to the equipped Attack + Defense budget without
 * creating or deleting stat points. Unlike enforcing a fixed final ratio,
 * this preserves meaningful offensive/defensive gear choices. A portion of
 * each class's less-favored primary stat turns into its favored stat instead
 * of enforcing a fixed final ratio or making gear upgrades reduce other stats.
 *
 * Call once on the aggregate flat equipment and novice set bonuses, before
 * gem, set, class-skill or permanent multipliers. Base character stats
 * remain untouched, and the conversion is never written to saved equipment.
 */
export function classWeightedGearStats(classId:ClassId,attack:number,defense:number){
  const gearAttack=Math.max(0,Number.isFinite(attack)?attack:0);
  const gearDefense=Math.max(0,Number.isFinite(defense)?defense:0);
  const total=gearAttack+gearDefense;
  if(total<=0)return {attack:0,defense:0};
  const share=CLASS_EQUIPMENT_ATTACK_SHARE[classId];
  // An equal Attack/Defense gear budget maps to the target ratio, but each
  // source stat contributes independently. Equipping an Attack item must
  // never LOWER Defense (and vice versa), unlike ratio-normalized weighting.
  // Defensive classes convert a little flat gear Attack into Defense;
  // offensive classes convert some flat gear Defense into Attack.
  const convertedAttack=share>=.5
    ?gearAttack+gearDefense*(2*share-1)
    :gearAttack*(2*share);
  return {attack:convertedAttack,defense:total-convertedAttack};
}
/**
 * Per-class combat scaling. This replaces the single global
 * `attack*1.5 + defense*.8 + hp*.08` formula, under which Attack was the only
 * real throughput stat for every class -- Tanks included, even though Tank gear,
 * Tank base stats and Tank mastery all point at Defense and HP.
 *
 * One share vector per class, projected three ways:
 *  - `offense` an Attack-scale value used wherever player damage reads Attack
 *              directly (damage-driven regional hunts, story-boss strikes)
 *  - `power`   the derived Power stat (legacy timer hunts, story-boss strikes)
 *  - `rating`  Combat Power's primary-stat term, so the displayed rating values
 *              the stats a class actually fights with
 *
 * The form is MULTIPLICATIVE, not a weighted sum:
 *
 *   value = attack * valueAtReference
 *         * (defense/attack / referenceDefensePerAttack) ^ defenseShare
 *         * (hp/attack      / referenceHpPerAttack)      ^ hpShare
 *
 * so the shares are ELASTICITIES: each is d(ln value)/d(ln stat) at every stat
 * spread, and because they sum to 1 a uniform gear upgrade raises throughput
 * proportionally for every class. The reference spread is the Defense/Attack and
 * HP/Attack a class actually wears in regional gear, measured across King's Road,
 * Sunscar, Frostmarch and Ashlands; at that spread every projection reproduces
 * today's number exactly, so this is a re-attribution of where throughput comes
 * from rather than a buff. What changes is the DERIVATIVE: a Tank stacking Defense
 * or HP now gains damage, and Guardcraft / Warding mastery -- which grants Defense
 * and Ward and never Attack -- finally moves its owner's damage at all.
 *
 * Why multiplicative, and not the weighted sum this started as: a linear vector
 * normalized at one spread necessarily MIS-weights at any other spread, and the
 * error grows linearly with the mismatch. Equipment 2.0 outfits carry 2-3.5x the
 * HP per point of Attack that regional hunt gear does, which inflated a linear
 * Support's raw boss offense by about 1.7x and a Tank's by 1.5-1.9x -- damage the
 * per-boss `resilience` divisors then had to cancel, which distorted the fights
 * instead of merely rescaling them, and left several win bands with no margin.
 * Under this form the same mismatch costs 1.07-1.24x for Supports and 1.34-1.61x
 * for Tanks, and the response to any FUTURE gear shift is sublinear: a doubling of
 * HP per point of Attack moves throughput by 2^hpShare, not by 2. Role identity is
 * therefore a property of the class, not of whichever gear paradigm is current.
 *
 * Damage classes are deliberately absent from the seed table: they keep Attack as
 * their scaling stat, so `offense` is exactly Attack and `power` and `rating` are
 * exactly the legacy formulas, leaving their simulations unchanged.
 *
 * Supports draw .55 of their throughput from Defense and HP, the same as the
 * Tanks: Dawnkeeper .45/.25/.30 and Stonecaller .45/.20/.35. Their third scaling
 * axis is ability power, which cannot live in this vector: `abilityDamage` is a
 * 0..0.5 FRACTION from set bonuses and gear rolls, not a flat Attack-scale stat,
 * and it already multiplies output through `classSkillDamageShare` in game.ts.
 * Weighting it here would be dimensionally wrong and would double-count. That axis
 * is carried instead by raised `damageShare` values in FALLEN_KNIGHT_SKILL_KITS
 * (Dawnkeeper .06 -> .18, Stonecaller .12 -> .26), which is what decides how much
 * of a class's output flows through skill strikes and so what Ability Damage is
 * worth to it: maxing it is worth 4.7% and 9.5% of output against the Fallen
 * Knight, from 1.6% and 4.5%. See story-boss.ts.
 *
 * Tanks and Supports used to reach the ordinary-hunt role band through a flat
 * `soloHuntDamageMultiplier` (Ironwarden 1.85, Bastion 1.90, Dreadguard 1.60,
 * Dawnkeeper 1.22, Stonecaller 1.04) applied AFTER the hunt formula subtracted
 * monster armour. Those multipliers are now 1 and the conversion is the mechanism
 * instead. Because offense enters `huntBasePlayerHit` BEFORE that subtraction,
 * `offenseAtReference` is not the old multiplier: it solves
 * (A*1.35 - mDef*.45)*M == (K*A*1.35 - mDef*.45) for K, averaged over the four
 * regions the role band is measured in. Scaling inside the armour term is also the
 * better model -- real offense should overcome armour, not be taxed by it twice --
 * so these constants reproduce today's hunt output, not today's arithmetic.
 * Re-solve them with tests/zz style probes if the hunt formula changes.
 */
export const LEGACY_POWER_WEIGHTS=Object.freeze({attack:1.5,defense:.8,hp:.08});
/** Combat Power rating's primary-stat weights before per-class scaling. */
export const LEGACY_RATING_WEIGHTS=Object.freeze({attack:18,defense:11,hp:.7});

export interface ClassCombatScaling{
  /**
   * Elasticities with respect to Attack, Defense and HP. They sum to 1, so a
   * uniform gear upgrade raises throughput by the same proportion for every
   * class, and each entry is literally d(ln throughput)/d(ln stat) at EVERY
   * stat spread -- not only at the reference one.
   */
  readonly shares:readonly [number,number,number];
  /** The stat spread at which the projections reproduce the legacy values exactly. */
  readonly reference:{readonly defensePerAttack:number;readonly hpPerAttack:number};
  /** True when this class uses the per-class form; false keeps the legacy Attack-led formula. */
  readonly scaled:boolean;
  /** Throughput per point of Attack at the reference spread, on the Attack scale. */
  readonly offenseAtReference:number;
  /** Legacy Power per point of Attack at the reference spread. */
  readonly powerAtReference:number;
  /** Legacy Combat Power rating per point of Attack at the reference spread. */
  readonly ratingAtReference:number;
}
interface ClassScalingSeed{
  readonly shares:readonly [number,number,number];
  readonly defensePerAttack:number;
  readonly hpPerAttack:number;
  readonly offenseAtReference:number;
}
/** Tank and Support seeds. Shares are Attack / Defense / HP and must sum to 1. */
const CLASS_SCALING_SEEDS:Readonly<Partial<Record<ClassId,ClassScalingSeed>>>=Object.freeze({
  IRONWARDEN:{shares:[.30,.40,.30],defensePerAttack:2.23203,hpPerAttack:6.20063,offenseAtReference:1.638},
  BASTION:{shares:[.28,.42,.30],defensePerAttack:2.40045,hpPerAttack:5.68820,offenseAtReference:1.676},
  DREADGUARD:{shares:[.40,.33,.27],defensePerAttack:1.73350,hpPerAttack:5.51310,offenseAtReference:1.466},
  DAWNKEEPER:{shares:[.45,.25,.30],defensePerAttack:1.50975,hpPerAttack:4.03345,offenseAtReference:1.170},
  STONECALLER:{shares:[.45,.20,.35],defensePerAttack:.99013,hpPerAttack:3.58745,offenseAtReference:1.033},
});
const ATTACK_SCALED:ClassCombatScaling=Object.freeze({
  shares:[1,0,0] as const,
  reference:Object.freeze({defensePerAttack:0,hpPerAttack:0}),
  scaled:false,
  offenseAtReference:1,
  powerAtReference:0,
  ratingAtReference:0,
});
export const CLASS_COMBAT_SCALING:Readonly<Record<ClassId,ClassCombatScaling>>=Object.freeze(
  Object.fromEntries((Object.keys(CLASS_EQUIPMENT_ATTACK_SHARE) as ClassId[]).map(id=>{
    const seed=CLASS_SCALING_SEEDS[id];
    if(!seed)return [id,ATTACK_SCALED];
    // Today's value per point of Attack at this class's reference spread; the
    // projections reproduce it exactly there, so nothing moves at reference.
    const atReference=(w:{attack:number;defense:number;hp:number})=>
      w.attack+w.defense*seed.defensePerAttack+w.hp*seed.hpPerAttack;
    return [id,Object.freeze({
      shares:seed.shares,
      reference:Object.freeze({defensePerAttack:seed.defensePerAttack,hpPerAttack:seed.hpPerAttack}),
      scaled:true,
      offenseAtReference:seed.offenseAtReference,
      powerAtReference:atReference(LEGACY_POWER_WEIGHTS),
      ratingAtReference:atReference(LEGACY_RATING_WEIGHTS),
    })];
  })) as Record<ClassId,ClassCombatScaling>,
);
const nonNegative=(value:number)=>Number.isFinite(value)?Math.max(0,value):0;
const applyWeights=(w:{attack:number;defense:number;hp:number},attack:number,defense:number,hp:number)=>
  w.attack*nonNegative(attack)+w.defense*nonNegative(defense)+w.hp*nonNegative(hp);
/**
 * Keeps a degenerate stat ratio out of Math.pow without flattening real builds:
 * the smallest Defense/Attack any class reaches in gear is above .1, so this only
 * bites on zeroed or corrupt stats, where it yields a small finite number.
 */
const MIN_RATIO=1e-4;
/**
 * The multiplicative part of the per-class projection: 1 at the reference spread,
 * above it when the class carries more Defense/HP per point of Attack than its
 * reference, below it when less.
 */
function scalingFactor(scaling:ClassCombatScaling,attack:number,defense:number,hp:number):number{
  const a=nonNegative(attack);
  if(a<=0)return 0;
  const [,defenseShare,hpShare]=scaling.shares;
  const defenseRatio=Math.max(nonNegative(defense)/a,MIN_RATIO)/scaling.reference.defensePerAttack;
  const hpRatio=Math.max(nonNegative(hp)/a,MIN_RATIO)/scaling.reference.hpPerAttack;
  return Math.pow(defenseRatio,defenseShare)*Math.pow(hpRatio,hpShare);
}
const project=(scaling:ClassCombatScaling,perAttack:number,attack:number,defense:number,hp:number)=>{
  const value=nonNegative(attack)*perAttack*scalingFactor(scaling,attack,defense,hp);
  return Number.isFinite(value)?Math.max(0,value):0;
};
/**
 * Attack-scale throughput for this class. Equal to Attack for Damage classes;
 * for Tanks and Supports a Defense/HP-led blend on the same scale. Use this
 * wherever player damage output used to read Attack directly.
 */
export function classScaledOffense(classId:ClassId,attack:number,defense:number,hp:number):number{
  const scaling=CLASS_COMBAT_SCALING[classId];
  if(!scaling?.scaled)return nonNegative(attack);
  return project(scaling,scaling.offenseAtReference,attack,defense,hp);
}
/** Combat Power's primary-stat term, per class. Unchanged at the reference spread. */
export function classScaledRating(classId:ClassId,attack:number,defense:number,hp:number):number{
  const scaling=CLASS_COMBAT_SCALING[classId];
  if(!scaling?.scaled)return applyWeights(LEGACY_RATING_WEIGHTS,attack,defense,hp);
  return project(scaling,scaling.ratingAtReference,attack,defense,hp);
}
/** The derived Power stat's stat-dependent term, per class. Excludes the level term. */
export function classScaledPower(classId:ClassId,attack:number,defense:number,hp:number):number{
  const scaling=CLASS_COMBAT_SCALING[classId];
  if(!scaling?.scaled)return applyWeights(LEGACY_POWER_WEIGHTS,attack,defense,hp);
  return project(scaling,scaling.powerAtReference,attack,defense,hp);
}
