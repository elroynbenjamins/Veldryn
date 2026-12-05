import type {GameState} from './types';
import {combatCompanionUiModels} from './combat-companions';
import {companionEconomy,companionView} from './companion-runtime';

export interface CompanionAttentionSummary{
 total:number;
 hasAttention:boolean;
 expeditionClaims:number;
 bondRewards:number;
 ascensions:number;
 sanctuaryClaims:number;
 codexClaims:number;
 monthlyTrialClaims:number;
 weeklyCompanionClaims?:number;
 recentUnlocks:number;
}

function affordable(economy:ReturnType<typeof companionEconomy>,cost:{gold:number;companionEssence:number;bondstones?:number;materialId?:string;materialQuantity?:number}){
 return economy.gold>=cost.gold
  &&economy.companionEssence>=cost.companionEssence
  &&economy.bondstones>=(cost.bondstones??0)
  &&(!cost.materialId||(economy.materials[cost.materialId]??0)>=(cost.materialQuantity??0));
}

/** Player-facing companion attention only. This never mutates or grants rewards. */
export function companionAttentionSummary(state:GameState,now:number):CompanionAttentionSummary{
 const view=companionView(state,now),claims=new Set(state.account.companionBondRewardClaims??[]);
 const expeditionClaims=view.assignments.filter(row=>row.status==='completed').length;
 let bondRewards=0,ascensions=0,recentUnlocks=0;
 const ids=state.account.unlockedCombatCompanionIds??[],models=combatCompanionUiModels(state,ids);
 let economy:ReturnType<typeof companionEconomy>|undefined;
 for(const [index,id] of ids.entries()){
  const progress=state.account.combatCompanionProgress?.[id],model=models[index];
  if(!progress||!model)continue;
  for(const level of [2,4,6,8] as const)if(progress.bondLevel>=level&&!claims.has(id+':'+level))bondRewards++;
  if(model.nextAscensionCost&&affordable(economy??(economy=companionEconomy(state)),model.nextAscensionCost))ascensions++;
  if(progress.obtainedAtMs!==undefined&&now-progress.obtainedAtMs>=0&&now-progress.obtainedAtMs<5*60_000)recentUnlocks++;
 }
 const sanctuary=state.account.companionSanctuary;
 const sanctuaryClaims=(sanctuary?.trainingGroundLevel&&sanctuary.lastTrainingClaimAtMs!==undefined&&now-sanctuary.lastTrainingClaimAtMs>=86_400_000?1:0)
  +(sanctuary?.essenceBasinLevel&&sanctuary.lastEssenceClaimAtMs!==undefined&&now-sanctuary.lastEssenceClaimAtMs>=7*86_400_000?1:0);
 const codexClaims=view.codex.milestones.filter(row=>row.complete&&!row.claimed).length;
 const monthlyTrialClaims=0; // compatibility field; retired claims are settled by migration
 const weeklyCompanionClaims=view.weekly.definitions.filter(def=>view.proving.state.completedIds.includes(def.id)&&!view.proving.state.claimedIds.includes(def.id)).length;
 // Ascension is optional progression, not a claimable reward. Never keep the
 // Account / Companion urgent badge lit simply because a tier is available.
 const total=expeditionClaims+bondRewards+sanctuaryClaims+codexClaims+weeklyCompanionClaims+recentUnlocks;
 return {total,hasAttention:total>0,expeditionClaims,bondRewards,ascensions,sanctuaryClaims,codexClaims,monthlyTrialClaims,weeklyCompanionClaims,recentUnlocks};
}

export function companionAttentionLabels(summary:CompanionAttentionSummary){
 return [
  summary.expeditionClaims?summary.expeditionClaims+' expedition'+(summary.expeditionClaims===1?'':'s')+' ready':undefined,
  summary.bondRewards?summary.bondRewards+' Bond reward'+(summary.bondRewards===1?'':'s'):undefined,
  summary.sanctuaryClaims?summary.sanctuaryClaims+' Sanctuary claim'+(summary.sanctuaryClaims===1?'':'s'):undefined,
  summary.codexClaims?summary.codexClaims+' Codex reward'+(summary.codexClaims===1?'':'s'):undefined,
  summary.weeklyCompanionClaims?summary.weeklyCompanionClaims+' weekly companion reward'+(summary.weeklyCompanionClaims===1?'':'s'):undefined,
  summary.recentUnlocks?summary.recentUnlocks+' new companion'+(summary.recentUnlocks===1?'':'s'):undefined,
 ].filter((value):value is string=>!!value);
}
