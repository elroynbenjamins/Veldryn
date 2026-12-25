import type {ImageSourcePropType} from 'react-native';
import {equipmentV2RuntimeArtworkSource} from './equipment-v2-runtime-art.generated';
import {equipmentV2WeaponArtIdByItemId,equipmentV2WeaponArtworkSource} from './equipment-v2-weapon-art.generated';
import {partyEventStandInItemId} from '../content/party-event-art-stand-ins';

/** Stand-in icons for items that have no art of their own yet (Party Event gear, until painted).
 *
 * Renderers ask the exact-id registries first and fall back to these, so an item's own art always
 * wins: adding `<ITEM_ID>.webp` and regenerating the registry replaces the stand-in with no code change.
 */
export function equipmentStandInIconSource(itemId:string):ImageSourcePropType|undefined{
 const standIn=partyEventStandInItemId(itemId);
 return standIn?equipmentV2RuntimeArtworkSource(standIn):undefined;
}
export function equipmentStandInWeaponArtSource(itemId:string):ImageSourcePropType|undefined{
 const standIn=partyEventStandInItemId(itemId);
 return standIn?equipmentV2WeaponArtworkSource(standIn):undefined;
}
/** Weapon art id (own or stand-in), used to pick the profile-preview scale of a weapon. */
export function equipmentWeaponArtIdWithStandIn(itemId:string):string|undefined{
 const standIn=partyEventStandInItemId(itemId);
 return equipmentV2WeaponArtIdByItemId[itemId]??(standIn?equipmentV2WeaponArtIdByItemId[standIn]:undefined);
}
