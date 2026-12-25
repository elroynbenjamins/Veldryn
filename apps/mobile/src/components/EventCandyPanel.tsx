import {countText} from '../i18n/context-text';
import {timeUnits} from '../i18n/duration-format';
import {useEffect,useState} from 'react';
import {Image,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {EventCandyKind,LiveEventDef} from '../content/live-events';
import {frostfallChristmasTimedKind} from '../content/frostfall-christmas-sale';
import {CANDY_KINDS,candyRow} from '../core/candy-pouch';
import {candyActivationMaximum,candySourceEventId} from '../core/live-events';
import type {GameState} from '../core/types';
import {consumableDurationLabel} from '../core/timed-consumable-presentation';
import {radii,spacing,typography} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {EventBondCandySelector} from './EventBondCandySelector';

const kindLabels:Record<EventCandyKind,string>={skill:'SKILL',combat:'BATTLE',companion:'BOND',pet:'PET LUCK'};
function durationLabel(seconds:number){
 const minutesTotal=Math.max(0,Math.ceil(seconds/60)),hours=Math.floor(minutesTotal/60),minutes=minutesTotal%60;
 return hours?`${hours}h${minutes?` ${minutes}m`:''}`:minutes?`${minutes}m`:'Less than 1m';
}

export function CandyCard({state,kind,now,compact=false,twoColumns=false,inlineActions=false,busy=false,pendingKind,onUse}:{state:GameState;kind:EventCandyKind;now:number;compact?:boolean;twoColumns?:boolean;inlineActions?:boolean;busy?:boolean;pendingKind?:EventCandyKind;onUse:(kind:EventCandyKind,companionId?:string,quantity?:number)=>unknown}){
 const C=useGameTheme(),language=useGameLanguage(),gl=(text:string)=>localizeGameplay(language,text),duration=(seconds:number)=>gl(durationLabel(seconds));
 const {candy,name,charges:owned,activeSeconds}=candyRow(state,kind,now),active=activeSeconds>0,timed=kind!=='companion',bulk=frostfallChristmasTimedKind(kind),maxUse=bulk?candyActivationMaximum(state,kind,now):0,durationFull=timed&&(bulk?maxUse===0&&owned>0:activeSeconds+candy.secondsPerUse>candy.maxSeconds);
 const disabled=busy||owned<1||durationFull;
 const button=owned<1?gl('None owned'):durationFull?gl('Duration full'):gl('Use · add')+' '+timeUnits(language,duration(candy.secondsPerUse));
 const visuals=liveEventVisuals(candy.visualKey);
 return <View style={[s.card,compact&&s.compactCard,twoColumns&&s.cardHalf,{borderColor:active?C.good:C.line,backgroundColor:active?C.goodSurface:C.panel2}]}>
    <View style={s.row}>{visuals.candyIcon?<Image accessible={false} source={visuals.candyIcon} resizeMode="contain" style={[s.candy,compact&&s.compactCandy]}/>:null}<View style={s.flex}><View style={s.nameRow}><Text style={[s.name,{color:C.text}]}>{gl(name)}</Text><View style={[s.count,{backgroundColor:C.accentSurface}]}><Text style={[s.countText,{color:C.accent}]}>×{owned}</Text></View></View>{!compact||candy.kind==='skill'||timed?<Text style={[s.kind,{color:C.accent}]}>{gl(kindLabels[candy.kind])}{timed?' · '+consumableDurationLabel(candy.secondsPerUse,language).toLocaleUpperCase(language):''}</Text>:null}</View></View>
    <Text style={[s.copy,compact&&s.compactCopy,{color:C.muted}]}>{gl(candy.description)}</Text>
    {candy.kind==='companion'
     ?<EventBondCandySelector state={state} eventId={candySourceEventId(state,'companion',now)??candy.id.split(':candy:')[0]} ownedCharges={owned} active busy={busy} onUse={id=>onUse('companion',id)}/>
     :<>
       <View style={inlineActions?s.inlineActions:s.stackedActions}><View style={inlineActions?s.inlineStatus:undefined}>{active?<Text accessibilityLiveRegion="polite" style={[s.status,{color:C.good}]} >{gl('ACTIVE')} · {countText(language,timeUnits(language,duration(activeSeconds)),gl('remaining'))}</Text>:<Text style={[s.status,{color:C.muted}]} >{gl('Up to')} {timeUnits(language,duration(candy.maxSeconds))} {gl('active time')}</Text>}</View>
       <GameButton style={inlineActions?s.inlineButton:undefined} compact title={pendingKind===kind?gl('Using…'):button} loading={pendingKind===kind} disabled={disabled} onPress={()=>onUse(candy.kind)}/></View>
       {bulk&&maxUse>1?<GameButton compact tone="secondary" title={gl('Use max')+' · '+maxUse+' × '+timeUnits(language,duration(candy.secondsPerUse))} disabled={disabled} onPress={()=>onUse(candy.kind,undefined,maxUse)}/>:null}
      </>}
   </View>;
}

export function EventCandyPanel({state,definition,busy=false,pendingKind,onUse}:{state:GameState;definition:LiveEventDef;busy?:boolean;pendingKind?:EventCandyKind;onUse:(kind:EventCandyKind,companionId?:string,quantity?:number)=>unknown}){
 const C=useGameTheme(),language=useGameLanguage(),gl=(text:string)=>localizeGameplay(language,text),[now,setNow]=useState(()=>Date.now()),visuals=liveEventVisuals(definition.visualKey);
 const {width,fontScale}=useWindowDimensions(),twoColumns=width>=410&&fontScale<1.35,compact=definition.visualKey==='frostfall',inlineActions=compact&&!twoColumns&&width>=340&&fontScale<1.25;
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(id);},[]);
 return <Panel style={compact?s.compactPanel:undefined}>
  <View style={s.heading}><View style={s.flex}>{!compact?<Text style={[s.kicker,{color:C.accent}]}>{gl('EVENT CANDY')}</Text>:null}<Text style={[s.title,{color:C.text}]}>{gl('Festival boosts')}</Text><Text style={[s.copy,compact&&s.compactCopy,{color:C.muted}]}>{gl('Candy never expires. Use it whenever you like; started boosts run in real time, including offline.')}</Text></View>{!compact&&visuals.candyIcon?<Image accessible={false} source={visuals.candyIcon} resizeMode="contain" style={s.heroCandy}/>:null}</View>
  <View style={[s.list,twoColumns&&s.listTwo]}>{CANDY_KINDS.map(kind=><CandyCard key={kind} state={state} kind={kind} now={now} compact={compact} twoColumns={twoColumns} inlineActions={inlineActions} busy={busy} pendingKind={pendingKind} onUse={onUse}/>)}</View>
 </Panel>;
}

const s=StyleSheet.create({compactPanel:{padding:10,gap:6},compactCard:{padding:8,gap:5},compactCandy:{width:32,height:32},compactCopy:{fontSize:12,lineHeight:17},inlineActions:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6},inlineStatus:{flex:1,minWidth:100},inlineButton:{flexGrow:1,flexBasis:120},stackedActions:{gap:5},heading:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},kicker:{fontSize:10,lineHeight:14,fontWeight:'900',letterSpacing:1.1},title:{...typography.title},copy:{...typography.body,lineHeight:19},heroCandy:{width:58,height:58},list:{gap:spacing.sm},listTwo:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},cardHalf:{width:'48.5%'},card:{gap:7,padding:spacing.sm,borderWidth:1,borderRadius:radii.sm},row:{flexDirection:'row',alignItems:'center',gap:10},candy:{width:42,height:42},nameRow:{flexDirection:'row',alignItems:'center',gap:7},name:{...typography.bodyStrong,flex:1},kind:{fontSize:9,lineHeight:13,fontWeight:'900',letterSpacing:.8},count:{minWidth:34,paddingHorizontal:7,paddingVertical:3,borderRadius:99,alignItems:'center'},countText:{fontSize:12,lineHeight:16,fontWeight:'900'},status:{fontSize:11,lineHeight:16,fontWeight:'800'},});
