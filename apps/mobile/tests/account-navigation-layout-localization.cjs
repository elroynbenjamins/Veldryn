'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer'),Module=require('node:module');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const original=Module._load,stored=new Map(),storageWrites=[];
let width=390,fontScale=1,theme,language='en';
const host=name=>({[name]:name});
const store={getItem:async k=>stored.get(k)??null,setItem:async(k,v)=>{stored.set(k,v);storageWrites.push([k,v]);}};
Module._load=function(name,parent,isMain){
 if(name==='react-native')return {Platform:{select:x=>x.default,OS:'android'},Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',Image:'Image',StyleSheet:{create:x=>x,hairlineWidth:1},Linking:{openURL:async()=>{}},useWindowDimensions:()=>({width,height:844,fontScale})};
 if(name==='@react-native-async-storage/async-storage')return {default:store,__esModule:true};
 if(name.endsWith('/ThemeContext'))return {useGameTheme:()=>theme};
 if(name.endsWith('/LineworkIcon'))return host('LineworkIcon');
 if(name.endsWith('/ThemedNavigationIcon'))return host('ThemedNavigationIcon');
 if(name.endsWith('/RateAppCard'))return host('RateAppCard');
 if(name.endsWith('/DiscordButton'))return host('DiscordButton');
 if(name.endsWith('/UiIcon'))return host('UiIcon');
 if(name.endsWith('/TutorialBeacon'))return {TutorialBeacon:props=>React.createElement('TutorialBeacon',props,props.children)};
 if(name.endsWith('/class-emblem-assets'))return {classEmblemIconArtwork:{IRONWARDEN:1,WAYFINDER:2}};
 return original.call(this,name,parent,isMain);
};
const {UI_THEMES}=require('../src/theme/theme.ts');theme=UI_THEMES.onyx;
const {gameplayAccentV2}=require('../src/theme/gameplay-identity-v2.ts');
const {SUPPORTED_LANGUAGES}=require('../src/i18n/languages.ts');
const {accountNavigationText}=require('../src/i18n/account-navigation-ui.ts');
const {ACCOUNT_DUNGEON_REVEAL_LEVEL,accountNavigationLocks,accountLayoutPresentation,accountNavigationReveal,PROGRESSIVE_ACCOUNT_DESTINATIONS,DEFAULT_ACCOUNT_LAYOUT,normalizeAccountLayout}=require('../src/core/account-navigation-layout.ts');
const {earlyFeatureUnlocked,DUNGEON_UNLOCK_LEVEL}=require('../src/core/feature-unlocks.ts');
assert.equal(DUNGEON_UNLOCK_LEVEL,25,'Dungeon leaderboard gate unchanged');
assert.match(fs.readFileSync(path.resolve(__dirname,'../../../backend/src/server/coop/dungeon-entry-policy.ts'),'utf8'),/EXP_001:\{minLevel:10,/,'First dungeon admission is level 10');
const {useAccountLayout,setAccountLayout,loadAccountLayout,observeAccountNavigationReveal,acknowledgeAccountNavigationReveal}=require('../src/storage/account-navigation-preferences.ts');
const {GameLanguageProvider}=require('../src/i18n/GameLanguageProvider.tsx'),{AccountLayoutPreference}=require('../src/components/AccountLayoutPreference.tsx'),{MoreScreen}=require('../src/screens/MoreScreen.tsx');
const newState={character:{id:'p1',name:'Aldren',classId:'IRONWARDEN',level:1},account:{guildMember:false,createdCharacterCount:1},quests:[],otherCharacters:[]};
const quest=id=>({questId:id,status:'claimed'});
const middle={...newState,character:{...newState.character,level:7},quests:['QST_002','QST_003'].map(quest)};
const advanced={...middle,character:{...middle.character,level:10},quests:['QST_002','QST_003','QST_005'].map(quest)};
const alternate={...advanced,character:{id:'p2',name:'Selene',classId:'WAYFINDER',level:1},quests:[],otherCharacters:[{character:advanced.character,quests:advanced.quests}],account:{...advanced.account,createdCharacterCount:2}};
const third={...alternate,character:{...newState.character,id:'p3'},otherCharacters:[...alternate.otherCharacters,{character:alternate.character,quests:alternate.quests}],account:{...advanced.account,createdCharacterCount:3}};
assert.equal(DEFAULT_ACCOUNT_LAYOUT,'glyph');assert.equal(normalizeAccountLayout('invalid'),'glyph');assert.equal(normalizeAccountLayout('dropdown'),'dropdown');
assert.deepEqual(Object.keys(accountNavigationLocks(newState)).sort(),[...PROGRESSIVE_ACCOUNT_DESTINATIONS].sort());
assert.deepEqual(Object.keys(accountNavigationLocks(middle)).sort(),['Companions','Dungeon','MasteryHall','Party','Rankings','Recruitment']);
assert.equal(ACCOUNT_DUNGEON_REVEAL_LEVEL,10);assert.ok(accountNavigationLocks({...middle,character:{...middle.character,level:9}}).Dungeon);assert.deepEqual(accountNavigationLocks(advanced),{});assert.deepEqual(accountNavigationLocks(alternate),{});assert.deepEqual(accountNavigationLocks(third),{});
assert.equal(earlyFeatureUnlocked(alternate,'party'),true);
assert.equal(accountLayoutPresentation('glyph',390,1,'en'),'glyph');
assert.equal(accountLayoutPresentation('glyph',390,1.3,'en'),'tiles');
assert.equal(accountLayoutPresentation('glyph',320,1.6,'en'),'rows');
assert.equal(accountLayoutPresentation('tiles',390,1,'en'),'tiles');
assert.equal(accountLayoutPresentation('dropdown',320,1.6,'en'),'dropdown');
assert.deepEqual(accountNavigationReveal(null,['Guild']).newDestinations,[]);
assert.deepEqual(accountNavigationReveal(['Guild'],['Guild','Dungeon']).newDestinations,['Dungeon']);
for(const locale of SUPPORTED_LANGUAGES)for(const key of ['title','glyph','tiles','dropdown','default','hint','saveFailed','new','dismiss','daily','inbox','bonuses','unlocks','monsters','classes','guide','mastery','events','rankings','recruit','roadmap','discord','highlights','patchNotes'])assert.ok(accountNavigationText(locale,key)?.trim(),locale+' '+key);
let mounted,selected=[],updates=[],roadmap=0,guildClaims=0,live=[];
const find=(id)=>mounted.root.findAllByProps({testID:id}).find(n=>typeof n.type==='string');
const ids=()=>mounted.root.findAllByType('Pressable').map(n=>n.props.testID).filter(id=>id?.startsWith('account-destination-')).sort();
const allIds=['Dungeon','Home','AdventurersJournal','Quests','Events','Party','Recruitment','Friends','Guild','Rankings','DailySupplies','RewardsInbox','AccountBonuses','NewUnlocks','Activity','Companions','Collections','MasteryHall','Bestiary','ResourceCodex','ClassCodex','SkillGuide'].map(id=>'account-destination-'+id).sort();
let state=advanced,scope='test:account';
function Harness({showPrefs=true}){
 return React.createElement(GameLanguageProvider,{language},React.createElement(React.Fragment,null,
 showPrefs?React.createElement(AccountLayoutPreference):null,
 React.createElement(MoreScreen,{language,character:state.character,accountStatus:state===newState?'guest':'linked',lockedDestinations:accountNavigationLocks(state),companionUnlocked:earlyFeatureUnlocked(state,'companions'),unlockNoticeScope:scope,onNavigate:id=>selected.push(id),onOpenUpdates:m=>updates.push(m),onOpenRoadmap:()=>roadmap++,onOpenGuildProjects:()=>guildClaims++,liveModes:state===newState||state===middle?[]:['world_boss','player_market'],onOpenLiveMode:m=>live.push(m),characterSlotReady:state===advanced?2:undefined,questRewardCount:2,guildAttentionCount:1,guildProjectRewardCount:state===advanced?1:0,dailySuppliesAttention:true,newReleaseAvailable:true})));
}
async function render(){await act(async()=>{if(mounted)mounted.update(React.createElement(Harness));else mounted=create(React.createElement(Harness));});}
function colorsFor(id){const item=find('account-destination-'+id);return item.findAll(n=>n.type==='ThemedNavigationIcon'||n.type==='LineworkIcon').map(n=>n.props.tint)[0];}
function press(id){return act(async()=>find(id).props.onPress());}
(async()=>{
 // Fresh installation defaults to glyph; choosing another setting writes once and updates the actual hub immediately.
 await render();assert.ok(find('account-layout-view-glyph'));assert.equal(find('account-layout-glyph').props.accessibilityState.selected,true);
 assert.deepEqual(ids(),allIds);
 const baseline=Object.fromEntries(allIds.map(id=>id.slice('account-destination-'.length)).map(id=>[id,colorsFor(id)]));
 await press('account-layout-tiles');assert.equal(stored.get('veldryn.device.account-layout.v1'),'tiles');assert.ok(find('account-layout-view-tiles'));assert.deepEqual(ids(),allIds);
 for(const id of Object.keys(baseline))assert.equal(colorsFor(id),baseline[id],id+' color stable between Glyph and Tiles');
 await press('account-layout-dropdown');assert.ok(find('account-layout-view-dropdown'));assert.ok(find('account-module-adventure').props.accessibilityState.expanded);
 for(const group of ['social','rewards','collection','account'])await press('account-module-'+group);
 assert.deepEqual(ids(),allIds);
 for(const id of Object.keys(baseline))assert.equal(colorsFor(id),baseline[id],id+' color stable in Dropdown');
 await press('account-destination-Guild');assert.equal(selected.at(-1),'Guild');
 await press('account-character-slot-ready');assert.equal(selected.at(-1),'Activity');
 await press('live-mode-world_boss');await press('live-mode-player_market');assert.deepEqual(live,['world_boss','player_market']);
 assert.equal(find('live-mode-world_boss').findByType('LineworkIcon').props.tint,gameplayAccentV2(theme,'combat'));assert.equal(find('live-mode-player_market').findByType('LineworkIcon').props.tint,gameplayAccentV2(theme,'inventory'));
 const direct=label=>mounted.root.findAllByType('Pressable').find(n=>n.props.accessibilityLabel===label);
 await act(async()=>direct('Store').props.onPress());assert.equal(selected.at(-1),'Store');
 await act(async()=>direct('Settings').props.onPress());assert.equal(selected.at(-1),'Settings');
 await act(async()=>direct('Community Roadmap').props.onPress());assert.equal(roadmap,1);
 await act(async()=>direct('Guild Project reward ready').props.onPress());assert.equal(guildClaims,1);
 await act(async()=>direct('Update Highlights').props.onPress());await act(async()=>direct('Detailed Patch Notes').props.onPress());assert.deepEqual(updates,['highlights','details']);
 assert.equal(mounted.root.findAllByType('RateAppCard').length,1);assert.equal(mounted.root.findAllByType('DiscordButton').length,1);
 // New account hides real locked features in every layout (not a ghost list).
 scope='test:new';state=newState;await render();
 assert.equal(find('live-mode-world_boss'),undefined);assert.equal(find('live-mode-player_market'),undefined);assert.equal(find('account-section-social'),undefined);assert.equal(find('account-destination-Dungeon'),undefined);assert.ok(find('account-destination-Events'));assert.equal(find('account-unlocks-ahead'),undefined);
 await press('account-layout-glyph');assert.ok(find('account-layout-view-glyph'));
 for(const id of PROGRESSIVE_ACCOUNT_DESTINATIONS)assert.equal(find('account-destination-'+id),undefined,id+' locked');
 assert.ok(direct('Secure guest account'));assert.ok(direct('Settings'));assert.ok(find('account-destination-SkillGuide'));
 state=middle;await render();assert.ok(find('account-destination-Guild'));assert.ok(find('account-destination-Friends'));assert.ok(find('account-destination-DailySupplies'));assert.equal(find('account-destination-Party'),undefined);
 assert.ok(direct('Dismiss'));await act(async()=>direct('Dismiss').props.onPress());assert.equal(direct('Dismiss'),undefined);
 state=advanced;await render();assert.deepEqual(ids(),allIds);
 for(const active of [alternate,third]){state=active;await render();assert.deepEqual(ids(),allIds,'new character must not hide earned routes');}
 // Responsive and palette-aware but fixed per destination: no arbitrary changes with unlock order.
 for(const l of SUPPORTED_LANGUAGES){language=l;for(const t of [UI_THEMES.onyx,UI_THEMES.ivory]){
  theme=t;width=390;fontScale=1;await render();assert.ok(find('account-layout-view-glyph'));assert.equal(colorsFor('Guild'),gameplayAccentV2(t,'social'));
  assert.ok(find('account-destination-Guild').props.accessibilityLabel);fontScale=1.35;await render();assert.ok(find('account-layout-view-tiles'));assert.equal(colorsFor('Guild'),gameplayAccentV2(t,'social'));
  width=320;fontScale=1.65;await render();assert.ok(find('account-layout-view-rows'));assert.deepEqual(ids(),allIds);
 }}
 // An acknowledged dedicated popup never causes another inline reveal. Different accounts seed silently.
 assert.deepEqual(await observeAccountNavigationReveal('notice:a',[]),[]);
 await acknowledgeAccountNavigationReveal('notice:a','Guild');
 assert.deepEqual(await observeAccountNavigationReveal('notice:a',['Guild','Dungeon']),['Dungeon']);
 assert.deepEqual(await observeAccountNavigationReveal('notice:a',['Guild','Dungeon']),[]);
 assert.deepEqual(await observeAccountNavigationReveal('notice:b',['Guild','Dungeon']),[]);
 await act(async()=>mounted.unmount());
 await setAccountLayout('dropdown');
 const preferenceModule=require.resolve('../src/storage/account-navigation-preferences.ts');
 delete require.cache[preferenceModule];
 const reloaded=require(preferenceModule);
 function ReloadProbe(){return React.createElement('Text',null,reloaded.useAccountLayout());}
 await act(async()=>{mounted=create(React.createElement(ReloadProbe))});
 assert.equal(mounted.root.findByType('Text').children.join(''),'dropdown','device preference persists through cold module reload');
 await act(async()=>mounted.unmount());
 console.log('PASS actual Account hub and settings preference: all 3 layouts, all 11 locales, light/dark fixed accents, 390/320dp and large fonts, direct routes, true account-level milestones and character switches, scoped once-only reveal, persisted device preference');
})().catch(error=>{console.error(error);process.exitCode=1;});
