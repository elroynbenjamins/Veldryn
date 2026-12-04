/** Hidden candidate calibration ONLY. Scores are dimensionless growth
 * indices against a fixed trained reference, NOT player CP. Neither an equal
 * reference index nor an equal delta proves equivalent encounter power.
 * Do not use for matchmaking, entry requirements, rewards or live UI.
 */
import type {CombatStats,CombatV2EquipmentEffects,CombatantDefinition} from '../types';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from './equipment-affixes';
export const ROLE_RATING_REVIEW_VERSION='eq2-role-normalized-stat-index-review-v1' as const;
const keys=['maxHp','attackPower','healingPower','defense','accuracy','evasion','critChance','critMultiplier','haste'] as const satisfies readonly (keyof CombatStats)[];
type Role=typeof CLASS_ROLES_V2[ClassIdV2];
type Weights=Readonly<Record<keyof CombatStats,number>>;
const weights:Readonly<Record<Role|'balanced',Weights>>={
 // Explicit review hypotheses. Each row totals 100; no release approval.
 tank:{maxHp:27,attackPower:8,healingPower:7,defense:27,accuracy:5,evasion:10,critChance:3,critMultiplier:3,haste:10},
 damage:{maxHp:10,attackPower:28,healingPower:3,defense:8,accuracy:10,evasion:5,critChance:12,critMultiplier:12,haste:12},
 support:{maxHp:15,attackPower:8,healingPower:28,defense:12,accuracy:5,evasion:5,critChance:5,critMultiplier:5,haste:17},
 balanced:{maxHp:16,attackPower:16,healingPower:16,defense:16,accuracy:8,evasion:8,critChance:6,critMultiplier:6,haste:8},
};
const floors:Weights={maxHp:1,attackPower:1,healingPower:10,defense:1,accuracy:1,evasion:1,critChance:.05,critMultiplier:1,haste:.05};
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const round=(x:number)=>Math.round(x*1e6)/1e6;
const fail=(s:string):never=>{throw Error('eq2_role_rating_review_'+s);};
const validate=(s:CombatStats)=>{for(const k of keys)if(!finite(s[k])||s[k]<(k==='haste'?-.1:0))fail('invalid_stat:'+k);if(s.maxHp<=0)fail('invalid_hp');};
const effectKeys=['accuracyPp','evasionPp','penetrationPp','wardPp','shieldStrengthPct','hexPotencyPct','tenacityPp','abilityDamagePct','forgeHealingPowerPct'] as const satisfies readonly (keyof CombatV2EquipmentEffects)[];
export function compareRoleRatingCandidatesQA(classId:ClassIdV2,reference:CombatStats,before:CombatStats,after:CombatStats,beforeEffects?:Readonly<CombatV2EquipmentEffects>,afterEffects?:Readonly<CombatV2EquipmentEffects>){
 const role=CLASS_ROLES_V2[classId];if(!role)return fail('invalid_class');
 [reference,before,after].forEach(validate);
 const score=(s:CombatStats,w:Weights)=>{
  const raw=100+keys.reduce((n,k)=>n+w[k]*(s[k]-reference[k])/Math.max(Math.abs(reference[k]),floors[k]),0);
  if(!finite(raw))return fail('invalid_score');
  return round(raw);
 };
 const compare=(w:Weights)=>{const a=score(before,w),b=score(after,w);return {before:a,after:b,delta:round(b-a)};};
 const changedUnpriced=effectKeys.filter(k=>{const a=beforeEffects?.[k]??0,b=afterEffects?.[k]??0;if(!finite(a)||!finite(b))return fail('invalid_advanced_effect');return a!==b;});
 return {version:ROLE_RATING_REVIEW_VERSION,role,roleWeighted:compare(weights[role]),balanced:compare(weights.balanced),changedUnpriced,
  referenceScope:'same_trained_class_spec_level' as const,cpApproved:false as const,canGateContent:false as const,releaseEnabled:false as const};
}
export type RatingComparisonQA=ReturnType<typeof compareRoleRatingCandidatesQA>;
export type RatingOutcomeQA={victory:number;partyAlive:number;partyHp:number;enemyHp:number;dps:number;healing:number;hpFraction:number;absorbed:number};
export type RatingTrialQA={classId:ClassIdV2;spec:number;boss:string;arm:string;rating:RatingComparisonQA;before:RatingOutcomeQA;after:RatingOutcomeQA};
const outcomeKeys=['victory','partyAlive','partyHp','enemyHp','dps','healing','hpFraction','absorbed'] as const;
const direction=(n:number)=>Math.abs(n)<1e-6?0:n>0?1:-1;
/** Count directional agreement separately per metric. No composite utility
 * target: party damage, healing and protection trade-offs remain explicit.
 * Raw incoming damage and shield creation are not positive rewards.
 */
export function summarizeRoleRatingTrialsQA(trials:readonly RatingTrialQA[]){
 if(!trials.length)return fail('empty_trials');
 const groups=new Map<string,RatingTrialQA[]>();
 for(const t of trials){
  if(t.rating.role!==CLASS_ROLES_V2[t.classId]||t.rating.cpApproved!==false||t.rating.releaseEnabled!==false||!t.boss||!t.arm||![0,1].includes(t.spec))return fail('invalid_trial');
  for(const k of outcomeKeys)if(!finite(t.before[k])||!finite(t.after[k]))return fail('invalid_outcome');
  const key=[t.rating.role,t.classId,t.spec,t.boss].join('|');const cell=groups.get(key)??[];cell.push(t);groups.set(key,cell);
 }
 const cells=[...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,rows])=>{
  const eligible=rows.filter(t=>!t.rating.changedUnpriced.length);
  const candidates=(['roleWeighted','balanced'] as const).map(candidate=>({candidate,metrics:outcomeKeys.map(metric=>{
   let concordant=0,discordant=0,scoreTie=0,outcomeTie=0,bothTie=0;
   for(const t of eligible){
    const s=direction(t.rating[candidate].delta),o=direction((t.after[metric]-t.before[metric])*(metric==='enemyHp'?-1:1));
    if(!s&&!o)bothTie++;else if(!s)scoreTie++;else if(!o)outcomeTie++;else if(s===o)concordant++;else discordant++;
   }
   return {metric,concordant,discordant,scoreTie,outcomeTie,bothTie};
  })}));
  return {key,trials:rows.length,pricedTrials:eligible.length,unpricedTrials:rows.length-eligible.length,candidates};
 });
 return {version:ROLE_RATING_REVIEW_VERSION,comparisons:trials.length,cells,coverage:{classes:new Set(trials.map(t=>t.classId)).size,classSpecs:new Set(trials.map(t=>t.classId+'|'+t.spec)).size,bosses:new Set(trials.map(t=>t.boss)).size},scope:'MATCHED_ROLE_RATING_HYPOTHESES_ONLY' as const,cpApproved:false as const,canGateContent:false as const,releaseEnabled:false as const,
 limitations:['synthetic_gear','no_cross_role_equal_power_claim','advanced_effects_not_priced','conditional_traits_and_skill_utility_not_priced','directional_agreement_not_causal_validation'] as const};
}

/** Canonical stat inputs for later CP calibration. No guessed CP weights,
 * no independent valuation of derived evasion/healing lanes, no migration.
 * Accuracy is the additional hit-chance bonus; innate class rating remains
 * in the trained reference, not a second equipment bonus. */
export function reviewSimplifiedRatingInputsQA(actor:CombatantDefinition){
 if(process.env.NODE_ENV==='production'||actor.team!=='players'||!actor.id.startsWith('QA_PLAYER_')||!actor.tags?.includes(SIMPLIFIED_STAT_TAG_V2)||!actor.tags.includes('combat-v2-affixes-applied'))return fail('simplified_scope');
 const t=actor.combatV2?.simplifiedStatTotalsQA,e=actor.combatV2?.equipmentEffects;
 if(!t||!e||!finite(t.speed)||!finite(t.abilityPower)||t.speed<0||t.speed>1||t.abilityPower<0||t.abilityPower>1)return fail('simplified_totals');
 validate(actor.stats);
 const speed=simplifiedSpeedProjectionQA(t.speed);
 const skillSpeed=actor.combatV2?.simplifiedSkillSpeedQA??0;
 if(!finite(skillSpeed)||skillSpeed<0||skillSpeed>t.speed||!finite(e.evasionPp)||!finite(e.abilityDamagePct)||!finite(e.forgeHealingPowerPct))return fail('simplified_invalid_projection');

 if(Math.abs(e.evasionPp-speed.evasionPp)>1e-6||Math.abs((e.abilityDamagePct??0)-t.abilityPower)>1e-6||Math.abs((e.forgeHealingPowerPct??0)-t.abilityPower)>1e-6||
  e.hexPotencyPct!==0||e.shieldStrengthPct!==0||(e.tenacityPp??0)!==0)return fail('simplified_projection_mismatch');
 const values={maxHp:actor.stats.maxHp,attack:actor.stats.attackPower,defense:actor.stats.defense,
  critRate:actor.stats.critChance,critDamage:actor.stats.critMultiplier,accuracy:e.accuracyPp,
  ward:e.wardPp,penetration:e.penetrationPp,speed:speed.haste,abilityPower:t.abilityPower};
 if(Object.values(values).some(v=>!finite(v)||v<0)||[values.accuracy,values.ward,values.penetration].some(v=>v>1))return fail('simplified_invalid_stat');
 return {version:'eq2-simplified-rating-inputs-v2' as const,values,
  sourceEvidence:{nominalSpeed:t.speed,skillSpeed},
  limitations:['accuracy_is_bonus_not_universal_hit_chance','intrinsic_class_and_skill_output_requires_trained_reference','conditional_effects_and_gems_not_priced','no_approved_weights'] as const,
  cp:null,cpApproved:false as const,canGateContent:false as const,releaseEnabled:false as const};
}
