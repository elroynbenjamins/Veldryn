/** Actor tag that opts a compiled 2.0 player into secondary offense. */
export const SECONDARY_OFFENSE_TAG_V2='combat-v2-secondary-offense-v1' as const;
/** Optional companion tag: scales the converted offense, in basis points (10000 = unchanged). */
export const SECONDARY_OFFENSE_SCALE_TAG_PREFIX_V2='combat-v2-secondary-offense-scale-bps:' as const;
export const SECONDARY_OFFENSE_SCALE_BPS_RANGE_V2=[5000,40000] as const;
