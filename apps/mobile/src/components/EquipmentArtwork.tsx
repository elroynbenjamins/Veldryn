import {contentText} from '../i18n/content-text';
import {useMemo} from 'react';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {visualText} from '../i18n/visuals';
import {Image,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import {ItemDef} from '../content/items';
import {radii,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {itemRarity,rarityMeta,type ItemRarity} from '../core/item-rarity';
import {equipmentArtworkScaleBySet,equipmentArtworkSetByItemId,equipmentSheetBySet} from '../theme/equipment-assets';
import {equipmentV2RuntimeArtworkSource,hasEquipmentV2RuntimeArtwork} from '../theme/equipment-v2-runtime-art.generated';
import {worldBossItemArtworkSource} from '../theme/world-boss-item-art';
import {EQUIPMENT_ATLAS_COLUMNS,EQUIPMENT_ATLAS_ROWS,equipmentArtworkLayout,profileWeaponArtworkScale} from '../core/equipment-artwork-layout';
import {equipmentV2WeaponArtworkSource} from '../theme/equipment-v2-weapon-art.generated';
import {equipmentStandInIconSource,equipmentStandInWeaponArtSource,equipmentWeaponArtIdWithStandIn} from '../theme/equipment-art-source';

const slots=['helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring'] as const;
// Replacement atlases use one shared 5 × 2 grid: 960 × 384, or square cells.
const fallbackCellAspect=1;

export function equipmentSheetCellAspect(sheet:ImageSourcePropType){
  // React Native Web does not expose resolveAssetSource; fall back to the
  // authored sprite-sheet ratio when running the Expo web preview.
  const resolved=Image.resolveAssetSource?.(sheet);
  return resolved&&(resolved.width??0)>0&&(resolved.height??0)>0
    ?(resolved.width!/EQUIPMENT_ATLAS_COLUMNS)/(resolved.height!/EQUIPMENT_ATLAS_ROWS)
    :fallbackCellAspect;
}

export function hasEquipmentArtwork(item:ItemDef){
  const setId=equipmentArtworkSetByItemId[item.id];
  return Boolean(equipmentV2WeaponArtworkSource(item.id))||hasEquipmentV2RuntimeArtwork(item.id)||Boolean(worldBossItemArtworkSource(item.id)??equipmentStandInWeaponArtSource(item.id)??equipmentStandInIconSource(item.id))||Boolean(setId&&equipmentSheetBySet[setId]&&item.slot&&slots.includes(item.slot as typeof slots[number]));
}

export function EquipmentArtwork({item,rarity,compact=false,framed=true,size:requestedSize,profileWeaponFit=false}:{item:ItemDef;rarity?:ItemRarity;compact?:boolean;framed?:boolean;size?:number;profileWeaponFit?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const language=useGameLanguage(),tr=(source:string,params?:Record<string,string|number>)=>visualText(language,source,params);
  const meta=rarityMeta(rarity??itemRarity(item)),size=requestedSize??(compact?48:64);
  const weaponArt=equipmentV2WeaponArtworkSource(item.id)??equipmentStandInWeaponArtSource(item.id);
  const setId=equipmentArtworkSetByItemId[item.id],sheet=setId?equipmentSheetBySet[setId]:undefined;
  const slotIndex=item.slot?slots.indexOf(item.slot as typeof slots[number]):-1;
  const frameStyle={width:size,height:size,borderColor:meta.color,borderWidth:framed?meta.borderWidth:0,backgroundColor:framed?meta.surface:'transparent'};
  const eq2Artwork=equipmentV2RuntimeArtworkSource(item.id)??worldBossItemArtworkSource(item.id)??equipmentStandInIconSource(item.id);
  if(weaponArt)return <View accessibilityLabel={tr('{name} equipment artwork',{name:contentText(language,item.name)})} style={[s.frame,frameStyle]}><Image source={weaponArt} resizeMode="contain" fadeDuration={0} style={profileWeaponFit?{width:size*profileWeaponArtworkScale(equipmentWeaponArtIdWithStandIn(item.id)),height:size*profileWeaponArtworkScale(equipmentWeaponArtIdWithStandIn(item.id)),flexShrink:0}:{width:'100%',height:'100%'}}/></View>;
  if(eq2Artwork)return <View accessibilityLabel={tr('{name} equipment artwork',{name:contentText(language,item.name)})} style={[s.frame,frameStyle]}><Image source={eq2Artwork} resizeMode="contain" fadeDuration={0} style={{width:'100%',height:'100%'}}/></View>;
  const crop=sheet?equipmentArtworkLayout(slotIndex,size,equipmentSheetCellAspect(sheet),setId?equipmentArtworkScaleBySet[setId]:undefined):null;
  if(sheet&&crop){
    // Crop within each source cell rather than simply nudging the atlas. The
    // latter can reveal a neighbouring icon at the top/left edge of a tile.
    return <View accessibilityLabel={tr('{name} equipment artwork',{name:contentText(language,item.name)})} style={[s.frame,frameStyle]}><View style={{width:crop.artWidth,height:crop.artHeight,overflow:'hidden'}}><Image source={sheet} resizeMode="stretch" style={{position:'absolute',width:crop.sheetWidth,height:crop.sheetHeight,left:crop.left,top:crop.top}}/></View></View>;
  }
  return <View accessibilityLabel={tr('{name} equipment marker',{name:contentText(language,item.name)})} style={[s.frame,frameStyle]}><Text style={[s.marker,{color:meta.color}]}>◇</Text></View>;
}

const makeStyles=(C:ThemeColors)=>StyleSheet.create({frame:{width:64,height:64,flexShrink:0,overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:C.bg,borderWidth:1,borderColor:C.line,borderRadius:radii.sm},marker:{fontSize:28,lineHeight:32,fontWeight:'700'}});
