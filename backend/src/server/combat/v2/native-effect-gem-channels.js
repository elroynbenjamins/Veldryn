"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STAT_TREE_EFFECT_GEM_POLICY_V2 = exports.MIXED_EFFECT_GEM_POLICY_V2 = exports.NATIVE_EFFECT_GEM_POLICY_V2 = void 0;
exports.nativeEffectGemChannelsV2 = nativeEffectGemChannelsV2;
exports.statTreeEffectGemChannelsV2 = statTreeEffectGemChannelsV2;
exports.mixedEffectGemChannelsV2 = mixedEffectGemChannelsV2;
const native_effect_channel_math_v2_1 = require("../../equipment/gems/native-effect-channel-math-v2");
exports.NATIVE_EFFECT_GEM_POLICY_V2 = 'native-merged-effect-gem-qa-v1';
exports.MIXED_EFFECT_GEM_POLICY_V2 = 'native-legacy-shared-channel-qa-v1';
/** Private QA wrappers preserve the reviewed output contract. The shared
 * arithmetic module has no ability to issue an encounter or execute a proc. */
function nativeEffectGemChannelsV2(copies, wornIds) {
    return { policy: exports.NATIVE_EFFECT_GEM_POLICY_V2, ...(0, native_effect_channel_math_v2_1.calculateNativeEffectChannelsV2)(copies, wornIds), releaseEnabled: false };
}
exports.STAT_TREE_EFFECT_GEM_POLICY_V2 = 'stat-tree-effect-gem-grant-v1-20261221';
function statTreeEffectGemChannelsV2(families, grade) {
    return { policy: exports.STAT_TREE_EFFECT_GEM_POLICY_V2, ...(0, native_effect_channel_math_v2_1.calculateStatTreeEffectChannelsV2)(families, grade), releaseEnabled: false };
}
function mixedEffectGemChannelsV2(copies, wornIds) {
    return { policy: exports.MIXED_EFFECT_GEM_POLICY_V2, ...(0, native_effect_channel_math_v2_1.calculateMixedEffectChannelsV2)(copies, wornIds), releaseEnabled: false };
}
