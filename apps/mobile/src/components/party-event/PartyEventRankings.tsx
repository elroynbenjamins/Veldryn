import {placeText} from '../../i18n/context-text';
import {ActivityIndicator,Pressable,Text,View} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {
 PARTY_EVENT_DIFFICULTIES,PARTY_EVENT_RANKING_METRICS,type PartyEventDifficulty,type PartyEventRankingMetric,type PartyEventRankings as Board,
} from '../../core/party-events-live';
import {PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_HONOUR_COPY,PARTY_EVENT_METRIC_COPY} from '../../content/party-event-content';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {PARTY_EVENT_PODIUM} from '../../theme/party-event-art';
import type {PartyEventShared} from './party-event-styles';

/** Finale rankings: one board per difficulty, read by one of five measures. Difficulty is a
 * segmented switch and the measure a row of words, so the two never look like the same control. */
export function PartyEventRankings({board,difficulty,metric,onDifficulty,onMetric,s,gl,n}:PartyEventShared&{board:Board|null;difficulty:PartyEventDifficulty;metric:PartyEventRankingMetric;
 onDifficulty:(value:PartyEventDifficulty)=>void;onMetric:(value:PartyEventRankingMetric)=>void}){
 const language=useGameLanguage();
 const C=useGameTheme();
 return <View style={s.body}>
  <View style={s.segments} accessibilityRole="radiogroup" accessibilityLabel={gl('Difficulty')}>{PARTY_EVENT_DIFFICULTIES.map((item,index)=>
   <Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:difficulty===item}} onPress={()=>onDifficulty(item)} style={[s.segment,index>0&&s.segmentDivider,difficulty===item&&s.segmentOn]}>
    <Text style={[s.tabText,difficulty===item&&s.tabTextOn]}>{gl(PARTY_EVENT_DIFFICULTY_COPY[item].name)}</Text></Pressable>)}</View>
  <View style={s.section}>
   <Text style={s.label}>{gl('Ranked by')}</Text>
   <View style={s.metrics} accessibilityRole="radiogroup" accessibilityLabel={gl('Ranked by')}>{PARTY_EVENT_RANKING_METRICS.map(item=>
    <Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:metric===item}} onPress={()=>onMetric(item)} style={[s.metric,metric===item&&s.metricOn]}>
     <Text style={[s.tabText,metric===item&&s.tabTextOn]}>{gl(PARTY_EVENT_METRIC_COPY[item].name)}</Text></Pressable>)}</View>
  </View>
  {board?.test?<Text style={s.warn}>{gl('Test runs only. Players never see this board.')}</Text>:null}
  {!board?<ActivityIndicator color={C.accent}/>:board.rows.length===0?<Text style={s.copy}>{gl('No finale results on this board yet. Rankings fill in after Day 8.')}</Text>
   :<View style={s.section}>{board.rows.map(row=>{
    const value=metric==='depth'?row.tiersCleared:metric==='damage'?row.bossDamage:metric==='support'?row.teamSupport:metric==='shielding'?row.teamAbsorbed:row.teamInterrupts;
    const own=row.partyId===board.ownPartyId,podium=PARTY_EVENT_PODIUM[row.rank-1];
    return <View key={row.partyId} style={[s.row,own&&s.rowOwn]} accessible
     accessibilityLabel={placeText(language,gl('Rank'),row.rank)+', '+row.partyName+(own?', '+gl('your party'):'')+', '+n(value)+' '+gl(PARTY_EVENT_METRIC_COPY[metric].unit)}>
     <View style={[s.rank,podium?{backgroundColor:podium,borderColor:podium}:null]}><Text style={[s.rankText,podium?s.rankTextPodium:null]}>{row.rank}</Text></View>
     <View style={s.flex}><Text style={s.optionTitle} numberOfLines={1}>{row.partyName}</Text>
      <Text style={s.meta}>{own?gl('Your party')+' · ':''}{gl(PARTY_EVENT_FAMILY_COPY[row.family]?.name??'')} · {row.partySize} {gl('players')}</Text></View>
     <View style={s.right}><Text style={s.value}>{n(value)}</Text><Text style={s.meta}>{gl(PARTY_EVENT_METRIC_COPY[metric].unit)}</Text></View>
    </View>;})}</View>}
  <View style={s.card}><Text style={s.cardTitle}>{gl('Depth ranking rewards')}</Text>
   {PARTY_EVENT_HONOUR_COPY.map((row,index)=><View key={row.rank} style={s.gate}>
    <View style={[s.rank,{backgroundColor:PARTY_EVENT_PODIUM[index],borderColor:PARTY_EVENT_PODIUM[index]}]}/>
    <View style={s.flex}><Text style={s.strong}>{gl(row.rank)}</Text><Text style={s.meta}>{gl(row.reward)}</Text></View></View>)}
   <Text style={s.meta}>{gl('Awarded two days after the finale, per difficulty. Heroic 1st place also earns the Heroic Conqueror title.')}</Text></View>
 </View>;
}
