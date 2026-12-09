import {useEffect,useMemo,useRef,useState} from 'react';
import {Keyboard,Text,TextInput,Pressable,StyleSheet,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameplayText} from '../i18n/gameplay';
import {usePanelWidthV2} from './usePanelWidthV2';
import {quantityRowLayoutV2} from '../ui/responsive-layout-v2';
import type {ThemeColors} from '../theme/theme';

type Props={value:number;max:number;onChange:(value:number)=>void;disabled?:boolean;unit?:string;limitLabel?:string;affordableMax?:number;presets?:readonly number[]};

export function CraftQuantitySelector({value,max,onChange,disabled=false,unit,limitLabel,affordableMax,presets}:Props){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{gt}=useGameplayText();
 const measure=usePanelWidthV2(46),{stackMax}=quantityRowLayoutV2(measure.width,measure.fontScale);
 const [trackWidth,setTrackWidth]=useState(1),[draft,setDraft]=useState(String(value)),[dragRatio,setDragRatio]=useState<number|null>(null);
 const dragOrigin=useRef<{pageX:number;localX:number}|null>(null),editing=useRef(false);
 const upper=Math.max(0,Math.floor(max)),current=upper>0?Math.max(1,Math.min(upper,value)):0,locked=disabled||upper===0;
 const shared=affordableMax!==undefined;
 const affordable=Math.min(upper,Math.max(0,Math.floor(affordableMax??upper)));
 const lastSelected=useRef(current);
 useEffect(()=>{if(!editing.current)setDraft(String(current))},[current]);
 useEffect(()=>{dragOrigin.current=null;setDragRatio(null)},[trackWidth,locked,upper]);
 useEffect(()=>{lastSelected.current=current;},[current]);
 const select=(next:number)=>{
  if(locked||!Number.isFinite(next))return;
  const quantity=Math.max(1,Math.min(upper,Math.round(next)));
  if(!editing.current)setDraft(String(quantity));
  if(quantity===lastSelected.current)return;
  lastSelected.current=quantity;
  onChange(quantity);
 };
 const choose=(next:number)=>{editing.current=false;select(next);Keyboard.dismiss();};
 const drag=(x:number)=>{
  if(locked||upper<=1||trackWidth<=22)return;
  const ratio=Math.max(0,Math.min(1,(x-11)/Math.max(1,trackWidth-22)));
  setDragRatio(ratio);
  select(1+Math.round(ratio*(upper-1)));
 };
 const percent=upper<=1?(upper===1?100:0):100*(current-1)/(upper-1);
 const thumbPercent=dragRatio===null||upper<=1?percent:dragRatio*100;
 const unitLabel=unit??gt('batches');
 return <View style={[s.root,shared&&s.sharedRoot]}>
  <View style={s.head}><Text style={s.label}>{gt(shared?'Batches to craft':'Quantity')}</Text><Text style={s.limit} accessibilityLiveRegion="polite">{limitLabel??(gt('Max')+': '+upper)}</Text></View>
  {presets?<View style={s.presets}>{presets.map(n=><Pressable key={n} accessibilityRole="radio" accessibilityState={{checked:current===n,disabled:locked||n>upper}} disabled={locked||n>upper} onPress={()=>choose(n)} style={[s.preset,current===n&&s.max,(locked||n>upper)&&s.disabled]}><Text style={s.maxText}>{n}</Text></Pressable>)}</View>:null}
  <View onLayout={measure.onLayout} style={[s.row,stackMax&&s.rowWrap]}>
   <Pressable accessibilityRole="button" accessibilityLabel={gt('Decrease quantity')} disabled={locked||current<=1} onPress={()=>choose(current-1)} style={[s.step,(locked||current<=1)&&s.disabled]}><Text style={s.stepText}>−</Text></Pressable>
   <TextInput accessibilityLabel={gt('Craft quantity')} keyboardType="number-pad" selectTextOnFocus maxLength={7} editable={!locked} value={draft} onFocus={()=>{editing.current=true}} onChangeText={text=>{
    const clean=text.replace(/[^0-9]/g,'');setDraft(clean);
    const parsed=Number(clean);if(clean&&Number.isSafeInteger(parsed)&&parsed>=1){select(parsed);if(parsed>upper)setDraft(String(upper));}
   }} onEndEditing={()=>{editing.current=false;setDraft(String(lastSelected.current));}} style={[s.input,locked&&s.disabled]}/>
   <Pressable accessibilityRole="button" accessibilityLabel={gt('Increase quantity')} disabled={locked||current>=upper} onPress={()=>choose(current+1)} style={[s.step,(locked||current>=upper)&&s.disabled]}><Text style={s.stepText}>+</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={gt('Maximum craftable quantity')+' '+affordable} disabled={locked||affordable<1} onPress={()=>choose(affordable)} style={[s.max,stackMax&&s.maxWide,(locked||affordable<1)&&s.disabled]}><Text style={s.maxText}>{gt('MAX')}</Text></Pressable>
  </View>
  {!shared?<><View accessible accessibilityRole="adjustable" accessibilityLabel={gt('Craft quantity')} accessibilityState={{disabled:locked}} accessibilityValue={{min:upper?1:0,max:Math.max(1,upper),now:current,text:current+' / '+upper+' '+unitLabel}}
   accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={event=>select(current+(event.nativeEvent.actionName==='increment'?1:-1))}
   onLayout={event=>{const width=Math.floor(event.nativeEvent.layout.width);if(width>0)setTrackWidth(old=>old===width?old:width)}}
   onStartShouldSetResponder={()=>!locked&&upper>1&&trackWidth>22} onMoveShouldSetResponder={()=>!locked&&upper>1&&trackWidth>22}
   onResponderGrant={event=>{dragOrigin.current={pageX:event.nativeEvent.pageX,localX:event.nativeEvent.locationX};drag(event.nativeEvent.locationX);}}
   onResponderMove={event=>{const origin=dragOrigin.current;if(origin)drag(origin.localX+event.nativeEvent.pageX-origin.pageX);}}
   onResponderTerminationRequest={()=>false}
   onResponderRelease={()=>{dragOrigin.current=null;setDragRatio(null);}}
   onResponderTerminate={()=>{dragOrigin.current=null;setDragRatio(null);}}
   style={[s.touchTrack,locked&&s.disabled]}>
    <View pointerEvents="none" style={s.track}><View style={[s.fill,{width:(thumbPercent+'%') as `${number}%`}]}/></View>
    <View pointerEvents="none" style={[s.thumb,{left:Math.max(0,trackWidth-22)*thumbPercent/100}]}/>
  </View>
  <View style={s.scale}><Text style={s.scaleText}>{upper?1:0} {unitLabel}</Text><Text style={s.scaleText}>{upper} · {gt('Max')}</Text></View></>:<Text style={[s.scaleText,{textAlign:'right'}]}>{gt('Queue')} · {gt('Max')}: {upper}</Text>}
 </View>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 sharedRoot:{borderWidth:0,padding:0,backgroundColor:'transparent'},
 root:{gap:8,padding:11,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line,borderRadius:9},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
 label:{fontSize:11,fontWeight:'900',letterSpacing:.6,color:C.text},
 limit:{fontSize:10,fontWeight:'700',color:C.muted,flexShrink:1,textAlign:'right'},
 presets:{flexDirection:'row',gap:6},preset:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 row:{flexDirection:'row',alignItems:'stretch',gap:7},rowWrap:{flexWrap:'wrap'},maxWide:{flexBasis:'100%'},
 step:{minWidth:44,minHeight:46,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:8,backgroundColor:C.panel},
 stepText:{fontSize:23,fontWeight:'700',color:C.text},
 input:{minWidth:50,flex:1,minHeight:46,paddingHorizontal:3,paddingVertical:2,borderRadius:8,borderWidth:1,borderColor:C.accent,textAlign:'center',fontSize:19,fontWeight:'900',color:C.text,backgroundColor:C.bg},
 max:{minWidth:54,minHeight:46,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.accent,backgroundColor:C.selection},
 maxText:{fontSize:11,fontWeight:'900',color:C.text},
 touchTrack:{height:44,justifyContent:'center',paddingHorizontal:11},
 track:{height:8,borderRadius:5,backgroundColor:C.line,overflow:'hidden'},
 fill:{height:8,backgroundColor:C.accent,borderRadius:5},
 thumb:{position:'absolute',width:22,height:22,borderRadius:11,borderWidth:3,borderColor:C.selectionLine,backgroundColor:C.accent},
 scale:{flexDirection:'row',justifyContent:'space-between',gap:8},
 scaleText:{fontSize:10,color:C.muted,fontWeight:'700',fontVariant:['tabular-nums'],flexShrink:1},
 disabled:{opacity:.4}
});}
