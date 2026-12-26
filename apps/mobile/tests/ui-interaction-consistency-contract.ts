export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const shell=read('src/components/GameModalSurface.tsx');
ok(shell.includes('useSafeAreaInsets'),'Shared modal shell must honor native safe-area insets');
ok(shell.includes('backgroundColor:C.overlay'),'Shared modal shell must use the active theme overlay');
ok(shell.includes("width:44,height:44"),'Shared modal close target must remain at least 44px');
ok(shell.includes("presentation='sheet'")&&shell.includes("presentation?:Presentation"),'Shared modal shell must support sheet and dialog presentations');
ok(shell.includes("behavior={Platform.OS==='ios'?'padding':undefined}")&&shell.includes("Keyboard.addListener('keyboardDidShow'")&&shell.includes("const bottomClearance=sheet?Math.max(safeBottom,keyboardOverlap)")&&shell.includes('resolveModalBottomInset({')&&shell.includes('resolveModalKeyboardOverlap({')&&shell.includes('paddingBottom:bottomClearance')&&shell.includes("navigationBarTranslucent={Platform.OS==='android'}"),'Shared modal shell must measure keyboard overlap and reserve one Android navigation/keyboard inset without double-resizing');
ok(shell.includes('dismissOnBackdrop=true')&&shell.includes('dismissOnBackdrop?'),'Shared modal shell must allow critical flows to disable accidental backdrop dismissal');
ok(shell.includes('paddingTop:fullscreen?0:Math.max(spacing.sm,insets.top)')&&shell.includes('sheet&&{paddingBottom:spacing.lg}')&&shell.includes(':fullscreen?keyboardOverlap:Math.max(spacing.lg,safeBottom+spacing.sm,keyboardOverlap)'),'Shared dialog/sheet layout must honor top and bottom safe areas without doubling the sheet inset');

for(const path of [
 'src/components/ConfirmModal.tsx',
 'src/components/GuideTopicModal.tsx',
 'src/components/SaveTransferPanel.tsx',
 'src/components/EnvironmentDetailsModal.tsx',
 'src/components/EquipmentEnhancementModal.tsx',
 'src/components/IdleRulesEditorV40.tsx',
 'src/components/ProfileAudiencePreviewModal.tsx',
 'src/components/profile/ProfileShowcasePanel.tsx',
 'src/components/profile/ProfileUnlockSheet.tsx',
 'src/components/CustomizationUnlockPopup.tsx',
 'src/components/StoryBossBattleModal.tsx',
 'src/components/ChatPlayerSheet.tsx',
 'src/screens/PetBonusOverviewScreen.tsx',
]){
 const source=read(path);
 ok(source.includes('GameModalSurface'),path+' must use the shared modal shell');
 ok(!source.includes('<Modal'),path+' must not reintroduce a bespoke React Native Modal');
}

const enhancement=read('src/components/EquipmentEnhancementModal.tsx');
ok(enhancement.includes('useGameTheme')&&enhancement.includes('makeStyles(C:ThemeColors)'),'Equipment enhancement must use the active UI theme');
for(const forbidden of ["rgba(0,0,0,.78)","rgba(67,189,242,.07)","rgba(4,10,17,.35)","rgba(230,189,114,.08)"]){
 ok(!enhancement.includes(forbidden),'Equipment enhancement must not regress to dark-only surface '+forbidden);
}
ok(enhancement.includes('loading={busy}'),'Upgrade action must expose a real loading state');

const guide=read('src/components/GuideTopicModal.tsx');
ok(guide.includes('<GameModalHeader domain="quests" eyebrow={t(category)} title={a(definition.title)}')&&guide.includes('onClose={onClose}/>')&&guide.includes('<GameModalSurface visible={visible} onClose={onClose}')&&!guide.includes('<GameButton compact title={a("Close")}'),"Help modal must use the shared accessible header close without a duplicate footer close");
ok(guide.indexOf('<View style={s.summaryCard}>')<guide.indexOf('<Text style={s.pageCount}>')&&guide.includes("{t('How it works')}")&&guide.includes('steps.map((step,index)=>')&&guide.includes("navigation:{flexDirection:'row',flexWrap:'wrap'"),'Guide combines summary and page count while retaining all instruction steps and responsive navigation');

const save=read('src/components/SaveTransferPanel.tsx');
ok(save.includes('loading={exportBusy}')&&save.includes('loading={busy}'),'Save transfer must expose loading state for export and import');
ok(save.includes('accessibilityLiveRegion="polite"'),'Save import errors must remain announced');

const confirm=read('src/components/ConfirmModal.tsx');
ok(confirm.includes('presentation="dialog"'),'Confirmations must use centered dialog presentation');
ok(confirm.includes('useWindowDimensions')&&confirm.includes('actionsStack'),'Confirm actions must remain reachable when width or text scale is constrained');

const top=read('src/components/GameTopBar.tsx');
ok(top.includes('GameModalSurface')&&!top.includes('<Modal'),'Quick navigation must use the shared modal shell');
ok(top.includes('loading={saving}')&&top.includes('GameButton title={tr("Save five")}'),"Quick navigation save must use shared loading/button behavior");

const combat=read('src/screens/CombatScreen.tsx');
ok(!combat.includes('HUNT PLAN')&&!combat.includes('showPlan')&&!combat.includes('STOP GOAL'),'Combat must not expose the removed Hunt Plan controls');
ok(!combat.includes('CombatXpSplit')&&!combat.includes('Training XP'),'Combat no longer exposes the retired Training XP split');
// Combat controls intentionally follow the monster cards so the encounter list
// owns the first screenful. Loot expands from each card's right-hand control.
const ts=require('typescript') as typeof import('typescript');
type UiNode=import('typescript').Node;
const combatTree=ts.createSourceFile('CombatScreen.tsx',combat,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function findUiNode(node:UiNode|undefined,predicate:(node:UiNode)=>boolean):UiNode|undefined{
 if(!node)return undefined;
 if(predicate(node))return node;
 let found:UiNode|undefined;
 ts.forEachChild(node,child=>{if(!found)found=findUiNode(child,predicate);});
 return found;
}
function jsxName(node:UiNode|undefined){
 return node&&ts.isJsxElement(node)?node.openingElement.tagName.getText():node&&ts.isJsxSelfClosingElement(node)?node.tagName.getText():undefined;
}
function jsxValue(node:UiNode|undefined,name:string){
 const attributes=node&&ts.isJsxElement(node)?node.openingElement.attributes:node&&ts.isJsxSelfClosingElement(node)?node.attributes:undefined;
 const attribute=attributes?.properties.find(value=>ts.isJsxAttribute(value)&&value.name.getText()===name);
 if(!attribute||!ts.isJsxAttribute(attribute))return undefined;
 if(!attribute.initializer)return 'true';
 return ts.isJsxExpression(attribute.initializer)?attribute.initializer.expression?.getText().replace(/\s+/g,''):ts.isStringLiteral(attribute.initializer)?attribute.initializer.text:undefined;
}
const encounterListIndex=combat.indexOf('<RegionEncounterList'),queueIndex=combat.indexOf('<ActionQueuePanel');
ok(encounterListIndex>=0&&queueIndex>encounterListIndex&&!combat.includes('style={s.dock}'),'Combat actions must follow the encounter list inside its scroll surface');
const combatEncounterList=read('src/components/RegionEncounterList.tsx');
ok(combatEncounterList.includes('s.lootToggle')&&combatEncounterList.includes('setExpandedId(expanded?null:monster.id);onInspect?.(monster.id);'),'Loot details must expand from the right side of each monster row');
const split=read('src/components/CombatXpSplit.tsx');
ok(split.includes("type:'class_focus'")&&split.includes('normalizeTrainingFocus'),'XP split must use the existing authoritative character setting');
ok(split.includes('accessibilityRole="radiogroup"')&&split.includes('accessibilityRole="radio"')&&split.includes('minHeight:44'),'XP ratios must be accessible single-choice controls');
const skills=read('src/screens/SkillsScreen.tsx');
ok(skills.includes('const combatRows:SkillNavigatorEntry[]')&&skills.includes("id:'class-combat',name:n('Combat skill')")&&skills.includes('combinedClassCombatSkillProgress(state.character)')&&!skills.includes('{classRows.map((row,index)=>')&&skills.includes('One Combat skill improves these bonuses up to level 60.')&&skills.includes("case 'combat':onCombat?.();break;")&&skills.includes(`testID="skill-combat-open" accessibilityLabel={gt('Open Combat')}`)&&skills.includes('onPress={()=>onCombat?.()}')&&skills.includes("onSelect('combat-stats')")&&skills.includes("onSelect('combat-abilities')"),"Skills must show one visible Combat progression, directly open Combat, and retain separate Stats and Skills routes without legacy discipline rows");
for(const path of ['src/screens/HomeScreen.tsx','src/screens/WorldScreen.tsx','src/screens/CombatScreen.tsx','src/components/HerbalismMethodPanel.tsx','src/components/TravelRegionModal.tsx','src/components/RewardPopup.tsx','src/components/FrostmarchRegionPanel.tsx']){
 const source=read(path);
 ok(!source.includes('EnvironmentBanner')&&!source.includes('EnvironmentDetailsModal')&&!source.includes('weatherName'),'Weather detail panels must stay out of '+path);
}
ok(top.includes('<EnvironmentDetailsModal')&&top.includes('onPress={()=>setEnvironmentOpen(true)}'),'The top-left bar must remain the weather details entry');
const weather=read('src/components/EnvironmentDetailsModal.tsx');
ok(weather.includes('memo(EnvironmentDetailsContent,(previous,next)=>!previous.visible&&!next.visible)'),'Only two consecutive closed renders may skip weather content updates');
ok(weather.includes('<GameModalSurface visible={visible}')&&weather.includes('environment,nowMs,locked,activityKind'),'Weather reopening retains the native modal and reads current conditions');
ok(top.includes("const healthClock=state.activity?.kind==='combat'&&combatReward?0:nowMs")&&top.includes('liveHealthState(state,healthClock,combatReward),[state,healthClock,combatReward]'),'Combat health reuses its reward projection while passive recovery keeps the live clock');
ok(top.includes('useMemo(()=>normalizeQuickNavDestinations(state.settings.quickNavDestinations),[state.settings.quickNavDestinations])'),'Shortcut normalization is stable until settings change');


const inventory=read('src/screens/InventoryScreen.tsx');
ok(inventory.includes('<GameModalSurface visible={filterOpen}'),'Inventory filter must use the shared modal shell');
ok(inventory.includes('reduceMotion={state.settings.reduceMotion}'),'Inventory modal interactions must respect reduced motion');

const daily=read('src/screens/DailySuppliesScreen.tsx');
// Supply Journey 2.0: boosts are account-wide, so the receiving-character modal is gone; the Blessing choice keeps radio semantics.
ok(!daily.includes('<Modal')&&daily.includes('accessibilityRole="radio"'),'Daily Supplies Blessing choice must use radio semantics and no bespoke modal');

const idleRules=read('src/components/IdleRulesEditorV40.tsx');
ok(idleRules.includes('GameModalHeader')&&idleRules.includes('reduceMotion={state.settings.reduceMotion}'),'Advanced Idle Rules must use the shared motion-safe sheet/header interaction');
ok(idleRules.includes('quickBlocked')&&idleRules.includes('idle_rule_limit_reached'),'Quick Idle Rule presets must surface and enforce the five-rule safety boundary');
ok(idleRules.includes('useWindowDimensions')&&idleRules.includes('footerStack'),'Advanced Idle Rules must preserve tappable modal actions on narrow or large-font layouts');

const profileExtension=read('src/components/profile/ProfileShowcasePanel.tsx');
ok(profileExtension.includes('GameModalHeader')&&profileExtension.includes('reduceMotion={state.settings.reduceMotion}'),'Social profile pickers must use the shared motion-safe sheet/header');
ok(profileExtension.includes('Keyboard.dismiss()')&&profileExtension.includes('keyboardShouldPersistTaps="handled"'),'Social profile pickers must dismiss the biography keyboard before opening and keep picker taps actionable');
ok(!profileExtension.includes('<Modal'),'Social profile pickers must not reintroduce a bespoke React Native Modal');
const unlockSheet=read('src/components/profile/ProfileUnlockSheet.tsx');
ok(unlockSheet.includes('GameModalHeader')&&unlockSheet.includes('reduceMotion={reduceMotion}'),'Locked wardrobe tiles must explain themselves through the shared motion-safe sheet');

const profileCustomize=read('src/screens/ProfileCustomizeScreen.tsx');
ok(profileCustomize.includes('keyboardShouldPersistTaps="handled"')&&profileCustomize.includes('keyboardDismissMode="on-drag"'),'Profile customization must preserve actions while its child editors have the keyboard open');
const profileEditor=read('src/components/ProfileEditor.tsx');
const profileEditorTree=ts.createSourceFile('ProfileEditor.tsx',profileEditor,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const nameEditorTree=ts.createSourceFile('PlayerNameStyleEditor.tsx',read('src/components/PlayerNameStyleEditor.tsx'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
ok(Boolean(findUiNode(profileEditorTree,node=>jsxName(node)==='PlayerNameStyleEditor')),'Profile appearance must include the dedicated name-style editor');
for(const tree of [profileEditorTree,nameEditorTree]){
 findUiNode(tree,node=>{
  if(jsxName(node)==='ScrollView')ok(jsxValue(node,'keyboardShouldPersistTaps')==='handled',`${tree.fileName} scroll surface must forward taps while the color/title keyboard is open`);
  return false;
 });
}
ok(Boolean(findUiNode(profileEditorTree,node=>jsxName(node)==='ScrollView'&&jsxValue(node,'contentContainerStyle')==='s.tabs'))&&Boolean(findUiNode(profileEditorTree,node=>jsxName(node)==='ScrollView'&&jsxValue(node,'contentContainerStyle')==='s.gallery')),'Profile tabs and cosmetic galleries must retain their scrollable browsing surfaces');
const namePresets=findUiNode(nameEditorTree,node=>jsxName(node)==='View'&&jsxValue(node,'style')==='s.presets');
ok(Boolean(findUiNode(namePresets,node=>jsxName(node)==='Pressable'&&jsxValue(node,'accessibilityRole')==='button'&&jsxValue(node,'onPress')==='()=>choosePreset(preset)')),'Name-style presets must remain accessible tappable choices within the keyboard-safe profile editor');

const profile=read('src/components/ProfileAudiencePreviewModal.tsx');
ok(profile.includes('GameModalHeader')&&profile.includes('trailing={<View'),'Profile audience preview must use shared header with visibility state');
ok(profile.includes('audiencesStack')&&profile.includes('rowStack'),'Profile audience controls and highlight rows must remain readable on constrained layouts');

const customization=read('src/components/CustomizationUnlockPopup.tsx');
ok(customization.includes('useGameTheme')&&customization.includes('equipmentTheme(C)'),'Customization rewards must use the active theme');
ok(customization.includes('<ScrollView')&&customization.includes('GameModalSurface'),'Customization rewards must remain reachable on short or large-text layouts');

const storyBoss=read('src/components/StoryBossBattleModal.tsx');
ok(storyBoss.includes('dismissOnBackdrop={false}')&&storyBoss.includes('<ScrollView'),'Story boss playback must avoid accidental backdrop dismissal while keeping bottom actions reachable');

const chatPlayer=read('src/components/ChatPlayerSheet.tsx');
ok(chatPlayer.includes('GameModalHeader')&&chatPlayer.includes('presentation="sheet"'),'Chat player profiles must use the shared safe sheet/header');
const socialActionPlacements=[chatPlayer.indexOf('{socialActions}'),chatPlayer.indexOf('{!profile&&socialActions}')];
ok(chatPlayer.includes('const socialActions=isSelf?')&&socialActionPlacements.every(index=>index>chatPlayer.indexOf('<ScrollView')&&index<chatPlayer.lastIndexOf('</ScrollView>')),'Chat player social actions must stay inside reachable scroll content for full and limited profiles');
ok(chatPlayer.includes('reduceMotion={reduceMotion}'),'Chat player profile presentation must respect reduced motion');



const petBonus=read('src/screens/PetBonusOverviewScreen.tsx');
ok(petBonus.includes('useGameTheme')&&petBonus.includes('makeStyles(C:ThemeColors)'),'Pet Bonus Overview must use the active theme instead of the static palette');
ok(petBonus.includes('GameModalHeader')&&petBonus.includes('GameModalSurface'),'Active Pet selection must use the shared safe modal shell');
const petTree=ts.createSourceFile('PetBonusOverviewScreen.tsx',petBonus,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const petPicker=findUiNode(petTree,node=>jsxName(node)==='GameModalSurface'&&jsxValue(node,'visible')==='pickerOpen');
const petRadio=findUiNode(petPicker,node=>jsxName(node)==='Pressable'&&jsxValue(node,'accessibilityRole')==='radio'&&jsxValue(node,'onPress')==='()=>choose(row.id)');
const petRadioState=jsxValue(petRadio,'accessibilityState');
ok(Boolean(petRadio)&&jsxValue(petRadio,'disabled')==='!state.character'&&Boolean(petRadioState?.slice(1,-1).split(',').includes('selected:row.selected'))&&Boolean(petRadioState?.slice(1,-1).split(',').includes('disabled:!state.character')),'Active Pet choices must expose single-selection semantics and announce when selection is disabled');

const characterManage=read('src/screens/ActivityOverviewScreen.tsx');
ok(characterManage.includes('<GameModalSurface')&&characterManage.includes('<ScrollView ref={modalScrollRef} style={s.modalScroll}'),'Character management must keep long destructive-flow content inside reachable scroll content');
ok(characterManage.includes('keyboardShouldPersistTaps="handled"')&&characterManage.includes('keyboardDismissMode="on-drag"'),'Character management actions must stay tappable without dismissing the confirmation keyboard');

const settings=read('src/screens/SettingsScreen.tsx');
const moreScreen=read('src/screens/MoreScreen.tsx');
ok(moreScreen.includes("https://discord.gg/cnUDHhQ7Qb")&&moreScreen.includes("DiscordButton label={a('Join Discord')}")&&moreScreen.indexOf("<DiscordButton label={a('Join Discord')}")<moreScreen.indexOf("<RateAppCard language={language}/>"),"Account must display the official Discord invitation directly above Rate Veldryn");
ok(settings.includes("PRIVACY_POLICY_URL='https://elroynbenjamins.github.io/veldryn/privacy/'")&&settings.includes('title={a("Privacy Policy")}')&&settings.includes('onPress={()=>openExternal(PRIVACY_POLICY_URL)}'),"Settings must expose the VELDRYN privacy policy as a bottom action");
ok(settings.includes('Linking.openURL')&&settings.includes('offlineCapBreakdown(state)'),'Settings external links and AFK reserve summary must be runtime-backed');
ok(settings.includes("a('{base}h base · up to {free}h through progression · {max}h maximum',{base:afk.baseHours,free:afk.freeMaxHours,max:afk.maxHours})")&&settings.includes('a("Final +6h: VIP +2h · VIP+ +2h extra · Supporter +2h")'),"Settings must explain the runtime-backed 8→24→30 hour AFK reserve progression");

const gatheringList=read('src/components/GatheringActivityList.tsx');
const skillsScreen=read('src/screens/SkillsScreen.tsx');
const encounterRows=read('src/components/RegionEncounterList.tsx');
ok(gatheringList.includes('if(readyHere){onGather(activity.id);return;}')&&gatheringList.includes('onPress={()=>onQueueCommand?setQueueTarget(value=>value===activity.id?null:activity.id):onQueue(activity.id)}'),'Resource tap must start immediately; queue must be a separate action');
ok(skillsScreen.split('onQueue={onQueueGather}').length===3,'Both gathering views must expose the separate queue callback');
ok(gatheringList.includes('queueTarget===activity.id&&!active&&readyHere&&onQueueCommand?<QueueActivitySheet')&&!gatheringList.includes('key={queueTarget} state={state}'),'Gathering queue editor expands under the selected resource instead of the list footer');
ok(encounterRows.includes('queueTarget===monster.id&&!active&&unlocked&&onQueueCommand?<QueueActivitySheet')&&!encounterRows.includes('key={queueTarget} state={state}'),'Combat queue editor expands inside the selected encounter');
ok(combat.includes('onQueue={onQueue}')&&encounterRows.includes('return startHunt(monster.id)')&&encounterRows.includes('await onStart(id,tacticId,goalId)')&&encounterRows.includes('if(startingRef.current)return;')&&encounterRows.includes('onPress={()=>onQueueCommand?setQueueTarget(value=>value===monster.id?null:monster.id):onQueue(monster.id,tacticId,goalId)}'),'Hunt tap and explicit queue must use distinct callbacks');
const actionQueue=read('src/components/ActionQueuePanel.tsx');
ok(actionQueue.includes('accessibilityState={{disabled:index===0||busy}} disabled={index===0||busy}')&&actionQueue.includes('accessibilityState={{disabled:index===queue.length-1||busy}} disabled={index===queue.length-1||busy}'),'Action Queue move buttons must expose disabled state instead of looking tappable when unavailable');
ok(actionQueue.includes('useWindowDimensions')&&actionQueue.includes('controlsStack'),'Action Queue interaction controls must remain reachable on narrow or large-font layouts');

const button=read('src/components/GameButton.tsx');
ok(button.includes('selectedStyle')&&button.includes('C.selectionLine'),'Shared buttons must render selected state, not accessibility state only');
ok(button.includes("pressed&&!inactive&&s.pressed")&&button.includes("pressed:{opacity:.76}"),'Shared buttons must keep consistent pressed feedback');

console.log('PASS: modal, loading, selected, confirmation and picker interactions use the shared VELDRYN interaction system');
