import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {contextText} from '../i18n/context-text';
import {useSocialText} from '../i18n/social';
import {useGuildActivityUiText} from '../i18n/guild-activity-ui';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {Panel} from './Panel';
import {GUILD_ACTIVITY_MILESTONE_DEFS,guildActivityNextMilestone} from '../core/guild-activity';
import {loadOnlineGuildActivityState,type OnlineGuildActivityState} from '../online/guild-muster';
import {radii,typography,type ThemeColors} from '../theme/theme';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameTheme} from '../theme/ThemeContext';

export function GuildActivitySummaryPanel({compact=false}:{compact?:boolean}){
 const st=useSocialText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),[state,setState]=useState<OnlineGuildActivityState|null>(null);
 useEffect(()=>{let active=true;void loadOnlineGuildActivityState().then(value=>{if(active)setState(value)}).catch(()=>{if(active)setState(null)});return()=>{active=false}},[]);
 if(!state)return null;
 return <GuildActivityMeter state={state} compact={compact}/>;
}

export function GuildActivityMeter({state,compact=false}:{state:OnlineGuildActivityState;compact?:boolean}){
 const st=useSocialText(),language=useGameLanguage(),{ui,milestone}=useGuildActivityUiText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),[detailsOpen,setDetailsOpen]=useState(false);
 const next=guildActivityNextMilestone(Math.min(100,state.activityPercent)),reserve=Math.max(0,state.activityPercent-100);
 const decayLabel=state.decayMode==='protected'?ui('Protected today'):state.decayMode==='partial'?ui('-{percent}% if today ends here',{percent:state.partialDecayPercent}):ui('-{percent}% if inactive',{percent:state.inactiveDecayPercent});
 const unlocked=GUILD_ACTIVITY_MILESTONE_DEFS.filter(row=>state.activityPercent>=row.threshold);
 const status=state.activityPercent>=100?st('Max activity'):state.decayMode==='protected'?st('Protected'):st('Building'),statusColor=state.activityPercent>=60?C.good:C.info;
 // 20 stripes of 5%: filled stripes are earned, the stripe that unlocks the next milestone is marked.
 const filled=Math.floor(Math.min(100,state.activityPercent)/5),nextStripe=next?Math.ceil(next.threshold/5)-1:-1,marker=gameplayAccentV2(C,'quests');
 const body=<>
  <View style={s.head}><View style={s.flex}>{!compact?<Text style={s.kicker}>{st("Active Guild")}</Text>:null}<Text accessibilityRole="header" style={[s.title,compact&&s.compactTitle]}>{compact?contextText(language,'guildActivity',st('Guild activity')):ui('{percent}% Guild Activity',{percent:state.activityPercent})}</Text></View><Text style={[s.status,{color:statusColor}]}>{compact?state.activityPercent+'% · ':''}{status}</Text></View>
  <View accessibilityRole="progressbar" accessibilityLabel={st("Guild Activity")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,state.activityPercent)} accessibilityValue={{min:0,max:100,now:Math.min(100,state.activityPercent)}} style={s.stripes}>{Array.from({length:20},(_,index)=><View key={index} accessible={false} style={[s.stripe,{backgroundColor:index<filled?C.good:index===nextStripe?marker:C.panel2},(index+1)%4===0&&index<19&&s.stripeGap]}/>)}</View>
  {reserve>0?<Text style={s.reserveText}>{ui("Activity Reserve {reserve}/10% · bonuses capped at 100%; reserve absorbs future decay.",{reserve})}</Text>:null}
  {next?<Text style={s.next}>{compact?ui('Next: {percent}% · {name}',{percent:next.threshold,name:milestone(next.name)}):ui('{percent}% until {name} · {description}',{percent:Math.max(0,next.threshold-state.activityPercent),name:milestone(next.name),description:milestone(next.description)})}</Text>:<Text style={s.next}>{st("All Guild Activity milestones active.")}</Text>}
  {compact?<Pressable accessibilityRole="button" accessibilityLabel={ui("Guild Activity details")} aria-expanded={detailsOpen} accessibilityState={{expanded:detailsOpen}} onPress={()=>setDetailsOpen(value=>!value)} style={s.disclosure}><Text style={s.copy}>{ui("{count}/5 milestones active",{count:unlocked.length})}</Text><Text style={s.detailLink}>{detailsOpen?ui('Less −'):ui('Details +')}</Text></Pressable>:null}
  {!compact||detailsOpen?<>
   <View style={s.metaRow}><Text style={s.meta}>{ui(state.activeMemberCount===1?'{count} recently active member · target {units} units':'{count} recently active members · target {units} units',{count:state.activeMemberCount,units:state.activityTargetUnits})}</Text><Text style={s.decay}>{decayLabel}</Text></View>
   <View style={s.milestones}>{GUILD_ACTIVITY_MILESTONE_DEFS.map(row=><View key={row.threshold} style={[s.milestone,state.activityPercent>=row.threshold&&s.on]}><Text style={[s.pct,state.activityPercent>=row.threshold&&s.pctOn]}>{row.threshold}%</Text><View style={s.flex}><Text style={s.name}>{milestone(row.name)}</Text><Text style={s.copy}>{milestone(row.description)}</Text></View></View>)}</View>
   <Text style={s.copy}>{ui('Guild Quests, Muster and completed Projects sustain this meter.')}</Text>
  </>:null}
 </>;
 return compact?<View style={s.compact}>{body}</View>:<Panel flat>{body}</Panel>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 compact:{gap:2},compactTitle:{fontSize:16,lineHeight:21,fontWeight:'800',color:gameplayAccentV2(C,'social')},status:{fontSize:12,lineHeight:17,fontWeight:'800'},stripes:{flexDirection:'row',gap:3,marginVertical:8},stripe:{flex:1,height:7,borderRadius:2},stripeGap:{marginRight:4},
 disclosure:{minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},detailLink:{fontSize:12,lineHeight:18,color:C.info,fontWeight:'600'},head:{flexDirection:'row',alignItems:'center',gap:8},flex:{flex:1,minWidth:0},kicker:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.8},title:{...typography.title,color:C.text},
 track:{height:9,borderRadius:5,overflow:'hidden',backgroundColor:C.panel2,marginVertical:8,position:'relative'},fill:{height:'100%',backgroundColor:C.good},reserve:{position:'absolute',top:0,bottom:0,backgroundColor:C.info},reserveText:{fontSize:12,color:C.info,fontWeight:'900',marginTop:3},
 metaRow:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:6},meta:{fontSize:12,color:C.muted,fontWeight:'700'},decay:{fontSize:12,color:C.info,fontWeight:'900'},
 next:{fontSize:13,lineHeight:19,color:C.text,fontWeight:'800',marginTop:6},milestones:{gap:5,marginTop:8},milestone:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8,padding:7,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2,opacity:.58},on:{opacity:1,borderColor:C.good,backgroundColor:C.goodSurface},pct:{width:36,fontSize:13,color:C.muted,fontWeight:'900'},pctOn:{color:C.good},name:{fontSize:13,color:C.text,fontWeight:'900'},copy:{fontSize:12,lineHeight:18,color:C.muted}
});}
