import {useEffect,useState} from 'react';
import {ActivityIndicator,Image,StyleSheet,Text,View} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {useGameTheme} from '../theme/ThemeContext';
import {useEventPreviewAccess} from '../online/event-preview-access';
import {getWinterHearthGuildSnapshot,type WinterHearthGuildSnapshot} from '../online/winter-hearth-guild';
import {WINTER_HEARTH_2026_ID,WINTER_HEARTH_2026_START_MS,WINTER_HEARTH_CHRISTMAS_LIGHTS_ITEM_ID,winterHearthStageFromProgress} from '../core/winter-hearth-2026';
import {winterHearthMarketSource} from '../theme/winter-hearth-market-assets';
import {FrostfallAmbient} from './FrostfallAmbient';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {ResourceIcon} from './ResourceIcon';
import {GuildBannerArtwork,GuildFrameSwatch} from './GuildHeraldry';

type Props={characterId?:string;live:boolean;canOpen:boolean;reduceMotion?:boolean;onOpen:()=>void};
const milestones=[0,25,50,75,100] as const;
/** Read-only seasonal directory. Live contributions and rewards remain on the existing guild event screen. */
export function GuildEventHub(props:Props){
 return <ScopedGuildEventHub key={JSON.stringify([props.characterId??null,props.live])} {...props}/>;
}
function ScopedGuildEventHub({characterId,live,canOpen,reduceMotion,onOpen}:Props){
 const C=useGameTheme(),language=useGameLanguage();
 const gl=(value:string)=>localizeGameplay(language,value),fmt=(value:number)=>value.toLocaleString(language);
 const now=Date.now(),grant=useEventPreviewAccess(live?undefined:characterId,now);
 const preview=!live&&now<WINTER_HEARTH_2026_START_MS&&grant?.eventId===WINTER_HEARTH_2026_ID;
 const [snapshot,setSnapshot]=useState<WinterHearthGuildSnapshot|null>(null),[loading,setLoading]=useState(live),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{
  setSnapshot(null);setError(false);setLoading(live);
  if(!live)return;
  let current=true;
  void getWinterHearthGuildSnapshot().then(row=>{if(current)setSnapshot(row)}).catch(()=>{if(current)setError(true)}).finally(()=>{if(current)setLoading(false)});
  return()=>{current=false};
 },[live,revision]);
 const available=live&&snapshot?.inGuild===true&&snapshot.enabled===true;
 const stage=preview?0:available?winterHearthStageFromProgress(snapshot?.logs??0,snapshot?.lights??0,snapshot?.logsGoal,snapshot?.lightsGoal):0;
 return <View style={s.stack}>
  <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{gl('Guild Events')}</Text>
  {!live&&!preview?<Panel><Text style={[s.copy,{color:C.muted}]}>{gl('No active guild events.')}</Text></Panel>:<Panel accentColor="#86c9e9">
   <Text style={[s.title,{color:C.text}]}>{gl('Winter Hearth')}</Text>
   <Text style={[s.copy,{color:C.muted}]}>{gl('Build the market together and earn permanent guild cosmetics.')}</Text>
   {preview||available?<><View style={s.art}><Image source={winterHearthMarketSource(stage)} resizeMode="cover" style={s.artImage} accessible={false}/><FrostfallAmbient variant={stage>=75?'snow-and-lights':'snow'} reduceMotion={reduceMotion}/></View>
    <View style={s.stages}>{milestones.map(p=><View key={p} style={s.stage}><View style={[s.dot,{backgroundColor:p<=stage?C.accent:C.panel2,borderColor:p<=stage?C.accent:C.lineStrong}]}/><Text style={[s.small,{color:p<=stage?C.accent:C.muted}]}>{p}%</Text></View>)}</View>
    {preview?<><Text style={[s.copy,{color:C.muted}]}>{gl('Private event preview')} · {gl('December 3–26')}</Text><Text style={[s.copy,{color:C.muted}]}>{gl('Both tracks must reach the next milestone.')}</Text><Text style={[s.title,{color:C.text}]}>{gl('Permanent guild cosmetics')}</Text><View style={s.rewards}><View style={s.reward}><GuildBannerArtwork height={64} bannerId="banner_frostfall_standard_2026"/><Text style={[s.small,{color:C.muted}]}>75%</Text></View><View style={s.reward}><GuildFrameSwatch size={88} frameId="border_frostfall_frozen_majesty_2026"/><Text style={[s.small,{color:C.muted}]}>100%</Text></View></View></>:available?<>{[['Logs',snapshot?.logs??0,snapshot?.logsGoal??25000],['Christmas Lights',snapshot?.lights??0,snapshot?.lightsGoal??2500]].map(([label,count,goal])=><View key={String(label)} style={s.track}><View style={s.row}><View style={{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:6}}>{label==='Christmas Lights'?<ResourceIcon resourceId={WINTER_HEARTH_CHRISTMAS_LIGHTS_ITEM_ID} size={20}/>:null}<Text style={[s.copy,{color:C.text}]}>{gl(String(label))}</Text></View><Text style={[s.small,{color:C.muted}]}>{fmt(Number(count))} / {fmt(Number(goal))}</Text></View><View style={[s.bar,{backgroundColor:C.panel2}]}><View style={[s.fill,{width:Math.min(100,Number(count)/Number(goal)*100)+'%' as `${number}%`,backgroundColor:label==='Logs'?C.accent:C.warning}]}/></View></View>)}</>:null}
   </>:loading?<ActivityIndicator color={C.accent}/>:<><Text style={[s.copy,{color:C.muted}]}>{gl(error?'Unable to refresh guild event progress.':'Winter Hearth is not available.')}</Text><GameButton compact tone="secondary" title={gl('Refresh')} onPress={()=>setRevision(n=>n+1)}/></>}
   {live?<GameButton title={gl('Open guild event')} disabled={!canOpen||!available} onPress={onOpen}/>:null}
  </Panel>}
 </View>;
}
const s=StyleSheet.create({stack:{gap:10},heading:{fontSize:20,fontWeight:'900'},title:{fontSize:16,fontWeight:'800'},copy:{fontSize:12,lineHeight:18},small:{fontSize:11,fontWeight:'700'},art:{width:'100%',aspectRatio:16/9,borderRadius:8,overflow:'hidden'},artImage:{position:'absolute',left:0,top:0,width:'100%',height:'100%'},stages:{flexDirection:'row',gap:4},stage:{flex:1,alignItems:'center',gap:4},dot:{height:5,width:'100%',borderRadius:3,borderWidth:1},track:{gap:4},row:{flexDirection:'row',justifyContent:'space-between',gap:6,flexWrap:'wrap'},bar:{height:6,borderRadius:3,overflow:'hidden'},fill:{height:6,borderRadius:3},rewards:{flexDirection:'row',gap:10},reward:{flex:1,alignItems:'center',justifyContent:'space-between',gap:5}});
