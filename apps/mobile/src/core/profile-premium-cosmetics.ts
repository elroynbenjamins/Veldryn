export const PREMIUM_PROFILE_COSMETICS=[
 {id:'celestial-sovereign',name:'Celestial Sovereign',tier:'ascendant',borderId:'premium:celestial-sovereign:crown-of-cosmos',borderName:'Crown of the Cosmos',fallbackBorderId:'guild-border-royal',effectId:'premium:celestial-sovereign:celestial-alignment',effectName:'Celestial Alignment',backgroundId:'premium:celestial-sovereign:astral-sanctum',backgroundName:'Astral Sanctum',fallbackBackgroundId:'bg_frostfall',badgeId:'ascendant_sovereign_of_stars',badgeName:'Sovereign of the Stars',accent:'#F5D982',softAccent:'#7181C8'},
 {id:'abyssal-majesty',name:'Abyssal Majesty',tier:'ascendant',borderId:'premium:abyssal-majesty:crown-of-the-depths',borderName:'Crown of the Depths',fallbackBorderId:'frame_gloamward',effectId:'premium:abyssal-majesty:call-of-the-deep',effectName:'Call of the Deep',backgroundId:'premium:abyssal-majesty:forgotten-abyss',backgroundName:'The Forgotten Abyss',fallbackBackgroundId:'bg_veilbreak',badgeId:'ascendant_monarch_of_deep',badgeName:'Monarch of the Deep',accent:'#6CF2EB',softAccent:'#176F83'},
] as const;
export type PremiumProfileCosmetic=(typeof PREMIUM_PROFILE_COSMETICS)[number];
export const premiumProfileByBorder=new Map(PREMIUM_PROFILE_COSMETICS.map(row=>[row.borderId,row]));
export const premiumProfileByEffect=new Map(PREMIUM_PROFILE_COSMETICS.map(row=>[row.effectId,row]));
export const PREMIUM_PROFILE_BADGE_IDS=PREMIUM_PROFILE_COSMETICS.map(row=>row.badgeId);
