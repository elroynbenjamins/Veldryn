import type {ImageSourcePropType} from 'react-native';

/**
 * Party Event art.
 *
 * STAND-INS: the finished art is not drawn yet, so every entry below points at the closest
 * existing picture. To ship real art, add the file named in docs/art/party-event-art-brief.md
 * and change the one `require` on its line. Nothing else needs to change.
 */
/** Party Sigil currency icon. Final: assets/currency/party-sigil.webp (256x256). */
export const partySigilArt:ImageSourcePropType=require('../../assets/currency/expedition-marks.webp');

const CHEST_WARRIOR=require('../../assets/reward-chests/PARTY_CACHE_WARRIOR.webp');
const CHEST_ARTISAN=require('../../assets/reward-chests/PARTY_CACHE_ARTISAN.webp');
const CHEST_COMPANION=require('../../assets/reward-chests/PARTY_CACHE_COMPANION.webp');
const OFFER_ART:Readonly<Record<string,ImageSourcePropType>>={
 // Final: assets/reward-chests/PARTY_GEAR_CHEST_T<tier>.webp (192x192)
 psigil_gear_chest_t2:CHEST_WARRIOR,
 psigil_gear_chest_t3:CHEST_ARTISAN,
 psigil_gear_chest_t4:CHEST_COMPANION,
 psigil_gear_chest_t5:CHEST_WARRIOR,
 // Final: assets/profile-borders/party-<family>-<name>.webp (1024x576)
 psigil_caravan_border:require('../../assets/profile-borders/dungeon-sunscar-amberglass-loop.webp'),
 psigil_nightfall_border:require('../../assets/profile-borders/dungeon-frostmarch-frostbound-chime.webp'),
 // Final: assets/profile-backgrounds/party-<family>-<name>.webp (320x180)
 psigil_caravan_background:require('../../assets/profile-backgrounds/dungeon-sunscar-buried-observatory.webp'),
 psigil_nightfall_background:require('../../assets/profile-backgrounds/dungeon-frostmarch-shiverlake-reflections.webp'),
 // Final: assets/party-events/pets/PARTY_PET_<FAMILY>_001.webp (72x72)
 psigil_pet_pack_mule:require('../../assets/dungeon-shop/pets/DUNGEON_PET_SUNSCAR_001_Vaultscarab.webp'),
 psigil_pet_moon_pup:require('../../assets/dungeon-shop/pets/DUNGEON_PET_FROSTMARCH_001_Choirbell_Sprite.webp'),
 // Final: assets/party-events/companions/PARTY_COMPANION_WARDLING.webp (512x512)
 psigil_companion_wardling:require('../../assets/guild-token-shop/companions/GUILD_UNIT_003_Dawncall_Herald.webp'),
};
/** Shop tile picture for an offer. Name colours have no picture of their own and show the Sigil. */
export function partySigilOfferArt(offerId:string):ImageSourcePropType{return OFFER_ART[offerId]??partySigilArt;}
