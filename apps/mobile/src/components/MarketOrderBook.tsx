import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {marketLevels,type MarketBookOrder} from '../core/market-book';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import {GoldIcon} from './GoldIcon';

/** Both sides of the market of one material: who buys at which price, and who sells. Tapping a price hands it over. */
export function MarketOrderBook({orders,offers,most=5,disabled=false,onBuyPrice,onSellPrice,format,labels}:{
 orders:readonly MarketBookOrder[];offers:readonly MarketBookOrder[];most?:number;disabled?:boolean;
 onBuyPrice:(unitGold:number)=>void;onSellPrice:(unitGold:number)=>void;format:(value:number)=>string;
 labels:{buyers:string;sellers:string;nobody:string;level:(units:string,gold:string)=>string};
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const side=(title:string,color:string,rows:readonly MarketBookOrder[],use:(unitGold:number)=>void)=><View style={s.side}>
  <Text style={[s.title,{color}]}>{title}</Text>
  {rows.length?marketLevels(rows,most).map(row=><Pressable key={row.unitGold} accessibilityRole="button" accessibilityLabel={labels.level(format(row.units),format(row.unitGold))}
    disabled={disabled} onPress={()=>use(row.unitGold)} style={({pressed})=>[s.row,pressed&&s.pressed]}>
   <GoldIcon size={14}/><Text style={[s.price,{color}]}>{format(row.unitGold)}</Text>
   <Text numberOfLines={1} style={[s.units,row.mine&&{color:C.accent}]}>{format(row.units)}</Text>
  </Pressable>):<Text style={s.nobody}>{labels.nobody}</Text>}
 </View>;
 return <View style={s.book}>{side(labels.buyers,C.good,orders,onBuyPrice)}<View style={s.middle}/>{side(labels.sellers,C.warning,offers,onSellPrice)}</View>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 book:{flexDirection:'row',gap:spacing.sm,padding:spacing.sm,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 side:{flex:1,minWidth:0},middle:{width:1,backgroundColor:C.line},
 title:{...typography.caption,fontWeight:'700'},
 row:{flexDirection:'row',alignItems:'center',gap:4,minHeight:touchTargetMin},
 price:{...typography.bodyStrong,fontVariant:['tabular-nums']},
 units:{...typography.caption,color:C.muted,flex:1,minWidth:0,textAlign:'right',fontVariant:['tabular-nums']},
 nobody:{...typography.caption,color:C.muted,paddingVertical:spacing.sm},pressed:{opacity:.6},
});}
