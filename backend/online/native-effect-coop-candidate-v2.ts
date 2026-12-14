import type {GameState} from '../../apps/mobile/src/core/types';
import {projectWornEffectGemCopiesV2,nativeEffectGemItemV2} from '../../apps/mobile/src/core/native-effect-worn-set-v2';
import {mixedEffectGemChannelsV2} from '../src/server/combat/v2/native-effect-gem-channels';
import type {CombatGemEffect} from '../src/server/combat/types';

/** Candidate adapter for the existing server-derived co-op snapshot.
 * Use the reviewed channel coefficients; native families never appear as
 * unknown runtime trigger keys. Do not mix in legacy passive sigils or
 * double-apply legacy canonical effects. Legacy-only snapshots stay exact.
 * V1 proc timing/defense/ward semantics must be checked before activation. */
export function projectNativeCoopEffectGemsV2(state:GameState,legacy:readonly CombatGemEffect[]):readonly CombatGemEffect[]{
 const copies=projectWornEffectGemCopiesV2(state);
 if(!copies.some(c=>nativeEffectGemItemV2(c.gemId)))return legacy;
 const channels=mixedEffectGemChannelsV2(copies,copies.map(c=>c.instanceId));
 return channels.groups.map(row=>{
  if(!row.nativeFamilyId)return legacy.find(g=>g.familyId===row.familyId)??{familyId:row.familyId,copies:row.copies,resonance:row.resonance,totalValue:row.totalValue};
  return {familyId:row.familyId,copies:row.copies,resonance:row.resonance,totalValue:row.totalValue};
 });
}
