import {useEffect,useState} from 'react';
import {View} from 'react-native';
import * as Apple from 'expo-apple-authentication';
import {appleAccountLinkingEnabled} from '../online/apple-signin';
export type AppleBrandButtonProps={disabled?:boolean;onPress:()=>void};

export function AppleBrandButton({disabled,onPress}:AppleBrandButtonProps){
 const [available,setAvailable]=useState(false);
 useEffect(()=>{
  let alive=true;
  if(appleAccountLinkingEnabled)void Apple.isAvailableAsync().then(value=>{if(alive)setAvailable(value);}).catch(()=>{});
  return()=>{alive=false;};
 },[]);
 if(!appleAccountLinkingEnabled||!available)return null;
 return <View pointerEvents={disabled?'none':'auto'} accessibilityElementsHidden={Boolean(disabled)} style={{opacity:disabled ? 0.5 : 1}}>
  <Apple.AppleAuthenticationButton buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
   buttonStyle={Apple.AppleAuthenticationButtonStyle.WHITE} cornerRadius={8}
   style={{width:'100%',height:48}} onPress={()=>{if(!disabled)onPress();}}/>
 </View>;
}
