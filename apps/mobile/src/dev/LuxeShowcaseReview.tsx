import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Animated,Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import {DraconicDominionPreview} from '../components/profile/DraconicDominionPreview';
import {VerifiedCandidateShowcase} from '../components/profile/VerifiedCandidateShowcase';
import {getDraconicAssets} from '../theme/draconic-integration-assets';
import {LUXE_SIGNATURE_WINDOW,luxeShowcaseAccentTracks,type LuxeAccentTheme} from '../core/luxe-showcase-accents';
import {luxeShowcaseCard} from '../core/luxe-showcase-identity-layout';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';

/** Interactive review of the four retained Luxe showcases. Developer-only: it renders the
 * production showcase components with fixture identity data on a clock this screen drives,
 * so the loop can be paused, scrubbed, sped up and jumped to each authored beat.
 * It reads no account, grants nothing and is never reachable from a release build. */
const LOOP_MS=24000;
type SetRow={theme:LuxeAccentTheme;collectionId:string;label:string;effect:string;title:string;titleColor:string;ink:string;accent:string;className:string;
 portrait:ImageSourcePropType;badge:ImageSourcePropType;beats:readonly {at:number;name:string;detail:string}[]};
const SETS:readonly SetRow[]=[
 {theme:'sakura',collectionId:'ascendant-sakura-enchantment',label:'Sakura',effect:'Sunlit Petal Shower',title:'Sakura Dreamkeeper',titleColor:'#F5A6C8',ink:'#FFF5FA',accent:'#F5A6C8',className:'Wayfinder',
  portrait:require('../../assets/profile-icons-v1/sakura-enchantment-male.webp'),badge:require('../../assets/ascendant/sakura/blossom_crest_64.webp'),
  beats:[{at:.01,name:'Opening',detail:'Crest blooms, a band of light crosses the nameplate.'},{at:.2,name:'Living garden',detail:'Petals fall across the whole scene; lanterns flicker, the moon and lotuses breathe, the water glints.'},{at:.27,name:'Living frame',detail:'Every blossom and jewel on the frame breathes and glints, petals shed from the crown, and light runs the vines.'},{at:LUXE_SIGNATURE_WINDOW.sakura[0]-.01,name:'Sunlit shower',detail:'The sun breaks through from the corner, its rays sweep the garden, and the petals come down in a shower while the nameplate’s halo swells.'},{at:LUXE_SIGNATURE_WINDOW.sakura[1]-.02,name:'Full bloom',detail:'The crown flares, the whole frame blooms pink, and the nameplate throws a shockwave and a burst of petals.'}]},
 {theme:'stormforged',collectionId:'ascendant-stormforged-sovereign',label:'Stormforged',effect:'Thunder Pulse',title:'Stormforged Warden',titleColor:'#63CFFF',ink:'#E9F8FF',accent:'#63CFFF',className:'Ironwarden',
  portrait:require('../../assets/profile-icons-v1/stormforged-sovereign-male.webp'),badge:require('../../assets/ascendant/stormforged/wolf_crest_64.webp'),
  beats:[{at:.05,name:'Opening strike',detail:'A first fork of lightning lights the keep.'},{at:.2,name:'Storm at rest',detail:'Rain sweeps the scene; torches gutter, the crystals and lake breathe.'},{at:LUXE_SIGNATURE_WINDOW.stormforged[0]-.01,name:'Thunder Pulse',detail:'Sparks race two laps around the nameplate, then the main strike arcs off its corners.'},{at:LUXE_SIGNATURE_WINDOW.stormforged[1]-.02,name:'The strike',detail:'The crown flares, the whole steel frame takes the lightning and arcs at its four corners, and the nameplate throws a shockwave of sparks.'},{at:.7,name:'Aftershock',detail:'A last distant flash as the charge drains away; current keeps racing the frame channels.'}]},
 {theme:'draconic',collectionId:'ascendant-draconic-dominion',label:'Draconic',effect:'Awakening of the Dragon',title:'Dragon Sovereign',titleColor:'#FFB76B',ink:'#FFF0D6',accent:'#F6BD75',className:'Dreadguard',
  portrait:require('../../assets/profile-icons-v1/draconic-dominion-male.webp'),badge:require('../../assets/ascendant/draconic/dragon_sovereign_64.webp'),
  beats:[{at:.01,name:'Opening',detail:'The forge ignites along the frame; light crosses the nameplate.'},{at:.2,name:'Smouldering',detail:'Cinders climb the whole scene; lava falls and pools flicker under the blood moon.'},{at:.27,name:'Living frame',detail:'The rubies smoulder to a heartbeat, the frame dragon’s eyes glow and blink, and fire runs the rails.'},{at:LUXE_SIGNATURE_WINDOW.draconic[0]-.01,name:'Awakening',detail:'The ground opens: heat climbs behind the nameplate, embers surge upward and the dragon’s eye flares.'},{at:LUXE_SIGNATURE_WINDOW.draconic[1]-.02,name:'Dominion',detail:'The dragon crest flares and the nameplate throws a shockwave and a burst of embers.'}]},
 {theme:'paradox',collectionId:'ascendant-paradox-eternal',label:'Paradox',effect:'Reality Rewritten',title:'Beyond Existence',titleColor:'#EDEBFF',ink:'#F4EDFF',accent:'#C4A4FF',className:'Hexweaver',
  portrait:require('../../assets/profile-icons-v1/paradox-eternal-male.webp'),badge:require('../../assets/ascendant/paradox/beyond_existence_64.webp'),
  beats:[{at:.08,name:'First tremor',detail:'The nameplate briefly splits into a past and a future echo.'},{at:.25,name:'Unmoored time',detail:'Time motes drift out and then run their path backwards; the vortex turns, the portal breathes.'},{at:.3,name:'Living frame',detail:'The clock turns, the hourglasses and jewels glint, and two rift lights run the frame both ways.'},{at:LUXE_SIGNATURE_WINDOW.paradox[0]-.01,name:'Reality Rewritten',detail:'The nameplate splits into a past and a future echo; glints fall in from every side onto it while the frame clock winds backwards.'},{at:LUXE_SIGNATURE_WINDOW.paradox[1]-.02,name:'Convergence',detail:'The clock flares and the nameplate throws a shockwave as time snaps back and the glints rewind outward.'}]},
];
const SPEEDS=[.5,1,2,4] as const;

/** A 0..1 loop value stepped from JS so it can be paused, scrubbed and re-timed. */
function useReviewClock(){
 const [value]=useState(()=>new Animated.Value(0));
 const position=useRef(0),[playing,setPlaying]=useState(true),[speed,setSpeed]=useState<number>(1),[shown,setShown]=useState(0);
 const seek=useCallback((next:number)=>{position.current=((next%1)+1)%1;value.setValue(position.current);setShown(position.current);},[value]);
 useEffect(()=>{
  if(!playing)return;
  let frame=0,last=0,published=0;
  const step=(now:number)=>{
   if(last){position.current=(position.current+(now-last)*speed/LOOP_MS)%1;value.setValue(position.current);}
   if(now-published>120){published=now;setShown(position.current);}
   last=now;frame=requestAnimationFrame(step);
  };
  frame=requestAnimationFrame(step);
  return()=>cancelAnimationFrame(frame);
 },[playing,speed,value]);
 return {value,shown,playing,setPlaying,speed,setSpeed,seek};
}

function Chip({label,on,onPress,accent}:{label:string;on:boolean;onPress:()=>void;accent:string}){
 return <Pressable accessibilityRole="button" accessibilityState={{selected:on}} onPress={onPress} style={({pressed})=>[s.chip,on&&{borderColor:accent,backgroundColor:'rgba(255,255,255,.08)'},pressed&&s.pressed]}>
  <Text style={[s.chipText,on&&{color:accent}]}>{label}</Text>
 </Pressable>;
}

export function LuxeShowcaseReviewScreen(){
 const {width:windowWidth}=useWindowDimensions();
 const [index,setIndex]=useState(0),[guild,setGuild]=useState(true),[motion,setMotion]=useState(true);
 const set=SETS[index],clock=useReviewClock();
 const [trackWidth,setTrackWidth]=useState(1);
 const stageWidth=Math.max(332,Math.min(480,windowWidth-20));
 const signature=LUXE_SIGNATURE_WINDOW[set.theme];
 const nodes=useMemo(()=>{const tracks=luxeShowcaseAccentTracks(set.theme,luxeShowcaseCard('center').plate);return {all:tracks.length,frame:tracks.filter(track=>track.layer==='frame').length};},[set.theme]);
 const scrub=(x:number)=>{clock.seek(Math.max(0,Math.min(.9999,x/trackWidth)));};
 const identity:ReactNode=<View style={s.identity}>
  <Text numberOfLines={1} style={[s.name,{color:set.ink}]}>IScaredMeAHat</Text>
  <Text numberOfLines={1} style={[s.title,{color:set.titleColor}]}>{set.title}</Text>
  <Text numberOfLines={1} style={s.meta}>Lv. 55 · {set.className}</Text>
 </View>;
 const portrait=<Image source={set.portrait} resizeMode="cover" style={s.fill}/>;
 const badges=<View style={s.badgeRow}>{SETS.map(row=><Image key={row.theme} source={row.badge} resizeMode="contain" style={s.badge}/>)}</View>;
 const guildTag=guild?<Text numberOfLines={1} style={s.guild}>Guild: <Text style={{color:set.accent}}>[BLM]</Text></Text>:undefined;
 const shared={portrait,identity,badges,guild:guildTag,combatPower:8376,fullSet:true,active:true,reduceMotion:!motion,fallback:<Text style={s.meta}>This width uses the ordinary profile layout.</Text>};
 const draconic=getDraconicAssets();
 return <ScrollView style={s.root} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
  <Text style={s.heading}>Luxe animated sets</Text>
  <Text style={s.sub}>The live showcase components on a clock you control. One loop is 24 seconds.</Text>
  <View style={s.row}>{SETS.map((row,i)=><Chip key={row.theme} label={row.label} on={i===index} accent={row.accent} onPress={()=>setIndex(i)}/>)}</View>

  <View style={[s.stage,{width:stageWidth}]}>
   {set.theme==='draconic'
    ?(draconic?<DraconicDominionPreview key="draconic" {...shared} assets={draconic.scene} reviewClock={clock.value}/>:null)
    :<VerifiedCandidateShowcase key={set.theme} {...shared} collectionId={set.collectionId} reviewClock={clock.value}/>}
  </View>

  <View style={s.transport}>
   <Pressable accessibilityRole="button" accessibilityLabel={clock.playing?'Pause':'Play'} onPress={()=>clock.setPlaying(!clock.playing)} style={({pressed})=>[s.play,{borderColor:set.accent},pressed&&s.pressed]}>
    <Text style={[s.playText,{color:set.accent}]}>{clock.playing?'Pause':'Play'}</Text>
   </Pressable>
   <Pressable accessibilityRole="button" onPress={()=>{clock.seek(signature[0]-.02);clock.setPlaying(true);}} style={({pressed})=>[s.signature,{backgroundColor:set.accent},pressed&&s.pressed]}>
    <Text numberOfLines={1} style={s.signatureText}>Play signature · {set.effect}</Text>
   </Pressable>
  </View>

  <View accessibilityRole="adjustable" accessibilityLabel="Loop position" style={s.scrub}
   onLayout={e=>setTrackWidth(Math.max(1,e.nativeEvent.layout.width))}
   onStartShouldSetResponder={()=>true} onMoveShouldSetResponder={()=>true}
   onResponderGrant={e=>scrub(e.nativeEvent.locationX)} onResponderMove={e=>scrub(e.nativeEvent.locationX)}>
   <View pointerEvents="none" style={s.rail}/>
   <View pointerEvents="none" style={[s.window,{left:signature[0]*trackWidth,width:(signature[2]-signature[0])*trackWidth,backgroundColor:set.accent}]}/>
   <View pointerEvents="none" style={[s.fillRail,{width:clock.shown*trackWidth,backgroundColor:set.accent}]}/>
   <View pointerEvents="none" style={[s.thumb,{left:clock.shown*trackWidth-8,borderColor:set.accent}]}/>
  </View>
  <View style={s.times}>
   <Text style={s.time}>{(clock.shown*LOOP_MS/1000).toFixed(1)}s / 24.0s</Text>
   <Text style={[s.time,{color:set.accent}]}>signature {(signature[0]*24).toFixed(0)}–{(signature[2]*24).toFixed(0)}s</Text>
  </View>

  <View style={s.row}>
   {SPEEDS.map(v=><Chip key={v} label={v+'×'} on={clock.speed===v} accent={set.accent} onPress={()=>clock.setSpeed(v)}/>)}
   <View style={s.gap}/>
   <Chip label="Guild" on={guild} accent={set.accent} onPress={()=>setGuild(!guild)}/>
   <Chip label="Motion" on={motion} accent={set.accent} onPress={()=>setMotion(!motion)}/>
  </View>

  <Text style={s.section}>Beats · tap to jump</Text>
  {set.beats.map(beat=><Pressable key={beat.name} accessibilityRole="button" onPress={()=>{clock.seek(beat.at);clock.setPlaying(true);}} style={({pressed})=>[s.beat,pressed&&s.pressed]}>
   <Text style={[s.beatTime,{color:set.accent}]}>{(beat.at*24).toFixed(0)}s</Text>
   <View style={s.beatCopy}><Text style={s.beatName}>{beat.name}</Text><Text style={s.beatDetail}>{beat.detail}</Text></View>
  </Pressable>)}
  <Text style={s.foot}>{nodes.all} choreographed light and particle tracks on this set, {nodes.frame} of them on the frame itself, on top of its artwork lighting. “Motion” off shows the reduced-motion still.</Text>
 </ScrollView>;
}
export default function LuxeShowcaseReview(){return <GameLanguageProvider language="en"><LuxeShowcaseReviewScreen/></GameLanguageProvider>;}
const s=StyleSheet.create({
 root:{flex:1,backgroundColor:'#0b0d14'},content:{padding:10,gap:10,alignItems:'center',paddingBottom:40},
 heading:{alignSelf:'stretch',fontSize:20,fontWeight:'800',color:'#f3efe6'},sub:{alignSelf:'stretch',fontSize:12,lineHeight:17,color:'#a9adba'},
 row:{alignSelf:'stretch',flexDirection:'row',flexWrap:'wrap',gap:6,alignItems:'center'},gap:{flex:1,minWidth:4},
 chip:{minHeight:36,minWidth:44,paddingHorizontal:11,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:'#2b3040',backgroundColor:'#12151f'},
 chipText:{fontSize:12.5,fontWeight:'700',color:'#a9adba'},pressed:{opacity:.7},
 stage:{alignSelf:'center'},fill:{width:'100%',height:'100%'},
 identity:{flex:1,minWidth:0,overflow:'hidden',justifyContent:'center'},
 name:{fontSize:14.5,lineHeight:17,fontWeight:'800'},title:{fontSize:11,lineHeight:13,fontWeight:'600'},meta:{fontSize:9.5,lineHeight:11.5,color:'rgba(255,244,236,.8)'},
 badgeRow:{flexDirection:'row',gap:4,alignItems:'center'},badge:{width:16,height:16},guild:{fontSize:9,lineHeight:11,fontWeight:'800',color:'#fff0d6',textAlign:'center'},
 transport:{alignSelf:'stretch',flexDirection:'row',gap:8},
 play:{width:84,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:10,borderWidth:1,backgroundColor:'#12151f'},playText:{fontSize:14,fontWeight:'800'},
 signature:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:10,paddingHorizontal:10},signatureText:{fontSize:13.5,fontWeight:'800',color:'#12101a'},
 scrub:{alignSelf:'stretch',height:36,justifyContent:'center'},
 rail:{position:'absolute',left:0,right:0,height:6,borderRadius:3,backgroundColor:'#232838'},
 window:{position:'absolute',height:6,opacity:.3},fillRail:{position:'absolute',left:0,height:6,borderRadius:3},
 thumb:{position:'absolute',width:16,height:16,borderRadius:8,borderWidth:2,backgroundColor:'#0b0d14'},
 times:{alignSelf:'stretch',flexDirection:'row',justifyContent:'space-between',marginTop:-6},time:{fontSize:11.5,color:'#a9adba',fontVariant:['tabular-nums']},
 section:{alignSelf:'stretch',marginTop:4,fontSize:11,fontWeight:'800',letterSpacing:.8,color:'#7d8292',textTransform:'uppercase'},
 beat:{alignSelf:'stretch',flexDirection:'row',gap:10,padding:10,borderRadius:10,borderWidth:1,borderColor:'#232838',backgroundColor:'#12151f'},
 beatTime:{width:30,fontSize:13,fontWeight:'800',fontVariant:['tabular-nums']},beatCopy:{flex:1,gap:2},beatName:{fontSize:13,fontWeight:'800',color:'#f3efe6'},beatDetail:{fontSize:12,lineHeight:17,color:'#a9adba'},
 foot:{alignSelf:'stretch',fontSize:11.5,lineHeight:16,color:'#7d8292'},
});
