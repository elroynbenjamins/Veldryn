import {Image,type ImageSourcePropType} from 'react-native';
/** Review-only accepted source masters. Exact IDs only; no legacy family substitution. */
const acceptedArtwork:Readonly<Partial<Record<string,ImageSourcePropType>>>={
  EQ2_FIELDBORN_ACOLYTE_AMULET:require('../../art-review/equipment-2-0-accepted/style4/t1-fieldborn/EQ2_FIELDBORN_ACOLYTE_AMULET.png'),
  EQ2_FIELDBORN_ACOLYTE_CAPE:require('../../art-review/equipment-2-0-accepted/style4/t1-fieldborn/EQ2_FIELDBORN_ACOLYTE_CAPE.png'),
  EQ2_FIELDBORN_GUARD_CHEST:require('../../art-review/equipment-2-0-accepted/style4/t1-fieldborn/EQ2_FIELDBORN_GUARD_CHEST.png'),
  EQ2_FIELDBORN_GUARD_HELMET:require('../../art-review/equipment-2-0-accepted/style4/t1-fieldborn/EQ2_FIELDBORN_GUARD_HELMET.png'),
  EQ2_FIELDBORN_TRAIL_BOOTS:require('../../art-review/equipment-2-0-accepted/style4/t1-fieldborn/EQ2_FIELDBORN_TRAIL_BOOTS.png'),
  EQ2_FIELDBORN_TRAIL_GLOVES:require('../../art-review/equipment-2-0-accepted/style4/t1-fieldborn/EQ2_FIELDBORN_TRAIL_GLOVES.png'),
  EQ2_IRONWOOD_SENTINEL_BOOTS:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-sentinel/EQ2_IRONWOOD_SENTINEL_BOOTS.png'),
  EQ2_IRONWOOD_SENTINEL_CHEST:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-sentinel/EQ2_IRONWOOD_SENTINEL_CHEST.png'),
  EQ2_IRONWOOD_SENTINEL_LEGS:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-sentinel/EQ2_IRONWOOD_SENTINEL_LEGS.png'),
  EQ2_IRONWOOD_MENDER_AMULET:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-mender/EQ2_IRONWOOD_MENDER_AMULET.png'),
  EQ2_IRONWOOD_MENDER_GLOVES:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-mender/EQ2_IRONWOOD_MENDER_GLOVES.png'),
  EQ2_IRONWOOD_MENDER_HELMET:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-mender/EQ2_IRONWOOD_MENDER_HELMET.png'),
  EQ2_IRONWOOD_STALKER_CAPE:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-stalker/EQ2_IRONWOOD_STALKER_CAPE.png'),
  EQ2_IRONWOOD_STALKER_GLOVES:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-stalker/EQ2_IRONWOOD_STALKER_GLOVES.png'),
  EQ2_IRONWOOD_STALKER_HELMET:require('../../art-review/equipment-2-0-accepted/style4/t2-ironwood-stalker/EQ2_IRONWOOD_STALKER_HELMET.png'),
  EQ2_SUNSCAR_BREAKSTEEL_CHEST:require('../../art-review/equipment-2-0-accepted/style4/t3-sunscar-breaksteel/EQ2_SUNSCAR_BREAKSTEEL_CHEST.png'),
  EQ2_SUNSCAR_BREAKSTEEL_GLOVES:require('../../art-review/equipment-2-0-accepted/style4/t3-sunscar-breaksteel/EQ2_SUNSCAR_BREAKSTEEL_GLOVES.png'),
  EQ2_SUNSCAR_BREAKSTEEL_LEGS:require('../../art-review/equipment-2-0-accepted/style4/t3-sunscar-breaksteel/EQ2_SUNSCAR_BREAKSTEEL_LEGS.png'),
  EQ2_SUNSCAR_THORNHIDE_CAPE:require('../../art-review/equipment-2-0-accepted/style4/t3-sunscar-thornhide/EQ2_SUNSCAR_THORNHIDE_CAPE.png'),
  EQ2_SUNSCAR_THORNHIDE_CHEST:require('../../art-review/equipment-2-0-accepted/style4/t3-sunscar-thornhide/EQ2_SUNSCAR_THORNHIDE_CHEST.png'),
  EQ2_SUNSCAR_THORNHIDE_GLOVES:require('../../art-review/equipment-2-0-accepted/style4/t3-sunscar-thornhide/EQ2_SUNSCAR_THORNHIDE_GLOVES.png'),
};
export const acceptedEquipmentArtworkCountV2=Object.keys(acceptedArtwork).length;
export function renderAcceptedEquipmentArtworkV2(id:string,size:number){
 const source=Object.prototype.hasOwnProperty.call(acceptedArtwork,id)?acceptedArtwork[id]:undefined;
 return source?<Image accessibilityLabel={id+' accepted artwork'} source={source} resizeMode="contain" style={{width:size,height:size}}/>:null;
}
