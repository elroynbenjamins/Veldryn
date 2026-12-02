import type {RemembranceKind,RemembranceOffer} from './remembrance-policy';

/** Explicit 2026 allowlist from the released Veilbreak and scheduled Frostfall
 * reward definitions. Do not derive eligibility from future authored assets,
 * current character class, player progress, or arbitrary client payloads.
 * Display labels and art should resolve by canonical reward ID in the UI.
 */
type Entry=readonly [kind:RemembranceKind,rewardId:string];
const veilbreak:readonly Entry[]=[
 ['pet','EVT_PET_013'],['pet','EVT_PET_014'],
 ['companion','EVT_UNIT_007'],['companion','EVT_UNIT_008'],['companion','EVT_UNIT_011'],
 ['emote','emote_lantern_watch'],['emote','emote_laughing_crow'],['emote','emote_veil_salute'],
 ['emote','emote_candle_circle'],['emote','emote_sleeping_scarecrow'],
];
const frostfall:readonly Entry[]=[
 ['pet','EVT_PET_015'],['pet','EVT_PET_017'],
 ['companion','EVT_UNIT_009'],['companion','EVT_UNIT_012'],['companion','EVT_UNIT_013'],
 ['emote','emote_snowbell_ring'],['emote','emote_frostfall_wave'],['emote','emote_aurora_chime'],
 ['emote','emote_cozy_hearth'],['emote','emote_snowball_attack'],
];
export const REMEMBRANCE_CATALOG_2026:readonly Readonly<RemembranceOffer>[] = Object.freeze([
 ...veilbreak.map(([kind,rewardId])=>Object.freeze({kind,rewardId,sourceEventId:'EVT_ANNUAL_010_2026'})),
 ...frostfall.map(([kind,rewardId])=>Object.freeze({kind,rewardId,sourceEventId:'EVT_ANNUAL_012_2026'})),
]);
/** Future seasons must provide their own reviewed, immutable allowlist. */
export function remembranceCatalog(year:number):readonly Readonly<RemembranceOffer>[]{
 return year===2026?REMEMBRANCE_CATALOG_2026:[];
}
export function remembranceOffer(year:number,rewardId:string):Readonly<RemembranceOffer>|undefined{
 return remembranceCatalog(year).find(offer=>offer.rewardId===rewardId);
}
