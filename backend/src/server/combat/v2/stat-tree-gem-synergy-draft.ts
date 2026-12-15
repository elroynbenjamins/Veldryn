/** Gem-neutral reconciliation seam for the private mastery review.
 * Based on the actual reviewed Gem 2.0 output contract (PR #2627).
 * Inputs are RESOLVED server outputs for this exact actor/target/action/phase,
 * never item roll percentages, grade, resonance, client values or gem copies.
 * This module grants no gem ownership and does not advance either proc runtime.
 * Existing gem output is preserved, including when it exceeds a candidate cap.
 */
import {TALENT_CHANNEL_CAPS as C,talentSynergyTotalDraft,type TalentContributionDraft} from './stat-tree-talent-synergy-draft';

export const GEM_TALENT_BUDGET_VERSION='gem-talent-budget-draft-20261215' as const;
export type SharedFractionChannelDraft='outgoing_damage'|'stacking_speed'|'missing_hp_heal_multiplier'|'armor_to_shield_multiplier';
const finite=(n:number)=>Number.isFinite(n)&&n>=0;
const assertFraction=(n:number):number=>{
 if(!finite(n))throw Error('gem_talent_budget_invalid_fraction');
 return n;
};
export function resolvedGemAdditiveDraft(rows:readonly {fraction:number}[]):number{
 // Runtime may return multiple legitimate recipients/casters of one family.
 // Do not deduplicate by family or infer copy counts from these outputs.
 const amount=rows.reduce((n,r)=>n+assertFraction(r.fraction),0);
 return assertFraction(amount);
}
export function resolvedGemReductionDraft(rows:readonly {fraction:number}[]):number{
 // The reviewed engine applies each incoming reduction multiplicatively.
 return 1-rows.reduce((remaining,r)=>remaining*(1-Math.min(1,assertFraction(r.fraction))),1);
}
/** Convert an existing support multiplier (1 + resolved fraction) to the
 * appropriate budget unit. The multiplier is not the fraction itself. */
export function resolvedGemSupportDraft(multiplier:number):number{
 if(!finite(multiplier)||multiplier<1)throw Error('gem_talent_budget_invalid_support_multiplier');
 return multiplier-1;
}
/** For positive output, preserve the original gem multiplier. Apply only
 * enough incremental talent multiplier to hit the additive combined budget.
 * Example: gem +12%, desired talent +15%, budget 25% -> total +25%;
 * incremental multiplier 1.25/1.12, not 1.13 (which would exceed the cap).
 */
export function reconcileGemTalentPositiveDraft(channel:SharedFractionChannelDraft,rows:readonly TalentContributionDraft[],gemFraction=0,cap:number=C[channel]){
 assertFraction(gemFraction);assertFraction(cap);
 const talent=talentSynergyTotalDraft(rows,cap,gemFraction);
 const combined=gemFraction+talent;
 return {gemFraction,talentFraction:talent,combinedFraction:combined,incrementalMultiplier:(1+combined)/(1+gemFraction)};
}
/** Direct/periodic damage use ONE actual hit's budget, not independent
 * multiplicative caps on periodic and generic damage. */
export function reconcileGemTalentDamageDraft(rows:readonly TalentContributionDraft[],gemFraction=0,periodic=false){
 return reconcileGemTalentPositiveDraft('outgoing_damage',rows,gemFraction,periodic?C.ramping_periodic_damage:C.outgoing_damage);
}
/** Preserve the gem engine's multiplicative reduction. Apply an incremental
 * reduction to remaining damage, so the final combined reduction is bounded
 * in original-damage units rather than subtracting two percentages twice. */
export function reconcileGemTalentReductionDraft(rows:readonly TalentContributionDraft[],gemReduction=0){
 assertFraction(gemReduction);if(gemReduction>1)throw Error('gem_talent_budget_invalid_reduction');
 const talent=talentSynergyTotalDraft(rows,C.damage_reduction,gemReduction);
 const combined=gemReduction+talent;
 return {gemFraction:gemReduction,talentFraction:talent,combinedFraction:combined,
  remainingMultiplier:gemReduction===1?1:(1-combined)/(1-gemReduction)};
}
/** Only *secondary* shield/health output in HP units is comparable here.
 * Do not pass an Aegis-owned full native shield: it includes original output,
 * not merely a gem-created bonus. Call with resolved bonus-only segments.
 * Active shield ownership/expiry must remain in its original ledger.
 */
export function reconcileGemTalentSecondaryDraft(channel:'secondary_shield'|'secondary_heal',rows:readonly TalentContributionDraft[],recipientMaxHp:number,verifiedGemBonusHp=0){
 if(!finite(recipientMaxHp)||recipientMaxHp<=0)throw Error('gem_talent_budget_invalid_max_hp');
 assertFraction(verifiedGemBonusHp);
 const cap=recipientMaxHp*C[channel];
 const talentHp=talentSynergyTotalDraft(rows,cap,verifiedGemBonusHp);
 return {gemHp:verifiedGemBonusHp,talentHp,combinedHp:verifiedGemBonusHp+talentHp,capHp:cap};
}
