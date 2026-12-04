/** Private fixture port. A sidecar is not equipment ownership authority;
 * the compiler supplies already verified exact copies, and the trusted
 * caller must independently verify the complete owner/revision snapshot.
 * No public equip, migration, gem consumption, or reward entrypoint. */
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {verifyEquipmentV2GemSidecar} from '../../equipment/equipment-crafting-v2-gem-verifier';
import type {V2GemSidecarState} from '../../equipment/equipment-crafting-v2-gem-sidecar-types';
import {reviewEffectGemResonanceV2,type EffectGemReviewCopyV2} from './effect-gem-resonance-review';
import {findEffectGemReviewV2,findSimplifiedStatGemV2,SIMPLIFIED_GEM_POLICY_V2,SIMPLIFIED_RETIRED_STAT_GEMS_V2} from '../../equipment/gems/gem-catalog-v2-review';
import type {SimplifiedCoreReceiptQA} from './equipment-affixes';
export interface SimplifiedCoreGemSourceQA{
 readonly policy:typeof SIMPLIFIED_GEM_POLICY_V2;
 readonly accountId:string;
 readonly characterId:string;
 readonly revision:number;
 readonly sidecar:V2GemSidecarState;
 readonly verifyPersisted:(digest:string,revision:number,copies:readonly SimplifiedCoreReceiptQA[])=>boolean;
}
export function readSimplifiedCoreGemSourcesQA(principal:{accountId:string;characterId:string},copies:readonly SimplifiedCoreReceiptQA[],source:SimplifiedCoreGemSourceQA,effectReviewOnly=false){
 const fail=(reason:string):never=>{throw Error('simplified_core_gem_qa_'+reason);};
 if(process.env.NODE_ENV==='production'||!principal.accountId.startsWith('QA_')||!principal.characterId.startsWith('QA_')||
 !source||source.policy!==SIMPLIFIED_GEM_POLICY_V2||source.accountId!==principal.accountId||source.characterId!==principal.characterId||
 !Number.isSafeInteger(source.revision)||source.revision<1||typeof source.verifyPersisted!=='function'||copies.length>10||
 new Set(copies.map(c=>c.candidateId)).size!==copies.length||copies.some(c=>c.accountId!==principal.accountId||c.characterId!==principal.characterId||c.roll.version!=='eq2-core-roll-candidate-v2'||c.mayEquip!==false||c.mayMint!==false))return fail('scope');
 // Reuse the full ordered socket replay verifier: it checks identity,
 // socket kind, roll grade bounds, replacement and upgrade history.
 verifyEquipmentV2GemSidecar(copies.map(c=>({id:c.candidateId})),source.sidecar);
 if(source.sidecar.receipts.some(r=>r.version>source.revision))return fail('stale_receipt');
 const snapshot=()=>enemyV2SnapshotDigest({policy:source.policy,accountId:source.accountId,characterId:source.characterId,revision:source.revision,
  copies:[...copies].sort((a,b)=>a.candidateId.localeCompare(b.candidateId)),sidecar:source.sidecar});
 const revision=source.revision,digest=snapshot(),verify=source.verifyPersisted;
 if(verify(digest,revision,copies)!==true||source.verifyPersisted!==verify||snapshot()!==digest)return fail('unverified_snapshot');
 const effectSources:EffectGemReviewCopyV2[]=[];
 const sources:{instanceId:string;gemId:string;stat:NonNullable<ReturnType<typeof findSimplifiedStatGemV2>>['stat'];value:number;unit:'percentage_points'|'relative_percent'}[]=[];
 for(const slot of source.sidecar.slots){
  // Never silently omit an effect gem or automatically exchange retired ones.
  if(slot.effect){
   if(effectReviewOnly!==true)return fail('effect_gem_requires_runtime');
   const match=/^gem:([a-z0-9_]+):g([1-5])$/.exec(slot.effect.gemId);
   if(!match)return fail('invalid_effect_gem_id');
   const def=findEffectGemReviewV2(match[1]);
   if(!def)return fail('unknown_effect_family');
   const grade=Number(match[2]) as 1|2|3|4|5;
   effectSources.push({instanceId:slot.instanceId,gemId:slot.effect.gemId,familyId:def.familyId,grade,rollPercent:slot.effect.rollPercent,
    candidateFraction:Math.round(def.values[grade]*slot.effect.rollPercent/100*1e9)/1e9,runtimeEnabled:false});
  }
  if(!slot.stat)continue;
  const match=/^gem:([a-z0-9_]+):g([1-5])$/.exec(slot.stat.gemId);
  if(!match)return fail('invalid_gem_id');
  if(SIMPLIFIED_RETIRED_STAT_GEMS_V2.includes(match[1]))return fail('retired_requires_migration');
  const def=findSimplifiedStatGemV2(match[1]);
  if(!def)return fail('unknown_family');
  const grade=Number(match[2]) as 1|2|3|4|5;
  const value=Math.round(def.values[grade]*slot.stat.rollPercent/100*1e9)/1e9;
  sources.push({instanceId:slot.instanceId,gemId:slot.stat.gemId,stat:def.stat,value,unit:def.unit});
 }
 const equippedInstanceIds=copies.map(c=>c.candidateId).sort();
 const effects=effectReviewOnly===true?{effectSources,effectResonanceReview:reviewEffectGemResonanceV2(effectSources,equippedInstanceIds)}:undefined;
 return {policy:SIMPLIFIED_GEM_POLICY_V2,digest,sources,accountId:principal.accountId,characterId:principal.characterId,revision,equippedInstanceIds,
  ...(effects?{effects}:{}),releaseEnabled:false as const};
}
