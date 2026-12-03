/** Stable combat HUD geometry. Only text, color and bar fill change during
 * encounter updates. Reflow is allowed for device/font changes or explicit inspection.
 * Presentation only: no timers, effect calculation or gameplay commands. */
import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
const BODY_LINE=20,CAPTION_LINE=18;
const scaled=(line:number,scale:number,lines=1)=>Math.ceil(line*Math.max(1,scale)*lines)+4;
type Progress={label:string;max:number;now:number};
export function CombatCastSlotV2({title,timing,detail,fallback,active,progress}:{title:string;timing:string;detail:string;fallback?:string;active:boolean;progress?:Progress}){
 const C=useGameTheme(),{fontScale}=useWindowDimensions();
 const valid=!!progress&&Number.isFinite(progress.max)&&progress.max>0&&Number.isFinite(progress.now),fraction=valid&&progress?Math.max(0,Math.min(1,progress.now/progress.max)):0;
 return <View style={[s.cast,{borderColor:active?C.warning:C.line,backgroundColor:active?C.warningSurface:C.panel}]}>
  <View style={{height:scaled(BODY_LINE,fontScale,2),justifyContent:'center'}}>
   <Text accessibilityLiveRegion="polite" accessibilityLabel={title} numberOfLines={2} style={[typography.bodyStrong,{lineHeight:BODY_LINE,color:active?C.warning:C.muted}]}>{title}</Text>
  </View>
  <View style={{height:scaled(CAPTION_LINE,fontScale,2),justifyContent:'center'}}>
   <Text accessibilityLabel={timing} numberOfLines={2} style={[typography.caption,s.numeric,{lineHeight:CAPTION_LINE,color:C.text}]}>{timing}</Text>
  </View>
  <View accessible={valid} accessibilityRole={valid?'progressbar':undefined} accessibilityLabel={valid?progress?.label:undefined} accessibilityValue={valid&&progress?{min:0,max:progress.max,now:Math.max(0,Math.min(progress.max,progress.now))}:undefined} style={[s.track,{backgroundColor:C.panelRaised}]}>
   <View style={{height:'100%',width:(fraction*100)+'%' as `${number}%`,backgroundColor:C.warning}}/>
  </View>
  <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{height:scaled(BODY_LINE,fontScale,3),flexGrow:0}} contentContainerStyle={s.copy}>
   <Text style={[typography.body,{lineHeight:BODY_LINE,color:C.text}]}>{detail}</Text>
   {fallback?<Text style={[typography.caption,{lineHeight:CAPTION_LINE,color:C.muted}]}>{fallback}</Text>:null}
  </ScrollView>
 </View>;
}
export type CombatHudEffectV2={id:string;label:string;kind:'beneficial'|'harmful'};
/** Two permanent lanes. Show every name that fits, dash-separated. Overflow stays in an explicitly opened sheet, never
 * creates new inline rows or reorders the combat controls. */
export function CombatEffectsSlotV2({effects}:{effects:readonly CombatHudEffectV2[]}){
 const C=useGameTheme(),{fontScale,height}=useWindowDimensions(),[open,setOpen]=useState(false);
 const laneHeight=Math.max(touchTargetMin,scaled(BODY_LINE,fontScale)+scaled(CAPTION_LINE,fontScale)+spacing.xs*2);
 return <View style={s.lanes}>
  {(['beneficial','harmful'] as const).map(kind=>{
   const rows=effects.filter(e=>e.kind===kind),label=kind==='beneficial'?'Beneficial effects':'Harmful effects',color=kind==='beneficial'?C.good:C.bad;
   const summary=rows.length?rows.map(e=>e.label).join(' - '):'None active';
   return <Pressable key={kind} accessibilityRole="button" accessibilityLabel={label+', '+rows.length+' active. '+rows.map(e=>e.label).join(', ')+'. View details'} onPress={()=>setOpen(true)} style={[s.lane,{height:laneHeight,borderColor:rows.length?color:C.line,backgroundColor:C.panel}]}>
    <View style={{flex:1,minWidth:0,gap:spacing.xs}}><Text numberOfLines={1} style={[typography.bodyStrong,{lineHeight:BODY_LINE,color:rows.length?color:C.muted}]}>{label} · {rows.length}</Text><Text numberOfLines={1} ellipsizeMode="tail" style={[typography.caption,{lineHeight:CAPTION_LINE,color:C.text}]}>{summary}</Text></View><Text accessible={false} style={[typography.title,{color:C.muted}]}>›</Text>
   </Pressable>;
  })}
  <GameModalSurface visible={open} onClose={()=>setOpen(false)}><GameModalHeader title="Active effects" onClose={()=>setOpen(false)}/><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{height:Math.min(320,Math.max(100,Math.floor(height*.42))),flexGrow:0}} contentContainerStyle={s.copy}>{(['beneficial','harmful'] as const).map(kind=><View key={kind} style={s.copy}><Text style={[typography.bodyStrong,{color:kind==='beneficial'?C.good:C.bad}]}>{kind==='beneficial'?'Beneficial effects':'Harmful effects'}</Text>{effects.filter(e=>e.kind===kind).map(e=><Text key={e.id} style={[typography.body,{color:C.text}]}>{e.label}</Text>)}{!effects.some(e=>e.kind===kind)?<Text style={[typography.caption,{color:C.muted}]}>None active</Text>:null}</View>)}</ScrollView></GameModalSurface>
 </View>;
}
const s=StyleSheet.create({cast:{borderWidth:1,borderLeftWidth:3,borderRadius:6,padding:spacing.sm,gap:spacing.xs},track:{height:8,borderRadius:4,overflow:'hidden'},copy:{gap:spacing.xs},numeric:{fontVariant:['tabular-nums']},lanes:{gap:spacing.xs},lane:{borderLeftWidth:3,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,flexDirection:'row',alignItems:'center',gap:spacing.sm}});
