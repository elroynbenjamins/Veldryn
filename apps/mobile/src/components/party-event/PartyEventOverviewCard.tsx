import {useMemo} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {usePartyEventText} from '../../i18n/party-events';
import {formatLocalizedNumber} from '../../i18n/translator';
import {useGameTheme} from '../../theme/ThemeContext';
import {radii,spacing,type ThemeColors} from '../../theme/theme';
import {partyEventBannerArt,partyEventFamilyTint,PARTY_EVENT_BANNER_INK} from '../../theme/party-event-art';
import {partyEventCountdown,partyEventHeadline,partyEventNeedsAttention,partyEventNextStep,type PartyEventStatus} from '../../core/party-events-live';
import {PARTY_EVENT_FAMILY_COPY} from '../../content/party-event-content';
import {PARTY_EVENT_CLOCK_LABEL,PARTY_EVENT_NEXT_STEP_TEXT} from './PartyEventLivePanel';

/** The event in one card for the Party overview: which story, how long is left, and the one thing
 * to do next. Tapping it opens the Event view. It reads the same headline as the Event view's
 * banner. Renders nothing while Party Events are closed. */
export function PartyEventOverviewCard({status,onOpen}:{status:PartyEventStatus|null;onOpen:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{gl,language}=usePartyEventText();
 if(!status?.released)return null;
 const headline=partyEventHeadline(status),resting=headline.state==='resting',over=headline.state==='over';
 const copy=headline.family?PARTY_EVENT_FAMILY_COPY[headline.family]:null,art=partyEventBannerArt(headline.family);
 const step=partyEventNextStep(status),attention=partyEventNeedsAttention(status);
 const left=partyEventCountdown(headline.until,status.serverNow);
 const clock=!left?'':left.days>0?gl('{d}d {h}h').replace('{d}',String(left.days)).replace('{h}',String(left.hours))
  :gl('{h}h {m}m').replace('{h}',String(left.hours)).replace('{m}',String(left.minutes));
 const timeText=headline.state==='finale'?gl('Finale under way'):over?gl('Event over'):clock?gl(PARTY_EVENT_CLOCK_LABEL[headline.state])+' '+clock:'';
 // In a rest there is nothing to do, so the line says what stays open instead.
 const stepText=resting?gl('The Sigil shop stays open between events.')
  :gl(PARTY_EVENT_NEXT_STEP_TEXT[step.kind]).replace('{left}',formatLocalizedNumber(language,'left' in step?step.left:0));
 const action=step.kind==='start'?'Choose a difficulty':step.kind==='save_gear'?'Review lineup':step.kind==='collect'?'Collect reward':'Open';
 const title=copy?gl(copy.name):gl('Party Event');
 const eyebrow=gl(resting?'NEXT PARTY EVENT':over?'PARTY EVENT · RESULT':'PARTY EVENT');
 return <Pressable accessibilityRole="button" accessibilityHint={gl('Opens the Event view')}
  accessibilityLabel={[eyebrow,title,timeText,stepText,attention?gl('needs you'):''].filter(Boolean).join(', ')} onPress={onOpen}
  style={({pressed})=>[s.card,{borderColor:attention?C.accent:C.line,borderLeftColor:partyEventFamilyTint(headline.family)},pressed&&s.pressed]}>
  <View style={s.text}>
   <View style={s.row}><Text style={s.eyebrow} numberOfLines={2}>{eyebrow}</Text>{attention?<View style={s.dot} accessibilityElementsHidden importantForAccessibility="no"/>:null}</View>
   <Text style={s.title} numberOfLines={2}>{title}</Text>
   {stepText?<Text style={[s.step,attention&&{color:C.text}]} numberOfLines={3}>{stepText}</Text>:null}
   <View style={s.foot}>{timeText?<Text style={s.time}>{timeText}</Text>:<View/>}<Text style={s.open}>{gl(action)+'\u00a0›'}</Text></View>
  </View>
  {art?<Image source={art} resizeMode="cover" style={s.art} accessibilityElementsHidden importantForAccessibility="no"/>:null}
 </Pressable>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 card:{flexDirection:'row',alignItems:'center',gap:spacing.md,padding:spacing.md,borderRadius:radii.md,borderWidth:1,borderLeftWidth:4,backgroundColor:C.panel2,minHeight:44},
 pressed:{opacity:.82},
 text:{flex:1,minWidth:0,gap:3},
 row:{flexDirection:'row',alignItems:'center',gap:6},
 eyebrow:{flexShrink:1,color:C.muted,fontSize:11,fontWeight:'800',letterSpacing:.6},
 dot:{width:8,height:8,borderRadius:4,backgroundColor:C.accent},
 title:{color:C.text,fontSize:16,fontWeight:'900'},
 step:{color:C.muted,fontSize:13,lineHeight:18},
 foot:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',columnGap:spacing.sm,marginTop:4},
 time:{flexShrink:1,color:C.muted,fontSize:12,fontWeight:'700'},
 open:{color:C.accent,fontSize:13,fontWeight:'800'},
 art:{width:72,height:72,alignSelf:'center',borderRadius:radii.sm,backgroundColor:PARTY_EVENT_BANNER_INK.placeholder},
});}
