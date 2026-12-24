/**
 * Developer-only: the real Player Market screens, for layout review in a browser (EXPO_PUBLIC_VISUAL_QA=1,
 * EXPO_PUBLIC_VISUAL_QA_SCREEN=market). They call the Market functions of EXPO_PUBLIC_SUPABASE_URL as in the game, so
 * point that at a stand-in that answers with samples. ?lang=de shows another language.
 */
import {useMemo} from 'react';
import {View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {GameThemeProvider} from '../theme/ThemeContext';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {SUPPORTED_LANGUAGES,type Language} from '../i18n/languages';
import {buildAdminQaState} from './admin-qa-profile';
import {MarketHubScreen} from '../screens/MarketHubScreen';
import marketFixture from './market-review-fixture.json';

export default function MarketReview(){
 const raw=typeof window==='undefined'?null:new URLSearchParams(window.location?.search??'').get('lang');
 const language:Language=(SUPPORTED_LANGUAGES as readonly string[]).includes(raw??'')?raw as Language:'en';
 const state=useMemo(()=>{
  const base=buildAdminQaState(undefined,'IRONWARDEN'),stacks=marketFixture.status.tradableItemIds.slice(6,14);
  return {...base,settings:{...base.settings,language},
   bank:{...base.bank,stacks:[...base.bank.stacks,...stacks.map((itemId,index)=>({itemId,quantity:40+index*137}))]}};
 },[language]);
 return <SafeAreaProvider><GameThemeProvider themeId="obsidian"><GameLanguageProvider language={language}>
  <View style={{flex:1,backgroundColor:'#101724',padding:10,width:'100%',maxWidth:480,alignSelf:'center'}}>
   <MarketHubScreen state={state} online onRefresh={async()=>{}}/>
  </View>
 </GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
