import {View} from 'react-native';
import {itemDef} from '../content/items';
import {EquipmentArtwork,hasEquipmentArtwork} from './EquipmentArtwork';
import {GatheringToolArtwork} from './GatheringToolArtwork';
import {hasGatheringToolArtwork} from '../theme/gathering-tool-assets';
import {ResourceArtwork} from './ResourceArtwork';
import {hasResourceArtwork} from '../theme/resource-assets';
import {UiIcon} from './UiIcon';
import {GemArtwork} from './GemArtwork';
import {hasGemArtworkV1,hasRawGemArtworkV1} from '../theme/gem-assets';
/** Known items use their artwork. Uncatalogued materials retain a neutral bag marker and a text name. */
export function ItemArtwork({itemId,size=40}:{itemId:string;size?:number}){
 if(hasRawGemArtworkV1(itemId))return <GemArtwork itemId={itemId} size={size} framed={false}/>;
 if(hasGemArtworkV1(itemId))return <GemArtwork itemId={itemId} size={size} framed={false}/>;
 if(hasResourceArtwork(itemId))return <ResourceArtwork itemId={itemId} size={size} framed={false}/>;
 // Reward receipts and legacy saves must never crash the screen because an
 // item ID predates the installed client catalog. Keep the source ID intact.
 let item:ReturnType<typeof itemDef>;
 try{item=itemDef(itemId)}catch{return <UiIcon name="inventory" size={size}/>;}
 if(item.type==='tool'&&hasGatheringToolArtwork(itemId))return <GatheringToolArtwork itemId={itemId} size={size} framed={false}/>;
 // Render larger inspection artwork directly at its requested size instead of scaling a 48dp thumbnail.
 if(item.type==='gear'&&hasEquipmentArtwork(item)&&size>64)return <EquipmentArtwork item={item} size={size} framed={false}/>;
 if(item.type==='gear'&&hasEquipmentArtwork(item))return <View style={{width:size,height:size,overflow:'hidden',alignItems:'center',justifyContent:'center'}}><View style={{width:48,height:48,transform:[{scale:size/48}]}}><EquipmentArtwork item={item} compact framed={false}/></View></View>;
 return <UiIcon name="inventory" size={size}/>;
}
