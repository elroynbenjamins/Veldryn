'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const listeners=new Map(),removed=[];
let modalHeight=800;
const createNodeMock=element=>element.type==='View'?{measureInWindow:callback=>callback(0,0,320,modalHeight)}:null;
const mock=name=>props=>React.createElement(name,props,props.children);
const refresh=()=>{};
const styles={create:x=>x,hairlineWidth:1,absoluteFill:{}};
const GuildChat=props=>{React.useEffect(()=>{props.onTitleChange?.('[STW] Stormwatch')},[props.onTitleChange]);return React.createElement('GuildChat',props)};
const deps={
 react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{AppState:{currentState:'active',addEventListener:()=>({remove(){}})},Keyboard:{dismiss:()=>{},addListener:(name,fn)=>{listeners.set(name,fn);return{remove:()=>removed.push(name)}}},Platform:{OS:'android'},View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',Modal:'Modal',KeyboardAvoidingView:'KeyboardAvoidingView',StyleSheet:styles,useWindowDimensions:()=>({width:320,fontScale:1})},
 '../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../i18n/screen-copy-c':{textC:(_,x,p)=>x.replace(/\{(\w+)\}/g,(m,k)=>p?.[k]??m)},'../i18n/social':{useSocialText:()=>x=>x,socialLabel:(_,x)=>x},'../i18n/guild-detailed-guide-locales':{localizedGuildDetailedGuide:(_language,id)=>id==='Chat'?{title:'Guild Chat',topics:[{body:'Members-only chat for your Guild.'}]}:undefined,guildGuideDoneText:()=>'Got it'},'../theme/ThemeContext':{useGameTheme:()=>({})},'../online/supabase':{onlineConfigured:false},'../online/AuthSessionProvider':{useAuthSession:()=>({session:null})},'../online/PartySocialProvider':{usePartySocial:()=>({party:null,accountId:'self',refresh})},'../online/online-player-roster':{useOnlinePlayerRoster:()=>({count:null,players:[],loading:false,error:'',refresh})},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:24,bottom:24})},'../online/social':{VISIBLE_WORLD_CHANNELS:[{id:'world-1',name:'English'},{id:'world-2',name:'Spanish'},{id:'world-3',name:'French'},{id:'world-4',name:'World'},{id:'world-5',name:'Indonesian'}]},'../core/world-chat-visibility':{defaultVisibleWorldChatIndex:value=>value===2?1:value===3?2:value===4?3:value===5?4:0},'../online/useLiveForgeChat':{useLiveForgeChat:()=>({rows:[],hidden:false,ready:true,toggle(){}})},'./GuildChat':{GuildChat}
};
for(const name of ['ChatChannelIcon','OnlineWorldChat','WorldChat','OnlinePartyChat','ChatDock','SystemNoticeLog','ChatOnlinePlayersPanel'])deps['./'+name]={[name]:mock(name)};
deps['./PartyChatGate']={PartyChatGate:({party,children})=>party?children:null};
const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components/ChatOverlay.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const sandbox={exports:{},require:name=>deps[name]??{},__DEV__:true,setInterval,clearInterval};
vm.runInNewContext(code,sandbox);

(async()=>{
 let renderer;
 const getTabs=()=>renderer.root.findAllByType('Pressable').filter(x=>x.props.accessibilityRole==='tab');
 const tab=name=>getTabs().find(x=>x.props.accessibilityLabel===name);
 const modalRoot=()=>renderer.root.findAllByType('View').find(x=>x.props.onLayout&&Array.isArray(x.props.style)&&x.props.style.some(s=>s?.paddingBottom!==undefined));
 const clearance=()=>modalRoot().props.style.at(-1).paddingBottom;
 const state=(member,id)=>({createdAtMs:id,account:{guildMember:member},settings:{},character:{name:'Tester'}});
 await act(async()=>{renderer=create(React.createElement(sandbox.exports.ChatOverlay,{state:state(true,1),visible:true,onOpen:refresh,onClose:refresh}),{createNodeMock})});
 assert.equal(renderer.root.findByType('KeyboardAvoidingView').props.behavior,undefined,'Android avoids double-applying the keyboard height');
 assert.equal(renderer.root.findByType('KeyboardAvoidingView').props.keyboardVerticalOffset,0);
 assert.equal(clearance(),24,'non-keyboard root uses bottom safe area');
 assert.ok(tab('World')&&tab('Guild')&&tab('System'),'three available tabs visible');
 assert.equal(tab('Party'),undefined,'Party tab hidden without membership');
 assert.equal(tab('Guild').props.accessibilityState.disabled,false);
 const languageTrigger=renderer.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel?.startsWith('World language:'));
 assert.ok(languageTrigger,'English is the default visible World channel');
 await act(async()=>{languageTrigger.props.onPress()});
 const worldOptions=renderer.root.findAllByType('Pressable').filter(x=>
  x.props.accessibilityRole==='button'&&typeof x.props.accessibilityState?.selected==='boolean');
 assert.equal(worldOptions.length,5,'the World language picker exposes English, Spanish, French, World and Indonesian');
 assert.equal(renderer.root.findAllByType('Text').some(x=>x.props.children==='Global 2'),false,
  'legacy Global 2 does not appear in the World Chat picker');
 const spanishOption=worldOptions.find(x=>x.props.children?.some?.(child=>child?.props?.children==='Spanish'));
 assert.ok(spanishOption,'Spanish is available as the second World Chat');
 await act(async()=>{spanishOption.props.onPress()});

 assert.ok(renderer.root.findAllByType('View').some(x=>x.props.accessibilityRole==='tablist'),'channel list semantics present');
 await act(async()=>{listeners.get('keyboardDidShow')({endCoordinates:{screenY:500}})});
 assert.equal(clearance(),304,'overlay keyboard reserves the measured 300px occlusion plus 4px gap');
 modalHeight=500;
 await act(async()=>{modalRoot().props.onLayout()});
 assert.equal(clearance(),4,'adjustResize has already freed the keyboard space; do not subtract twice');
 modalHeight=800;
 await act(async()=>{modalRoot().props.onLayout()});
 assert.equal(clearance(),304,'recompute when Android modal bounds change');
 await act(async()=>{listeners.get('keyboardDidHide')()});
 assert.equal(clearance(),24,'keyboard hide restores bottom safe area');
 await act(async()=>{tab('Guild').props.onPress()});
 assert.equal(renderer.root.findByType('GuildChat').props.embedded,true);
 assert.equal(renderer.root.findByType('GuildChat').props.active,true);
 assert.ok(renderer.root.findAllByType('Text').some(x=>x.props.children==='[STW] Stormwatch'),'live guild name shown in meta header');
 const guideTrigger=renderer.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel==='Guild Chat');
 assert.ok(guideTrigger,'Guild Chat has a contextual help trigger');
 await act(async()=>{guideTrigger.props.onPress()});
 assert.ok(renderer.root.findAllByType('Text').some(x=>x.props.children==='Members-only chat for your Guild.'),'Guild Chat opens translated help body');
 const dismiss=renderer.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel==='Got it');
 assert.ok(dismiss,'Guild Chat help has an accessible dismissal control');
 await act(async()=>{dismiss.props.onPress()});
 assert.equal(renderer.root.findAllByType('Text').some(x=>x.props.children==='Members-only chat for your Guild.'),false,'dismissing help clears the inline panel');
 await act(async()=>{tab('World').props.onPress()});
 assert.equal(renderer.root.findByType('GuildChat').props.active,false,'mounted Guild history remains idle while visiting World');
 await act(async()=>renderer.unmount());
 assert.deepEqual(removed.sort(),['keyboardDidHide','keyboardDidShow']);
 await act(async()=>{renderer=create(React.createElement(sandbox.exports.ChatOverlay,{state:state(false,2),visible:true,onOpen:refresh,onClose:refresh}))});
 assert.equal(tab('Guild').props.accessibilityState.disabled,true,'guild access gate');
 await act(async()=>renderer.unmount());
 await act(async()=>{renderer=create(React.createElement(sandbox.exports.ChatOverlay,{initialChannel:'guild',state:state(true,3),visible:true,onOpen:refresh,onClose:refresh}))});
 assert.equal(renderer.root.findByType('GuildChat').props.active,true,'Guild deeplink opens Guild immediately');
 await act(async()=>renderer.unmount());
 console.log('PASS: compact phone tabs, Android keyboard occlusion/resize, Guild deeplink and channel preservation');
})().catch(error=>{console.error(error);process.exitCode=1});