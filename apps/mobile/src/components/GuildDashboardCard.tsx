import {useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Pressable,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {StatusPill} from './StatusPill';
import {ThemedIcon} from './ThemedNavigationIcon';
import {loadOnlineGuildMuster} from '../online/guild-muster';
import {loadOnlineGuildRewardAttention} from '../online/guild-token-shop';
import {useAuthSession} from '../online/AuthSessionProvider';
import {typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textC} from '../i18n/screen-copy-c';

/**
 * Compact Guild check-in / claim widget for the Home dashboard. Only mounts for
 * guild members, so non-members pay no network cost and see nothing. Tapping
 * opens the Guild tab, where the full Hall summary handles claiming.
 */
export function GuildDashboardCard({onOpenGuild}:{onOpenGuild:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const language=useGameLanguage();
 const {session}=useAuthSession(),accountId=session?.user.id;
 const [muster,setMuster]=useState<{accountId:string;checkedIn:boolean}|null>(null);
 const checkedIn=muster&&muster.accountId===accountId?muster.checkedIn:null;
 const activeAccount=useRef(accountId);activeAccount.current=accountId;
 const [attention,setAttention]=useState<{accountId:string;count:number}|null>(null);
 const mounted=useRef(true),generation=useRef(0),inFlight=useRef(false);

 const load=async()=>{
  if(!mounted.current||!accountId||inFlight.current||(AppState.currentState!=='active'&&AppState.currentState!==null))return;
  const request=++generation.current;inFlight.current=true;
  try{
   const [musterResult,attentionResult]=await Promise.allSettled([loadOnlineGuildMuster(),loadOnlineGuildRewardAttention()]);
   if(!mounted.current||generation.current!==request||activeAccount.current!==accountId)return;
   setMuster(musterResult.status==='fulfilled'&&musterResult.value?.state?{accountId,checkedIn:musterResult.value.state.checkedIn===true}:null);
   setAttention(attentionResult.status==='fulfilled'&&attentionResult.value!==null?{accountId,count:attentionResult.value}:null);
  }finally{if(generation.current===request)inFlight.current=false;}
 };

 useEffect(()=>{
  mounted.current=true;inFlight.current=false;setAttention(null);setMuster(null);
  void load();
  const listener=AppState.addEventListener('change',next=>{if(next==='active')void load()});
  return()=>{mounted.current=false;generation.current++;inFlight.current=false;listener.remove();};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[accountId]);

 const ready=attention&&attention.accountId===accountId?attention.count:0;
 const statusLabel=textC(language,checkedIn===null?'Guild':checkedIn?'Checked in':'Check-in due');

 return <Pressable accessibilityRole="button" accessibilityLabel={`${textC(language,'Guild')} · ${statusLabel}${ready?` · ${textC(language,'{count} to claim',{count:ready})}`:''}`} onPress={onOpenGuild} style={({pressed})=>[s.card,pressed&&s.pressed]}>
  <View style={s.icon}><ThemedIcon name="guild" size={26}/></View>
  <View style={s.body}>
   <View style={s.top}>
    <Text style={s.kicker}>{textC(language,'YOUR GUILD')}</Text>
    <StatusPill label={textC(language,checkedIn===null?'SYNCING':checkedIn?'CHECKED IN':'CHECK-IN DUE')} tone={checkedIn?'good':checkedIn===false?'warning':'muted'}/>
   </View>
   <Text style={s.line}>{ready>0
    ? textC(language,ready===1?'{count} Guild Token reward ready to claim':'{count} Guild Token rewards ready to claim',{count:ready})
    : textC(language,checkedIn===null?'Open Guild to check today’s rewards':checkedIn?'Attendance recorded today':'Open to record today’s Muster')}</Text>
  </View>
  {ready>0
   ?<GameButton compact title={textC(language,'Claim {count}',{count:ready})} onPress={onOpenGuild}/>
   :<Text style={s.arrow}>›</Text>}
 </Pressable>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 card:{flexDirection:'row',alignItems:'center',gap:11,padding:12,borderRadius:14,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 pressed:{opacity:.8},
 icon:{width:40,height:40,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},
 body:{flex:1,minWidth:0,gap:3},
 top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 kicker:{...typography.caption,color:C.accentSoft,fontWeight:'900',letterSpacing:.7},
 line:{fontSize:12.5,color:C.muted,fontWeight:'600'},
 arrow:{fontSize:22,color:C.muted,fontWeight:'800',paddingHorizontal:4},
});}
