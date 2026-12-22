import type {ImageSourcePropType} from 'react-native';

export const partySigilArt:ImageSourcePropType=require('../../assets/currency/party-sigil.webp');

const OFFER_ART:Readonly<Record<string,ImageSourcePropType>>={
 psigil_gear_chest_t2:require('../../assets/reward-chests/PARTY_GEAR_CHEST_T2.webp'),
 psigil_gear_chest_t3:require('../../assets/reward-chests/PARTY_GEAR_CHEST_T3.webp'),
 psigil_gear_chest_t4:require('../../assets/reward-chests/PARTY_GEAR_CHEST_T4.webp'),
 psigil_gear_chest_t5:require('../../assets/reward-chests/PARTY_GEAR_CHEST_T5.webp'),
 psigil_caravan_border:require('../../assets/profile-borders/party-broken-caravan-lantern-frame.webp'),
 psigil_nightfall_border:require('../../assets/profile-borders/party-nightfall-hunt-moonfang-frame.webp'),
 psigil_caravan_background:require('../../assets/profile-backgrounds/party-broken-caravan-road.webp'),
 psigil_nightfall_background:require('../../assets/profile-backgrounds/party-nightfall-hunt-hunting-grounds.webp'),
 psigil_pet_pack_mule:require('../../assets/party-events/pets/PARTY_PET_CARAVAN_001_Lantern_Pack_Mule.webp'),
 psigil_pet_moon_pup:require('../../assets/party-events/pets/PARTY_PET_NIGHTFALL_001_Moonfang_Pup.webp'),
 psigil_companion_wardling:require('../../assets/party-events/companions/PARTY_COMPANION_WARDLING.webp'),
};
/** Shop tile picture for an offer. Name colours have no picture of their own and show the Sigil. */
export function partySigilOfferArt(offerId:string):ImageSourcePropType{return OFFER_ART[offerId]??partySigilArt;}
