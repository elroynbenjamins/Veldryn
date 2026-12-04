/** Hidden candidate arithmetic for Swift and Potent. No engine authority.
 * Catalogue IDs and magnitudes remain unchanged. Unit conversion and
 * authored-output scope need explicit migration/runtime approval. */
import type {reviewFrozenForgeSocketsV2} from './frozen-forge-socket-review';
import {FORGE_SOCKET_MECHANICS_REVIEW_V2} from './frozen-forge-socket-review';
import {findSimplifiedStatGemV2,SIMPLIFIED_GEM_POLICY_V2,SIMPLIFIED_RETIRED_STAT_GEMS_V2} from '../../equipment/gems/gem-catalog-v2-review';
import {simplifiedSpeedProjectionQA} from './equipment-affixes';
import {SOCKET_CAP_GENTLE_V2,diminishingSocketContributionV2,inspectSocketStackingCapReviewV2} from './socket-stacking-cap-review';

export const UTILITY_GEM_REVIEW_V2='swift-additive-potent-authored-output-20261126' as const;
const round=(n:number)=>Math.round(n*1e9)/1e9;
export function reviewUtilityGemSemanticsV2(projection:ReturnType<typeof reviewFrozenForgeSocketsV2>){
 if(projection.mechanicsReview!==FORGE_SOCKET_MECHANICS_REVIEW_V2||
   projection.canExecuteCombat!==false||projection.cpApproved!==false||projection.releaseEnabled!==false)
  throw Error('utility_gem_review_scope');
 // Reuse the complete same-unit source validation before reinterpreting
 // the two legacy units in a separate candidate, never in the ledger.
 const report=inspectSocketStackingCapReviewV2(projection,SOCKET_CAP_GENTLE_V2);
 const swift=report.channels.find(c=>c.key==='haste:percent')!.gem;
 const potent=report.channels.find(c=>c.key==='potency:percent')!.gem;
 const raw=(id:string)=>round(projection.forgeEvidence.affixSources.filter(a=>a.id===id).reduce((n,a)=>n+a.value,0));
 const base=projection.forgeEvidence.stages.afterFrozenBase;
 if(!Number.isFinite(base.haste)||base.haste<0)throw Error('utility_gem_review_base_haste');
 // Candidate reinterprets Swift as additive points, and combines it
 // with existing additive gear Haste before applying the approved curve.
 const hasteAffix=raw('haste_pp');
 const hasteBase=round(diminishingSocketContributionV2('haste:percent',hasteAffix,SOCKET_CAP_GENTLE_V2));
 const hasteCombined=round(diminishingSocketContributionV2('haste:percent',round(hasteAffix+swift),SOCKET_CAP_GENTLE_V2));
 const haste={base:base.haste,affix:hasteAffix,gem:swift,raw:round(hasteAffix+swift),
  effective:hasteCombined,incrementalGem:round(hasteCombined-hasteBase),
  projectedHaste:round(base.haste+hasteCombined),
  baselineHaste:round(base.haste+hasteBase),
  historicalRelativeGem:round(base.haste*swift)};
 // Potent applies once to each qualifying authored output. The existing
 // direct, heal-only, barrier and eligible hex affixes remain distinct
 // lanes. Use the same candidate knee for generic authored output; this
 // is a comparison decision, not a finalized shield/DoT cap contract.
 const channel=(scope:string,affix:number)=>{
  const prior=round(diminishingSocketContributionV2('potency:percent',affix,SOCKET_CAP_GENTLE_V2));
  const effective=round(diminishingSocketContributionV2('potency:percent',round(affix+potent),SOCKET_CAP_GENTLE_V2));
  return {scope,affix,gem:potent,raw:round(affix+potent),effective,
   baseline:prior,incrementalGem:round(effective-prior)};
 };
 const potency=[
  channel('authored_direct_damage',raw('ability_damage_pct')),
  channel('authored_nonhex_periodic_damage',0),
  channel('authored_hex_periodic_damage',raw('hex_potency_pct')),
  channel('authored_direct_or_periodic_healing',raw('forge_healing_power_pct')),
  channel('authored_barrier',raw('shield_strength_pct')),
 ];
 // Class-healing affix changes the underlying healing stat, not the
 // output modifier. Do not silently add it to or price it as Potent.
 return {scope:'UTILITY_GEM_SEMANTICS_REVIEW_ONLY' as const,version:UTILITY_GEM_REVIEW_V2,
  sourceDigest:projection.digest,haste,potency,
  excluded:['basic_attacks','companion_actions','trait_or_gem_procs','lifesteal','status_duration','buff_magnitude','crowd_control'],
  requiresMigrationApproval:true as const,canExecuteCombat:false as const,
  cpApproved:false as const,releaseEnabled:false as const};
}

/** Explicit review of a verified historical socket source under the new
 * stat policy. No ownership migration or live socket activation. Retired
 * families stay blocked, rather than silently exchanging existing gems. */
export function reviewSimplifiedSocketSourcesQA(projection:ReturnType<typeof reviewFrozenForgeSocketsV2>,equipment:{speed:number;abilityPower:number}){
 if(process.env.NODE_ENV==='production')throw Error('simplified_socket_qa_disabled');
 // Existing verifier checks worn copies, unique stat sockets and raw units.
 inspectSocketStackingCapReviewV2(projection,SOCKET_CAP_GENTLE_V2);
 if(![equipment.speed,equipment.abilityPower].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('simplified_socket_equipment_totals');
 const sources:{instanceId:string;gemId:string;stat:NonNullable<ReturnType<typeof findSimplifiedStatGemV2>>['stat'];value:number;unit:'percentage_points'|'relative_percent'}[]=[];
 const retired:{instanceId:string;gemId:string;reason:'explicit_migration_required'}[]=[];
 for(const row of projection.gemSources){
  const match=/^gem:([a-z0-9_]+):g([1-5])$/.exec(row.gemId);
  if(!match||Number(match[2])!==row.grade||!Number.isFinite(row.rollPercent)||row.rollPercent<=0)throw Error('simplified_socket_identity');
  if(SIMPLIFIED_RETIRED_STAT_GEMS_V2.includes(match[1])){retired.push({instanceId:row.instanceId,gemId:row.gemId,reason:'explicit_migration_required'});continue;}
  const def=findSimplifiedStatGemV2(match[1]);
  if(!def)throw Error('simplified_socket_missing_family');
  const value=round(def.values[row.grade]*row.rollPercent/100);
  if(value!==row.fraction)throw Error('simplified_socket_source_mismatch');
  sources.push({instanceId:row.instanceId,gemId:row.gemId,stat:def.stat,value,unit:def.unit});
 }
 const totals=Object.fromEntries([...new Set(sources.map(r=>r.stat))].map(stat=>[stat,round(sources.filter(r=>r.stat===stat).reduce((n,r)=>n+r.value,0))]));
 const speedRaw=round(equipment.speed+(totals.speed_pp??0));
 const abilityPower=round(equipment.abilityPower+(totals.ability_power_pct??0));
 if(abilityPower>1)throw Error('simplified_socket_output_cap');
 const speed=simplifiedSpeedProjectionQA(speedRaw);
 return {policy:SIMPLIFIED_GEM_POLICY_V2,sourceDigest:projection.digest,sources,retired,totals,
  speed:{raw:speedRaw,...speed},abilityPower,
  derivedOutput:{abilityDamagePct:abilityPower,forgeHealingPowerPct:abilityPower},
  canApplyStats:false as const,canExecuteCombat:false as const,cpApproved:false as const,releaseEnabled:false as const};
}
