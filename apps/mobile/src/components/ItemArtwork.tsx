import {Image} from 'react-native';
import {memo} from 'react';
import {equipmentV2WeaponArtworkSource} from '../theme/equipment-v2-weapon-art.generated';
import {equipmentV2RuntimeArtworkSource} from '../theme/equipment-v2-runtime-art.generated';
import {worldBossItemArtworkSource} from '../theme/world-boss-item-art';
import {equipmentStandInIconSource} from '../theme/equipment-art-source';
import {itemDef} from '../content/items';
import {EquipmentArtwork,hasEquipmentArtwork} from './EquipmentArtwork';
import {GatheringToolArtwork} from './GatheringToolArtwork';
import {hasGatheringToolArtwork} from '../theme/gathering-tool-assets';
import {ResourceArtwork} from './ResourceArtwork';
import {hasResourceArtwork} from '../theme/resource-assets';
import {UiIcon} from './UiIcon';
import {GemArtwork} from './GemArtwork';
import {hasGemArtworkV1,hasRawGemArtworkV1} from '../theme/gem-assets';
import {hasGemArtworkV2} from '../theme/gem-assets-v2';
/** Known items use their artwork. Uncatalogued materials retain a neutral bag marker and a text name. */
export const ItemArtwork=memo(function ItemArtwork({itemId,size=40}:{itemId:string;size?:number}){
 const eq2Artwork=equipmentV2RuntimeArtworkSource(itemId)??worldBossItemArtworkSource(itemId)??equipmentV2WeaponArtworkSource(itemId)??equipmentStandInIconSource(itemId);
 if(eq2Artwork)return <Image source={eq2Artwork} resizeMode="contain" fadeDuration={0} style={{width:size,height:size}}/>;
 if(hasRawGemArtworkV1(itemId))return <GemArtwork itemId={itemId} size={size} framed={false}/>;
 if(hasGemArtworkV1(itemId))return <GemArtwork itemId={itemId} size={size} framed={false}/>;
 if(hasGemArtworkV2(itemId))return <GemArtwork itemId={itemId} size={size} framed={false}/>;
 if(hasResourceArtwork(itemId))return <ResourceArtwork itemId={itemId} size={size} framed={false}/>;
 // Reward receipts and legacy saves must never crash the screen because an
 // item ID predates the installed client catalog. Keep the source ID intact.
 let item:ReturnType<typeof itemDef>;
 try{item=itemDef(itemId)}catch{return <UiIcon name="inventory" size={size}/>;}
 if(item.type==='tool'&&hasGatheringToolArtwork(itemId))return <GatheringToolArtwork itemId={itemId} size={size} framed={false}/>;
 if(item.type==='gear'&&hasEquipmentArtwork(item))return <EquipmentArtwork item={item} size={size} compact framed={false}/>;
 return <UiIcon name="inventory" size={size}/>;
});

