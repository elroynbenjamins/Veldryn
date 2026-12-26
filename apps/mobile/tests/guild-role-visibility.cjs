const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
function moduleFrom(file,deps={}){const sandbox={exports:{},require:name=>deps[name]??{},setInterval,clearInterval};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);return sandbox.exports;}
const permissions=moduleFrom('core/social-management.ts');
const languageModule=moduleFrom('i18n/languages.ts');
const navText=moduleFrom('i18n/guild-navigation-ui.ts',{'./languages':languageModule});
const navModule=moduleFrom('components/GuildNavigation.tsx',{'react-native':{StyleSheet:{create:x=>x}}});
for(const [route,progress,parent] of [['Home',undefined,'Home'],['Hall',undefined,'Hall'],['Progress','Skills','Hall'],['Progress','Projects','Activities'],['Activities',undefined,'Activities'],['PvE',undefined,'PvE'],['Events',undefined,'Activities'],['Roster',undefined,'Roster'],['Manage',undefined,'Roster'],['Appearance',undefined,'Roster'],['Chat',undefined,'Roster']]){
 assert.equal(navModule.guildPrimarySection(route,progress),parent,'nested route highlights its true visible parent');
}
assert.equal(navModule.guildPrimarySection('unknown'),null,'unrecognized routes never impersonate a tab');
for(const language of languageModule.SUPPORTED_LANGUAGES)for(const label of ['Hub','Progression','Activities','Members','All upgrades','Do now','Your priorities','Weekly and seasonal','Leadership tools','Quick links','Guild Activities','Guild Members','Raid results','All progression','Contribution scores'])assert.ok(navText.guildNavigationText(language,label).trim(),language+' '+label+' exists');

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
let lastAlert=null;
function screen(role){
 const deps={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{ActivityIndicator:'ActivityIndicator',AppState:{addEventListener:()=>({remove:()=>{}})},BackHandler:{addEventListener:()=>({remove:()=>{}})},Image:'Image',Modal:'Modal',View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',StyleSheet:{create:x=>x}},'../core/social-management':permissions,'../core/game-alerts':{gameAlert:{alert:(...args)=>{lastAlert=args}}},'../core/guild-tutorial':{GUILD_TUTORIAL_STEPS:Array.from({length:5},()=>({title:'T',body:'B',tip:'P'}))},'../core/guild-hall-guide':{guildHallSectionGuide:()=>[]},'../i18n/content-text':{contentText:(_,x)=>x??''},'../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>(error instanceof Error?error.message:error)||fallback},'../i18n/screen-copy-a':{textA:(_,x)=>x},'../i18n/social':{useSocialText:()=>x=>x,socialLabel:(_,x)=>x},'../i18n/gameplay':{useGameplayText:()=>({gl:x=>x})},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../i18n/guild-detailed-guide-locales':{localizedGuildDetailedGuide:()=>[]},'../i18n/guild-tutorial':{guildTutorialText:()=>x=>x},'../i18n/online-guild-project-ui':{useOnlineGuildProjectUiText:()=>({gp:x=>x})},'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{spacing:{md:12,sm:8,xs:4},typography:{}},'../theme/guild-remaster-art':{guildSkillArtwork:()=>null},'../online/AuthSessionProvider':{useAuthSession:()=>({session:{user:{id:'me'}}})},'../online/social':{myGuild:async()=>role?{role,account_id:'me',guild_id:'mine'}:null,guildDetails:async()=>null},'../online/guild-pve-read':{prefetchGuildPveBoard:()=>{}},'../online/guild-projects-v18':{guildChoiceVoteReminder:()=>Promise.resolve(null)},'../content/guild-skill-paths':{GUILD_SKILL_NODES:[],GUILD_MAJOR_BRANCHES:[]},'../i18n/starter-item-names':{localizedItemName:(_,x)=>x},'../core/types':{},'../core/number-format':{formatGameNumber:x=>String(x)},'../core/game':{stackItems:()=>[]},'../content/items':{itemDef:()=>({})},'../core/guild-activity':{GUILD_ACTIVITY_MILESTONE_DEFS:[],guildActivityBonuses:()=>[]},'../core/release-flags':{WINTER_HEARTH_GUILD_RELEASED:false},'../core/guild-progression-v1':{guildXpThresholdForLevelV1:()=>100},'../core/winter-hearth-2026':{}};
 for(const name of ['Panel','GameButton','GuildDiscoveryFlow','GuildMemberIdentity','GuildIdentityHeader','GuildFocusPanel','GuildHomeActions','GuildNavigation','GuildBoardHero','GuildActivitySummaryPanel','ThemedNavigationIcon','SectionGuide','GuildTutorial','GuildGuideLibrary','GuildIdentitySummary','SocialIdentity','GuildHallSummary','GuildProgressPanel','BoardTabs','GuildSpecializationPaths','OnlineGuildMusterPanel','GuildQuestPanel','ResourceArtwork','WinterHearthGuildScreen','GuildEventHub'])deps['../components/'+name]={[name]:mock(name)};
 deps['../components/GuildHomeActions'].GuildActivityDirectory=mock('GuildActivityDirectory');deps['../i18n/guild-navigation-ui']={guildNavigationText:(_,value)=>value};deps['../theme/gameplay-identity-v2']={gameplayAccentV2:()=>'#3a8'};
 deps['../components/GuildErrorBoundary']={GuildErrorBoundary:mock('GuildErrorBoundary')};deps['../components/GuildWeekBoard']={GuildTodoRow:mock('GuildTodoRow')};deps['../components/StateMark']={ProgressMark:mock('ProgressMark')};deps['../components/GameModalSurface']={GameModalSurface:mock('GameModalSurface')};
 deps['../components/ThemedNavigationIcon']={ThemedIcon:mock('ThemedIcon')};
 deps['../components/GameUiV2']={ScreenTitleV2:mock('ScreenTitleV2'),SectionHeadingV2:mock('SectionHeadingV2')};
 return moduleFrom('screens/GuildScreen.tsx',deps).GuildScreen;
}
function socialScreen(role,fixture={}){
 const cards=[{id:'party',postType:'party_recruiting'},{id:'outsider',postType:'guild_recruiting',guildId:'other'},{id:'ours',postType:'guild_recruiting',guildId:'mine'},{id:'seeker',postType:'looking_for_guild'}];
 const social={accountId:'self',characterId:'character',party:fixture.party??null,contracts:[],refresh:async()=>{},loading:false};
 const deps={'../i18n/party-invitations-ui':{partyInvitationCopy:()=>['Invitations','Received','Sent','No received invitations.','No sent invitations.']},react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{AppState:{addEventListener:()=>({remove:()=>{}})},View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:x=>x}},'../core/social-management':permissions,'../core/game-alerts':{gameAlert:()=>{}},'../core/feature-unlocks':{PARTY_UNLOCK_LEVEL:5},'../i18n/content-text':{contentText:(_,x)=>x??''},'../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>(error instanceof Error?error.message:error)||fallback},'../i18n/screen-copy-a':{textA:(_,x)=>x},'../i18n/social':{useSocialText:()=>x=>x,socialLabel:(_,x)=>x,socialExpiry:()=>({text:'15h left'})},'../i18n/gameplay':{useGameplayText:()=>({gl:x=>x})},'../i18n/party-progress-ui':{usePartyProgressUiText:()=>x=>x},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{spacing:{md:12,sm:8},typography:{},equipmentTheme:()=>({})},'../core/party-social':{EMPTY_RECRUITMENT_FILTERS:{},PARTY_SOCIAL_TUTORIAL_STEPS:[],partyContractClaimableRewardIds:()=>[],shouldShowPartyChat:()=>false,recruitmentMainInterest:()=>'mixed',recruitmentPostTypePresentation:()=>({}),recruitmentTimeLabel:()=>'',recruitmentPostExpired:()=>false,normalizedPartyPreferences:()=>({}),partyActivityLabel:()=>'',recruitmentPaceForParty:()=>''},'../online/PartySocialProvider':{usePartySocial:()=>social},'../online/social':{myGuild:async()=>{if(role==='unknown')throw Error('offline');return role?{guild_id:'mine',role}:null;},socialInvitations:async()=>({party:fixture.incoming??[],guild:[]}),socialOutgoingInvitations:async()=>({party:fixture.outgoing??[],guild:[]}),requestGuildMembership:async()=>{},respondPartyInvitation:async(...args)=>fixture.onRespond?.(...args),sendPartyInvitation:async()=>{}},'../online/party-social':{partySocialRepository:{browseRecruitment:async()=>cards},ownRecruitmentPosts:async()=>cards,partyRankings:async()=>[],recruitmentMatchAlerts:async()=>cards.map(c=>({id:c.id,title:c.id,focus:'mixed'})),partyCommandKey:()=>'key',claimPartyContractReward:async()=>{},activePartyEvent:async()=>null,transferPartyLeadership:async()=>{},removePartyMember:async()=>{},cancelPartyInvitation:async(...args)=>fixture.onCancel?.(...args),disbandParty:async()=>{},ackRecruitmentMatchAlerts:async()=>{}}};
 deps['../components/party-event/PartyEventLivePanel']={PartyEventLivePanel:mock('PartyEventLivePanel')};deps['../components/party-event/PartyEventOverviewCard']={PartyEventOverviewCard:mock('PartyEventOverviewCard')};deps['../online/party-events']={partyEventsApi:{status:async()=>null}};deps['../core/party-events-live']={partyEventNeedsAttention:()=>false};
 for(const name of ['PartyHubPanel','PartyEventHubPanel','SocialHubPanel','GuildSeekerPanel','RecruitmentComposer','RecruitmentFiltersPanel','RecruitmentListing','SocialInvitationCard','OnlinePartyChat','GameButton','LoadingState','Panel','ChatPlayerSheet','RecruitmentBoardPanel','PartyCreateSheet','PartyFriendInviteSheet','GameModalSurface','PartyRecruitmentComposer'])deps['../components/'+name]={[name]:mock(name),PartyLockedNotice:mock('PartyLockedNotice'),GameModalHeader:mock('GameModalHeader')};deps['../components/GameUiV2']={SectionHeadingV2:mock('SectionHeadingV2')};
 deps['../theme/gameplay-identity-v2']={gameplayAccentV2:()=>'#3a8'};deps['../ui/label-case']={labelCaseV2:x=>x};deps['../i18n/recent-screens']={recentScreenText:(_,x)=>x};deps['../i18n/screen-copy-a']={textA:(_,x)=>x};
 const sandbox={exports:{},require:name=>deps[name]??{},setTimeout,clearTimeout,setInterval:()=>0,clearInterval:()=>{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/screens/SocialScreen.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);
 return sandbox.exports.SocialScreen;
}

function appearancePanel(role,tier,hasNameplate=true){
 let dirty=false,saves=[],tagSaves=[],refreshes=0,confirmation;
 const guild={id:'mine',name:'Stormwatch',tag:'STW',tag_color_id:'tag_silver',level:10,background_id:'plain',banner_id:'world_tree_green',profile_frame_id:'classic',name_color_id:'name_ivory',motto:'Stronger together.',...(hasNameplate?{nameplate_id:'classic'}:{})};
 const customization=moduleFrom('core/guild-customization.ts');
 const dependencies={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':{View:'View',Text:'Text',Image:'Image',Pressable:'Pressable',StyleSheet:{create:x=>x}},'../core/guild-customization':customization,'../core/guild-tags':{GUILD_TAG_COLORS:[],normalizeGuildTag:value=>String(value??'').toUpperCase()},'../i18n/content-text':{contentText:(_,value)=>value},'../i18n/guild-navigation-ui':navText,'../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../i18n/social':{useSocialText:()=>s=>s},'../core/game-alerts':{gameAlert:{alert:(title,body,buttons)=>{if(buttons)confirmation=buttons}}},'../theme/theme':{radii:{},spacing:{},typography:{}},'../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/guild-customization-assets':{guildBannerSourceByKey:new Map(),guildBorderSourceByKey:new Map(),guildNameplateSourceByKey:new Map([['nameplate_royal_sapphire',42]])},'../online/guild-token-shop':{loadOnlineGuildTokenShop:async()=>({constructionTemplates:[],construction:[]})},'../online/social':{myGuild:async()=>({role,guild_id:'mine'}),guildDetails:async()=>guild,guildAppearanceEntitlements:async()=>({guildLevel:10,bannerGalleryTier:tier,pveAchievementIds:[]}),updateGuildAppearance:async input=>{saves.push(input);return {background_id:input.backgroundId,banner_id:input.bannerId,border_id:input.borderId,name_color_id:input.nameColorId,tag_color_id:input.tagColorId,nameplate_id:input.nameplateId,motto:input.motto}},updateOnlineGuildTag:async tag=>{tagSaves.push(tag);return {tag}}}};
 for(const name of ['Panel','GameButton','GameTextInput','LoadingState','GuildIdentitySummary','GuildBackgroundPicker'])dependencies['./'+name]={[name]:mock(name)};
 dependencies['./SocialIdentity']={GuildCrest:mock('GuildCrest')};dependencies['./GameUiV2']={SectionHeadingV2:mock('SectionHeadingV2')};
 const Component=moduleFrom('components/OnlineGuildCustomizationPanel.tsx',dependencies).OnlineGuildCustomizationPanel;
 const props={onDirtyChange:value=>{dirty=value},onAppearanceSaved:()=>refreshes++};
 return {Component,props,get dirty(){return dirty},saves,tagSaves,get refreshes(){return refreshes},get confirmation(){return confirmation}};
}
async function checkAppearance(){
 for(const [role,tier,hasNameplate] of [['leader',3,true],['member',4,true],['officer',4,false],['leader',4,true]]){
  const fixture=appearancePanel(role,tier,hasNameplate);let renderer;
  await act(async()=>{renderer=create(React.createElement(fixture.Component,fixture.props))});
  const press=label=>renderer.root.findAllByType('Pressable').find(row=>row.props.accessibilityLabel===label);
  await act(async()=>press('Nameplate').props.onPress());
  assert.equal(press('Royal Sapphire').findByType('Image').props.source,42,'nameplate picker uses existing artwork swatch');
  assert.equal(press('Royal Sapphire').props.disabled,role==='member'||tier<4||!hasNameplate,'nameplate uses server entitlement and role, including older response fail-closed');
  if(role==='leader'&&tier===4&&hasNameplate){
   await act(async()=>press('Royal Sapphire').props.onPress());
   assert.equal(renderer.root.findByType('GuildIdentitySummary').props.nameplateId,'sapphire_royal');
   assert.equal(fixture.dirty,true);
   await act(async()=>press('GUILD TAG').props.onPress());
   await act(async()=>renderer.root.findByType('GameTextInput').props.onChangeText('NEW'));
   const button=title=>renderer.root.findAllByType('GameButton').find(row=>row.props.title===title);
   await act(async()=>button('Save Guild Appearance').props.onPress());
   assert.equal(fixture.saves[0].nameplateId,'sapphire_royal');
   assert.equal(fixture.tagSaves.length,0,'appearance save never commits a pending tag');
   assert.equal(fixture.dirty,true,'pending tag survives confirmed appearance save');
   assert.equal(fixture.refreshes,1);
   await act(async()=>button('Change tag').props.onPress());
   await act(async()=>fixture.confirmation[1].onPress());
   assert.equal(fixture.tagSaves[0],'NEW');
   assert.equal(fixture.refreshes,2);
   assert.equal(fixture.dirty,false);
  }
  await act(async()=>renderer.unmount());
 }
}

(async()=>{
 await checkAppearance();
 for(const role of ['member','officer','leader',null]){
  let renderer,chatOpened=0,recruitmentOpened=0;await act(async()=>{renderer=create(React.createElement(screen(role),{online:true,state:{account:{},settings:{reduceMotion:false}},onChange:()=>{},onOpenChat:()=>chatOpened++,onRecruitment:()=>recruitmentOpened++,onlineManagement:React.createElement('Management'),onlineCustomize:React.createElement('Appearance'),onlineHall:React.createElement('Hall')}))});
  assert.equal(renderer.root.findAllByType('GuildDiscoveryFlow').length,role?0:1,'joined players cannot enter guild discovery');
  const privileged=role==='officer'||role==='leader';
  if(role){
   const nav=()=>renderer.root.findByType('GuildNavigation');
   assert.equal(renderer.root.findAllByType('GuildIdentityHeader').length,1,'joined guild has one persistent identity');
   assert.equal(renderer.root.findAllByType('GuildFocusPanel').length,1,'Hub mounts real officer focus');
   await act(async()=>renderer.root.findByType('GuildFocusPanel').props.onOpenFocus('skill','professions_gathering'));
   assert.equal(renderer.root.findByType('GuildProgressPanel').props.initialSkillId,'professions_gathering','pinned skill opens its exact requirements');
   await act(async()=>nav().props.onChange('Home'));
   await act(async()=>renderer.root.findByType('GuildFocusPanel').props.onOpenFocus('construction','guild_hall_t2'));
   assert.equal(renderer.root.findByType('Hall').props.initialTemplateId,'guild_hall_t2','pinned construction opens its exact requirements');
   assert.equal(renderer.root.findByType('Hall').props.activeSection,'Construction');
   await act(async()=>nav().props.onChange('Hall'));
   assert.equal(renderer.root.findByType('Hall').props.initialTemplateId,undefined,'plain progression clears prior focus selection');

   await act(async()=>nav().props.onChange('PvE'));assert.equal(nav().props.value,'PvE','Dedicated Raid tab opens Raid Gate');
   await act(async()=>nav().props.onChange('Activities'));
   const directory=renderer.root.findByType('GuildActivityDirectory');
   await act(async()=>directory.props.onPve());assert.equal(nav().props.value,'PvE');assert.equal(chatOpened,0,'PvE never routes to Chat');
   await act(async()=>nav().props.onChange('Activities'));await act(async()=>renderer.root.findByType('GuildActivityDirectory').props.onProjects());
   assert.equal(nav().props.value,'Progress');assert.equal(nav().props.progressTab,'Projects','weekly projects use the stable child route');
   await act(async()=>renderer.root.findAllByType('GameButton').find(button=>button.props.title==='Back · Activities').props.onPress());assert.equal(nav().props.value,'Activities','Projects returns to activity directory');
   await act(async()=>nav().props.onChange('Activities'));await act(async()=>renderer.root.findByType('GuildActivityDirectory').props.onEvents());
   assert.equal(nav().props.value,'Events');assert.equal(renderer.root.findAllByType('GuildEventHub').length,1,'Activities opens the original event hub');
   await act(async()=>renderer.root.findAllByType('GameButton').find(button=>button.props.title==='Back · Activities').props.onPress());assert.equal(nav().props.value,'Activities','Events remembers activity parent');
   await act(async()=>nav().props.onChange('Hall'));assert.equal(nav().props.value,'Hall');
   await act(async()=>nav().props.onChange('Roster'));
   assert.equal(nav().props.value,'Roster');assert.equal(renderer.root.findByType('Management').props.initialView,'Members');
   const shortcut=title=>renderer.root.findAllByType('Pressable').find(row=>String(row.props.accessibilityLabel??'').startsWith(title));
   assert.equal(Boolean(shortcut('Manage Guild')),privileged,'Manage navigation is absent for ordinary members');
   assert.equal(Boolean(shortcut('Guild Appearance')),privileged,'Appearance is gated by live role');
   await act(async()=>shortcut('Guild Chat').props.onPress());assert.equal(chatOpened,1,'Members Chat invokes real overlay callback');
   if(privileged){
    await act(async()=>shortcut('Guild recruitment').props.onPress());assert.equal(recruitmentOpened,1);
    await act(async()=>shortcut('Requests').props.onPress());assert.equal(renderer.root.findByType('Management').props.initialView,'Requests','officer requests deep link retains target');
    await act(async()=>shortcut('Manage Guild').props.onPress());
    assert.equal(renderer.root.findAllByType('Appearance').length,0,'management overview does not mount editor prematurely');
    await act(async()=>renderer.root.findAllByType('GameButton').find(button=>button.props.title==='Guild Appearance').props.onPress());
    assert.equal(renderer.root.findAllByType('Appearance').length,1);
    const oldScope=renderer.root.findByType('GuildIdentityHeader').props.scope;
    await act(async()=>renderer.root.findByType('Appearance').props.onAppearanceSaved());assert.notEqual(renderer.root.findByType('GuildIdentityHeader').props.scope,oldScope,'saved appearance invalidates header immediately');
    await act(async()=>renderer.root.findByType('Appearance').props.onDirtyChange(true));
    await act(async()=>nav().props.onChange('Home'));assert.equal(nav().props.value,'Appearance','dirty draft remains until confirmation');
    assert.equal(lastAlert[0],'Discard unsaved guild changes?');
    assert.equal(lastAlert[2][0].style,'cancel');assert.equal(nav().props.value,'Appearance','cancel leaves the draft in place');
    await act(async()=>lastAlert[2][1].onPress());assert.equal(nav().props.value,'Home','confirmed discard leaves appearance');
   }
   await act(async()=>nav().props.onChange('Roster'));
   await act(async()=>shortcut('Membership & leadership safety').props.onPress());
   assert.equal(renderer.root.findByType('Management').props.initialView,'Safety','all members retain safety and leave controls');
  }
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
 // Actual dedicated Party route: direct invitations opens only the selected Received/Sent list.
 const incoming={id:'i',partyId:'other',inviterAccountId:'inviter',inviterName:'Vale',focus:'mixed',memberCount:2,openSpots:2,expiresAt:new Date(Date.now()+3600000).toISOString()},outgoing={id:'o',recipientAccountId:'friend',recipientName:'Tarin',expiresAt:incoming.expiresAt};
 const calls=[];let renderer;
 const SocialComp=socialScreen('member',{party:{id:'mine',members:[{accountId:'self',characterName:'Aster',isLeader:true}]},incoming:[incoming],outgoing:[outgoing],onRespond:(...x)=>calls.push(x),onCancel:(...x)=>calls.push(x)});
 await act(async()=>{renderer=create(React.createElement(SocialComp,{mode:'party',partyUnlocked:true,onGuild(){},onAccount(){}}))});
 await act(async()=>{await new Promise(resolve=>setTimeout(resolve,500))});
 const hub=renderer.root.findByType('PartyHubPanel');
 assert.equal(hub.props.receivedInvitationCount,1);assert.equal(hub.props.sentInvitationCount,1);
 await act(async()=>hub.props.onOpenInvitations());
 const dialog=()=>renderer.root.findAllByType('GameModalSurface').find(node=>node.props.visible&&node.props.presentation==='dialog');
 assert.ok(dialog(),'Direct invitation popup should be visible');
 let card=dialog().findByType('SocialInvitationCard');assert.equal(card.props.name,'Vale');assert.match(card.props.warning,/Leave your current Party/);
 const action=React.Children.toArray(card.props.actions.props.children);
 assert.equal(action[0].props.disabled,true);
 await act(async()=>action[1].props.onPress());assert.deepEqual(calls[0],['i',false]);
 await act(async()=>dialog().findAllByType('Pressable').find(node=>node.findAllByType('Text').some(text=>text.children.join('').startsWith('Sent'))).props.onPress());
 card=dialog().findByType('SocialInvitationCard');assert.equal(card.props.name,'Tarin');
 await act(async()=>card.props.actions.props.onPress());assert.deepEqual(calls[1],['o']);
 await act(async()=>renderer.unmount());
 console.log('PASS: Guild role visibility, current-guild-only recruiting, party discovery, joined/nonmember routing and dedicated Received/Sent invitation dialog');
})().catch(error=>{console.error(error);process.exitCode=1});
