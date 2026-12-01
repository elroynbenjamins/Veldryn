import {StyleSheet,Text,View} from 'react-native';
import type {LiveEventDef} from '../content/live-events';
import type {ClassId} from '../core/types';
import {localizeGameplay} from '../i18n/gameplay';
import {eventRewardText} from '../i18n/event-rewards';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {Panel} from './Panel';
import {RewardArt} from './EventRewardArt';

/** Private catalogue only: no game state, runtime, commands, claims or donation callbacks. */
export function FrostfallPrivateCatalogue({definition,section,classId}:{definition:LiveEventDef;section:'Activities'|'Rewards';classId?:ClassId}){
 const C=useGameTheme(),language=useGameLanguage();
 const gl=(value:string)=>localizeGameplay(language,value),fmt=(value:number)=>value.toLocaleString(language);
 if(section==='Activities')return <View style={s.stack}>
  <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{gl('WEEKLY ACTIVITIES')}</Text>
  {definition.weeklyObjectives.map(row=><Panel key={row.id}><Text style={[s.title,{color:C.text}]}>{gl(row.name)}</Text><Text style={[s.copy,{color:C.muted}]}>{gl(row.description)}</Text><Text style={[s.copy,{color:C.text}]}>{fmt(row.required)} · {fmt(row.rewardCurrency)} {gl(definition.currencyName)}{row.rewardPrestige>0?' · '+fmt(row.rewardPrestige)+' '+gl(definition.prestigeCurrencyName):''}</Text></Panel>)}
 </View>;
 if(section==='Rewards')return <View style={s.stack}>
  <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{eventRewardText(language,'Reward trail')}</Text>
  {classId?definition.milestones(classId).map(row=><Panel key={row.reward.id}><View style={s.row}><RewardArt reward={row.reward} definition={definition} size={48}/><View style={s.grow}><Text style={[s.title,{color:C.text}]}>{gl(row.reward.name)}{row.reward.quantity!=null?' ×'+fmt(row.reward.quantity):''}</Text><Text style={[s.copy,{color:C.muted}]}>{eventRewardText(language,'{points} reputation',{points:fmt(row.points)})}</Text></View></View></Panel>):null}
 </View>;
 return null;
}
const s=StyleSheet.create({stack:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10},grow:{flex:1,minWidth:0,gap:3},title:{fontSize:15,lineHeight:21,fontWeight:'800'},copy:{fontSize:12,lineHeight:18}});
