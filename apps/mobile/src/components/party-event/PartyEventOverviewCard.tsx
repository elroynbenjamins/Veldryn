import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameplayText} from '../../i18n/gameplay';
import {formatLocalizedNumber} from '../../i18n/translator';
import {useGameTheme} from '../../theme/ThemeContext';
import {radii,spacing,type ThemeColors} from '../../theme/theme';
import {partyEventFamilyTint} from '../../theme/party-event-art';
import {partyEventNeedsAttention,partyEventNextStep,partyEventPhase,type PartyEventStatus} from '../../core/party-events-live';
import {PARTY_EVENT_FAMILY_COPY} from '../../content/party-event-content';
import {PARTY_EVENT_NEXT_STEP_TEXT} from './PartyEventLivePanel';

/** How long until a moment, in the two largest units. */
function until(iso:string|null|undefined,nowMs:number):string{
 const ms=iso?Date.parse(iso)-nowMs:NaN;
 if(!Number.isFinite(ms)||ms<=0)return '';
 const minutes=Math.floor(ms/60_000),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60);
 return days>0?days+'d '+hours+'h':hours>0?hours+'h '+minutes%60+'m':Math.max(1,minutes)+'m';
}
/** The event in one card for the Party overview: which story, how long is left, and the one thing
 * to do next. Tapping it opens the Event view. Renders nothing while Party Events are closed. */
export function PartyEventOverviewCard({status,nowMs,onOpen}:{status:PartyEventStatus|null;nowMs:number;onOpen:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{gl,language}=useGameplayText();
 if(!status?.released)return null;
 const phase=partyEventPhase(status),event=status.event,family=event?.family??status.cadence.family??null;
 const copy=family?PARTY_EVENT_FAMILY_COPY[family]:null,step=partyEventNextStep(status),attention=partyEventNeedsAttention(status);
 const resting=phase==='resting';
 const time=resting?until(status.cadence.nextEventStart,nowMs):until(event?.endsAt??status.cadence.eventEnd,nowMs);
 const timeText=!time?'':gl(resting?'Starts in':event?'Finale in':'Ends in')+' '+time;
 const stepText=resting?gl('No event this week. The Sigil shop stays open.')
  :gl(PARTY_EVENT_NEXT_STEP_TEXT[step.kind]).replace('{left}',formatLocalizedNumber(language,'left' in step?step.left:0));
 const title=copy&&!resting?gl(copy.name):gl('Party Event');
 return <Pressable accessibilityRole="button" accessibilityLabel={title+(timeText?', '+timeText:'')+(stepText?', '+stepText:'')+(attention?', '+gl('needs you'):'')} onPress={onOpen}
  style={({pressed})=>[s.card,{borderColor:attention?C.accent:C.line,borderLeftColor:partyEventFamilyTint(family)},pressed&&s.pressed]}>
  <View style={s.row}><Text style={s.eyebrow}>{gl(resting?'NEXT PARTY EVENT':'PARTY EVENT')}</Text>{timeText?<Text style={s.time}>{timeText}</Text>:null}</View>
  <View style={s.row}><Text style={s.title} numberOfLines={1}>{title}</Text>{attention?<View style={s.dot} accessibilityElementsHidden importantForAccessibility="no"/>:null}</View>
  {stepText?<Text style={[s.step,attention&&{color:C.text}]} numberOfLines={2}>{stepText}</Text>:null}
  <Text style={s.open}>{gl('Open event')} ›</Text>
 </Pressable>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 card:{gap:4,padding:spacing.md,borderRadius:radii.md,borderWidth:1,borderLeftWidth:4,backgroundColor:C.panel2,minHeight:44},
 pressed:{opacity:.82},
 row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:spacing.sm},
 eyebrow:{color:C.muted,fontSize:11,fontWeight:'800',letterSpacing:.6},
 time:{color:C.muted,fontSize:13,fontWeight:'700'},
 title:{flex:1,color:C.text,fontSize:16,fontWeight:'900'},
 dot:{width:10,height:10,borderRadius:5,backgroundColor:C.accent},
 step:{color:C.muted,fontSize:13,lineHeight:18},
 open:{color:C.accent,fontSize:13,fontWeight:'800',marginTop:2},
});}
