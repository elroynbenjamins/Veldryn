import {useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {EventMilestone,LiveEventDef} from '../content/live-events';
import type {ClassId} from '../core/types';
import {localizeGameplay} from '../i18n/gameplay';
import {eventRewardText} from '../i18n/event-rewards';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import {winterHearthMarketSource} from '../theme/winter-hearth-market-assets';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {RewardArt} from './EventRewardArt';
import {EventRewardDetails} from './EventRewardDetails';
import {GuildBannerArtwork,GuildFrameSwatch} from './GuildHeraldry';

const stages=[0,25,50,75,100] as const;
/** Private catalogue only: no game state, runtime, commands, claims or donation callbacks. */
export function FrostfallPrivateCatalogue({definition,section,classId}:{definition:LiveEventDef;section:'Overview'|'Activities'|'Rewards';classId?:ClassId}){
 const C=useGameTheme(),language=useGameLanguage(),[stageIndex,setStageIndex]=useState(0),[selected,setSelected]=useState<EventMilestone|null>(null);
 const gl=(value:string)=>localizeGameplay(language,value),fmt=(value:number)=>value.toLocaleString(language);
 if(section==='Activities')return <View style={s.stack}>
  <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{gl('WEEKLY ACTIVITIES')}</Text>
  {definition.weeklyObjectives.map(row=><Panel key={row.id}><Text style={[s.title,{color:C.text}]}>{gl(row.name)}</Text><Text style={[s.copy,{color:C.muted}]}>{gl(row.description)}</Text><Text style={[s.copy,{color:C.text}]}>{fmt(row.required)} · {fmt(row.rewardCurrency)} {gl(definition.currencyName)}{row.rewardPrestige>0?' · '+fmt(row.rewardPrestige)+' '+gl(definition.prestigeCurrencyName):''}</Text></Panel>)}
 </View>;
 if(section==='Rewards')return <View style={s.stack}>
  <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{eventRewardText(language,'Reward trail')}</Text>
  {classId?definition.milestones(classId).map(row=><Panel key={row.reward.id}><Pressable accessibilityRole="button" accessibilityLabel={`${gl('Inspect')} ${gl(row.reward.name)}`} onPress={()=>setSelected(row)} style={({pressed})=>[s.row,{minHeight:48},pressed&&{opacity:.76}]}><RewardArt reward={row.reward} definition={definition} size={48}/><View style={s.grow}><Text style={[s.title,{color:C.text}]}>{gl(row.reward.name)}{row.reward.quantity!=null?' ×'+fmt(row.reward.quantity):''}</Text><Text style={[s.copy,{color:C.muted}]}>{eventRewardText(language,'{points} reputation',{points:fmt(row.points)})}</Text></View><Text accessible={false} style={{color:C.muted,fontSize:22}}>›</Text></Pressable></Panel>):null}
  <EventRewardDetails milestone={selected} definition={definition} onClose={()=>setSelected(null)}/>
 </View>;
 const stage=stages[stageIndex];
 return <Panel><Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{gl('Winter Hearth')}</Text>
  <Image source={winterHearthMarketSource(stage)} resizeMode="contain" style={s.market} accessible={false}/>
  <Text style={[s.copy,{color:C.text,textAlign:'center'}]}>{stage}% · {stageIndex+1} / {stages.length}</Text>
  <View style={s.row}><View style={s.grow}><GameButton compact tone="secondary" title="‹" disabled={stageIndex===0} onPress={()=>setStageIndex(i=>Math.max(0,i-1))}/></View><View style={s.grow}><GameButton compact tone="secondary" title="›" disabled={stageIndex===stages.length-1} onPress={()=>setStageIndex(i=>Math.min(stages.length-1,i+1))}/></View></View>
  <View style={s.row}><GuildBannerArtwork height={80} bannerId="banner_frostfall_standard_2026"/><GuildFrameSwatch size={100} frameId="border_frostfall_frozen_majesty_2026"/></View>
 </Panel>;
}
const s=StyleSheet.create({stack:{gap:10},row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10},grow:{flex:1,minWidth:0,gap:3},title:{fontSize:15,lineHeight:21,fontWeight:'800'},copy:{fontSize:12,lineHeight:18},market:{width:'100%',height:160}});
