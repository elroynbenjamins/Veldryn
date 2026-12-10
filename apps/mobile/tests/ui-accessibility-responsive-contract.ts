import {compactGermanButtonLabel} from '../src/i18n/german-ui-layout';
export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const button=read('src/components/GameButton.tsx');
for(const width of [320,360,380]){
 ok(compactGermanButtonLabel('de',width,1,true,'Schadensreduktion'),'Long German compact label at '+width);
 ok(!compactGermanButtonLabel('de',width,1.25,true,'Schadensreduktion'),'Never shrink accessibility text at '+width);
 ok(!compactGermanButtonLabel('de',width,1,false,'Schadensreduktion'),'Never shrink normal buttons at '+width);
 ok(!compactGermanButtonLabel('en',width,1,true,'Schadensreduktion'),'No other locale changes at '+width);
}
ok(!compactGermanButtonLabel('de',381,1,true,'Schadensreduktion'),'No reduction beyond narrow screen threshold');
ok(!compactGermanButtonLabel('de',320,1,true,'Abholen'),'No short label reduction');
ok(button.includes('compactGermanButtonLabel(language,width,fontScale,compact,title)')&&button.includes('compactGermanLabel:{fontSize:13,lineHeight:19}'),'Shared button must use the tested 1sp reduction policy');
ok(button.includes('touchTargetMin')&&button.includes('compact:{minHeight:touchTargetMin'),'Compact buttons must retain the 44px minimum touch target');

const feedback=read('src/components/ActionFeedback.tsx');
ok(feedback.includes("action:{minHeight:44"),'Actionable feedback must retain a 44px action touch target');
ok(feedback.includes('useWindowDimensions')&&feedback.includes("stackAction=!!actionLabel&&!!onAction&&(width<360||fontScale>=1.25)"),'Actionable feedback must adapt to narrow phones and large text');
ok(feedback.includes('rootStack')&&feedback.includes("actionStack:{width:'100%'}"),'Actionable feedback must stack its action instead of squeezing the message');
ok(feedback.includes('accessibilityHint={tr("Continues from this feedback")}'),'Actionable feedback must explain the continuation action in the selected language');

const confirm=read('src/components/ConfirmModal.tsx');
ok(confirm.includes('useWindowDimensions')&&confirm.includes("stackActions=width<360||fontScale>=1.25"),'Confirm dialogs must adapt actions for narrow phones and large text');
ok(confirm.includes('actionsStack')&&confirm.includes("actionStack:{flex:0,width:'100%'}"),'Confirm dialog actions must stack full-width instead of squeezing');

const profilePreview=read('src/components/ProfileAudiencePreviewModal.tsx');
ok(profilePreview.includes('useWindowDimensions')&&profilePreview.includes("stackLayout=width<400||fontScale>=1.2"),'Profile audience preview must adapt tabs and rows for narrow phones and large text');
ok(profilePreview.includes('audiencesStack')&&profilePreview.includes('rowValueStack'),'Profile audience tabs and highlight rows must stack when constrained');

const modal=read('src/components/GameModalSurface.tsx');
ok(modal.includes('KeyboardAvoidingView'),'Shared modals must protect focused fields from the iOS keyboard');
ok(modal.includes('onAccessibilityEscape={onClose}'),'Shared modals must support the accessibility escape gesture');
ok(modal.includes('accessible={false}')&&modal.includes('no-hide-descendants'),'Modal backdrops must not become redundant screen-reader focus targets');
ok(modal.includes("behavior={Platform.OS==='ios'?'padding':undefined}")&&modal.includes("Keyboard.addListener('keyboardDidHide'")&&modal.includes('setAndroidKeyboardTop(null);return;')&&modal.includes('resolveModalBottomInset({')&&modal.includes('resolveModalKeyboardOverlap({')&&modal.includes('paddingBottom:bottomClearance')&&modal.includes("const bottomClearance=sheet?Math.max(safeBottom,keyboardOverlap)"),'Shared modals must preserve Android keyboard clearance and clear stale overlap on dismiss');

const reward=read('src/components/RewardPopup.tsx');
ok(reward.includes('useSafeAreaInsets')&&reward.includes('statusBarTranslucent'),'Reward results must honor modal safe areas on edge-to-edge devices');
ok(reward.includes('useWindowDimensions')&&reward.includes('rewardActionsStack'),'Reward follow-up actions must stack on narrow phones or large text');
ok(reward.includes('accessibilityViewIsModal')&&reward.includes('onAccessibilityEscape={onClose}'),'Reward results must expose modal accessibility semantics');
ok(reward.includes('<WelcomeBackSummary collected={!welcomeBack}')&&reward.includes('compact={compactOffline}')&&reward.includes('asterfall-map-v1.webp'),'Reward heading stays compact, narrow welcome-back reports get the compact summary, and the full map remains');
const welcome=read('src/components/WelcomeBackSummary.tsx');
ok(welcome.includes('accessibilityRole="header"')&&welcome.includes('accessibilityState={{selected}}')&&welcome.includes("gt('Show {count} more',{count:hiddenCount})"),'Welcome-back sections expose headings, selectable loot tiles and a labelled loot expander');

const chatOverlay=read('src/components/ChatOverlay.tsx');
ok(chatOverlay.includes('useWindowDimensions')&&chatOverlay.includes('compactTabs=width<360||fontScale>=1.25')&&chatOverlay.includes("window:{width:'100%',flex:1,minHeight:0"),'Expanded chat must fill phone height and adapt tabs to narrow screens or large text');
ok(chatOverlay.includes('reduceMotion={state.settings.reduceMotion}'),'Expanded chat must propagate reduced-motion preference into live channel identity rendering');

const chatLog=read('src/components/ChatLog.tsx');
ok(chatLog.includes("jump:{position:'absolute',right:8,bottom:8,minHeight:44"),'Chat jump-to-latest control must retain a 44px touch target');
const mentions=read('src/components/ChatMentionSuggestions.tsx');
ok(mentions.includes('chip:{minHeight:44'),'Chat mention suggestions must retain a 44px touch target');
for(const path of ['src/components/OnlineWorldChat.tsx','src/components/OnlinePartyChat.tsx','src/components/GuildChat.tsx']){
 const source=read(path);
 const row=source.includes('<ChatMessageRow')?read('src/components/ChatMessageRow.tsx'):source;
 ok(row.includes('nameButton')&&row.includes('minHeight:44'),'Chat player-name profile actions must retain a 44px touch target: '+path);
}

const chatPlayer=read('src/components/ChatPlayerSheet.tsx');
ok(chatPlayer.includes('useWindowDimensions')&&chatPlayer.includes("stackActions=width<360||fontScale>=1.25"),'Chat player actions must adapt to narrow phones and large text');
ok(chatPlayer.includes('actionsStack')&&chatPlayer.includes("actionStack:{flex:0,width:'100%',minWidth:0}"),'Chat player actions must stack full-width instead of squeezing');
const actionRow=read('src/components/EquipmentActionRow.tsx');
ok(chatPlayer.includes('onPress:openModerationMenu')&&actionRow.includes('minWidth:44,minHeight:44'),'Chat moderation menu must remain reachable with 44dp touch targets');

const forgeResult=read('src/components/ForgeResultFeedback.tsx');
ok(forgeResult.includes('useWindowDimensions')&&forgeResult.includes('actionsStack'),'Forge result actions must remain reachable on narrow or large-text layouts');
const travelModal=read('src/components/TravelRegionModal.tsx');
ok(travelModal.includes('useWindowDimensions')&&travelModal.includes('actionsStack'),'Travel actions must remain reachable on narrow or large-text layouts');

const gemCodex=read('src/components/GemCodexModal.tsx');
ok(gemCodex.includes("filterChip:{minHeight:44"),'Gem Codex type filter chips must retain a 44px touch minimum');
ok(gemCodex.includes('accessibilityState={{selected:filter===option.id}}')&&gemCodex.includes('label:gt("Stats")')&&gemCodex.includes('label:gt("Effects")'),'Gem Codex must offer explicitly labeled localized Stat and Effect filter choices');

const nav=read('src/components/PrimaryNavigation.tsx');
ok(nav.includes("badgeLabel=badge==='dot'?navigationText(language,'new activity')"),'Primary navigation must announce localized dot badges');
ok(nav.includes('notification'),'Primary navigation must announce numeric badge counts');

const input=read('src/components/GameTextInput.tsx');
ok(input.includes('accessibilityState={{...props.accessibilityState,disabled:!editable}}'),'Text inputs must expose disabled state');
ok(input.includes('selectionColor={props.selectionColor??C.selectionLine}'),'Text inputs must keep visible theme-aware selection/caret contrast');

const recruitmentFilters=read('src/components/RecruitmentFiltersPanel.tsx');
ok(recruitmentFilters.includes('clear:{minHeight:44')&&recruitmentFilters.includes('chip:{minHeight:44'),'Recruitment filter clear/chip actions must retain 44px touch targets');

const inventoryTouch=read('src/screens/InventoryScreen.tsx');
ok(inventoryTouch.includes('viewOptionsTrigger:{flex:1,minWidth:0,minHeight:44')
  &&inventoryTouch.includes('textAction:{minHeight:44')
  &&inventoryTouch.includes('protectionToolbarButton:{width:44,minHeight:44')
  &&inventoryTouch.includes('selectionQuickButton:{minHeight:44'),
  'Current Inventory filter, bulk selection and protection buttons must retain 44px touch targets');

const companionTrainingTouch=read('src/components/CompanionTrainingV50Panel.tsx');
ok(companionTrainingTouch.includes('tab:{flex:1,minHeight:44')&&companionTrainingTouch.includes('sourceButton:{minWidth:56,minHeight:44'),'Companion Training tabs and source actions must retain 44px touch targets');

const account=read('src/screens/MoreScreen.tsx');
ok(account.includes('useWindowDimensions')&&account.includes('singleColumn=width<350||fontScale>=1.25'),'Account hub must stack on narrow phones or large text');
ok(account.includes('moduleRowTitle:{flex:1,minWidth:0')&&account.includes('numberOfLines={singleColumn?undefined:2}'),'Module rows wrap at narrow widths and large text sizes');
ok(account.includes('accessibilityHint={meta.description}')&&account.includes('<Text style={s.unlockReason}>{reason}</Text>'),'Account rows expose descriptions and locked destinations expose full reasons');
ok(account.includes('attentionLabel=(id:MoreDestination)'),'Account attention must be announced on the parent navigation tile');

const world=read('src/screens/WorldScreen.tsx');
ok(!world.includes('WORLD BOSSES')&&!world.includes('WORLD_BOSS_PREVIEWS'),'World must not show inactive World Boss preview cards');

ok(account.includes("items:['Party','Recruitment','Friends','Guild','Rankings']")&&account.includes("id!=='Rankings'||RANKINGS_RELEASED"),'Unreleased Arena is omitted and Rankings remains release-gated');
ok(account.includes('lockedItems.map(id=>')&&account.includes('accessibilityState={{expanded:unlocksOpen}}'),'Locked destinations have a separate expandable, non-actionable list');

const guildFuture=read('src/screens/GuildScreen.tsx');
const guildNavigation=read('src/components/GuildNavigation.tsx');
ok(guildFuture.includes("'Guild vs Guild'")&&guildFuture.includes("'Guild Raids'")&&guildFuture.includes("'Guild Trials'")&&guildFuture.includes("'Guild Expeditions'")&&guildFuture.includes("'Guild Legacy'"),'Guild must expose the approved future-content previews');
ok(guildFuture.includes("onlineSection==='Future'?<GuildFutureContent/>"),'Guild future content must have a dedicated destination');
ok(guildFuture.includes('<GuildNavigation value={onlineSection}')&&guildNavigation.includes("GuildPrimarySection='Home'|'PvE'|'Activities'|'Hall'|'Progress'"),'Online Guild navigation must prioritize five primary destinations');
ok(guildFuture.includes("onlineSection==='Home'?<GuildOnlineHome"),'Online Guild must expose a dedicated overview home');
ok(guildFuture.includes('<OnlineGuildMusterPanel/>')&&guildFuture.includes('projects={onlineProjects}')&&guildFuture.includes("onlineSection==='Progress'?<GuildProgressPanel")&&guildFuture.includes("onlineSection==='PvE'?(isValidElement")&&guildFuture.includes('cloneElement(onlinePve,{headerHelp:headerGuide,raidScope:JSON.stringify('),"Guild navigation must separate Muster, Progress Projects and PvE");
ok(guildFuture.includes("onlineSection==='Manage'?<View style={s.sectionStack}")&&guildFuture.includes('{onlineCustomize}')&&!guildFuture.includes('{onlineDirectory}'),'Member-only management must keep customization without displaying guild creation');
ok(guildFuture.includes('<GuildDiscoveryFlow onJoined=')&&guildFuture.includes('setGuildTourJustJoined(true)'),'Nonmembers must only see Guild discovery and creation');
ok(guildFuture.includes("homeGrid:{flexDirection:'row',flexWrap:'wrap'"),'Guild Home destination cards must wrap on narrow layouts');
const guildHall=read('src/components/OnlineGuildHallPanel.tsx');
ok(guildHall.includes('Future Guild Legacy will preserve major trophies and season records permanently.'),'Guild Hall Trophy Room must explain its future Guild Legacy relationship');

const skills=read('src/screens/SkillsScreen.tsx');
ok(skills.includes('useWindowDimensions')&&skills.includes('<SearchField style={hubStyles.navigatorSearch}')&&!skills.includes('categoryPickerOpen'),'Skills search must stay full-width and inline without a separate category filter');
ok(skills.includes("stackCards=width<350||fontScale>=1.25||state.settings.textScale>=1.25")&&skills.includes('stackCards&&hubStyles.skillCardWide'),'Skills must stack cards for narrow phones and large text while preserving accessible search');
ok(skills.includes('accessibilityHint'),'Skill cards must expose an action hint');
ok(skills.includes('modeChip:{minHeight:44'),'Skill mode controls must retain a 44px touch target');
ok(skills.includes('keyboardDismissMode="on-drag"'),'Skills search/crafting flow must dismiss the keyboard on drag');

const quest=read('src/screens/QuestScreen.tsx');
ok(quest.includes('filterChip:{minHeight:44'),'Quest filters must retain a 44px touch target');
ok(quest.includes('accessibilityRole="tab"')&&quest.includes('accessibilityState={{selected}}'),'Quest filter controls must use tab semantics');
ok(quest.includes('keyboardDismissMode="on-drag"'),'Quest search must dismiss the keyboard on drag');

const friends=read('src/screens/FriendsScreen.tsx');
ok(friends.includes('<TabsV2 domain="social"')&&read('src/components/GameUiV2.tsx').includes('minHeight:touchTargetMin'),'Friends tabs must retain a 44px touch target');
ok(friends.includes('keyboardDismissMode="on-drag"'),'Friends search must dismiss the keyboard on drag');

const guild=read('src/screens/GuildScreen.tsx');
ok(guild.includes('tabChip:{minHeight:52'),'Guild tabs must exceed the 44px touch target');
ok(guild.includes('accessibilityLabel={badgeLabel?'),'Guild tab badges must be included in the tab accessibility label');
ok((guild.match(/keyboardShouldPersistTaps="handled"/g)??[]).length>=3&&guild.includes('keyboardDismissMode="on-drag"'),'Guild directory, chat and customization controls must remain tappable while their child fields have the keyboard open');

const social=read('src/screens/SocialScreen.tsx');
ok(social.includes('keyboardShouldPersistTaps="handled"')&&social.includes('keyboardDismissMode="on-drag"'),'Social recruitment filters must not consume the first tap while search/tag fields are focused');

const profileCustomize=read('src/screens/ProfileCustomizeScreen.tsx');
ok(profileCustomize.includes('keyboardShouldPersistTaps="handled"')&&profileCustomize.includes('keyboardDismissMode="on-drag"'),'Profile customization must keep preview, preset and save controls responsive with the keyboard open');

const achievements=read('src/screens/AchievementsScreen.tsx');
ok(achievements.includes('filter:{minHeight:44'),'Achievement filters must retain a 44px touch target');
ok(achievements.includes('stackRows=width<360||fontScale>=1.25')&&achievements.includes('entryHeaderStack:{flexWrap:'),'Achievement rows must adapt to narrow phones and large text');
ok(achievements.includes("entryRightStack:{width:'100%',maxWidth:'100%',flexDirection:'row'")&&achievements.includes('stackRows&&s.entryRightStack'),'Achievement status must wrap below content rather than squeeze names');

const rankings=read('src/screens/RankingsScreen.tsx');
ok(rankings.includes('chip:{minHeight:44'),'Ranking filters must retain a 44px touch target');
ok(rankings.includes('stackRows=width<360||fontScale>=1.25'),'Ranking rows must adapt to narrow phones and large text');
ok(rankings.includes('stackRows&&s.scoreWrapStack')&&rankings.includes("scoreWrapStack:{width:'100%',maxWidth:'100%',paddingLeft:53,alignItems:'flex-start'}")&&rankings.includes("scoreValueStack:{textAlign:'left'}"),'Ranking values must wrap below identity content when space is constrained');

const petBonus=read('src/screens/PetBonusOverviewScreen.tsx');
ok(petBonus.includes('useWindowDimensions')&&petBonus.includes("singleColumn=width<360||fontScale>=1.25"),'Pet Bonus Overview must adapt filters and cards for narrow phones and large text');
ok(petBonus.includes("filterButton:{minHeight:44")&&petBonus.includes("filterOption:{minHeight:44"),'Pet Bonus filters and menu options must retain 44px touch targets');
ok(petBonus.includes('filterWrapStack')&&petBonus.includes('petCardStack'),'Pet Bonus filters and pet cards must become full-width when constrained');

const eventResponsive=read('src/screens/EventScreen.tsx');
const boardTabs=read('src/components/BoardTabs.tsx');
ok(eventResponsive.includes('<TabsV2 domain="events"')&&read('src/components/GameUiV2.tsx').includes('minHeight:touchTargetMin')&&boardTabs.includes('minWidth:0'),'Event navigation must use the shared flexible tabs with accessible touch targets');
const eventTrail=read('src/components/EventRewardTrail.tsx');
const eventShop=read('src/components/EventShopCatalogue.tsx');
ok(eventShop.includes('flexWrap:\'wrap\'')&&eventTrail.includes('narrow=width<360||fontScale>=1.25')&&eventTrail.includes('narrow&&s.statusStack')&&eventTrail.includes("statusStack:{flexDirection:'column',alignItems:'flex-start'}"),'Event shop details and reward trail labels must wrap or stack instead of squeezing on constrained layouts');
const eventStartPopup=read('src/components/EventStartPopup.tsx');
ok(eventStartPopup.includes("surface:{maxHeight:'94%'")&&eventStartPopup.includes('<ScrollView style={s.bodyScroll}')&&eventStartPopup.includes('bodyScroll:{flexGrow:0,flexShrink:1}')&&eventStartPopup.includes('actions:{flexShrink:0')&&!eventStartPopup.includes('content:{flexGrow:1'),'Event announcement must size to its content, scroll on short screens and keep its actions outside the scroll');
ok(eventStartPopup.includes('source={visuals.heroBackground}')&&eventStartPopup.includes('hero:{minHeight:238')&&eventStartPopup.includes("heroStats:{zIndex:2,flexDirection:'row',flexWrap:'wrap'")&&!eventStartPopup.includes('numberOfLines={2} style={s.objectiveCopy}'),'Event hero keeps existing artwork dimensions while details wrap');
const modalSurface=read('src/components/GameModalSurface.tsx');
ok(modalSurface.includes("style={[s.keyboardAvoider,fullscreen?s.keyboardFullscreen:sheet?s.keyboardSheet:s.keyboardDialog]}")&&modalSurface.includes("keyboardFullscreen:{justifyContent:'flex-start'}")&&modalSurface.includes("keyboardAvoider:{width:'100%',flex:1")&&modalSurface.includes("keyboardDialog:{justifyContent:'center'}"),'Dialog and sheet percentage heights must resolve against a full safe-area container');
const bestiaryModal=read('src/screens/BestiaryScreen.tsx');
ok(bestiaryModal.includes("sheet:{maxHeight:'92%'")&&bestiaryModal.includes('detailScroll:{maxHeight:520,flexShrink:1')&&bestiaryModal.includes("filters:{flexDirection:'row',flexWrap:'wrap',gap:6}")&&bestiaryModal.includes('resetLink:{minHeight:32')&&bestiaryModal.includes('autoExpand?')&&bestiaryModal.includes('showsHorizontalScrollIndicator={false}'),'Codex filter chips and reset remain in the scrollable screen, with bounded details on short displays');
ok(eventShop.includes('<GameModalSurface visible={entries.some(row=>row.offer.id===selected)} presentation="sheet"')&&eventShop.includes('selected?entries.filter(({offer})=>offer.id===selected)')&&eventShop.includes("preview:{flexDirection:'row',alignItems:'center',gap:10,flexWrap:'wrap'}")&&eventShop.includes('<GameButton title={pendingId===offer.id')&&eventShop.includes('onClose={()=>setSelected(null)}')&&eventShop.includes('setAffordableOnly(value=>!value);setSelected(null)'),'Event offer previews must open in the shared sheet, wrap their content and keep the purchase action visible');
const previewPath=eventResponsive.slice(eventResponsive.indexOf('if(previewDefinition&&preview&&now<preview.expiresAtMs)'),eventResponsive.indexOf('if(!event)return <ScrollView'));
ok(previewPath.includes('previewOnly onBuy={async()=>{}}')&&!previewPath.includes('onCommand(')&&!previewPath.includes('onChange(')&&!previewPath.includes('setLocalEventEnabled'),'Private event previews must remain separate from the gameplay command and save paths');
ok(eventShop.includes("{previewOnly?<GameButton title={gl('Preview only')} disabled onPress={()=>{}}/>:")&&eventShop.includes('canBuy:!previewOnly'),'Preview offers must be inspectable without any purchase action or affordability eligibility');
const playerProfileModal=read('src/components/PlayerProfileCard.tsx');
ok(playerProfileModal.includes('ScrollView')&&playerProfileModal.includes('<GameModalSurface')&&playerProfileModal.includes("card:{maxWidth:460")&&playerProfileModal.includes('scroll:{flexShrink:1}'),'Profile cards must scroll inside a bounded dialog on short screens');

const top=read('src/components/GameTopBar.tsx');
ok(top.includes('accessibilityRole="button"')&&top.includes('style={({pressed})=>[styles.hpBlock'),'Top-bar health must be exposed as one readable recovery action');
ok(top.includes("tr('{amount} gold'")&&top.includes('style={styles.goldBlock}')&&top.includes('<View accessible accessibilityRole="text" accessibilityLabel='),'Top-bar Gold must be exposed as one localized readable accessibility element');

const quickFood=read('src/components/QuickFoodSheet.tsx');
ok(quickFood.includes("accessibilityLabel={hp>=maxHp?gt('Health is full')")&&quickFood.includes("gt('Eat {name} · restore up to {hp} HP'"),'Food actions must announce a full-health state or the food name and healing amount');
ok(quickFood.includes('style={s.foodScroll}')&&quickFood.includes('ItemArtwork itemId={equippedFoodId} size={34}')&&quickFood.includes('ItemArtwork itemId={id} size={32}'),'Compact Food rows must retain artwork inside a scrollable sheet');
ok(quickFood.includes("surface:{height:'96%',maxHeight:'96%'")&&quickFood.includes('foodScroll:{flex:1,minHeight:76}'),'Food and potion choices must use the available sheet height instead of a short fixed scroll area');
ok(quickFood.includes('style={s.healingHeader}')&&quickFood.includes('accessibilityRole="tablist" style={s.tabBar}')&&quickFood.includes('safetyRow:{minHeight:44')&&quickFood.includes("healthHead:{flexDirection:'row',flexWrap:'wrap'"),'Healing header combines health and tabs without sacrificing wrapping or safety controls');

console.log('PASS: responsive layouts, touch targets, keyboard behavior and screen-reader semantics remain accessible');

ok(/nameButton:\{[^}]*minHeight:(?:4[4-9]|[5-9][0-9])/.test(read('src/components/ChatMessageRow.tsx')),'The actual chat profile pressable must meet the minimum touch height');
