export const PREMIUM_PROFILE_COSMETICS=[] as const;
export type PremiumProfileCosmetic=(typeof PREMIUM_PROFILE_COSMETICS)[number];
export const premiumProfileByBorder=new Map(PREMIUM_PROFILE_COSMETICS.map(row=>[row.borderId,row]));
export const premiumProfileByEffect=new Map(PREMIUM_PROFILE_COSMETICS.map(row=>[row.effectId,row]));
export const PREMIUM_PROFILE_BADGE_IDS=PREMIUM_PROFILE_COSMETICS.map(row=>row.badgeId);
