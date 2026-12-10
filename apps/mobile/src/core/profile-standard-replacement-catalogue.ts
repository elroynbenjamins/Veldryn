/** Private build catalogue. Presence does not grant ownership or public release. */
export const STANDARD_REWORK_REPLACEMENTS=[
 {setKey:'nightreaver',setName:'Nightreaver',sceneId:'cosmetic:nightreaver:scene',sceneName:'Nightreaver',borderId:'cosmetic:nightreaver:frame',effectId:'effect_nightreaver',iconIds:['cosmetic:nightreaver:portrait-female','cosmetic:nightreaver:portrait-male'],backgroundFile:'bg_nightreaver.webp',ready:true},
 {setKey:'amethyst-sanctum',setName:'Amethyst Sanctum',sceneId:'cosmetic:amethyst-sanctum:scene',sceneName:'Amethyst Sanctum',borderId:'cosmetic:amethyst-sanctum:frame',effectId:'effect_amethyst_sanctum',iconIds:['cosmetic:amethyst-sanctum:portrait-female','cosmetic:amethyst-sanctum:portrait-male'],backgroundFile:'bg_amethyst_sanctum.webp',ready:true},
 {setKey:'sunforged-crown',setName:'Sunforged Crown',sceneId:'cosmetic:sunforged-crown:scene',sceneName:'Sunforged Crown',borderId:'cosmetic:sunforged-crown:frame',effectId:'effect_sunforged_crown',iconIds:['cosmetic:sunforged-crown:portrait-female','cosmetic:sunforged-crown:portrait-male'],backgroundFile:'bg_sunforged_crown.webp',ready:true},
] as const;
export function standardReplacementFor(kind:'scene'|'border'|'effect'|'icon',id:string){
 return STANDARD_REWORK_REPLACEMENTS.find(row=>row.ready&&(kind==='scene'?row.sceneId===id:kind==='border'?row.borderId===id:kind==='effect'?row.effectId===id:row.iconIds.some(x=>x===id)));
}
