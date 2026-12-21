import {calculateNativeEffectChannelsV2,calculateMixedEffectChannelsV2,calculateStatTreeEffectChannelsV2,type NativeEffectGemCopyV2} from '../../equipment/gems/native-effect-channel-math-v2';
import type {GemGradeV2} from '../../equipment/gems/gem-catalog-v2';
export type {NativeEffectGemCopyV2} from '../../equipment/gems/native-effect-channel-math-v2';
export const NATIVE_EFFECT_GEM_POLICY_V2='native-merged-effect-gem-qa-v1' as const;
export const MIXED_EFFECT_GEM_POLICY_V2='native-legacy-shared-channel-qa-v1' as const;

/** Private QA wrappers preserve the reviewed output contract. The shared
 * arithmetic module has no ability to issue an encounter or execute a proc. */
export function nativeEffectGemChannelsV2(copies:readonly NativeEffectGemCopyV2[],wornIds:readonly string[]){
 return {policy:NATIVE_EFFECT_GEM_POLICY_V2,...calculateNativeEffectChannelsV2(copies,wornIds),releaseEnabled:false as const};
}
export const STAT_TREE_EFFECT_GEM_POLICY_V2='stat-tree-effect-gem-grant-v1-20261221' as const;
export function statTreeEffectGemChannelsV2(families:readonly string[],grade:GemGradeV2){
 return {policy:STAT_TREE_EFFECT_GEM_POLICY_V2,...calculateStatTreeEffectChannelsV2(families,grade),releaseEnabled:false as const};
}
export function mixedEffectGemChannelsV2(copies:readonly NativeEffectGemCopyV2[],wornIds:readonly string[]){
 return {policy:MIXED_EFFECT_GEM_POLICY_V2,...calculateMixedEffectChannelsV2(copies,wornIds),releaseEnabled:false as const};
}
