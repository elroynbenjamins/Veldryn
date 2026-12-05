import {useMemo} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {recentScreenText} from '../i18n/recent-screens';
import {formatLocalizedNumber} from '../i18n/translator';
import {marketOfferLockV16,marketOfferLockToneV16,
} from '../core/market-offer-lock-state-v16';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import type {ClassId} from '../core/types';
import type {ItemRarity} from '../core/item-rarity';

/**
 * Locked-offer state for one Market listing. Read-only and deliberately
 * UNMOUNTED until the authenticated Market listing/purchase transport is
 * audited and explicitly released.
 *
 * Every state comes from the shared V16 acquisition policy via
 * marketOfferLockV16; this component performs no level, tier or rarity math of
 * its own, so it cannot show an unlock the server would refuse. It never
 * renders an enabled purchase control.
 */
export function MarketOfferLockBadge({itemId,buyerCharacterLevel,rarity,classId,compact=false}:{
 itemId:string;
 buyerCharacterLevel:number;
 /** The offer's persisted rolled instance rarity; omit for stacks. */
 rarity?:ItemRarity;
 classId?:ClassId;
 compact?:boolean;
}){
 const C=useGameTheme(),language=useGameLanguage();
 const styles=useMemo(()=>makeStyles(C),[C]);
 const lock=useMemo(()=>marketOfferLockV16({itemId,buyerCharacterLevel,rarity,classId}),
   [itemId,buyerCharacterLevel,rarity,classId]);
 const a=(label:string,params?:Record<string,string|number>)=>recentScreenText(language,label,params);
 const tone=marketOfferLockToneV16(lock);
 const color=tone==='ready'?C.good:tone==='progress'?C.warning:C.muted;
 const label=lock.state==='requires_level'&&lock.requiredCharacterLevel!==null
   ?a('Requires Character Lv. {level}',{level:formatLocalizedNumber(language,lock.requiredCharacterLevel)})
   :a(lock.label);
 return <View style={[styles.root,compact&&styles.rootCompact,{borderColor:color}]}
   accessibilityRole="text"
   accessibilityLabel={label+(lock.detail?'. '+a(lock.detail):'')}>
  <View style={styles.row}>
   <View style={[styles.dot,{backgroundColor:color}]}/>
   <Text style={[styles.label,{color}]} numberOfLines={2}>{label}</Text>
  </View>
  {!compact&&lock.detail?<Text style={styles.detail}>{a(lock.detail)}</Text>:null}
  {!compact&&lock.state==='requires_level'&&lock.shortfall!==null&&lock.shortfall>0
   ?<Text style={styles.detail}>
     {a('{levels} more character levels needed',
       {levels:formatLocalizedNumber(language,lock.shortfall)})}
    </Text>
   :null}
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{borderWidth:1,borderRadius:9,backgroundColor:C.panel,
  paddingHorizontal:spacing.sm,paddingVertical:6,gap:3},
 rootCompact:{paddingVertical:3,paddingHorizontal:7,borderRadius:7},
 row:{flexDirection:'row',alignItems:'center',gap:6},
 dot:{width:7,height:7,borderRadius:4},
 label:{...typography.bodyStrong,fontSize:12,flexShrink:1},
 detail:{fontSize:10,lineHeight:15,color:C.muted},
});}
