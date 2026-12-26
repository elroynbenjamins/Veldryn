const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const mock=name=>props=>React.createElement(name,props,props.children);
const copy=(key,params={})=>key.replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??''));
function load(file,deps={}){
 const sandbox={exports:{},__DEV__:false,process:{env:{}},require:name=>{if(name in deps)return deps[name];throw Error('Missing mock '+name+' for '+file);}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,sandbox);
 return sandbox.exports;
}
const languages=load('i18n/languages.ts'),dashboardCopy=load('i18n/settings-dashboard.ts',{'./languages':languages});
const audioCore=load('core/audio-preferences.ts');
let audio={music:3,effects:1,musicContexts:{sunscar:{enabled:false,track:'boss_A'}}},remembered=audio;
let audioListeners=new Set(),haptics=true,hapticWrites=[],muteWrites=[],previews=[],stops=0;
function setAudio(next){audio=next;remembered=audioCore.rememberAudibleAudioLevels(remembered,audio);for(const listener of audioListeners)listener(audio);}
const audioStore={
 audioPreferences:()=>audio,useAudioPreferences:()=>{const [current,set]=React.useState(audio);React.useEffect(()=>{audioListeners.add(set);return()=>audioListeners.delete(set)},[]);return [current,setAudio];},
 toggleAudioMute:channel=>{muteWrites.push(channel);setAudio(audioCore.audioAfterMuteToggle(audio,remembered,channel));return audio[channel];},
 playSound:()=>{},playMusicPreview:track=>previews.push(track),stopMusicPreview:()=>stops++,
};
const hapticStore={useHapticsPreference:()=>{const [current,set]=React.useState(haptics);return [current,value=>{haptics=value;hapticWrites.push(value);set(value)}]}};
let width=440,fontScale=1;
const theme=new Proxy({dark:true,id:'obsidian'},{get:(target,key)=>target[key]??'#aab9c9'});
const themes=Object.fromEntries(['obsidian','onyx','ember','ivory'].map((id,i)=>[id,{...theme,id,name:['Navy','Black','Red','Light'][i]}]));
const text=(_language,key,params)=>copy(key,params),t=(_language,key)=>({'settings.title':'Settings','settings.language':'Language','settings.accessibility':'Accessibility','settings.privacy':'Privacy','common.back':'Back'})[key]??key;
const rn={View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:x=>x,hairlineWidth:1},Linking:{openURL:()=>{}},
 useWindowDimensions:()=>({width,height:720,fontScale})};
const basic={'react':React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':rn,'../i18n/languages':languages,'../i18n':{...languages,t},
 '../i18n/recent-screens':{recentScreenText:text},'../i18n/settings-dashboard':dashboardCopy,'../i18n/account':{accountText:text,accountDuration:(_l,n)=>n+'s'},
 '../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../theme/ThemeContext':{useGameTheme:()=>theme},
 '../theme/theme':{UI_THEMES:themes,typography:{caption:{},body:{},bodyStrong:{},title:{},hero:{}},spacing:{xs:4,sm:8,md:12},radii:{md:8},equipmentTheme:()=>({})},
 '../i18n/app-build':{appBuildText:(_l,key,params)=>key+' '+Object.values(params??{}).join(' ')},'../app-build':{APP_BUILD_INFO:{version:'2.0.7',buildNumber:'50',releaseChannel:'production',sourceCommit:'source'}},
};
const {SettingsDashboard}=load('components/SettingsDashboard.tsx',{...basic,'./LineworkIcon':{LineworkIcon:mock('LineworkIcon')}});
const {SettingToggle}=load('components/SettingToggle.tsx',basic);
const {MusicSettingsPanel}=load('components/MusicSettingsPanel.tsx',{...basic,'../i18n/remembrance':{remembranceText:text},'../core/audio-preferences':audioCore,'../storage/audio':audioStore,'./Panel':{Panel:mock('Panel')}});
const mocks={...basic,
 '../i18n/social':{socialLabel:text},'../i18n/content-text':{contentText:text,useContentText:()=>key=>key},'../i18n/gameplay':{useGameplayText:()=>({gt:copy})},
 '@react-native-async-storage/async-storage':{default:{}},'../storage/haptics':hapticStore,'../storage/audio':audioStore,
 '../components/SettingsDashboard':{SettingsDashboard},'../components/AccountLayoutPreference':{AccountLayoutPreference:mock('AccountLayoutPreference')},'../components/MusicSettingsPanel':{MusicSettingsPanel},'../components/SettingToggle':{SettingToggle},
 '../components/GameModalSurface':{GameModalHeader:mock('GameModalHeader'),GameModalSurface:props=>props.visible?React.createElement('GameModalSurface',props,props.children):null},
 '../core/world-chat-visibility':{defaultVisibleWorldChatIndex:id=>(id??1)-1},'../storage/combat-effect-preferences-v2':{useCombatEffectQualityV2:()=> 'standard',setCombatEffectQualityV2:()=>{}},
 '../components/GameButton':{GameButton:mock('GameButton')},'../components/ConfirmModal':{ConfirmModal:props=>props.visible?React.createElement('ConfirmModal',props):null},
 '../online/dungeon-weekly-reminder':{dungeonReminderEnabled:async()=>true,registerDungeonReminderTimeZone:async()=>{},setDungeonReminderEnabled:async()=>{}},
 '../components/Panel':{Panel:mock('Panel')},'../components/GameUiV2':{SectionHeadingV2:mock('SectionHeadingV2')},'../theme/gameplay-identity-v2':{gameplayAccentV2:()=> '#79bfa6'},
 '../components/DeveloperTools':{DeveloperTools:mock('DeveloperTools')},'../components/OnlineAccountPanel':{OnlineAccountPanel:mock('OnlineAccountPanel')},
 '../components/OnlineAccountDeletionPanel':{OnlineAccountDeletionPanel:mock('OnlineAccountDeletionPanel')},'../components/RemembranceFestival':{RemembranceChroniclePanel:mock('RemembranceChroniclePanel')},
 '../i18n/remembrance':{remembranceText:text},'../components/SaveTransferPanel':{SaveTransferPanel:mock('SaveTransferPanel')},
 '../components/GameGuidePanel':{GameGuidePanel:mock('GameGuidePanel')},'../components/ChatEmotePicker':{ChatEmotePicker:mock('ChatEmotePicker')},'../components/GuideTopicModal':{GuideTopicModal:mock('GuideTopicModal')},
 '../core/onboarding':{acknowledgeGameGuide:s=>s,guideDefinition:()=>({unlock:()=>true}),unlockedGameGuide:()=>[]},
 '../core/game-guide-read-preferences':{createGameGuideReadPreferenceStore:()=>({load:async()=>[],markRead:async()=>{}})},
 '../core/game':{offlineCapBreakdown:()=>({hours:12,baseHours:8,freeMaxHours:24,maxHours:30})},
 '../core/activity-queue':{activityQueueCrossRegionAllowed:()=>false},
};
const {SettingsScreen,normalizeSettingsSection}=load('screens/SettingsScreen.tsx',mocks);
assert.equal(normalizeSettingsSection(undefined),undefined);assert.equal(normalizeSettingsSection('appearance'),'display');assert.equal(normalizeSettingsSection('accessibility'),'display');assert.equal(normalizeSettingsSection('store'),'account');assert.equal(normalizeSettingsSection('language'),'language');
for(const lang of languages.SUPPORTED_LANGUAGES)for(const key of ['Quick settings','Game','Device','Account','Support','Account & security','Display & accessibility','Combat safety','Activity & travel','Reminders','Build details','Master volume']){
 assert.ok(dashboardCopy.settingsDashboardText(lang,key).trim(),lang+' '+key);
}
function initialState(){return {createdAtMs:1,character:{id:'c',name:'Aldric'},account:{longTermAccountScopeId:'a',unlockedEmoteIds:[]},settings:{language:'en',uiTheme:'obsidian',textScale:1,reduceMotion:false,
 autoEatThresholdPct:40,autoTravelQueuedActivities:false,stopCombatWhenOutOfFood:true,autoJoinWorldChat:true,chatDockLines:1,defaultWorldChat:1,numberMode:'abbreviated'}};}
let patches=[],sections=[],updates=0,exportsCount=0,localResets=0,focusHandled=0;
function Harness({initialSection,online=false,focusChatEmotes=false}){
 const [state,setState]=React.useState(initialState),[section,setSection]=React.useState(initialSection);
 return React.createElement(SettingsScreen,{state,online,initialSection:section,focusChatEmotes,onChatEmotesFocusHandled:()=>focusHandled++,
 onSectionChange:next=>{sections.push(next);setSection(next)},onSettingsPatch:async patch=>{patches.push(patch);setState(old=>({...old,settings:{...old.settings,...patch}}));return true},
 onChange:setState,onLanguage:language=>setState(old=>({...old,settings:{...old.settings,language}})),onReset:()=>localResets++,onExport:async()=>exportsCount++,onImport:async()=>{},onOpenUpdates:()=>updates++});
}
const byID=(r,id)=>r.root.findByProps({testID:id});
const button=(r,title)=>r.root.findAllByType('GameButton').find(n=>n.props.title===title);
async function press(r,id){await act(async()=>byID(r,id).props.onPress());}
async function render(props={}){let r;await act(async()=>{r=create(React.createElement(Harness,props))});return r;}
(async()=>{
 let r=await render();
 assert.ok(byID(r,'settings-category-gameplay')&&byID(r,'settings-category-language')&&byID(r,'settings-support-guide'));
 assert.equal(r.root.findAllByType('OnlineAccountPanel').length,0,'Dashboard does not mount authentication forms by default');
 assert.equal(byID(r,'settings-quick-music').props.accessibilityState.checked,true);
 await press(r,'settings-quick-music');assert.equal(audio.music,0);assert.equal(audio.effects,1);assert.equal(audio.musicContexts.sunscar.track,'boss_A');
 await press(r,'settings-quick-music');assert.equal(audio.music,3,'master quick mute restores remembered volume');
 await press(r,'settings-quick-effects');assert.equal(audio.effects,0);assert.equal(audio.music,3);
 await press(r,'settings-quick-haptics');assert.deepEqual(hapticWrites,[false]);assert.equal(byID(r,'settings-quick-haptics').props.accessibilityState.checked,false);
 await press(r,'settings-quick-motion');assert.equal(patches.length,1);assert.equal(patches[0].reduceMotion,true,'motion uses account settings patch only');assert.equal(byID(r,'settings-quick-motion').props.accessibilityState.checked,true);
 await press(r,'settings-category-gameplay');
 assert.equal(r.root.findAllByType(SettingsDashboard).length,0,'focused page does not repeat category buttons');
 assert.ok(r.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Auto-travel between queued activities').props.disabled,'premium travel gate stays disabled');
 await act(async()=>button(r,'Restore gameplay defaults').props.onPress());
 assert.equal(patches.length,1,'restore defaults requires deliberate confirmation');
 await act(async()=>r.root.findByType('ConfirmModal').props.onCancel());
 await press(r,'settings-back');assert.ok(byID(r,'settings-category-gameplay'));
 await press(r,'settings-category-display');assert.equal(r.root.findAllByType('AccountLayoutPreference').length,1,'Account layout preference is directly present in Display');assert.ok(r.root.findAllByType('Pressable').some(n=>n.props.accessibilityLabel==='Reduced motion'));assert.equal(r.root.findAllByProps({testID:'settings-language-en'}).length,0,'language is no longer hidden in Display');
 await press(r,'settings-back');await press(r,'settings-category-language');
 assert.equal(r.root.findAllByType('Pressable').filter(n=>n.props.accessibilityRole==='radio').length,11,'all eleven languages reachable');
 await press(r,'settings-language-nl');assert.equal(patches.at(-1).language,'nl');assert.equal(patches.at(-1).defaultWorldChat,undefined,'interface language does not alter chat');
 await press(r,'settings-back');await press(r,'settings-support-updates');assert.equal(updates,1);
 await press(r,'settings-build-details');assert.equal(r.root.findByType('GameModalSurface').props.presentation,'dialog');await act(async()=>r.root.findByType('GameModalSurface').props.onClose());
 await press(r,'settings-category-sound');
 const areaSwitches=r.root.findAllByType('Pressable').filter(n=>n.props.accessibilityRole==='switch');
 assert.equal(areaSwitches.length,7,'all regional and activity audio choices remain exposed');
 const picker=r.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Change theme: Asterfall');
 await act(async()=>picker.props.onPress());assert.equal(r.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Change theme: Asterfall').props.accessibilityState.expanded,true);
 const preview=r.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Preview theme: Shatter the Crown');
 await act(async()=>preview.props.onPress());assert.equal(previews.at(-1),'boss_A');assert.equal(audio.music,3);
 const option=r.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel==='Shatter the Crown');
 await act(async()=>option.props.onPress());assert.equal(audio.musicContexts.asterfall.track,'boss_A');assert.equal(audio.musicContexts.sunscar.track,'boss_A');
 await press(r,'settings-back');assert.ok(stops>0,'closing audio category restores preview context');
 await press(r,'settings-category-account');assert.ok(r.root.findByType('OnlineAccountPanel').props.compactSettings);
 await press(r,'settings-back');await press(r,'settings-category-data');assert.ok(r.root.findByType('SaveTransferPanel'));assert.equal(r.root.findAllByType('OnlineAccountDeletionPanel').length,0);assert.equal(localResets,0);
 await act(async()=>r.unmount());
 r=await render({initialSection:'data',online:true});assert.ok(r.root.findByType('OnlineAccountDeletionPanel'));assert.equal(r.root.findAllByType('SaveTransferPanel').length,0);assert.ok(button(r,'Export a copy of my online save'));await act(async()=>r.unmount());
 r=await render({initialSection:'chat',focusChatEmotes:true});assert.ok(r.root.findByType('ChatEmotePicker').props.initiallyOpen,'deep-linked emote editor opens in Chat');await press(r,'settings-back');assert.ok(focusHandled>0&&byID(r,'settings-category-chat'));await act(async()=>r.unmount());
 width=320;fontScale=1.6;r=await render();assert.equal(r.root.findAllByType('Pressable').filter(n=>/^settings-quick-/.test(n.props.testID??'')).length,4,'all quick switches stay reachable at narrow/large fonts');assert.ok(byID(r,'settings-category-account'));await act(async()=>r.unmount());
 console.log('PASS Settings dashboard, quick device/account preference wiring, focused routes, Back, audio, language, account/data gates and large-font access');
})().catch(error=>{console.error(error);process.exitCode=1;});
