import type {GatheringToolDef} from '../content/gathering-tools';
import {GATHERING_TOOL_RARITY_OFFSETS,GATHERING_TOOL_MAX_EFFECTIVE_REDUCTION,gatheringToolBaseReduction,gatheringToolQualityMultiplier,gatheringToolBonusBasisPoints,gatheringToolCombinedReduction,gatheringToolRawReduction} from './gathering-tool-rolls';
import type {CraftedGatheringTool} from './gathering-tool-rolls';
import type {gatheringToolEffects} from './gathering-tools';

/** Presentation-only breakdown: this mirrors the actual tier contribution
 * without suggesting that individual speed affixes add percentage points.
 * A legacy untracked tool stays at Rare/Q50 with no rolled bonus. */
export function gatheringToolContribution(tool:Pick<GatheringToolDef,'actionTimeMultiplier'>,copy?:CraftedGatheringTool){
 const basePercent=(1-tool.actionTimeMultiplier)*100;
 const adjustedBasePercent=gatheringToolBaseReduction(1-tool.actionTimeMultiplier,copy)*100;
 const rarityOffset=copy?(GATHERING_TOOL_RARITY_OFFSETS[copy.rarity]??0):0;
 const qualityMultiplier=gatheringToolQualityMultiplier(copy?.quality??50);
 return {
  basePercent,
  adjustedBasePercent,
  rarityAdjustmentPercent:rarityOffset*100,
  qualityAdjustmentPercent:basePercent*(qualityMultiplier-1),
  speedRollPercent:copy?.bonus.stat==='speed'?gatheringToolBonusBasisPoints(copy)/100:0,
  rarityRollPercent:copy?.bonus.stat==='rarity'?gatheringToolBonusBasisPoints(copy)/100:0,
  skillXpRollPercent:copy?.bonus.stat==='xp'?gatheringToolBonusBasisPoints(copy)/100:0,
  legacy:!copy,
 };
}
export function gatheringToolTotalBreakdown(effects:ReturnType<typeof gatheringToolEffects>){
 // The tier sum is additive; speed rolls apply to the remaining action time.
 // The combined raw reduction is capped first, then diminishing returns apply.
 const rawTierPercent=Math.max(0,effects.baseReduction*100);
 const cappedTierPercent=gatheringToolRawReduction(effects.baseReduction)*100;
 const rawCombinedPercent=gatheringToolRawReduction(effects.baseReduction,1-effects.rolledSpeedReduction)*100;
 const effectiveTierPercent=gatheringToolCombinedReduction(effects.baseReduction)*100;
 const effectivePercent=Math.max(0,effects.effectiveReduction*100);
 return {
  rawTierPercent,cappedTierPercent,rawCombinedPercent,effectiveTierPercent,effectivePercent,
  speedRollGainPoints:Math.max(0,effectivePercent-effectiveTierPercent),
  capped:rawCombinedPercent>=GATHERING_TOOL_MAX_EFFECTIVE_REDUCTION*100-1e-9,
  rarityChanceRelativePercent:(effects.rarityChanceMultiplier-1)*100,
  skillXpRelativePercent:(effects.skillXpMultiplier-1)*100,
 };
}
export function gatheringToolPercent(value:number){
 return (Math.round(value*10)/10).toFixed(1);
}
