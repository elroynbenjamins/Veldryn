import {useMemo} from 'react';
import {Image,StyleSheet,View} from 'react-native';
import {resourceIconSource} from '../theme/resource-assets';
import {CONSUMABLE_ART_CELL,CONSUMABLE_ART_SHEET_SIZE,consumableArtworkCell,consumableArtworkSheet} from '../theme/consumable-assets';
import {MISC_ITEM_CELL,MISC_ITEM_SHEET_HEIGHT,MISC_ITEM_SHEET_WIDTH,miscItemCell,miscItemSheet} from '../theme/misc-item-assets';
import {ASTERFALL_INGREDIENT_CELL,ASTERFALL_INGREDIENT_SHEET_SIZE,asterfallIngredientCell,asterfallIngredientSheet} from '../theme/asterfall-ingredient-assets';
import {ASTERFALL_ORE_CELL,ASTERFALL_ORE_SHEET_HEIGHT,ASTERFALL_ORE_SHEET_WIDTH,asterfallOreCell,asterfallOreSheet} from '../theme/asterfall-ore-assets';
import {ASTERFALL_GATHERING_CELL,ASTERFALL_GATHERING_SHEET_HEIGHT,ASTERFALL_GATHERING_SHEET_WIDTH,asterfallGatheringCell,asterfallGatheringSheet} from '../theme/asterfall-gathering-assets';
import {ARCANE_MATERIAL_CELL,ARCANE_MATERIAL_SHEET_HEIGHT,ARCANE_MATERIAL_SHEET_WIDTH,arcaneMaterialCell,arcaneMaterialSheet} from '../theme/arcane-material-assets';
import {
  REGIONAL_RESOURCE_CELL,
  REGIONAL_RESOURCE_SHEET_HEIGHT,
  REGIONAL_RESOURCE_SHEET_WIDTH,
  regionalResourceCell,
  regionalResourceSheet,
} from '../theme/regional-resource-assets';
import {radii,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {CROSS_PROFESSION_ICON_CELL,CROSS_PROFESSION_ICON_WIDTH,CROSS_PROFESSION_ICON_HEIGHT,CROSS_PROFESSION_ICON_SOURCE,crossProfessionIconCell} from '../theme/cross-profession-assets';

// The newer plated-dish exports deliberately retain generous transparent
// breathing room. At a 32–48 px inventory size that made the meals read much
// smaller than raw ingredients and older dishes, so zoom just those exports
// inside the existing clipped artwork frame.
const platedDishZoom:Readonly<Partial<Record<string,number>>>={
  COOKED_MEADOW_PERCH:1.45,
  BAKED_CAVE_LOACH:1.4,
  ROASTED_OATHSCALE:1.4,
  ROASTED_CROWN_CARP:1.4,
  GRILLED_OASIS_CARP:1.42,
  GLASSFIN_FEAST:1.38,
  ASHLANDS_EMBER_STEW:1.35,
  CHARRED_EMBERFIN:1.42,
};

// Dunewood has more empty space inside its regional atlas cell than the
// standalone log icons. Scale only this cell's artwork so its visible bundle
// reads at the same size as other wood stacks in the inventory and codex.
const regionalSpriteZoom:Readonly<Partial<Record<string,number>>>={
  DUNEWOOD:1.32,
};

function AtlasCell({source,column,row,cell,sheetWidth,sheetHeight,size,zoom=1}:{source:any;column:number;row:number;cell:number;sheetWidth:number;sheetHeight:number;size:number;zoom?:number}){
  const inset=.06,displaySize=size*(1-inset*2)*zoom,scale=displaySize/cell,offset=(size-displaySize)/2;
  return <View style={{width:size,height:size,overflow:'hidden'}}><View style={{position:'absolute',left:offset,top:offset,width:displaySize,height:displaySize,overflow:'hidden'}}>
    <Image
      source={source}
      resizeMode="stretch"
      fadeDuration={0}
      style={{
        position:'absolute',
        width:sheetWidth*scale,
        height:sheetHeight*scale,
        left:-column*displaySize,
        top:-row*displaySize,
      }}
    />
  </View></View>;
}

export function ResourceArtwork({itemId,size=58,framed=true}:{itemId:string;size?:number;framed?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  // Prefer the direct PNG fallback before generated atlas/data-URI artwork.
  // This is more reliable in the hosted web renderer, where atlas sources can
  // be present but fail to paint while leaving the layout space intact.
  const source=resourceIconSource(itemId);
  const zoom=platedDishZoom[itemId]??1;
  if(source)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><Image source={source} resizeMode="contain" fadeDuration={0} style={[s.image,zoom!==1&&{transform:[{scale:zoom}]}]}/></View>;

  const sharedComponent=crossProfessionIconCell(itemId);
  if(sharedComponent)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={CROSS_PROFESSION_ICON_SOURCE} column={sharedComponent.column} row={sharedComponent.row} cell={CROSS_PROFESSION_ICON_CELL} sheetWidth={CROSS_PROFESSION_ICON_WIDTH} sheetHeight={CROSS_PROFESSION_ICON_HEIGHT} size={size}/></View>;

  const consumable=consumableArtworkCell(itemId);
  if(consumable)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={consumableArtworkSheet(consumable.sheet)} column={consumable.column} row={consumable.row} cell={CONSUMABLE_ART_CELL} sheetWidth={CONSUMABLE_ART_SHEET_SIZE} sheetHeight={CONSUMABLE_ART_SHEET_SIZE} size={size}/></View>;

  const misc=miscItemCell(itemId);
  if(misc)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={miscItemSheet} column={misc.column} row={misc.row} cell={MISC_ITEM_CELL} sheetWidth={MISC_ITEM_SHEET_WIDTH} sheetHeight={MISC_ITEM_SHEET_HEIGHT} size={size}/></View>;

  const asterfallIngredient=asterfallIngredientCell(itemId);
  if(asterfallIngredient)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={asterfallIngredientSheet} column={asterfallIngredient.column} row={asterfallIngredient.row} cell={ASTERFALL_INGREDIENT_CELL} sheetWidth={ASTERFALL_INGREDIENT_SHEET_SIZE} sheetHeight={ASTERFALL_INGREDIENT_SHEET_SIZE} size={size}/></View>;


  const regional=regionalResourceCell(itemId);
  if(regional)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={regionalResourceSheet} column={regional.column} row={regional.row} cell={REGIONAL_RESOURCE_CELL} sheetWidth={REGIONAL_RESOURCE_SHEET_WIDTH} sheetHeight={REGIONAL_RESOURCE_SHEET_HEIGHT} size={size} zoom={regionalSpriteZoom[itemId]??1}/></View>;

  const asterfallOre=asterfallOreCell(itemId);
  if(asterfallOre)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={asterfallOreSheet} column={asterfallOre.column} row={asterfallOre.row} cell={ASTERFALL_ORE_CELL} sheetWidth={ASTERFALL_ORE_SHEET_WIDTH} sheetHeight={ASTERFALL_ORE_SHEET_HEIGHT} size={size}/></View>;

  const asterfallGathering=asterfallGatheringCell(itemId);
  if(asterfallGathering)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={asterfallGatheringSheet} column={asterfallGathering.column} row={asterfallGathering.row} cell={ASTERFALL_GATHERING_CELL} sheetWidth={ASTERFALL_GATHERING_SHEET_WIDTH} sheetHeight={ASTERFALL_GATHERING_SHEET_HEIGHT} size={size}/></View>;


  const arcaneMaterial=arcaneMaterialCell(itemId);
  if(arcaneMaterial)return <View style={[s.art,{width:size,height:size},framed&&s.frame]}><AtlasCell source={arcaneMaterialSheet} column={arcaneMaterial.column} row={arcaneMaterial.row} cell={ARCANE_MATERIAL_CELL} sheetWidth={ARCANE_MATERIAL_SHEET_WIDTH} sheetHeight={ARCANE_MATERIAL_SHEET_HEIGHT} size={size}/></View>;

  return null;
}

const makeStyles=(C:ThemeColors)=>StyleSheet.create({
  art:{alignItems:'center',justifyContent:'center',overflow:'hidden'},
  frame:{borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:'#09121a'},
  image:{width:'100%',height:'100%'},
});
