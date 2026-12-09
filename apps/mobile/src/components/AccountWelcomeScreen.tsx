import type {ReactNode} from 'react';
import {Image,KeyboardAvoidingView,Platform,SafeAreaView,ScrollView,StatusBar as NativeStatusBar,StyleSheet,View,Text} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {startupWordmark,type StartupScene} from '../theme/startup-art';

/** Visual-only opt-in for developer builds; never changes the auth or recovery flow. */
export const accountEntryCinematicV2=()=>__DEV__&&process.env.EXPO_PUBLIC_INTRO_V2_ACCOUNT_PRESENTATION==='1';
/** The same session artwork carries from loading into account entry. */
export function AccountWelcomeScreen({scene,children}:{scene:StartupScene;children:ReactNode}){
 const cinematic=accountEntryCinematicV2();
 return <View style={s.root}><StatusBar style="light"/>
  <Image source={scene.source} accessible={false} resizeMode="cover" fadeDuration={0} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
  <View pointerEvents="none" style={[s.shade,cinematic&&s.cinematicShade]}/>
  <SafeAreaView style={s.safe}><KeyboardAvoidingView style={s.flex} behavior={Platform.OS==='ios'?'padding':'height'}>
   <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.column}><Image source={startupWordmark} accessibilityLabel="VELDRYN" resizeMode="contain" fadeDuration={0} style={[s.logo,cinematic&&s.cinematicLogo]}/><View style={[s.entryFrame,cinematic&&s.cinematicFrame]}>{cinematic&&<Text accessible={false} style={s.trim}>◆ ───── ◆ ───── ◆</Text>}{children}</View></View>
   </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>
 </View>;
}
const s=StyleSheet.create({root:{flex:1,backgroundColor:'#101521'},shade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(7,15,28,.64)'},safe:{flex:1,paddingTop:Platform.OS==='android'?NativeStatusBar.currentHeight??24:0},flex:{flex:1},content:{flexGrow:1,justifyContent:'center',paddingHorizontal:16,paddingVertical:24},column:{width:'100%',maxWidth:440,alignSelf:'center',gap:12},cinematicShade:{backgroundColor:'rgba(5,14,24,.62)'},cinematicLogo:{width:'92%',maxWidth:360,height:112},entryFrame:{borderWidth:1,borderColor:'#41434B',borderRadius:10,padding:12,gap:8,backgroundColor:'#24262D'},cinematicFrame:{borderColor:'#d5b77c'},trim:{textAlign:'center',color:'#d5b77c',fontSize:12},logo:{width:'78%',maxWidth:252,height:72,alignSelf:'center'}});
