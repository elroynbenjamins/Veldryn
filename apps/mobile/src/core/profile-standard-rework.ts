import {STANDARD_SET_SCENES} from './profile-standard-scenes';

/** Approved target lineup for the standard animated rework.
 * Planning catalogue only: never use this to authorize grants, equip, checkout,
 * public projections or ownership. Existing live IDs stay valid until a separate
 * reviewed cutover. New piece names/IDs are reserved candidates pending art QA.
 */
export const STANDARD_REWORK_RETAINED_KEYS=['frostbound','tideborne','briarbound','amberglass','crimson-oath'] as const;
export const STANDARD_REWORK_LEGACY_KEYS=['gloamward','clockwork','stormforged'] as const;

export const STANDARD_REWORK_REPLACEMENTS=[
 {setKey:'nightreaver',setName:'Nightreaver',sceneId:'cosmetic:nightreaver:scene',sceneName:'Nightreaver',borderId:'cosmetic:nightreaver:frame',effectId:'effect_nightreaver',iconIds:['cosmetic:nightreaver:portrait-female','cosmetic:nightreaver:portrait-male'],backgroundFile:'bg_nightreaver.webp',ready:false},
 {setKey:'amethyst-sanctum',setName:'Amethyst Sanctum',sceneId:'cosmetic:amethyst-sanctum:scene',sceneName:'Amethyst Sanctum',borderId:'cosmetic:amethyst-sanctum:frame',effectId:'effect_amethyst_sanctum',iconIds:['cosmetic:amethyst-sanctum:portrait-female','cosmetic:amethyst-sanctum:portrait-male'],backgroundFile:'bg_amethyst_sanctum.webp',ready:false},
 {setKey:'sunforged-crown',setName:'Sunforged Crown',sceneId:'cosmetic:sunforged-crown:scene',sceneName:'Sunforged Crown',borderId:'cosmetic:sunforged-crown:frame',effectId:'effect_sunforged_crown',iconIds:['cosmetic:sunforged-crown:portrait-female','cosmetic:sunforged-crown:portrait-male'],backgroundFile:'bg_sunforged_crown.webp',ready:false},
] as const;

const retained=STANDARD_REWORK_RETAINED_KEYS.map(setKey=>{
 const scene=STANDARD_SET_SCENES.find(row=>row.setKey===setKey);
 if(!scene)throw new Error('standard_rework_missing_retained_scene:'+setKey);
 return {...scene,backgroundFile:'bg_'+setKey.replace(/-/g,'_')+'.webp',status:'retained' as const};
});
/** Exactly eight target scenes, independent of the legacy ownership catalogue. */
export const STANDARD_REWORK_TARGET_SETS=[
 ...retained,
 ...STANDARD_REWORK_REPLACEMENTS.map(row=>({...row,status:'pending-art' as const})),
] as const;
