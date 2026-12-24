/** Selected production account/progression screens on an isolated in-memory QA state.
 * Never mounts authentication, live transports, save persistence, or privileged APIs.
 * Do not replace production release flags or grant real account entitlements here. */
import PartyEventLiveReview from './PartyEventLiveReview';
import PartyEventCosmeticsReview from './PartyEventCosmeticsReview';
import {useState} from 'react';
import {ScrollView,View,Text} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {GameThemeProvider} from '../theme/ThemeContext';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {reviewLanguage} from './review-language';
import {buildAdminQaState} from './admin-qa-profile';
import {ResourceCodexScreen} from '../screens/ResourceCodexScreen';
import {AdventurersJournalScreen} from '../screens/AdventurersJournalScreen';
import {BestiaryScreen} from '../screens/BestiaryScreen';
import {MasteryHallScreen} from '../screens/MasteryHallScreen';
import {DailySuppliesScreen} from '../screens/DailySuppliesScreen';
import {RewardsInboxScreen} from '../screens/RewardsInboxScreen';
import {AccountBonusesScreen} from '../screens/AccountBonusesScreen';
import {ActivityOverviewScreen} from '../screens/ActivityOverviewScreen';
import {ArenaScreen} from '../screens/ArenaScreen';
import {CollectionsScreen} from '../screens/CollectionsScreen';
import {MoreScreen} from '../screens/MoreScreen';
import {MarketHubScreen} from '../screens/MarketHubScreen';
// The real staging answer, captured 2026-12-23: 27 resource kinds, 487 gear
// kinds, the ten listings actually on the board and one unclaimed delivery.
import marketFixture from './market-review-fixture.json';
import {NewUnlocksScreen} from '../screens/NewUnlocksScreen';
import {AdminQaScreen} from '../screens/AdminQaScreen';
import {WorldBossSeasonPreview} from '../components/WorldBossSeasonPreview';
import type {ClassId} from '../core/types';

export type AdditionalReviewScreen=
 'resources'|'journal'|'bestiary'|'mastery'|'daily'|'inbox'|'bonuses'|'characters'|
 'arena'|'collections'|'account'|'unlocks'|'admin'|'worldboss'|'market'|'partyevent'|'partycosmetics';

const noop=()=>{};
export default function AdditionalScreensReview({screen}:{screen:AdditionalReviewScreen}){
 const [state,setState]=useState(()=>{const qa=buildAdminQaState(undefined,'IRONWARDEN');return {...qa,settings:{...qa.settings,language:reviewLanguage()}};});
 const [selected,setSelected]=useState<AdditionalReviewScreen>(screen);
 const navigate=(destination:string)=>{
  const screens:Record<string,AdditionalReviewScreen>={
   ResourceCodex:'resources',AdventurersJournal:'journal',Bestiary:'bestiary',
   MasteryHall:'mastery',Collections:'collections',DailySupplies:'daily',RewardsInbox:'inbox',
   AccountBonuses:'bonuses',Activity:'characters',Arena:'arena',NewUnlocks:'unlocks',
   Settings:'account',Market:'market',
  };
  setSelected(screens[destination]??'account');
 };
 const command=async()=>{};
 let body;
 switch(selected){
  case 'resources':body=<ResourceCodexScreen state={state} onNavigateSource={noop} onOpenCompanions={noop}/>;break;
  case 'journal':body=<AdventurersJournalScreen state={state} onNavigate={navigate}/>;break;
  case 'bestiary':body=<BestiaryScreen state={state}/>;break;
  case 'mastery':body=<MasteryHallScreen state={state} onOpenSkill={noop} onNavigate={noop} onProfile={noop}/>;break;
  case 'daily':body=<DailySuppliesScreen state={state} onCommand={command}/>;break;
  case 'inbox':body=<RewardsInboxScreen state={state} online={false} onRefresh={async()=>{}} onEventClaim={async()=>{}} preview={{entries:[],pendingCount:0,total:0}}/>;break;
  case 'bonuses':body=<AccountBonusesScreen state={state}/>;break;
  case 'characters':body=<ActivityOverviewScreen state={state} now={Date.now()} onSwitch={noop}/>;break;
  case 'arena':body=<ArenaScreen state={state} onChange={setState}/>;break;
  case 'collections':body=<CollectionsScreen state={state} onChange={setState}/>;break;
  case 'account':body=<MoreScreen language={state.settings.language} character={state.character} accountStatus="local" onNavigate={navigate} onOpenAdminQa={()=>setSelected('admin')} onOpenRoadmap={noop}/>;break;
  case 'unlocks':body=<NewUnlocksScreen language={state.settings.language} entries={[]} onBack={noop} onCustomize={noop}/>;break;
  case 'market':body=<MarketHubScreen state={state} online
   onRefresh={async()=>{}} preview={marketFixture as never}/>;break;
  case 'worldboss':body=<ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{padding:10}}><WorldBossSeasonPreview/></ScrollView>;break;
  case 'partyevent':body=<PartyEventLiveReview/>;break;
  case 'partycosmetics':body=<PartyEventCosmeticsReview/>;break;
  case 'admin':body=<AdminQaScreen state={state} onChange={setState} onClose={()=>setSelected('account')} onOpenDungeon={noop}/>;break;
 }
 return <SafeAreaProvider><GameThemeProvider themeId="obsidian"><GameLanguageProvider language={reviewLanguage()}>
  <View style={{flex:1,backgroundColor:'#101724',width:'100%',maxWidth:480,alignSelf:'center'}}>
   <View style={{paddingHorizontal:10,paddingVertical:6,backgroundColor:'#19263a',borderBottomWidth:1,borderBottomColor:'#34435d'}}>
    <Text style={{fontSize:10,color:'#c8d6e4'}}>SANDBOX · LEVEL 100 · MEMORY ONLY · NO LIVE ACCOUNT</Text>
   </View>
   <View style={{flex:1,minHeight:0}}>{body}</View>
  </View>
 </GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
