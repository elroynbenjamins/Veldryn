import {findEffectGem} from '../equipment/gems/gem-catalog-v1';
import {findEffectGemV2} from '../equipment/gems/gem-catalog-v2';
import {summarizeMixedEffectGems,type MixedEffectCopy} from '../equipment/gems/gem-mixed-effect-candidate';
import {reviewOpeningStrikeV2,reviewPredatorHitV2,type EffectTriggerInputV2,type OpeningStrikeReviewStateV2,type PredatorWindowReviewV2,type PredatorTargetReviewV2} from './v2/effect-gem-trigger-review';

/** Pure encounter trigger adapter. No ownership, mint or production authority.
 * Separate numerical channels are essential: a Mercy coefficient (overheal
 * conversion) must never be reused as a Renewal coefficient (direct healing).
 * Secondary coefficients are a conservative calibration proposal, not final balance. */
export const MERGED_EFFECT_TRIGGER_RELEASE_ENABLED=false as const;
const channelFamilies:Readonly<Record<string,readonly string[]>>={
 effect2_momentum:['effect_momentum','effect_critical_surge'],
 effect2_execution:['effect_execution'],
 effect2_predator:['effect_predator','effect_opening_strike'],
 effect2_ruin:['effect_ruin'],
 effect2_bulwark:['effect_bulwark','effect_unyielding'],
 effect2_aegis:['effect_aegis'],
 effect2_last_stand:['effect_last_stand'],
 effect2_retaliation:['effect_retaliation'],
 effect2_mercy:['effect_mercy','effect_renewal'],
 effect2_benediction:['effect_benediction','effect_shared_resolve'],
 effect2_guardians_gift:['effect_guardians_gift'],
 effect2_sustenance:['effect_sustenance'],
 effect2_cadence:['effect_battle_rhythm','effect_flow'],
 effect2_opportunist:['effect_opportunist'],
};
const round=(n:number)=>Math.round(n*1e9)/1e9;
export type MixedTriggerChannel=EffectTriggerInputV2&{
 sourceFamilyId:string;generation:1|2;calibration:'legacy'|'authored_primary'|'authored_opening'|'proposed_secondary';
};
export function buildMixedTriggerChannels(copies:readonly MixedEffectCopy[]):readonly MixedTriggerChannel[]{
 const groups=summarizeMixedEffectGems(copies);
 const channels:MixedTriggerChannel[]=[];
 for(const g of groups){
  const families=g.generation===1?[g.familyId]:channelFamilies[g.familyId];
  if(!families?.length)throw Error('missing_merged_trigger_channels');
  const modern=g.generation===2?findEffectGemV2(g.familyId):undefined;
  const primary=findEffectGem(families[0]);
  if(!primary||modern&&(modern.mergedFrom.length!==families.length||families.some(f=>!modern.mergedFrom.includes(f))))
   throw Error('merged_trigger_catalog_mismatch');
  for(const [index,familyId] of families.entries()){
   const legacy=findEffectGem(familyId);
   if(!legacy)throw Error('unknown_trigger_channel');
   const calibration=g.generation===1?'legacy':index===0?'authored_primary':
    g.familyId==='effect2_predator'?'authored_opening':'proposed_secondary';
   const totalValue=calibration==='proposed_secondary'?round(g.effects.reduce((sum,c)=>{
    const grade=c.identity.grade;
    // Keep distinct units; scale the secondary baseline by the same
    // proportional change as the primary, capped at its legacy magnitude.
    const factor=Math.min(1,modern!.values[grade]/primary.values[grade]);
    return sum+legacy.values[grade]*factor*c.rollPercent/100;
   },0)):g.totalValue;
   if(!Number.isFinite(totalValue)||totalValue<=0||channels.some(c=>c.familyId===familyId))
    throw Error('invalid_merged_trigger_channel');
   channels.push({sourceFamilyId:g.familyId,generation:g.generation,calibration,
    familyId,totalValue,copies:g.resonance,resonance:g.resonance,runtimeEnabled:false});
  }
 }
 return channels;
}
/** Predator uses its authored 20% first-hit window, not V1's 25%.
 * Opening Strike and eligible-target bonuses are separate additive channels. */
export function reviewMergedPredatorHit(channels:readonly MixedTriggerChannel[],target:PredatorTargetReviewV2,
 now:number,windows:readonly PredatorWindowReviewV2[],openingState:OpeningStrikeReviewStateV2|null,
 successful:boolean,eligibleDamage:boolean,flaggedBossPhase=false){
 const predator=channels.find(c=>c.familyId==='effect_predator'&&c.sourceFamilyId==='effect2_predator');
 const opening=channels.find(c=>c.familyId==='effect_opening_strike'&&c.sourceFamilyId==='effect2_predator');
 if(!predator||!opening||predator.resonance!==opening.resonance)throw Error('missing_merged_predator_channels');
 const p=reviewPredatorHitV2(predator,target,now,windows,successful&&eligibleDamage);
 const o=reviewOpeningStrikeV2(opening,now,openingState,flaggedBossPhase,eligibleDamage);
 return {bonus:eligibleDamage?round((p.eligible?predator.totalValue*(p.boosted?1.2:1):0)+o.bonus):0,
  windows:p.windows,openingState:o.state,releaseEnabled:false as const};
}
