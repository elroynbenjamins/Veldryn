export type ProfileCosmeticGrantKind='border'|'effect'|'icon'|'background'|'title'|'badge'|'name';
export interface ProfileCosmeticGrantItem{kind:ProfileCosmeticGrantKind;id:string}
export interface ProfileCosmeticGrantDefinition{
 sku:string;collectionId:string;kind:'set';tier:'standard'|'luxe';grants:readonly ProfileCosmeticGrantItem[];
}
export const PROFILE_COSMETIC_FORBIDDEN_COMMERCE_IDS=[
 'frame_gloamward','dungeon:frostmarch:frostbound-chime','dungeon:sunscar:amberglass-loop','dungeon:asterfall:briarbound-frame',
] as const;
export const PROFILE_COSMETIC_GRANTS:readonly ProfileCosmeticGrantDefinition[]=[
 {sku:'profile_cosmetic_frostbound_set_v1',collectionId:'frostbound',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:frostbound:chime-frame'},{kind:'background',id:'cosmetic:frostbound:scene'},{kind:'effect',id:'effect_frostbound_winter_veil'},{kind:'icon',id:'cosmetic:frostbound:portrait-oracle'},{kind:'icon',id:'cosmetic:frostbound:portrait-warden'},{kind:'name',id:'cosmetic:frostbound:name'}]},
 {sku:'profile_cosmetic_amberglass_set_v1',collectionId:'amberglass',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:amberglass:loop-frame'},{kind:'background',id:'cosmetic:amberglass:scene'},{kind:'effect',id:'effect_amberglass_ember_motes'},{kind:'icon',id:'cosmetic:amberglass:portrait-duelist'},{kind:'icon',id:'cosmetic:amberglass:portrait-vanguard'},{kind:'name',id:'cosmetic:amberglass:name'}]},
 {sku:'profile_cosmetic_briarbound_set_v1',collectionId:'briarbound',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:briarbound:verdant-frame'},{kind:'background',id:'cosmetic:briarbound:scene'},{kind:'effect',id:'effect_briarbound_verdant_whispers'},{kind:'icon',id:'cosmetic:briarbound:portrait-ranger'},{kind:'icon',id:'cosmetic:briarbound:portrait-warden'},{kind:'name',id:'cosmetic:briarbound:name'}]},
 {sku:'profile_cosmetic_tideborne_set_v1',collectionId:'tideborne',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:tideborne:pearlframe'},{kind:'background',id:'cosmetic:tideborne:scene'},{kind:'effect',id:'effect_tideborne_tidal_reverie'},{kind:'icon',id:'cosmetic:tideborne:portrait-siren'},{kind:'icon',id:'cosmetic:tideborne:portrait-corsair'},{kind:'name',id:'cosmetic:tideborne:name'}]},
 {sku:'profile_cosmetic_crimson_oath_set_v1',collectionId:'crimson-oath',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:crimson-oath:oathguard'},{kind:'background',id:'cosmetic:crimson-oath:scene'},{kind:'effect',id:'effect_crimson_oath_scarlet_reverence'},{kind:'icon',id:'cosmetic:crimson-oath:portrait-justicar'},{kind:'icon',id:'cosmetic:crimson-oath:portrait-knight'},{kind:'name',id:'cosmetic:crimson-oath:name'}]},
 {sku:'profile_cosmetic_nightreaver_set_v1',collectionId:'nightreaver',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:nightreaver:frame'},{kind:'background',id:'cosmetic:nightreaver:scene'},{kind:'effect',id:'effect_nightreaver'},{kind:'icon',id:'cosmetic:nightreaver:portrait-female'},{kind:'icon',id:'cosmetic:nightreaver:portrait-male'},{kind:'name',id:'cosmetic:nightreaver:name'}]},
 {sku:'profile_cosmetic_amethyst_sanctum_set_v1',collectionId:'amethyst-sanctum',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:amethyst-sanctum:frame'},{kind:'background',id:'cosmetic:amethyst-sanctum:scene'},{kind:'effect',id:'effect_amethyst_sanctum'},{kind:'icon',id:'cosmetic:amethyst-sanctum:portrait-female'},{kind:'icon',id:'cosmetic:amethyst-sanctum:portrait-male'},{kind:'name',id:'cosmetic:amethyst-sanctum:name'}]},
 {sku:'profile_cosmetic_sunforged_crown_set_v1',collectionId:'sunforged-crown',kind:'set',tier:'standard',grants:[{kind:'border',id:'cosmetic:sunforged-crown:frame'},{kind:'background',id:'cosmetic:sunforged-crown:scene'},{kind:'effect',id:'effect_sunforged_crown'},{kind:'icon',id:'cosmetic:sunforged-crown:portrait-female'},{kind:'icon',id:'cosmetic:sunforged-crown:portrait-male'},{kind:'name',id:'cosmetic:sunforged-crown:name'}]},
 {sku:'profile_cosmetic_sakura_luxe_set_v1',collectionId:'ascendant-sakura-enchantment',kind:'set',tier:'luxe',grants:[{kind:'border',id:'ascendant-sakura-blossom-crown'},{kind:'background',id:'ascendant-sakura-petal-sanctuary'},{kind:'effect',id:'ascendant-sakura-petal-waltz'},{kind:'icon',id:'ascendant-sakura-enchantment-portrait-female'},{kind:'icon',id:'ascendant-sakura-enchantment-portrait-male'},{kind:'title',id:'ascendant-sakura-title'},{kind:'badge',id:'ascendant_sakura_blossom_crest'},{kind:'name',id:'ascendant-sakura-name'}]},
 {sku:'profile_cosmetic_stormforged_luxe_set_v1',collectionId:'ascendant-stormforged-sovereign',kind:'set',tier:'luxe',grants:[{kind:'border',id:'ascendant-stormforged-steel-crown'},{kind:'background',id:'ascendant-stormforged-thunderkeep'},{kind:'effect',id:'ascendant-stormforged-thunder-pulse'},{kind:'icon',id:'ascendant-stormforged-sovereign-portrait-female'},{kind:'icon',id:'ascendant-stormforged-sovereign-portrait-male'},{kind:'title',id:'ascendant-stormforged-title'},{kind:'badge',id:'ascendant_stormforged_wolf_crest'},{kind:'name',id:'ascendant-stormforged-name'}]},
] as const;
const FORBIDDEN=new Set<string>(PROFILE_COSMETIC_FORBIDDEN_COMMERCE_IDS),BY_SKU=new Map(PROFILE_COSMETIC_GRANTS.map(row=>[row.sku,row]));
export function profileCosmeticGrantDefinition(sku:string){return BY_SKU.get(sku)}
export function assertProfileCosmeticGrantDefinition(sku:string){
 const row=profileCosmeticGrantDefinition(sku);if(!row)throw new Error('UNKNOWN_PROFILE_COSMETIC_SKU');
 const counts:Record<string,number>={};for(const grant of row.grants){counts[grant.kind]=(counts[grant.kind]??0)+1;if(FORBIDDEN.has(grant.id))throw new Error('EXCLUSIVE_REWARD_COMMERCE_GRANT_FORBIDDEN')}
 if((counts.border??0)!==1||(counts.icon??0)!==2)throw new Error('INVALID_PROFILE_COSMETIC_SET');
 if(row.tier==='standard'&&row.grants.length!==6)throw new Error('INVALID_PROFILE_COSMETIC_SET');
 if(row.tier==='luxe'&&row.grants.length!==8)throw new Error('INVALID_PROFILE_COSMETIC_SET');
 return row;
}
export interface ProfileCosmeticGrantState{unlockedProfileBorderIds?:string[];unlockedProfileEffectIds?:string[];unlockedProfileIconIds?:string[];unlockedProfileBackgroundIds?:string[];unlockedTitleIds?:string[];unlockedBadgeIds?:string[];unlockedNameStyleIds?:string[]}
function appendUnique(values:readonly string[]|undefined,id:string){return values?.includes(id)?[...values]:[...(values??[]),id]}
const GRANT_KEY:Record<ProfileCosmeticGrantKind,keyof ProfileCosmeticGrantState>={border:'unlockedProfileBorderIds',effect:'unlockedProfileEffectIds',icon:'unlockedProfileIconIds',background:'unlockedProfileBackgroundIds',title:'unlockedTitleIds',badge:'unlockedBadgeIds',name:'unlockedNameStyleIds'};
export function applyProfileCosmeticGrant(state:ProfileCosmeticGrantState,sku:string){
 const definition=assertProfileCosmeticGrantDefinition(sku);let next={...state};const added:ProfileCosmeticGrantItem[]=[];
 for(const grant of definition.grants){
  const key=GRANT_KEY[grant.kind];
  if(!(next[key] as string[]|undefined)?.includes(grant.id))added.push(grant);
  (next as Record<string,string[]|undefined>)[key]=appendUnique(next[key] as string[]|undefined,grant.id);
 }
 return {state:next,definition,added,alreadyOwned:added.length===0};
}
