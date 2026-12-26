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

/** Wide picture behind the event header. Only two stories have one so far; the others get a
 * tinted placeholder until their banners are drawn. */
const FAMILY_BANNER:Readonly<Record<string,ImageSourcePropType>>={
 broken_caravan:require('../../assets/profile-backgrounds/party-broken-caravan-road.webp'),
 nightfall_hunt:require('../../assets/profile-backgrounds/party-nightfall-hunt-hunting-grounds.webp'),
};
export function partyEventBannerArt(family:string|null|undefined):ImageSourcePropType|undefined{return family?FAMILY_BANNER[family]:undefined;}
/** Finale boss portraits, shown on the boss card of the finale replay. The Roadbreaker has original transparent art; add a
 * line per story here when its portrait arrives (see docs/art/party-event-art-brief.md, section 6).
 * Until then the card shows the story's banner, or the Sigil. */
const FAMILY_BOSS:Readonly<Record<string,ImageSourcePropType>>={
 broken_caravan:require('../../assets/party-events/bosses/roadbreaker-warlord.webp'),
 nightfall_hunt:require('../../assets/party-events/bosses/nightfall-beast.webp'),
 broken_wards:require('../../assets/party-events/bosses/the-unbound.webp'),
 lost_reliquary:require('../../assets/party-events/bosses/reliquary-guardian.webp'),
};
/** Large stage artwork is never a low-resolution banner fallback. */
export function partyEventBossPortraitArt(family:string|null|undefined):ImageSourcePropType|undefined{return family?FAMILY_BOSS[family]:undefined;}
export function partyEventBossArt(family:string|null|undefined):ImageSourcePropType{return (family?FAMILY_BOSS[family]??FAMILY_BANNER[family]:undefined)??partySigilArt;}
/** One colour per story, used for the header tint and the boss card edge. */
const FAMILY_TINT:Readonly<Record<string,string>>={broken_caravan:'#E0A24A',nightfall_hunt:'#8FA8E0',broken_wards:'#3FD6C4',lost_reliquary:'#B07CFF'};
export function partyEventFamilyTint(family:string|null|undefined):string{return (family&&FAMILY_TINT[family])||'#D5B575';}
/** Text and scrim over the header picture. The picture is always dark-scrimmed, so these do not follow the theme. */
export const PARTY_EVENT_BANNER_INK={text:'#FFFFFF',soft:'rgba(255,255,255,0.86)',scrim:'rgba(6,9,14,0.62)',scrimDeep:'rgba(6,9,14,0.84)',placeholder:'#10151D',chip:'rgba(6,9,14,0.66)',chipLine:'rgba(255,255,255,0.22)'};
/** Gold, silver and bronze for the top three on a ranking board. */
export const PARTY_EVENT_PODIUM=['#E5C36A','#C3CCD8','#C98F5E'] as const;

/** Canonical semantic keys match the formation engine. Never guess a role from a guard's slot. */
const GUARD_ART:Readonly<Record<string,ImageSourcePropType>>={
 party_event_guard_broken_caravan_healer:require('../../assets/party-events/bosses/raider-field-medic.webp'),
 party_event_guard_broken_caravan_buffer:require('../../assets/party-events/bosses/raider-bannerbearer.webp'),
 party_event_guard_broken_caravan_ranger:require('../../assets/party-events/bosses/roadbreaker-archer.webp'),
 party_event_guard_broken_caravan_fighter:require('../../assets/party-events/bosses/roadbreaker-shield-captain.webp'),
 party_event_guard_nightfall_hunt_healer:require('../../assets/party-events/bosses/moonfang-mender.webp'),
 party_event_guard_nightfall_hunt_buffer:require('../../assets/party-events/bosses/moonfang-howler.webp'),
 party_event_guard_nightfall_hunt_ranger:require('../../assets/party-events/bosses/nightfall-stalker.webp'),
 party_event_guard_nightfall_hunt_fighter:require('../../assets/party-events/bosses/moonfang-bruiser.webp'),
 party_event_guard_broken_wards_healer:require('../../assets/party-events/bosses/ward-restorer.webp'),
 party_event_guard_broken_wards_buffer:require('../../assets/party-events/bosses/runic-sentinel.webp'),
 party_event_guard_broken_wards_ranger:require('../../assets/party-events/bosses/blight-caster.webp'),
 party_event_guard_broken_wards_fighter:require('../../assets/party-events/bosses/wardbound-knight.webp'),
 party_event_guard_lost_reliquary_healer:require('../../assets/party-events/bosses/relic-keeper.webp'),
 party_event_guard_lost_reliquary_buffer:require('../../assets/party-events/bosses/relic-warder.webp'),
 party_event_guard_lost_reliquary_ranger:require('../../assets/party-events/bosses/hollow-sentry.webp'),
 party_event_guard_lost_reliquary_fighter:require('../../assets/party-events/bosses/vault-defender.webp'),
};
export function partyEventFormationEnemyArt(family:string,role:string,artKey?:string):ImageSourcePropType|undefined{
 if(role==='boss')return partyEventBossPortraitArt(family);
 const expected='party_event_guard_'+family+'_'+role;
 return artKey===undefined||artKey===expected?GUARD_ART[expected]:undefined;
}
