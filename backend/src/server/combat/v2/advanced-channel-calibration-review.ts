/** Hidden matched-trial response evidence. One advanced channel at a time.
 * No coefficient fit, live CP, or cross-role equal-power claim.
 */
import type {CombatantDefinition,CombatV2EquipmentEffects} from '../types';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import type {RatingOutcomeQA} from './role-rating-candidate-review';
export const ADVANCED_CHANNELS_QA=['accuracyPp','evasionPp','penetrationPp','wardPp','shieldStrengthPct','hexPotencyPct','abilityDamagePct','forgeHealingPowerPct','tenacityPp'] as const satisfies readonly (keyof CombatV2EquipmentEffects)[];
export type AdvancedChannelQA=typeof ADVANCED_CHANNELS_QA[number];
const definitions:Record<AdvancedChannelQA,{unit:'pp'|'percent';domain:string}> = {
 accuracyPp:{unit:'pp',domain:'hit_probability'},
 evasionPp:{unit:'pp',domain:'avoidance_probability'},
 penetrationPp:{unit:'pp',domain:'non_true_defense_penetration'},
 wardPp:{unit:'pp',domain:'magical_damage_reduction'},
 shieldStrengthPct:{unit:'percent',domain:'shield_grant_strength'},
 hexPotencyPct:{unit:'percent',domain:'shadow_arcane_nature_dot'},
 abilityDamagePct:{unit:'percent',domain:'original_direct_class_ability'},
 forgeHealingPowerPct:{unit:'percent',domain:'original_class_heal_and_hot'},
 tenacityPp:{unit:'pp',domain:'legacy_ordinary_hostile_status_duration'},
};
export type ApplicabilityQA='potentially_applicable'|'no_matching_selected_skill'|'boss_status_exempt'|'excluded_legacy';
export function advancedApplicabilityQA(channel:AdvancedChannelQA,actor:CombatantDefinition,enemies:readonly CombatantDefinition[]):ApplicabilityQA{
 if(channel==='tenacityPp')return enemies.length&&enemies.every(e=>e.boss)?'boss_status_exempt':'excluded_legacy';
 const unified=actor.tags?.includes('combat-v2-core-unified-output-v1')??false;
 // A retired stat stays retired even when the selected kit has no matching effect.
 if(unified&&(channel==='shieldStrengthPct'||channel==='hexPotencyPct'))return 'excluded_legacy';
 const effects=actor.abilities.flatMap(a=>a.effects);
 if(channel==='shieldStrengthPct'&&!effects.some(e=>e.kind==='shield'))return 'no_matching_selected_skill';
 if(channel==='hexPotencyPct'&&!effects.some(e=>e.kind==='dot'&&['shadow','arcane','nature'].includes(e.damageType??'')))return 'no_matching_selected_skill';
 if(channel==='abilityDamagePct'&&!effects.some(e=>e.kind==='damage'||(unified&&e.kind==='dot')))return 'no_matching_selected_skill';
 if(channel==='forgeHealingPowerPct'&&!effects.some(e=>e.kind==='heal'||e.kind==='hot'||(unified&&e.kind==='shield')))return 'no_matching_selected_skill';
 // Potential is deliberately not actual exposure: boss phases, capped hit
 // chance, reactive shield grants and overheal may change realized value.
 return 'potentially_applicable';
}
const metrics=['victory','partyAlive','partyHp','enemyHp','dps','healing','hpFraction','absorbed'] as const satisfies readonly (keyof RatingOutcomeQA)[];
type Trial={classId:ClassIdV2;spec:number;boss:string;arm:string;before:RatingOutcomeQA;after:RatingOutcomeQA;beforeEffects?:Readonly<CombatV2EquipmentEffects>;afterEffects?:Readonly<CombatV2EquipmentEffects>;actor:CombatantDefinition;enemies:readonly CombatantDefinition[]};
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
// Forward/reverse probes represent the same zero response; do not retain signed zero.
const round=(x:number)=>{const rounded=Math.round(x*1e6)/1e6;return rounded===0?0:rounded;};
const fail=(s:string):never=>{throw Error('eq2_advanced_calibration_'+s);};
export function observeAdvancedChannelQA(t:Trial){
 if(!CLASS_ROLES_V2[t.classId]||t.actor.role!==CLASS_ROLES_V2[t.classId]||![0,1].includes(t.spec)||!t.boss||!t.arm)return fail('identity');
 const changed=ADVANCED_CHANNELS_QA.flatMap(channel=>{
  const before=t.beforeEffects?.[channel]??0,after=t.afterEffects?.[channel]??0;
  if(!finite(before)||!finite(after)||before<0||after<0||before>1||after>1)return fail('effect_range');
  const units=round((after-before)*100);
  return units===0?[]:[{channel,units}];
 });
 if(changed.length===0)return null;
 if(changed.length!==1)return {kind:'mixed_channels' as const,channels:changed.map(c=>c.channel)};
 const {channel,units}=changed[0];
 const applicability=advancedApplicabilityQA(channel,t.actor,t.enemies);
 const outputSemantics=t.actor.tags?.includes('combat-v2-core-unified-output-v1')?'unified_core' as const:'historical' as const;
 // Both gain and loss directions are normalized to an increment of one
 // percentage point / one percent, never to a raw decimal fraction.
 const responses=Object.fromEntries(metrics.map(k=>{
  if(!finite(t.before[k])||!finite(t.after[k]))return fail('outcome');
  return [k,round((t.after[k]-t.before[k])*(k==='enemyHp'?-1:1)/units)];
 })) as Record<typeof metrics[number],number>;
 return {kind:'isolated' as const,classId:t.classId,role:CLASS_ROLES_V2[t.classId],spec:t.spec,boss:t.boss,arm:t.arm,channel,units,applicability,outputSemantics,responses};
}
export type AdvancedObservationQA=NonNullable<ReturnType<typeof observeAdvancedChannelQA>>;
const launchChannel=(channel:AdvancedChannelQA)=>!['tenacityPp','hexPotencyPct','shieldStrengthPct'].includes(channel);
const domainFor=(channel:AdvancedChannelQA,semantics:'unified_core'|'historical')=>{
 if(semantics==='unified_core'){
  if(channel==='abilityDamagePct')return 'original_direct_and_periodic_class_damage';
  if(channel==='forgeHealingPowerPct')return 'original_class_heal_hot_and_shield';
  if(!launchChannel(channel))return 'retired_launch_channel';
 }
 return definitions[channel].domain;
};
export function summarizeAdvancedChannelsQA(rows:readonly AdvancedObservationQA[]){
 const mixed=rows.filter(r=>r.kind==='mixed_channels').length;
 const isolated=rows.filter((r):r is Extract<AdvancedObservationQA,{kind:'isolated'}>=>r.kind==='isolated');
 const groups=new Map<string,typeof isolated>();
 for(const r of isolated){const k=[r.channel,r.role,r.classId,r.spec,r.boss,r.applicability,r.outputSemantics].join('|');const cell=groups.get(k)??[];cell.push(r);groups.set(k,cell);}
 const cells=[...groups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,rs])=>{
  const first=rs[0];
  const outcomes=metrics.map(metric=>{
   const values=rs.map(r=>r.responses[metric]).sort((a,b)=>a-b),mid=Math.floor(values.length/2);
   return {metric,mean:round(values.reduce((a,b)=>a+b,0)/values.length),median:round(values.length%2?values[mid]:(values[mid-1]+values[mid])/2),min:values[0],max:values[values.length-1],positive:values.filter(x=>x>0).length,negative:values.filter(x=>x<0).length,zero:values.filter(x=>x===0).length};
  });
  return {key,channel:first.channel,...definitions[first.channel],domain:domainFor(first.channel,first.outputSemantics),role:first.role,classId:first.classId,spec:first.spec,boss:first.boss,applicability:first.applicability,outputSemantics:first.outputSemantics,launchEvidenceEligible:first.outputSemantics==='unified_core'&&launchChannel(first.channel),trials:rs.length,outcomes};
 });
 return {scope:'ISOLATED_ADVANCED_CHANNEL_RESPONSE_PER_UNIT' as const,isolatedTrials:isolated.length,mixedTrialsExcluded:mixed,channels:ADVANCED_CHANNELS_QA.map(channel=>{
  const observations=isolated.filter(r=>r.channel===channel);
  const historicalTrials=observations.filter(r=>r.outputSemantics==='historical').length;
  const unifiedTrials=observations.length-historicalTrials;
  const launchEvidenceTrials=launchChannel(channel)?unifiedTrials:0;
  return {channel,unit:definitions[channel].unit,historicalDomain:domainFor(channel,'historical'),launchDomain:domainFor(channel,'unified_core'),trials:observations.length,historicalTrials,unifiedTrials,launchEvidenceTrials,launchChannel:launchChannel(channel),eligibleForLaunchValuation:launchEvidenceTrials>0};
 }),cells,cpApproved:false as const,canGateContent:false as const,releaseEnabled:false as const,
 limitations:['synthetic_gear','matched_five_percent_probes_not_full_response_curve','potential_applicability_not_event_exposure','party_absorption_not_actor_attribution','retired_tenacity_hex_and_shield_channels_historical_only','original_marginal_matrix_precedes_unified_output_semantics','no_approved_cp_coefficients'] as const};
}
