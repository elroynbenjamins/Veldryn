const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const src=path.join(__dirname,'../src'),read=f=>fs.readFileSync(path.join(src,f),'utf8');
function load(f,deps={}){const sandbox={exports:{},require:n=>deps[n]??{},setTimeout,clearTimeout};vm.runInNewContext(ts.transpileModule(read(f),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);return sandbox.exports;}
const guide=load('i18n/dungeon-build-guide.ts');
const home=load('i18n/dungeon-home-guide.ts',{'./dungeon-build-guide':guide,'./translator':{fillGap:(_,__,fallback)=>fallback},'./indonesian':{idText:x=>x}});
const allLanguages=load('i18n/languages.ts').SUPPORTED_LANGUAGES;
assert.equal(allLanguages.length,11);
for(const language of allLanguages)for(const value of [guide.DUNGEON_PREP_GUIDE.title,guide.DUNGEON_PREP_GUIDE.body,guide.DUNGEON_REGIONAL_TOPIC.title,guide.DUNGEON_REGIONAL_TOPIC.body,...guide.DUNGEON_BUILD_TOPICS.flatMap(t=>[t.title,t.body])]){
 const translation=home.dungeonGuideText(language,value);assert.ok(translation.trim());if(language!=='en')assert.notEqual(translation,value,language+' untranslated '+value);
}
assert.deepEqual([...home.DUNGEON_HOME_GUIDE.topics.map(x=>x.id)],['start','routes','boons','artifacts','supplies','rewards','bosses','regional','lineups','companions','tonics','counters']);
const store=load('core/section-guidance.ts'),state=new Map(),storage={getItem:async k=>state.get(k)??null,setItem:async(k,v)=>state.set(k,v)};
const rn={View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',Image:'Image',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:x=>x}};
const react={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':rn};
const mock=name=>props=>React.createElement(name,props,props.children);
const SectionGuide=load('components/SectionGuide.tsx',{...react,'@react-native-async-storage/async-storage':{default:storage},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,bottom:0})},'./GameModalSurface':{GameModalSurface:p=>p.visible?React.createElement('GuideDialog',{},p.children):null},'./ThemedNavigationIcon':{ThemedIcon:mock('ThemedIcon')},'./GuideTopicAccordion':{GuideTopicAccordion:mock('GuideTopicAccordion')},'../core/section-guidance':store,'../theme/ThemeContext':{useGameTheme:()=>({})},'../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../i18n/account':{accountText:(_,x)=>x},'../theme/theme':{spacing:{},typography:{}},'../i18n/guild-guide-library':{guildGuideSectionTitle:(_,__,x)=>x}}).SectionGuide;
const browsing=load('core/coop-dungeon-browsing.ts');
const browser=load('components/coop/CoopDungeonBrowser.tsx',{
 ...react,'../SectionGuide':{SectionGuide},'../../core/coop-dungeon-browsing':browsing,'../../i18n/dungeon-build-guide':guide,'../../i18n/dungeon-home-guide':home,'../../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../../i18n/dungeon-preparation':{dungeonText:(_,x)=>x},'../../i18n/content-text':{contentText:(_,x)=>x??''},'../../i18n/dungeon-ux-copy':{dungeonUxText:(_,x)=>x},'../../i18n/dungeon-reward-preview':{dungeonRewardPreviewText:(_,x)=>x},'../../i18n/social':{useSocialText:()=>s=>s},'../../i18n/screen-copy-a':{textA:(_,x)=>x},'../../i18n':{ct:(_,x)=>x,clt:(_,x)=>x,coopPolicyText:(_,x)=>x},'../../i18n/translator':{formatLocalizedNumber:(_,x)=>String(x)},'../../theme/useCoopStyles':{useCoopStyles:()=>({styles:{},colors:{}})},'./CoopVisualKit':{ExpeditionScreenShell:p=>React.createElement('Screen',{},p.banner,p.children,p.stickyAction),FantasyPanel:mock('FantasyPanel'),PrimaryAction:mock('PrimaryAction'),StateChip:mock('StateChip'),CoopImageSlot:mock('CoopImageSlot')},'./DungeonPreparation':Object.fromEntries(['DungeonHero','DungeonBossPreview','DungeonDisclosure','DungeonPartyRoles','DungeonReward'].map(x=>[x,mock(x)])),'../../theme/coop-ui-assets':{coopUiAssets:{}},'../../theme/skill-assets':{skillIcons:{}},'../ExpeditionMarkIcon':{ExpeditionMarkIcon:mock('ExpeditionMarkIcon')},
});
const dungeon=browsing.presentCoopDungeon({id:'EXP_001',name:'Rootbound Vault',region:'Asterfall',minLevel:10,syncLevel:10,available:true,tierMinLevels:{1:10,2:10,3:10},tierMinPower:{1:2400,2:3750,3:4250},difficulties:[1,2,3],enabledRoomTypes:[]});
const noop=()=>{};
(async()=>{
 let r,continued=[];
 const props={language:'en',guideScope:'synthetic-guide-me',dungeon,currentLevel:12,currentPower:100,mode:'qmode',tier:2,onBack:noop,onTier:noop,onContinue:t=>continued.push(t)};
 await act(async()=>{r=create(React.createElement(browser.CoopDungeonDetails,props));});
 const press=(label)=>r.root.findAllByType('Pressable').find(p=>p.props.accessibilityLabel===label);
 assert.equal(continued.length,0);assert.equal(r.root.findAllByType('GuideDialog').length,0,'preparation guide is optional');
 await act(async()=>press('Open dungeon guide').props.onPress());
 assert.equal(r.root.findAllByType('GuideDialog').length,1);
 const actualText=()=>r.root.findAllByType('Text').flatMap(n=>n.children).filter(x=>typeof x==='string').join(' ');
 assert.match(actualText(),/Bastion \/ Ravager/);
 await act(async()=>press('Next topic').props.onPress());assert.match(actualText(),/Lantern Wisp/);
 const action=r.root.findAllByType('Pressable').find(p=>p.props.testID==='section-guide-action-companions');
 assert.ok(action);await act(async()=>action.props.onPress());assert.deepEqual(continued,[2],'real Prepare Loadout selected tier');
 assert.equal(r.root.findAllByType('GuideDialog').length,0);
 await act(async()=>r.update(React.createElement(browser.CoopDungeonDetails,{...props,busy:true})));
 await act(async()=>press('Open dungeon guide').props.onPress());await act(async()=>press('Next topic').props.onPress());assert.equal(r.root.findAllByType('Pressable').filter(p=>p.props.testID==='section-guide-action-companions').length,0,'busy cannot navigate through help');
 await act(async()=>r.unmount());
 const selected=[];
 await act(async()=>{r=create(React.createElement(browser.CoopDungeonList,{language:'en',guideScope:'finder-synthetic',currentLevel:12,currentPower:100,dungeons:[dungeon],eventExpeditions:[],mode:'qmode',onMode:noop,loading:false,error:'',onBack:noop,onRetry:noop,onShop:noop,onSelect:(d,t)=>selected.push([d.id,t]),onSelectEvent:noop,onResume:noop}));});
 assert.equal(r.root.findAllByType('GuideDialog').length,1);
 for(let i=0;i<7;i++)await act(async()=>press('Next topic').props.onPress());
 assert.match(actualText(),/Regional unlocks/);assert.match(actualText(),/2,400 CP/);assert.match(actualText(),/4,250 CP/);
 const regional=r.root.findAllByType('Pressable').find(p=>p.props.testID==='section-guide-action-regional');assert.ok(regional);
 await act(async()=>regional.props.onPress());assert.deepEqual(selected,[['EXP_001',1]]);
 await act(async()=>r.unmount());
 console.log('PASS 132 localized guide rows, mounted Finder and Details/SectionGuide, real tier navigation and busy suppression');
})().catch(e=>{console.error(e);process.exitCode=1});
