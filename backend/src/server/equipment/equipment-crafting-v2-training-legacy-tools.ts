/** Legacy tool effect compatibility, using the existing mobile/shared
 * formula verbatim. Read-only evidence; never creates or re-rolls a copy.
 * A trusted persisted save is necessary but not sufficient for live grants:
 * receipt/escrow/cutover authority is still required by the production service.
 */
import {gatheringToolEffects} from '../../../../apps/mobile/src/core/gathering-tools';
import {validateGatheringToolRoll,GATHERING_TOOL_RARITY_OFFSETS,clampGatheringActionSeconds} from '../../../../apps/mobile/src/core/gathering-tool-rolls';
import type {GameState,GatheringSkillId} from '../../../../apps/mobile/src/core/types';
import {inspectOwnedTrainingTools} from './equipment-crafting-v2-training-owned-stock';
type Row=Parameters<typeof inspectOwnedTrainingTools>[0];
type Proof=Parameters<typeof inspectOwnedTrainingTools>[1];
const fail=(s:string):never=>{throw Error('eq2_legacy_tool_'+s);};
export const LEGACY_TOOL_EFFECT_POLICY='eq2-legacy-tool-effects-v1' as const;
export function previewLegacyTrainingToolEffects(row:Row,proof:Proof,skill:GatheringSkillId){
 const evidence=inspectOwnedTrainingTools(row,proof);
 const tools=evidence.tools.filter(t=>t.skill===skill).sort((a,b)=>a.tier-b.tier);
 for(const t of tools){
  if(t.sourceRoll===null)continue;
  const roll=validateGatheringToolRoll(t.sourceRoll,t.itemId);
  if(!roll||!Object.prototype.hasOwnProperty.call(GATHERING_TOOL_RARITY_OFFSETS,roll.rarity)||
    roll.id!==t.copyId||roll.ownerCharacterId!==proof.characterId||
    !roll.sourceReceiptKey||!Number.isSafeInteger(roll.createdAtMs)||roll.createdAtMs<0)
    fail('invalid_roll');
 }
 // The scope and all active pointers were verified first. Use the actual
 // existing function, including its legacy single-pointer fallback.
 const effects=gatheringToolEffects(row.state as GameState,skill);
 if(effects.count!==tools.length||!Number.isFinite(effects.timeMultiplier)||effects.timeMultiplier<0||
    !Number.isFinite(effects.skillXpMultiplier)||!Number.isFinite(effects.rarityChanceMultiplier))
    fail('effect_mismatch');
 return Object.freeze({policy:LEGACY_TOOL_EFFECT_POLICY,skill,characterId:proof.characterId,
  revision:proof.revision,tools:Object.freeze(tools),effects:Object.freeze(effects),
  requiresRareAuthority:effects.rarityChanceMultiplier>1,
  authorizesBonus:false as const,releaseEnabled:false as const});
}
/** Candidate base gathering has no tool-less penalty. Apply actual legacy
 * equipped time multiplier and XP bonus without converting to 2.0 affix bands.
 * Preserve fractional XP basis points as stored; cycle rounded once to ms.
 * Rare rolls must not be silently ignored by a base-only settlement.
 */
export function freezeLegacyTrainingToolTerms(row:Row,proof:Proof,skill:GatheringSkillId,baseSeconds:number,rareAuthorityVerified=false){
 if(!Number.isSafeInteger(baseSeconds)||baseSeconds<1||baseSeconds>108000)fail('invalid_cycle');
 const snapshot=previewLegacyTrainingToolEffects(row,proof,skill);
 if(snapshot.requiresRareAuthority&&!rareAuthorityVerified)return fail('rare_authority_required');
 const timeMultiplier=snapshot.tools.length?snapshot.effects.timeMultiplier:1;
 const xpBps=Math.round((snapshot.effects.skillXpMultiplier-1)*10000);
 const cycleMs=Math.round(clampGatheringActionSeconds(baseSeconds*timeMultiplier)*1000);
 if(!Number.isSafeInteger(cycleMs)||cycleMs<1||!Number.isSafeInteger(xpBps)||xpBps<0)fail('invalid_terms');
 return {snapshot,cycleMs,xpBps};
}
