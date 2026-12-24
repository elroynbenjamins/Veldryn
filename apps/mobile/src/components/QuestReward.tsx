import {contentText} from '../i18n/content-text';
import {unitLabel} from '../i18n/unit-labels';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {progressionT,progressionText,type ProgressionKey} from '../i18n/progression';
import {StyleSheet,Text,View} from 'react-native';
import {localizedItemName} from '../i18n/starter-item-names';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useMemo} from 'react';
import {ItemArtwork} from './ItemArtwork';
import {ResourceIcon} from './ResourceIcon';
import {GoldIcon} from './GoldIcon';

/** Reward preview only; claiming remains the screen's explicit action. */
export function QuestReward({gold,xp,itemId,quantity=1,essence=0,bondstones=0,titleName,label='Rewards',rarityColor}:{gold:number;xp?:number;itemId?:string;quantity?:number;essence?:number;bondstones?:number;titleName?:string;label?:string;rarityColor?:string}){
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const contextLanguage=useGameLanguage(),language=contextLanguage;
  const t=(key:ProgressionKey,params?:Record<string,string|number>)=>progressionT(language,key,params);
  const p=(text:string)=>progressionText(language,text);

  return <View style={[s.root,rarityColor?{borderColor:rarityColor,borderLeftWidth:3}:undefined]}>
    <Text style={s.label}>{p(label)}</Text>
    <View style={s.currencies}><View style={s.currency}><View accessible={false} importantForAccessibility="no-hide-descendants"><GoldIcon size={20}/></View><Text style={s.gold}>{gold} {t("Gold")}</Text></View>{xp!==undefined&&<Text style={s.xp}>{xp} {unitLabel(language,'XP')}</Text>}</View>
    {itemId&&<View style={s.item}><View accessible={false} importantForAccessibility="no-hide-descendants"><ItemArtwork itemId={itemId} size={40}/></View><Text style={s.name}>{quantity}× {localizedItemName(language,itemId)}</Text></View>}
    {titleName?<Text style={s.xp}>{p('Permanent title')}: {contentText(language,titleName)}</Text>:null}
    {essence>0&&<View style={s.item}><ResourceIcon resourceId="essence" size={32}/><Text style={s.name}>{essence}× {p('Companion Essence')}</Text></View>}
    {bondstones>0&&<View style={s.item}><ResourceIcon resourceId="bondstones" size={32}/><Text style={s.name}>{bondstones}× {p('Bondstones')}</Text></View>}
  </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({root:{gap:8,padding:12,borderRadius:radii.md,backgroundColor:C.panel,borderWidth:1,borderColor:C.line},label:{...typography.caption,color:C.muted},currencies:{flexDirection:'row',flexWrap:'wrap',columnGap:16,rowGap:4},currency:{flexDirection:'row',alignItems:'center',gap:5},gold:{...typography.bodyStrong,color:C.accent},xp:{...typography.bodyStrong,color:C.info},item:{flexDirection:'row',alignItems:'center',gap:12},name:{...typography.body,color:C.text,flex:1,minWidth:0}});}
