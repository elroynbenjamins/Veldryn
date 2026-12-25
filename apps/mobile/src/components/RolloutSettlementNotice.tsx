import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {RolloutNotice} from '../core/rollout-notice';
import {ROLLOUT_SETTLEMENT_ID} from '../core/rollout-settlement-policy';
import {EXPEDITION_REQUIREMENTS_COPY} from '../i18n/expedition-requirements-copy';
import {localizedItemName} from '../i18n/starter-item-names';
import {scoutingAdventureText} from '../i18n/scouting-adventure-copy';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {ResourceIcon} from './ResourceIcon';
const key=(accountId:string)=>'veldryn.rollout-settled.v1:'+accountId;
/** Tells the player once what the update paid out for trips it ended early. */
export function RolloutSettlementNotice({accountId,notice}:{accountId:string;notice:RolloutNotice}){
 const C=useGameTheme(),language=useGameLanguage(),copy=EXPEDITION_REQUIREMENTS_COPY[language],[hidden,setHidden]=useState(true);
 useEffect(()=>{let current=true;void AsyncStorage.getItem(key(accountId)).catch(()=>null).then(seen=>{if(current)setHidden(seen===ROLLOUT_SETTLEMENT_ID);});return()=>{current=false;};},[accountId]);
 if(hidden)return null;
 const close=()=>{setHidden(true);void AsyncStorage.setItem(key(accountId),ROLLOUT_SETTLEMENT_ID).catch(()=>undefined);};
 const rows=[{id:'gold',name:scoutingAdventureText(language,'gold'),quantity:notice.gold},{id:'essence',name:scoutingAdventureText(language,'essence'),quantity:notice.essence},...notice.materials.map(r=>({id:r.itemId,name:localizedItemName(language,r.itemId),quantity:r.quantity}))].filter(r=>r.quantity>0);
 return <View accessibilityLiveRegion="polite" style={[s.card,{borderColor:C.selectionLine,backgroundColor:C.goodSurface}]}>
  <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{notice.count===1?copy.settledOne:copy.settledMany.replace('{count}',notice.count.toLocaleString(language))}</Text>
  <Text style={[s.body,{color:C.muted}]}>{copy.settledBody}</Text>
  <View style={s.rows}>{rows.map(r=><View key={r.id} accessible accessibilityLabel={r.name+' '+r.quantity.toLocaleString(language)} style={s.item}><ResourceIcon resourceId={r.id} size={18}/><Text style={[s.body,{color:C.accent,fontWeight:'700'}]}>+{r.quantity.toLocaleString(language)}</Text></View>)}{notice.explorationXp>0?<Text style={[s.body,{color:C.accent,fontWeight:'700'}]}>+{notice.explorationXp.toLocaleString(language)} {scoutingAdventureText(language,'explorationXp')}</Text>:null}</View>
  <Pressable accessibilityRole="button" onPress={close} style={s.button}><Text style={{color:C.info,fontWeight:'700'}}>{copy.gotIt}</Text></Pressable>
 </View>;
}
const s=StyleSheet.create({card:{borderWidth:1,borderRadius:10,padding:10,gap:6},title:{fontSize:14,fontWeight:'800'},body:{fontSize:12,lineHeight:17},rows:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',columnGap:10,rowGap:4},item:{flexDirection:'row',alignItems:'center',gap:3},button:{minHeight:44,minWidth:44,justifyContent:'center',alignSelf:'flex-start'}});
