import React from 'react';
import {View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {SUPPORTED_LANGUAGES,type Language} from '../i18n/languages';
import {GameThemeProvider} from '../theme/ThemeContext';
import PartyEventLiveReview from './PartyEventLiveReview';

/** Party Events alone on the page, for screenshots: ?lang=de&scene=reward. Recorded answers, no account. */
export default function PartyEventVisualReview(){
 const asked=typeof location==='undefined'?null:new URLSearchParams(location.search).get('lang');
 const language:Language=SUPPORTED_LANGUAGES.find(row=>row===asked)??'en';
 return <SafeAreaProvider><GameThemeProvider themeId="obsidian"><GameLanguageProvider language={language}>
  <View style={{flex:1,backgroundColor:'#101113',width:'100%',maxWidth:480,alignSelf:'center'}}><PartyEventLiveReview/></View>
 </GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
