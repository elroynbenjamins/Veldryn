import {useCombatEffectQualityV2,setCombatEffectQualityV2} from '../storage/combat-effect-preferences-v2';
import {useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,Platform,Pressable,StyleSheet,Text,View} from 'react-native';
import type {ClassId} from '../core/types';
import {EFFECT_BUDGET_V2,EFFECT_ACCENT_COLORS_V2,skillVisualV2,statusVisualV2,type StatusVisualIdV2,type EffectQualityV2,type SkillEffectShapeV2} from '../content/skill-effects-v2';
import {useGameTheme} from '../theme/ThemeContext';
import {typography} from '../theme/theme';
import {ElementPixelSequenceV2} from './ElementPixelEffectV2';
import {ELEMENT_PIXEL_ART_V2,type ElementVisualIdV2} from '../content/elemental-effects-v2';
const qualities:readonly EffectQualityV2[]=['off','minimal','standard','enhanced'];
const selfShapes:readonly SkillEffectShapeV2[]=['shield','heal','aura','cleanse','dash'];
const projectileShapes:readonly SkillEffectShapeV2[]=['arrow','volley','bolt','chain'];
/** Decorative, opt-in skill or capstone demonstration; does not execute an ability. */
export function SkillEffectPreviewV2({classId,name,variant,capstone=false,status,element,compact=false}:{classId:ClassId;name:string;variant?:string;capstone?:boolean;status?:StatusVisualIdV2;element?:ElementVisualIdV2;compact?:boolean}){
 const C=useGameTheme(),[showVariant,setShowVariant]=useState(true);
 const visual=element?{shape:'burst' as const,color:ELEMENT_PIXEL_ART_V2[element].palette[1],durationMs:480,accent:undefined}:status?statusVisualV2(status):skillVisualV2(classId,name,showVariant?variant:undefined,capstone);
 const quality=useCombatEffectQualityV2();
 const [reduced,setReduced]=useState(true),[active,setActive]=useState(AppState.currentState==='active');
 const [visible,setVisible]=useState(false);
 const progress=useRef(new Animated.Value(0)).current;
 const animation=useRef<Animated.CompositeAnimation|null>(null);
 const generation=useRef(0);
 const stop=()=>{generation.current++;animation.current?.stop();animation.current=null;progress.setValue(0);};
 useEffect(()=>{
  let mounted=true,changed=false;
  const motion=AccessibilityInfo.addEventListener('reduceMotionChanged',value=>{changed=true;stop();setVisible(false);setReduced(value);});
  void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(mounted&&!changed)setReduced(value);}).catch(()=>{});
  const app=AppState.addEventListener('change',value=>{stop();setVisible(false);setActive(value==='active');});
  return()=>{mounted=false;motion.remove();app.remove();stop();};
 },[progress]);
 useEffect(()=>{stop();setVisible(false);},[classId,name,variant,capstone,status,showVariant,quality,progress,element]);
 const play=()=>{
  stop();setVisible(false);
  if(!active||AppState.currentState!=='active'||!visual||quality==='off')return;
  setVisible(true);
  if(reduced){progress.setValue(.65);return;}
  const token=generation.current;
  animation.current=Animated.timing(progress,{toValue:1,duration:visual.durationMs,easing:Easing.out(Easing.cubic),useNativeDriver:Platform.OS!=='web',isInteraction:false});
  animation.current.start(({finished})=>{if(finished&&generation.current===token){animation.current=null;setVisible(false);}});
 };
 if(!visual)return null;
 const shape=visual.shape,color=visual.color,budget=EFFECT_BUDGET_V2[quality],accent=visual.accent;
 const accentColor=accent?EFFECT_ACCENT_COLORS_V2[accent]:color;
 const own=status?['barrier','healing','ward','haste','cleanse'].includes(status):selfShapes.includes(shape),projectile=projectileShapes.includes(shape),slash=shape==='slash'||shape==='flurry'||shape==='dash';
 const cross=shape==='heal'||shape==='cleanse',ring=shape==='shield'||shape==='aura'||shape==='challenge'||shape==='mark'||shape==='rune'||shape==='burst'||shape==='quake';
 const count=visible&&active?budget:0;
 const opacity=reduced?1:progress.interpolate({inputRange:[0,.12,.65,1],outputRange:[0,1,.9,0]});
 const travel=progress.interpolate({inputRange:[0,1],outputRange:[-72,0]});
 const scale=progress.interpolate({inputRange:[0,1],outputRange:[.65,1.3]});
 return <View style={[s.root,{borderColor:C.line}]}>
  <Text style={[typography.bodyStrong,{color:C.text}]}>{element?name+' · elemental sample':status?name+' · effect sample':capstone?'Capstone animation':showVariant&&variant?variant+' · animation':'Base skill animation'}</Text>
  {variant&&!capstone&&!status&&!element?<Pressable accessibilityRole="button" onPress={()=>setShowVariant(v=>!v)} style={[s.option,{borderColor:C.line}]}><Text style={[typography.caption,{color:C.text}]}>{showVariant?'View base effect':'View selected variant effect'}</Text></Pressable>:null}
  {!compact?<View style={s.options}>{qualities.map(q=><Pressable key={q} accessibilityRole="button" accessibilityState={{selected:quality===q}} onPress={()=>void setCombatEffectQualityV2(q)} style={[s.option,{borderColor:quality===q?C.selectionLine:C.line,backgroundColor:quality===q?C.selection:C.panel}]}><Text style={[typography.caption,{color:C.text}]}>{q==='off'?'Off':q==='minimal'?'Minimal':q==='standard'?'Standard':'Enhanced'}</Text></Pressable>)}</View>:null}
  <View style={[s.stage,{backgroundColor:C.stage,borderColor:C.line}]} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
   <View style={[s.actor,{left:'18%',borderColor:C.good}]}><View style={[s.head,{backgroundColor:C.good}]}/><View style={[s.body,{backgroundColor:C.good}]}/></View>
   <View style={[s.actor,{right:'18%',borderColor:C.bad}]}><View style={[s.head,{backgroundColor:C.bad}]}/><View style={[s.body,{backgroundColor:C.bad}]}/></View>
   {count>0?<Animated.View style={[s.effect,{left:own?'20%':'68%',opacity,transform:[{translateX:projectile?travel:0},{scale:reduced?1:scale}]}]}>
    {element?<ElementPixelSequenceV2 element={element} progress={progress} staticOnly={reduced||quality==='minimal'}/>:null}
    {!element&&ring?<View style={[s.ring,{borderColor:color,borderRadius:shape==='shield'?10:22,transform:[{scaleY:shape==='quake'?.35:1}]}]}/>:null}
    {slash?<>{[0,1,2].slice(0,shape==='flurry'?3:1).map(i=><View key={i} style={[s.slash,{backgroundColor:color,left:8+i*8,transform:[{rotate:'-45deg'}]}]}/>)}</>:null}
    {projectile?<>{[0,1].slice(0,shape==='volley'?2:1).map(i=><View key={i} style={[s.projectile,{backgroundColor:color,top:17+i*9}]}/>)}</>:null}
    {cross?<><View style={[s.crossV,{backgroundColor:color}]}/><View style={[s.crossH,{backgroundColor:color}]}/></>:null}
    {shape==='impact'?<View style={[s.impact,{backgroundColor:color}]}/>:null}
    {accent&&quality!=='minimal'?<View style={[s.accent,{borderColor:accentColor,
      borderRadius:['ward','link','heal','dot','cleanse','mark'].includes(accent)?28:2,
      borderStyle:accent==='dot'||accent==='control'?'dotted':'solid',
      transform:[{rotate:accent==='pierce'||accent==='counter'?'45deg':'0deg'},{scaleY:accent==='haste'||accent==='multi'?.45:1}]}]}/>:null}
    {Array.from({length:Math.max(0,count-1)},(_,i)=><View key={i} style={[s.particle,{backgroundColor:accent&&i%2===0?accentColor:color,left:18+Math.round(Math.cos(i*2.4)*20),top:18+Math.round(Math.sin(i*2.4)*20)}]}/>)} 
   </Animated.View>:null}
  </View>
  <Pressable accessibilityRole="button" disabled={!active||quality==='off'} accessibilityState={{disabled:!active||quality==='off'}} onPress={play} style={[s.play,{backgroundColor:C.panel2,borderColor:C.line,opacity:!active||quality==='off'?.5:1}]}><Text style={[typography.bodyStrong,{color:C.text}]}>{reduced?'Show effect':'Play effect'}</Text></Pressable>
  <Text style={[typography.caption,{color:C.muted}]}>Illustrative visual only · not a combat action or a simulated outcome.</Text>
 </View>;
}
const s=StyleSheet.create({
 root:{gap:8,borderWidth:1,borderRadius:8,padding:8},options:{flexDirection:'row',flexWrap:'wrap',gap:4},option:{minHeight:44,justifyContent:'center',paddingHorizontal:8,borderRadius:6,borderWidth:1},
 stage:{height:88,borderWidth:1,borderRadius:6,overflow:'hidden',position:'relative'},actor:{position:'absolute',top:20,width:28,height:45,alignItems:'center',justifyContent:'center',borderBottomWidth:2},head:{width:12,height:12},body:{width:20,height:22,marginTop:2},
 accent:{position:'absolute',left:-5,top:-5,width:54,height:54,borderWidth:2},effect:{position:'absolute',top:20,width:44,height:44,marginLeft:-12},ring:{position:'absolute',width:44,height:44,borderWidth:3},slash:{position:'absolute',top:0,width:5,height:42},projectile:{position:'absolute',width:40,height:4},crossV:{position:'absolute',left:18,top:5,width:8,height:34},crossH:{position:'absolute',left:5,top:18,width:34,height:8},impact:{position:'absolute',left:10,top:10,width:24,height:24,transform:[{rotate:'45deg'}]},particle:{position:'absolute',width:4,height:4},play:{minHeight:44,borderRadius:6,borderWidth:1,alignItems:'center',justifyContent:'center'}
});
