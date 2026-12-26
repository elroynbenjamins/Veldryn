import {useState} from 'react';
import {Image,Pressable,StyleSheet,Text,type StyleProp,type ViewStyle} from 'react-native';
import {typography} from '../theme/theme';

export function DiscordButton({label,displayLabel,onPress,style,compact=false}:{label:string;displayLabel?:string;onPress:()=>void;style?:StyleProp<ViewStyle>;compact?:boolean}){
  const [focused,setFocused]=useState(false);
  return <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress}
    onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
    style={({pressed})=>[s.button,compact&&s.compact,style,pressed&&s.pressed,focused&&s.focused]}>
    <Image source={require('../../assets/brands/discord-symbol-white.webp')} accessible={false} resizeMode="contain" style={[s.logo,compact&&s.compactLogo]}/>
    <Text style={[s.label,compact&&s.compactLabel]}>{displayLabel??label}</Text>
  </Pressable>;
}

const s=StyleSheet.create({
  button:{minHeight:48,minWidth:0,maxWidth:'100%',paddingHorizontal:16,paddingVertical:11,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,borderRadius:6,borderWidth:2,borderColor:'#5865F2',backgroundColor:'#5865F2'},
  compact:{minHeight:48,paddingHorizontal:6,paddingVertical:6,gap:4,borderWidth:1},compactLogo:{width:18,height:16},compactLabel:{fontSize:12},
  pressed:{backgroundColor:'#4752C4',borderColor:'#4752C4'},
  focused:{borderColor:'#FFFFFF'},
  logo:{width:24,height:20,flexShrink:0},
  label:{...typography.bodyStrong,color:'#FFFFFF',flexShrink:1,textAlign:'center'},
});
