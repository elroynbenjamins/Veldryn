import {useEffect,useMemo,useRef} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {heldStep} from '../core/hold-step';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';

const HOLD_AFTER_MS=300,REPEAT_MS=70;

/** An amount to type, with − and + beside it. Holding a button keeps counting, faster and faster. */
export function AmountField({label,value,onChange,max,unit=1,disabled=false,less,more,placeholder}:{
 label:string;value:string;onChange:(value:string)=>void;max:number;unit?:number;disabled?:boolean;less:string;more:string;placeholder?:string;
}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const now=useRef({value:0,max,unit,onChange});now.current={value:Number(value)||0,max,unit,onChange};
 const timer=useRef<ReturnType<typeof setInterval>|null>(null);
 const stop=()=>{if(timer.current)clearInterval(timer.current);timer.current=null;};
 useEffect(()=>stop,[]);
 useEffect(()=>{if(disabled)stop();},[disabled]);
 const step=(direction:-1|1,tick:number)=>{
  const {value:from,max:most,unit:size,onChange:change}=now.current,next=heldStep(from,direction,tick,size,most);
  if(next===from||most<size){stop();return;}
  now.current.value=next;change(String(next));
 };
 const hold=(direction:-1|1)=>{stop();let tick=0;step(direction,tick++);timer.current=setInterval(()=>step(direction,tick++),REPEAT_MS);};
 const current=Number(value)||0;
 return <View style={s.line}>
  <TextInput accessibilityLabel={label} keyboardType="number-pad" value={value} selectTextOnFocus editable={!disabled} placeholder={placeholder} placeholderTextColor={C.muted}
   onChangeText={text=>onChange(text.replace(/[^0-9]/g,'').replace(/^0+/,'').slice(0,9))} style={s.input}/>
  {([-1,1] as const).map(direction=>{const off=disabled||max<unit||(direction<0?current<=unit:current>=max);
   return <Pressable key={direction} accessibilityRole="button" accessibilityLabel={direction<0?less:more} accessibilityState={{disabled:off}} disabled={disabled}
    delayLongPress={HOLD_AFTER_MS} onPress={()=>step(direction,0)} onLongPress={()=>hold(direction)} onPressOut={stop}
    style={({pressed})=>[s.button,off&&s.off,pressed&&!off&&s.pressed]}><Text accessible={false} style={s.sign}>{direction<0?'−':'+'}</Text></Pressable>;})}
 </View>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 line:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 input:{flex:1,minWidth:0,minHeight:touchTargetMin,borderWidth:1,borderColor:C.line,borderRadius:8,paddingHorizontal:spacing.sm,color:C.text,backgroundColor:C.panel2,fontVariant:['tabular-nums']},
 button:{width:52,height:touchTargetMin,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 sign:{...typography.title,color:C.text},off:{opacity:.4},pressed:{opacity:.7},
});}
