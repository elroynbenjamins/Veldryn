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
  // Two of the sample listings, as copies this player owns and could sell.
  const copies=marketFixture.gear.entries.slice(5,7).map((row,index)=>({id:'review-'+index,itemId:row.itemId,rarity:row.rarity,
   quality:row.quality,statRoll:row.statRoll,ownerCharacterId:base.character?.id,createdAtMs:0})) as never[];
  return {...base,settings:{...base.settings,language},
   account:{...base.account,craftedGearInstances:[...(base.account?.craftedGearInstances??[]),...copies]},
   bank:{...base.bank,stacks:[...base.bank.stacks,...stacks.map((itemId,index)=>({itemId,quantity:40+index*137})),
    ...copies.map((copy:{id:string;itemId:string})=>({itemId:copy.itemId,quantity:1,instanceId:copy.id}))]}};
 },[language]);
 return <SafeAreaProvider><GameThemeProvider themeId="obsidian"><GameLanguageProvider language={language}>
  <View style={{flex:1,backgroundColor:'#101724',width:'100%',maxWidth:480,alignSelf:'center'}}>
   <MarketHubScreen state={state} online onRefresh={async()=>{}}/>
  </View>
 </GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
