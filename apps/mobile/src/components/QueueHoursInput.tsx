import {Keyboard,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {QUEUE_HOUR_PRESETS} from '../core/activity-queue-ui';
import {useGameplayText} from '../i18n/gameplay';
import {timeUnits} from '../i18n/duration-format';
import {useGameTheme} from '../theme/ThemeContext';
export function QueueHoursInput({value,custom,onChange,disabled=false,inactive=false}:{value:string;custom:boolean;onChange:(value:string,custom:boolean)=>void;disabled?:boolean;inactive?:boolean}){
 const C=useGameTheme(),{gt,language}=useGameplayText(),{width,fontScale}=useWindowDimensions(),wrap=width<360||fontScale>=1.25;
 const styles=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',gap:4},chip:{minHeight:48,flexGrow:1,flexShrink:0,flexBasis:wrap?'47%':'23%',minWidth:52,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel,paddingHorizontal:4},selected:{backgroundColor:C.selection,borderColor:C.selectionLine},text:{color:C.text,fontWeight:'700',fontSize:13},input:{color:C.text,textAlign:'center',fontWeight:'700',fontSize:13}});
 return <View accessibilityRole="radiogroup" style={styles.row}>{QUEUE_HOUR_PRESETS.map(n=><Pressable key={n} accessibilityRole="radio" accessibilityState={{checked:!inactive&&!custom&&value===String(n),disabled}} disabled={disabled} onPress={()=>{Keyboard.dismiss();onChange(String(n),false);}} style={[styles.chip,!inactive&&!custom&&value===String(n)&&styles.selected]}><Text style={styles.text}>{timeUnits(language,n+'h')}</Text></Pressable>)}<TextInput accessibilityLabel={gt('Custom duration (hours)')} editable={!disabled} value={custom?value:''} onFocus={()=>{if(!custom)onChange('',true);}} onChangeText={v=>onChange(v.replace(',','.'),true)} keyboardType="decimal-pad" placeholder={gt('Custom')+' h'} placeholderTextColor={C.muted} style={[styles.chip,styles.input,!inactive&&custom&&styles.selected]}/></View>;
}
