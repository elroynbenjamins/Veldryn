const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function moduleFrom(file,deps={}){const sandbox={exports:{},require:name=>deps[name]??{},setInterval,clearInterval};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);return sandbox.exports;}
const permissions=moduleFrom('core/social-management.ts');
for(const role of ['member','officer','leader',null,undefined])assert.equal(permissions.canManageGuild(role),role==='leader'||role==='officer');
for(const role of ['member','officer','leader']){
 const membership={guild_id:'mine',role},visible=card=>permissions.guildRecruitmentVisible(card,membership,'guild');
 assert.equal(visible({postType:'guild_recruiting',guildId:'other'}),true,'guild recruiting cards visible in guild context');
 assert.equal(visible({postType:'guild_recruiting',guildId:'mine'}),true,'own guild recruiting visible in guild context');
 assert.equal(visible({postType:'looking_for_guild'}),true,'guild seekers visible in guild context');
 for(const postType of ['party_recruiting','looking_for_party'])assert.equal(permissions.guildRecruitmentVisible({postType},membership,'party'),true,'party discovery remains available');
 assert.equal(permissions.guildRecruitmentVisible({postType:'looking_for_guild'},membership,'party'),false);
}
assert.equal(permissions.guildRecruitmentVisible({postType:'guild_recruiting'},undefined,'guild'),true,'guild recruiting visible regardless of membership');
assert.equal(permissions.guildRecruitmentVisible({postType:'guild_recruiting'},null,'guild'),true,'unguilded players retain discovery');
const mock=name=>props=>React.createElement(name,props,props.children);
function screen(role){
 const deps={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{ActivityIndicator:'ActivityIndicator',AppState:{addEventListener:()=>({remove:()=>{}})},Image:'Image',Modal:'Modal',View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',StyleSheet:{create:x=>x}},'../core/social-management':permissions,'../core/game-alerts':{gameAlert:()=>{}},'../core/guild-tutorial':{GUILD_TUTORIAL_STEPS:Array.from({length:5},()=>({title:'T',body:'B',tip:'P'}))},'../core/guild-hall-guide':{guildHallSectionGuide:()=>[]},'../i18n/content-text':{contentText:(_,x)=>x??''},'../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>(error instanceof Error?error.message:error)||fallback},'../i18n/screen-copy-a':{textA:(_,x)=>x},'../i18n/social':{useSocialText:()=>x=>x,socialLabel:(_,x)=>x},'../i18n/gameplay':{useGameplayText:()=>({gl:x=>x})},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/guild-detailed-guide-locales':{localizedGuildDetailedGuide:()=>[]},'../i18n/guild-tutorial':{guildTutorialText:()=>x=>x},'../i18n/online-guild-project-ui':{useOnlineGuildProjectUiText:()=>({gp:x=>x})},'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{spacing:{md:12,sm:8,xs:4},typography:{}},'../theme/guild-remaster-art':{guildSkillArtwork:()=>null},'../online/AuthSessionProvider':{useAuthSession:()=>({session:{user:{id:'me'}}})},'../online/social':{myGuild:async()=>role?{role,account_id:'me',guild_id:'mine'}:null,guildDetails:async()=>null},'../online/guild-pve-read':{prefetchGuildPveBoard:()=>{}},'../online/guild-projects-v18':{guildChoiceVoteReminder:()=>Promise.resolve(null)},'../content/guild-skill-paths':{GUILD_SKILL_NODES:[],GUILD_MAJOR_BRANCHES:[]},'../i18n/starter-item-names':{localizedItemName:(_,x)=>x},'../core/types':{},'../core/number-format':{formatGameNumber:x=>String(x)},'../core/game':{stackItems:()=>[]},'../content/items':{itemDef:()=>({})},'../core/guild-activity':{GUILD_ACTIVITY_MILESTONE_DEFS:[],guildActivityBonuses:()=>[]},'../core/release-flags':{WINTER_HEARTH_GUILD_RELEASED:false},'../core/guild-progression-v1':{guildXpThresholdForLevelV1:()=>100},'../core/winter-hearth-2026':{}};
 for(const name of ['Panel','GameButton','GuildDiscoveryFlow','GuildMemberIdentity','GuildHomeActions','GuildNavigation','GuildBoardHero','GuildActivitySummaryPanel','ThemedNavigationIcon','SectionGuide','GuildTutorial','GuildGuideLibrary','GuildIdentitySummary','SocialIdentity','GuildHallSummary','GuildProgressPanel','BoardTabs','GuildSpecializationPaths','OnlineGuildMusterPanel','GuildQuestPanel','ResourceArtwork','WinterHearthGuildScreen','GuildEventHub'])deps['../components/'+name]={[name]:mock(name)};
 deps['../components/GuildErrorBoundary']={GuildErrorBoundary:mock('GuildErrorBoundary')};deps['../components/GuildWeekBoard']={GuildTodoRow:mock('GuildTodoRow')};deps['../components/StateMark']={ProgressMark:mock('ProgressMark')};deps['../components/GameModalSurface']={GameModalSurface:mock('GameModalSurface')};
 deps['../components/ThemedNavigationIcon']={ThemedIcon:mock('ThemedIcon')};
 deps['../components/GameUiV2']={ScreenTitleV2:mock('ScreenTitleV2'),SectionHeadingV2:mock('SectionHeadingV2')};
 return moduleFrom('screens/GuildScreen.tsx',deps).GuildScreen;
}
function socialScreen(role){
 const cards=[{id:'party',postType:'party_recruiting'},{id:'outsider',postType:'guild_recruiting',guildId:'other'},{id:'ours',postType:'guild_recruiting',guildId:'mine'},{id:'seeker',postType:'looking_for_guild'}];
 const social={accountId:'self',characterId:'character',party:null,contracts:[],refresh:async()=>{},loading:false};
 const deps={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{AppState:{addEventListener:()=>({remove:()=>{}})},View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:x=>x}},'../core/social-management':permissions,'../core/game-alerts':{gameAlert:()=>{}},'../core/feature-unlocks':{PARTY_UNLOCK_LEVEL:5},'../i18n/content-text':{contentText:(_,x)=>x??''},'../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>(error instanceof Error?error.message:error)||fallback},'../i18n/screen-copy-a':{textA:(_,x)=>x},'../i18n/social':{useSocialText:()=>x=>x,socialLabel:(_,x)=>x,socialExpiry:()=>''},'../i18n/gameplay':{useGameplayText:()=>({gl:x=>x})},'../i18n/party-progress-ui':{usePartyProgressUiText:()=>x=>x},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{spacing:{md:12,sm:8},typography:{},equipmentTheme:()=>({})},'../core/party-social':{EMPTY_RECRUITMENT_FILTERS:{},PARTY_SOCIAL_TUTORIAL_STEPS:[],partyContractClaimableRewardIds:()=>[],shouldShowPartyChat:()=>false,recruitmentMainInterest:()=>'mixed',recruitmentPostTypePresentation:()=>({}),recruitmentTimeLabel:()=>'',recruitmentPostExpired:()=>false,normalizedPartyPreferences:()=>({}),partyActivityLabel:()=>'',recruitmentPaceForParty:()=>''},'../online/PartySocialProvider':{usePartySocial:()=>social},'../online/social':{myGuild:async()=>{if(role==='unknown')throw Error('offline');return role?{guild_id:'mine',role}:null;},socialInvitations:async()=>({party:[],guild:[]}),socialOutgoingInvitations:async()=>({party:[],guild:[]}),requestGuildMembership:async()=>{},respondPartyInvitation:async()=>{},sendPartyInvitation:async()=>{}},'../online/party-social':{partySocialRepository:{browseRecruitment:async()=>cards},ownRecruitmentPosts:async()=>cards,partyRankings:async()=>[],recruitmentMatchAlerts:async()=>cards.map(c=>({id:c.id,title:c.id,focus:'mixed'})),partyCommandKey:()=>'key',claimPartyContractReward:async()=>{},activePartyEvent:async()=>null,transferPartyLeadership:async()=>{},removePartyMember:async()=>{},cancelPartyInvitation:async()=>{},disbandParty:async()=>{},ackRecruitmentMatchAlerts:async()=>{}}};
 deps['../components/party-event/PartyEventLivePanel']={PartyEventLivePanel:mock('PartyEventLivePanel')};deps['../components/party-event/PartyEventOverviewCard']={PartyEventOverviewCard:mock('PartyEventOverviewCard')};deps['../online/party-events']={partyEventsApi:{status:async()=>null}};deps['../core/party-events-live']={partyEventNeedsAttention:()=>false};
 for(const name of ['PartyHubPanel','PartyEventHubPanel','SocialHubPanel','GuildSeekerPanel','RecruitmentComposer','RecruitmentFiltersPanel','RecruitmentListing','SocialInvitationCard','OnlinePartyChat','GameButton','LoadingState','Panel','ChatPlayerSheet','RecruitmentBoardPanel','PartyCreateSheet','PartyFriendInviteSheet','GameModalSurface','PartyRecruitmentComposer'])deps['../components/'+name]={[name]:mock(name),PartyLockedNotice:mock('PartyLockedNotice'),GameModalHeader:mock('GameModalHeader')};deps['../components/GameUiV2']={SectionHeadingV2:mock('SectionHeadingV2')};
 deps['../theme/gameplay-identity-v2']={gameplayAccentV2:()=>'#3a8'};deps['../ui/label-case']={labelCaseV2:x=>x};deps['../i18n/recent-screens']={recentScreenText:(_,x)=>x};deps['../i18n/screen-copy-a']={textA:(_,x)=>x};
 const sandbox={exports:{},require:name=>deps[name]??{},setTimeout,clearTimeout,setInterval:()=>0,clearInterval:()=>{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/screens/SocialScreen.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);
 return sandbox.exports.SocialScreen;
}
(async()=>{
 for(const role of ['member','officer','leader',null]){
  let renderer,chatOpened=0,recruitmentOpened=0;await act(async()=>{renderer=create(React.createElement(screen(role),{online:true,state:{account:{},settings:{reduceMotion:false}},onChange:()=>{},onOpenChat:()=>chatOpened++,onRecruitment:()=>recruitmentOpened++,onlineManagement:React.createElement('Management'),onlineCustomize:React.createElement('Appearance')}))});
  const homeActions=renderer.root.findAllByType('GuildHomeActions')[0];
  const canManage=homeActions?.props.canManage,manage=homeActions?.props.onManage;
  assert.equal(Boolean(canManage),role==='officer'||role==='leader','Customize navigation is absent for members and nonmembers');
  assert.equal(renderer.root.findAllByType('GuildDiscoveryFlow').length,role?0:1,'joined players cannot enter guild discovery');
  if(role){await act(async()=>renderer.root.findByType('GuildNavigation').props.onChange('PvE'));assert.equal(chatOpened,0,'guild navigation does not misroute PvE to chat overlay');}
  if(canManage&&manage){
   await act(async()=>manage());
   await act(async()=>renderer.root.findAllByType('GameButton').find(button=>button.props.title==='Guild recruitment').props.onPress());
   assert.equal(recruitmentOpened,1);
   await act(async()=>renderer.root.findAllByType('GameButton').find(button=>button.props.title==='Requests').props.onPress());
   assert.equal(renderer.root.findByType('Management').props.initialView,'Requests','officer requests deep link retains its target');
  }
  if(canManage&&manage){await act(async()=>manage());assert.equal(renderer.root.findAllByType('Appearance').length,0,'management overview does not immediately mount the appearance editor');await act(async()=>renderer.root.findAllByType('GameButton').find(button=>button.props.title==='Guild Appearance').props.onPress());assert.equal(renderer.root.findAllByType('Appearance').length,1);}
  await act(async()=>renderer.unmount());
 }
 for(const role of ['member','officer','leader',null,'unknown']){
  let renderer;const SocialComp=socialScreen(role);
  await act(async()=>{renderer=create(React.createElement(SocialComp,{onGuild:()=>{},onAccount:()=>{},partyUnlocked:true}))});
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,500))});
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,500))});
  if(role!=='unknown')assert.equal(renderer.root.findByType('PartyHubPanel').props.recruitment.map(card=>card.id).join(','),'party','party feed excludes guild adverts even when membership lookup fails');
  else assert.equal(renderer.root.findByType('PartyHubPanel').props.recruitment.length,0,'unknown role gets empty recruitment while membership is unresolved');
  await act(async()=>renderer.root.findByType('SocialHubPanel').props.onChange('guild'));
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,300))});
  const seekers=renderer.root.findAllByType('GuildSeekerPanel');
  assert.equal(seekers.length,role==='member'||role==='unknown'?0:1,'members and unknown roles do not browse guild recruitment');
  if(role==='officer'||role==='leader'){
   assert.ok(seekers[0].props.seekers.length>0,'guild recruitment board has cards for guild leadership');
   assert.equal(seekers[0].props.onPostMyAd,undefined,'joined leadership cannot post a guild-seeker advert');
  }
  await act(async()=>renderer.unmount());
 }
 console.log('PASS: Guild role visibility, current-guild-only recruiting, party discovery and joined/nonmember routing');
})().catch(error=>{console.error(error);process.exitCode=1});
