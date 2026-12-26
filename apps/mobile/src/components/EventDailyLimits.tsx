import {useState,useMemo,useEffect} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import {EVENT_LIMIT_CRAFT_WARNING_REMAINING,FROSTFALL_EXPEDITION_DAILY_CLEARS,frostfallDailyLimitView,type ExpeditionLimitStatus,type FrostfallDailyLimitView} from '../core/event-daily-limits';
import {eventLimitText,type EventLimitKey} from '../i18n/event-daily-limits';
import {contentText} from '../i18n/content-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {ActivityArtwork} from './ActivityArtwork';
import {useEventLimitClock} from './useEventLimitClock';

type Props={view:FrostfallDailyLimitView;expedition:ExpeditionLimitStatus;canRefresh:boolean;onRefresh:()=>void;onCraft?:()=>void;onExpedition?:()=>void;reduceMotion?:boolean};
const visuals=liveEventVisuals('frostfall');
function useCopy(){
 const language=useGameLanguage();return {language,t:(key:EventLimitKey,params?:Record<string,string|number>)=>eventLimitText(language,key,params),n:(value:number)=>value.toLocaleString(language)};
}
function rateText(view:FrostfallDailyLimitView,t:ReturnType<typeof useCopy>['t'],n:ReturnType<typeof useCopy>['n']){
 if(!Number.isFinite(view.craftRate)||view.craftRate<0)return t('Status unavailable');
 return view.craftRate<1?t('{rate}% chance per eligible recipe',{rate:n(Number((view.craftRate*100).toFixed(2)))}):t('{rate} avg. per eligible recipe',{rate:n(Number(view.craftRate.toFixed(1)))});
}
export function EventDailyLimitFooter(props:Props){
 const {view,expedition,reduceMotion}=props;
 const {t,n}=useCopy(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{width,fontScale}=useWindowDimensions(),stack=width<350||fontScale>=1.45;
 const [open,setOpen]=useState(false);
 const craft=view.craft,craftTitle=t('Crafting')+' '+(craft?n(craft.used)+'/'+n(craft.limit):'—');
 const craftStatus=craft?craft.remaining===0?t('Limit reached'):t('{count} recipes left',{count:n(craft.remaining)}):t('Status unavailable');
 const remaining=expedition.kind==='known'?expedition.remaining:null;
 const expeditionTitle=t('Expedition')+' '+(remaining===null?'—':n(FROSTFALL_EXPEDITION_DAILY_CLEARS-remaining))+'/'+n(FROSTFALL_EXPEDITION_DAILY_CLEARS);
 const expeditionStatus=remaining===0?t('Limit reached'):remaining!==null?t('{count} rewarded clears left',{count:n(remaining)}):t(expedition.kind==='loading'?'Checking status…':'Status unavailable');
 return <><Pressable accessibilityRole="button" accessibilityLabel={t('Daily earning limits')+'. '+craftTitle+'. '+craftStatus+(view.expeditionEnabled?'. '+expeditionTitle+'. '+expeditionStatus:'')} onPress={()=>setOpen(true)} style={({pressed})=>[s.footer,stack&&s.stack,pressed&&s.pressed]}>
  <View style={[s.cell,stack&&s.stackCell]}><Text style={s.title}>{craftTitle}</Text><Text style={[s.meta,craft?.remaining===0&&s.warning]}>{craftStatus}</Text></View>
  {view.expeditionEnabled?<View style={[s.cell,stack?s.topDivider:s.leftDivider,stack&&s.stackCell]}><Text style={s.title}>{expeditionTitle}</Text><Text style={[s.meta,remaining===0&&s.warning]}>{expeditionStatus}</Text></View>:null}
  {!stack?<Text accessible={false} style={s.chevron}>›</Text>:null}
 </Pressable>
 <EventDailyLimitDialog {...props} visible={open} onClose={()=>setOpen(false)} reduceMotion={reduceMotion}/></>;
}
export function EventDailyLimitDialog({view,expedition,canRefresh,onRefresh,onCraft,onExpedition,reduceMotion,visible,onClose,craftOnly=false}:Props&{visible:boolean;onClose:()=>void;craftOnly?:boolean}){
 const {t,n,language}=useCopy(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{height}=useWindowDimensions();
 const craft=view.craft,remaining=expedition.kind==='known'?expedition.remaining:null;
 const open=(action?:()=>void)=>{if(action){onClose();action();}};
 const craftRow=<><ActivityArtwork id="smithing" size={32}/><View style={s.copy}><Text style={s.title}>{t('Crafting recipes')}</Text><Text style={s.meta}>{rateText(view,t,n)}</Text><Text style={[s.meta,craft?.remaining===0&&s.warning]}>{craft?craft.remaining===0?t('No direct crafting currency today'):t('{count} recipes left',{count:n(craft.remaining)}):t('Status unavailable')}</Text></View><View style={s.end}><Text style={[s.title,craft?.remaining===0&&s.warning]}>{craft?t('{used}/{limit} used',{used:n(craft.used),limit:n(craft.limit)}):'—'}</Text>{onCraft?<Text style={s.chevron}>›</Text>:null}</View></>;
 const expAction=expedition.kind==='unavailable'&&canRefresh?onRefresh:onExpedition?()=>open(onExpedition):undefined;
 const expBody=<><Image source={visuals.badgeIcon} resizeMode="contain" accessible={false} style={{width:32,height:32}}/><View style={s.copy}><Text style={s.title}>{contentText(language,'Aurora Hollow')}</Text><Text style={[s.meta,remaining===0&&s.warning]}>{remaining===0?t('Practice only · no currency payout'):remaining===null?t(expedition.kind==='loading'?'Checking status…':'Status unavailable'):t('{count} rewarded clears left',{count:n(remaining)})}</Text>{expedition.kind==='unavailable'&&canRefresh?<Text style={s.link}>{t('Refresh status')}</Text>:null}</View><View style={s.end}><Text style={[s.title,remaining===0&&s.warning]}>{remaining===null?'—':t('{used}/{limit} used',{used:n(FROSTFALL_EXPEDITION_DAILY_CLEARS-remaining),limit:n(FROSTFALL_EXPEDITION_DAILY_CLEARS)})}</Text>{expAction?<Text style={s.chevron}>›</Text>:null}</View></>;
 return <GameModalSurface visible={visible} presentation="dialog" surfaceStyle={{maxHeight:height*.86}} reduceMotion={reduceMotion} onClose={onClose}>
  <GameModalHeader domain="events" title={t(craftOnly?'Frostfall crafting':'Daily earning limits')} onClose={onClose}/>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={[s.meta,view.resetsAtMs===null&&s.warning]}>{t(view.resetsAtMs===null?'Account-wide · No further daily reset':'Account-wide · Resets 00:00 UTC')}</Text>
  {onCraft?<Pressable accessibilityRole="button" onPress={()=>open(onCraft)} style={s.row}>{craftRow}</Pressable>:<View style={s.row}>{craftRow}</View>}
  {!craftOnly&&view.expeditionEnabled?(expAction?<Pressable accessibilityRole="button" onPress={expAction} style={s.row}>{expBody}</Pressable>:<View style={s.row}>{expBody}</View>):null}
  {!craftOnly?<View style={[s.row,s.gift]}><Text style={[s.title,s.copy]}>{t('Daily festival gift')}</Text><Text style={s.meta}>{view.giftClaimed===null?t('Status unavailable'):t('{count}/1 claimed',{count:n(view.giftClaimed?1:0)})}</Text></View>:null}
  {!craftOnly?<Text style={[s.title,{color:C.good}]}>{t('Combat & gathering still earn currency.')}</Text>:null}
  <Text style={s.meta}>{t('Normal XP, loot and weekly objectives continue.')}</Text>
  {!craftOnly&&view.expeditionEnabled?<Text style={s.meta}>{t('Failed expeditions do not use a rewarded clear.')}</Text>:null}
  {view.resetsAtMs===null?<Text style={s.meta}>{t('Event earning ends before the next reset.')}</Text>:null}
  </ScrollView>
 </GameModalSurface>;
}
/** A single temporary cue in the existing recipe list. Do not fetch co-op data here. */
export function FrostfallCraftLimitBadge({state}:{state:GameState}){
 const now=useEventLimitClock(state.account.liveEvent?.eventId.startsWith('EVT_ANNUAL_012_')?state.account.liveEvent:undefined),view=frostfallDailyLimitView(state,now);
 const {t,n}=useCopy(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);const [open,setOpen]=useState(false);
 useEffect(()=>setOpen(false),[view?.eventId,view?.day]);
 if(!view||!view.craft||view.craft.remaining>EVENT_LIMIT_CRAFT_WARNING_REMAINING)return null;
 const craft=view.craft;
 return <><Pressable accessibilityRole="button" onPress={()=>setOpen(true)} style={({pressed})=>[s.badge,pressed&&s.pressed]}><Image source={visuals.commonCurrencyIcon} resizeMode="contain" accessible={false} style={{width:28,height:28}}/><View style={s.copy}><Text style={s.title}>{t('Frostfall crafting')} · {n(craft.used)}/{n(craft.limit)}</Text><Text style={s.meta}>{rateText(view,t,n)}</Text><Text style={[s.meta,craft.remaining===0&&s.warning]}>{craft.remaining===0?t('Limit reached'):t('{count} recipes left',{count:n(craft.remaining)})} · {craft.remaining===0?t('No direct crafting currency today'):t('Normal XP, loot and weekly objectives continue.')}</Text></View><Text style={s.chevron}>›</Text></Pressable>
 <EventDailyLimitDialog view={view} expedition={{kind:'unavailable'}} canRefresh={false} onRefresh={()=>{}} visible={open} onClose={()=>setOpen(false)} reduceMotion={state.settings.reduceMotion} craftOnly/></>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 footer:{flexDirection:'row',alignItems:'center',borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,minHeight:48,gap:8,paddingHorizontal:4,paddingVertical:6},
 stack:{alignItems:'stretch',flexDirection:'column',gap:4},cell:{flex:1,minWidth:0,gap:2},stackCell:{flexGrow:0,flexShrink:0,flexBasis:'auto',width:'100%'},leftDivider:{borderLeftWidth:StyleSheet.hairlineWidth,borderLeftColor:C.line,paddingLeft:8},topDivider:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingTop:6,flexBasis:'auto'},
 title:{fontSize:13,lineHeight:18,color:C.text,fontWeight:'700'},meta:{fontSize:11,lineHeight:16,color:C.muted},warning:{color:C.warning},link:{fontSize:12,color:C.accent,fontWeight:'700'},chevron:{fontSize:19,color:C.accent,fontWeight:'700',alignSelf:'center'},
 body:{paddingVertical:8,gap:8},row:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8,minHeight:48,paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 copy:{flexGrow:1,flexShrink:1,flexBasis:120,minWidth:0,gap:2},end:{flexShrink:1,minWidth:0,alignItems:'flex-end',gap:2},gift:{justifyContent:'space-between'},badge:{flexDirection:'row',alignItems:'center',minHeight:48,gap:8,paddingVertical:5,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},pressed:{opacity:.75},
 });}
