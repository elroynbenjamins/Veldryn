import {timeUnits} from '../i18n/duration-format';
import {useEffect,useMemo,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,type ScrollViewInstance} from 'react-native';
import type {ChronicleMetric,ChronicleView} from '../content/remembrance-view';
import {buildRemembranceStory,storyMetricDate,storyMetricValue,type StoryChapterId} from '../content/remembrance-story';
import {remembranceText,type RemembranceTextKey} from '../i18n/remembrance';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {remembranceHero,remembranceTickets} from '../theme/remembrance-visuals';
import type {UiIconName} from '../theme/ui-icons';
import {UiIcon} from './UiIcon';
import {GameModalSurface} from './GameModalSurface';
import {GameButton} from './GameButton';
import {RemembranceFireworks} from './RemembranceFireworks';
import {useMusicOverride,useAudioPreferences,audioPreferences,setAudioPreferences,stopMusicPreview} from '../storage/audio';
import {musicContextPreference} from '../core/audio-preferences';

type Ready=Extract<ChronicleView,{status:'ready'}>;
// Distinct chapter palettes, designed around the existing fantasy pixel-art.
// Solid surfaces remain legible across devices and high font scales.
const palettes:Record<StoryChapterId,{bg:string;accent:string;soft:string;icon:UiIconName}>={
 opening:{bg:'#251B3F',accent:'#FFE0A0',soft:'#DFC9F4',icon:'calendar'},
 attendance:{bg:'#303052',accent:'#FFE0A0',soft:'#E1DFF7',icon:'calendar'},
 time:{bg:'#183249',accent:'#9DEBFF',soft:'#D3EBF5',icon:'calendar'},
 combat:{bg:'#461F33',accent:'#FFD29F',soft:'#F3D0D9',icon:'dungeon'},
 gathering:{bg:'#173A32',accent:'#C4F2A5',soft:'#D5EDE2',icon:'world'},
 craft:{bg:'#46311D',accent:'#FFDA92',soft:'#F4E0C0',icon:'inventory'},
 exploration:{bg:'#203D52',accent:'#9FE8F0',soft:'#D6E8F5',icon:'world'},
 collection:{bg:'#38244D',accent:'#F7C8FF',soft:'#EBD9F7',icon:'companions'},
 closing:{bg:'#241C3C',accent:'#FFE0A0',soft:'#E4D6F1',icon:'events'},
};
function Provenance({metric,language,t,color}:{metric:ChronicleMetric;language:string;t:(key:RemembranceTextKey)=>string;color:string}){
 if(metric.coverage==='complete')return null;
 return <Text style={[s.provenance,{color}]}>{t(metric.coverage==='snapshot'?'observed':'tracked')} {storyMetricDate(metric.trackedSinceMs,language)}</Text>;
}
/** Self-paced private recap: no autoplay, sharing, unverified rankings or data
 * outside the immutable Chronicle. The native modal owns safe-area handling. */
export function RemembranceStory({view,reduceMotion,onClose}:{view:Ready;reduceMotion:boolean;onClose:()=>void}){
 const language=useGameLanguage(),t=(key:RemembranceTextKey)=>remembranceText(language,key);
 // One mounted scene, one looping player. Chapter changes never restart it.
 useEffect(()=>{stopMusicPreview();},[]);
 useMusicOverride('remembrance');
 const [audio]=useAudioPreferences(),musicChoice=musicContextPreference(audio,'remembrance');
 const musicOn=audio.music>0&&musicChoice.enabled;
 const toggleMusic=()=>{const latest=audioPreferences();if(latest.music===0)return;const choice=musicContextPreference(latest,'remembrance');void setAudioPreferences({...latest,musicContexts:{...latest.musicContexts,remembrance:{...choice,enabled:!choice.enabled}}});};
 const chapters=useMemo(()=>buildRemembranceStory(view),[view]);
 const [index,setIndex]=useState(0),[systemReduced,setSystemReduced]=useState(true),[foreground,setForeground]=useState(AppState.currentState==='active'),[fireworks,setFireworks]=useState(false);
 const scroll=useRef<ScrollViewInstance>(null),opacity=useRef(new Animated.Value(1)).current,celebrated=useRef(false);
 const {width,fontScale,height}=useWindowDimensions(),compact=width<360||fontScale>=1.25,short=height<650;
 const chapter=chapters[Math.min(index,chapters.length-1)],palette=palettes[chapter.id],last=index===chapters.length-1;
 const motion=foreground&&!reduceMotion&&!systemReduced;
 useEffect(()=>{
  let active=true;void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)setSystemReduced(v)}).catch(()=>{});
  const accessibility=AccessibilityInfo.addEventListener('reduceMotionChanged',setSystemReduced);
  const lifecycle=AppState.addEventListener('change',status=>{setForeground(status==='active');if(status!=='active')setFireworks(false);});
  return()=>{active=false;accessibility.remove();lifecycle.remove();};
 },[]);
 useEffect(()=>{
  opacity.stopAnimation();
  if(!motion){opacity.setValue(1);return;}
  opacity.setValue(.65);
  const anim=Animated.timing(opacity,{toValue:1,duration:280,easing:Easing.out(Easing.cubic),useNativeDriver:true,isInteraction:false});
  anim.start();return()=>anim.stop();
 },[chapter.id,motion,opacity]);
 useEffect(()=>{
  if(!motion){setFireworks(false);return;}
  if(chapter.id==='opening'&&!celebrated.current){celebrated.current=true;setFireworks(true);}
  else if(chapter.id!=='opening')setFireworks(false);
 },[chapter.id,motion]);
 const go=(next:number)=>{setFireworks(false);setIndex(Math.max(0,Math.min(next,chapters.length-1)));scroll.current?.scrollTo({y:0,animated:false});};
 const metric=chapter.featured;
 const rank=chapter.ranked??[];
 const support=chapter.supporting;
 return <GameModalSurface visible onClose={onClose} reduceMotion={!motion} presentation="fullscreen" surfaceStyle={[s.surface,{backgroundColor:'#151221'}]}>
  <View style={s.shell}>
   <View style={s.top}>
    <View style={s.progress} accessible accessibilityRole="progressbar" accessibilityLabel={t('storyChapter')} accessibilityValue={{min:1,max:chapters.length,now:index+1}}>
     {chapters.map((c,i)=><View key={c.id} style={[s.segment,{backgroundColor:i<=index?palette.accent:'#50485F'}]}/>)}
    </View>
    <View style={s.topRow}><Text style={s.private}>{t('storyPrivate')} · {index+1}/{chapters.length}</Text><View style={s.topActions}><Pressable accessibilityRole="switch" accessibilityLabel={t('storyMusic')} accessibilityState={{checked:musicOn,disabled:audio.music===0}} disabled={audio.music===0} onPress={toggleMusic} style={[s.musicToggle,!musicOn&&s.musicMuted]}><Text style={s.musicText}>{musicOn?'♫':'♫ ×'}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel={t('storyClose')} onPress={onClose} style={s.close}><Text style={s.closeText}>×</Text></Pressable></View></View>
   </View>
   <Animated.View style={[s.chapter,{backgroundColor:palette.bg,borderColor:palette.accent,opacity}]}>
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.decor}>
     <View style={[s.ring,s.ringOuter,{borderColor:palette.accent}]}/><View style={[s.ring,s.ringInner,{borderColor:palette.accent}]}/>
     <View style={[s.diamond,{backgroundColor:palette.accent}]}/><View style={[s.diamond,s.diamondSmall,{backgroundColor:palette.accent}]}/>
    </View>
    <ScrollView key={chapter.id} ref={scroll} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[s.content,(compact||short)&&s.contentCompact]}>
     {chapter.id==='opening'?<Image source={remembranceHero} accessible={false} resizeMode="contain" style={s.hero}/>:<View style={[s.iconFrame,{borderColor:palette.accent}]}><UiIcon name={palette.icon} size={short?34:46}/></View>}
     <Text accessibilityRole="header" style={[s.heading,short&&s.headingShort,{color:palette.accent}]}>{t(chapter.title)}</Text>
     <Text style={[s.copy,{color:palette.soft}]}>{t(chapter.subtitle)}</Text>
     {chapter.id==='opening'?<View style={s.opening}><Text style={[s.year,{color:palette.accent}]}>2026</Text><Text style={[s.label,{color:palette.soft}]}>{t('joined')}</Text><Text style={s.date}>{storyMetricDate(view.accountCreatedAtMs,language)}</Text>{chapters.length===2?<Text style={[s.copy,{color:palette.soft}]}>{t('storyNoTotals')}</Text>:null}</View>:null}
     {metric?<View style={[s.featured,{borderTopColor:palette.accent}]}>
      <Text style={[s.big,compact&&s.bigCompact,{color:palette.accent}]}>{timeUnits(language,storyMetricValue(metric,language))}</Text>
      <Text style={s.featureLabel}>{t(metric.key)}</Text>
      <Provenance metric={metric} language={language} t={t} color={palette.soft}/>
     </View>:null}
     {chapter.id==='closing'&&support.length>0?<View style={s.support}><Text style={[s.label,{color:palette.soft}]}>{t('storyYearHighlights')}</Text><View style={[s.summaryGrid,compact&&s.summaryStack]}>{support.map(m=><View key={m.key} style={[s.summaryTile,compact&&s.summaryTileWide,{borderColor:palette.accent+'55'}]}><Text style={[s.summaryValue,{color:palette.accent}]}>{timeUnits(language,storyMetricValue(m,language))}</Text><Text style={s.statLabel}>{t(m.key)}</Text><Provenance metric={m} language={language} t={t} color={palette.soft}/></View>)}</View></View>:null}
     {chapter.id!=='closing'&&support.length>0?<View style={s.support}>{support.map(m=><View key={m.key} style={s.statRow}>
      <View style={s.statCopy}><Text style={s.statLabel}>{t(m.key)}</Text><Provenance metric={m} language={language} t={t} color={palette.soft}/></View>
      <Text style={[s.statValue,{color:palette.accent}]}>{timeUnits(language,storyMetricValue(m,language))}</Text>
     </View>)}</View>:null}
     {rank.length>0?<View style={s.support}>{chapter.topActivity?<Text style={[s.topHighlight,{color:palette.accent}]}>{t('topActivity')} · {t(chapter.topActivity.key)}</Text>:null}<Text style={[s.label,{color:palette.soft}]}>{t('storyTopThree')}</Text>
      {rank.map(m=><View key={m.key} style={s.rankRow}><Text style={[s.rankIndex,{color:palette.accent}]}>{rank.findIndex(row=>row.value===m.value)+1}</Text><View style={s.statCopy}><Text style={s.statLabel}>{t(m.key)}</Text><View style={s.track}><View style={[s.fill,{backgroundColor:palette.accent,width:(m.value/rank[0].value*100)+'%' as `${number}%`}]}/></View><Provenance metric={m} language={language} t={t} color={palette.soft}/></View><Text style={[s.statValue,{color:palette.accent}]}>{timeUnits(language,storyMetricValue(m,language))}</Text></View>)}
     </View>:null}
     {chapter.id==='closing'?<View style={s.opening}>{remembranceTickets.chronicle?<Image source={remembranceTickets.chronicle} accessible={false} resizeMode="contain" style={s.ticket}/>:null}<Text style={[s.label,{color:palette.soft}]}>{t('frozen')}</Text><Text style={s.date}>{storyMetricDate(view.cutoffAtMs,language)} · 00:00 UTC</Text><Text style={[s.copy,{color:palette.soft}]}>{t('storyVerified')}</Text></View>:null}
     {view.metrics.some(m=>m.coverage==='partial')?<Text style={[s.provenance,s.disclaimer,{color:palette.soft}]}>{t('partial')}</Text>:null}
    </ScrollView>
    {fireworks&&motion?<RemembranceFireworks onComplete={()=>setFireworks(false)}/>:null}
   </Animated.View>
   <View style={[s.controls,compact&&s.controlsCompact]}>
    <GameButton tone="secondary" title={t('storyBack')} disabled={index===0} onPress={()=>go(index-1)} style={[s.control,compact&&s.controlCompact]}/>
    <GameButton title={t(last?'storyDetails':'storyNext')} onPress={last?onClose:()=>go(index+1)} colors={{backgroundColor:palette.accent,borderColor:palette.accent,textColor:'#21182C'}} style={s.control}/>
   </View>
   {!last?<Pressable accessibilityRole="button" accessibilityLabel={t('storyDetails')} onPress={onClose} style={s.skip}><Text style={s.skipText}>{t('storyDetails')}</Text></Pressable>:null}
  </View>
 </GameModalSurface>;
}
const s=StyleSheet.create({
 surface:{paddingHorizontal:12},shell:{flex:1,minHeight:0,gap:10},top:{gap:4},progress:{flexDirection:'row',gap:4},segment:{flex:1,height:4,borderRadius:2},
 topRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},topActions:{flexDirection:'row',alignItems:'center'},musicToggle:{minWidth:44,minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:6},musicMuted:{opacity:.55},musicText:{color:'#FFE0A0',fontSize:18,fontWeight:'700'},private:{color:'#DCD0EA',fontSize:12,fontWeight:'700'},close:{width:44,height:44,alignItems:'center',justifyContent:'center'},closeText:{color:'#FFFFFF',fontSize:28},
 chapter:{flex:1,minHeight:0,borderWidth:1,borderRadius:20,overflow:'hidden'},decor:{...StyleSheet.absoluteFill,overflow:'hidden'},ring:{position:'absolute',borderRadius:250,borderWidth:1,opacity:.18},ringOuter:{width:350,height:350,top:-170,right:-130},ringInner:{width:260,height:260,top:-110,right:-95},diamond:{position:'absolute',width:90,height:90,opacity:.08,transform:[{rotate:'45deg'}],left:-35,bottom:45},diamondSmall:{width:34,height:34,left:22,bottom:10},
 content:{flexGrow:1,justifyContent:'center',padding:22,gap:15},contentCompact:{padding:14,gap:10},hero:{width:'100%',aspectRatio:900/318},iconFrame:{width:68,height:68,borderRadius:20,borderWidth:1,alignItems:'center',justifyContent:'center',alignSelf:'flex-start',backgroundColor:'#FFFFFF12'},
 heading:{fontSize:34,fontWeight:'900',letterSpacing:-.7},headingShort:{fontSize:28},copy:{fontSize:15,lineHeight:22},opening:{gap:7,paddingVertical:6},year:{fontSize:60,fontWeight:'900',letterSpacing:-2},label:{fontSize:13,fontWeight:'800'},date:{color:'#FFFFFF',fontSize:19,fontWeight:'800'},
 featured:{borderTopWidth:1,paddingTop:14,gap:5},big:{fontSize:44,fontWeight:'900',letterSpacing:-1,fontVariant:['tabular-nums']},bigCompact:{fontSize:34},featureLabel:{fontSize:19,fontWeight:'800',color:'#FFFFFF'},provenance:{fontSize:11,lineHeight:16},disclaimer:{marginTop:4},
 summaryGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:8},summaryStack:{flexDirection:'column'},summaryTile:{width:'48%',padding:12,borderWidth:1,borderRadius:12,backgroundColor:'#FFFFFF08',gap:4},summaryTileWide:{width:'100%'},summaryValue:{fontSize:24,fontWeight:'900',fontVariant:['tabular-nums']},
 support:{gap:8},statRow:{paddingVertical:7,borderBottomWidth:1,borderBottomColor:'#FFFFFF25',flexDirection:'row',alignItems:'center',gap:10,flexWrap:'wrap'},statCopy:{flex:1,minWidth:100,gap:3},statLabel:{fontSize:14,fontWeight:'700',color:'#FFFFFF'},statValue:{fontSize:17,fontWeight:'900',fontVariant:['tabular-nums']},
 topHighlight:{fontSize:18,fontWeight:'900'},rankRow:{flexDirection:'row',gap:9,alignItems:'center',paddingVertical:4,flexWrap:'wrap'},rankIndex:{fontSize:18,fontWeight:'900',width:20},track:{height:5,borderRadius:3,backgroundColor:'#FFFFFF22',overflow:'hidden'},fill:{height:5,borderRadius:3},
 ticket:{width:150,height:105,alignSelf:'center'},controls:{flexDirection:'row',gap:8},controlsCompact:{flexDirection:'column'},control:{flex:1,minHeight:48},controlCompact:{flex:0},skip:{alignSelf:'center',minHeight:44,justifyContent:'center',paddingHorizontal:10},skipText:{color:'#E2D6F0',fontSize:13,fontWeight:'700',textAlign:'center'},
});
