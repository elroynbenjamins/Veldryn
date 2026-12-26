// Mount actual hooks and Party navigation with mocked native/network adapters.
// No real accounts, no hosted calls, no duplicate implementation of the gate.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),React=require('react');
const {act,create}=require('react-test-renderer');global.IS_REACT_ACT_ENVIRONMENT=true;
const app=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(app,file),'utf8');
const load=(file,resolve)=>{const mod={exports:{}},code=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',code)(mod,mod.exports,resolve);return mod.exports;};
const native={View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:x=>x},AppState:{currentState:'active',addEventListener:()=>({remove(){}})}};
const dark={released:false,rankingsReleased:false,event:null},lobby={released:true,formationAvailable:true,formationTestControlsAvailable:false,party:{partyId:'p',isLeader:true,memberCount:2},event:null};
let calls=0,legacyCalls=0,answer=lobby,deferred,account='a',social={accountId:'a',party:{id:'p',members:[{accountId:'a',isLeader:true}]},contracts:[],loading:false,error:'',serverTime:'',characterId:'c',refresh:async()=>{}};
const api={status:async()=>{calls++;return deferred??answer}};
const translate=(value,params={})=>value.replace(/\{([^}]+)\}/g,(_,name)=>String(params[name]??name));
const componentModule=id=>new Proxy({}, {get:(_,key)=>String(key)});
const mocks={react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,
 '../online/AuthSessionProvider':{useAuthSession:()=>({session:{user:{id:account}}})},'./AuthSessionProvider':{useAuthSession:()=>({session:{user:{id:account}}})},'./party-events':{partyEventsApi:api},'../online/party-events':{partyEventsApi:api},'../online/coop-client':{partyFormationRouteEnabled:true},
 '../core/party-events-live':{partyEventNeedsAttention:s=>s?.released===true,partyEventNextChangeInMs:()=>null},
 '../i18n/content-text':{contentText:(_,value)=>value},'../i18n/game-error-text':{gameErrorText:(_,error)=>error.message},'../core/game-alerts':{gameAlert:{alert(){}}},'../core/social-management':{canManageGuild:()=>false,guildRecruitmentVisible:()=>true},
 '../i18n/social':{useSocialText:()=>translate,socialLabel:(_,value)=>value,socialExpiry:()=>({text:''})},'../i18n/recent-screens':{recentScreenText:(_,value)=>value},'../ui/label-case':{labelCaseV2:x=>x},'../theme/gameplay-identity-v2':{gameplayAccentV2:()=> '#fff'},'../i18n/gameplay':{useGameplayText:()=>({gl:translate})},'../i18n/screen-copy-a':{textA:(_,value)=>value},'../i18n/party-progress-ui':{usePartyProgressUiText:()=>translate},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},
 '../online/PartySocialProvider':{usePartySocial:()=>social},
 '../online/party-social':{partySocialRepository:{},ownRecruitmentPosts:async()=>[],partyRankings:async()=>{legacyCalls++;return []},activePartyEvent:async()=>{legacyCalls++;return null},partyCommandKey:()=> 'test',recruitmentMatchAlerts:async()=>[]},
 '../online/social':{myGuild:async()=>null,socialInvitations:async()=>({party:[],guild:[],serverTime:''}),socialOutgoingInvitations:async()=>({party:[],guild:[],serverTime:''})},
 '../core/party-social':{EMPTY_RECRUITMENT_FILTERS:{},partyContractClaimableRewardIds:()=>[],shouldShowPartyChat:()=>true,recruitmentPostExpired:()=>false,normalizedPartyPreferences:()=>({}),partyActivityLabel:x=>x},
 '../i18n/party-invitations-ui':load('src/i18n/party-invitations-ui.ts',()=>({})),
 '../theme/theme':{spacing:{},typography:{}},'../theme/ThemeContext':{useGameTheme:()=>({})},'../core/feature-unlocks':{PARTY_UNLOCK_LEVEL:10},
};
const resolve=id=>mocks[id]??(id.startsWith('../components/')?componentModule(id):require(id));
const {usePartyEventAttention}=load('src/online/usePartyEventAttention.ts',resolve);
const {SocialScreen}=load('src/screens/SocialScreen.tsx',resolve);
let hook,root;function Hook(props){hook=usePartyEventAttention(props.enabled,props.flag,undefined,props.released,props.scope);return React.createElement('Badge',{unread:hook.attention});}
const next=async(Component,props)=>act(async()=>{root?root.update(React.createElement(Component,props)):root=create(React.createElement(Component,props));await Promise.resolve();});
const unmount=async()=>{await act(()=>root.unmount());root=null};
const pause=ms=>act(async()=>{await new Promise(r=>setTimeout(r,ms));});
const eventTab=()=>root.root.findAllByType('Pressable').find(x=>x.props.accessibilityRole==='tab'&&x.findAllByType('Text').some(t=>t.children.join('')==='Event'));
(async()=>{
 await next(Hook,{enabled:true,flag:null,released:undefined});assert.equal(calls,0,'older/unknown snapshot must not poll');assert.equal(hook.attention,false);
 await next(Hook,{enabled:true,flag:true,released:false,scope:'p'});assert.equal(calls,0,'denied account must not request');assert.equal(hook.attention,false);
 await next(Hook,{enabled:true,flag:true,released:true,scope:'p'});assert.equal(calls,1);assert.equal(hook.status.released,true);assert.equal(hook.attention,true);
 await next(Hook,{enabled:true,flag:true,released:false,scope:'p'});assert.equal(hook.attention,false);assert.equal(hook.status,null);assert.equal(calls,1);
 answer=dark;await next(Hook,{enabled:true,flag:true,released:true,scope:'p2'});assert.equal(calls,2);assert.equal(hook.attention,false,'unavailable B route never displays a badge');let settle;deferred=new Promise(r=>settle=r);await next(Hook,{enabled:true,flag:true,released:true,scope:'p3'});assert.equal(calls,3);await next(Hook,{enabled:true,flag:true,released:false,scope:'p3'});await act(()=>settle(lobby));assert.equal(hook.attention,false,'late capability after revocation cannot restore badge');assert.equal(hook.status,null);deferred=undefined;await unmount();
 const props={mode:'party',initialTab:'party',characterLevel:20,partyUnlocked:true,onGuild(){},onAccount(){},onRecruitment(){}};
 calls=legacyCalls=0;answer=lobby;
 await next(SocialScreen,props);await pause(300);assert.equal(calls,0);assert.equal(legacyCalls,0);assert.equal(eventTab(),undefined);
 await next(SocialScreen,{...props,partyEventsReleased:false});assert.equal(calls,0);assert.equal(eventTab(),undefined);
 await next(SocialScreen,{...props,partyEventsReleased:true});await pause(30);assert.equal(calls,1);assert.equal(legacyCalls,0);const tab=eventTab();assert.ok(tab,'positive selected dedicated B lobby creates Event navigation');await act(()=>tab.props.onPress());assert.equal(root.root.findAllByType('PartyEventLivePanel').length,1);
 await next(SocialScreen,{...props,partyEventsReleased:false});assert.equal(root.root.findAllByType('PartyEventLivePanel').length,0);assert.equal(eventTab(),undefined);assert.equal(calls,1);
 answer=dark;await next(SocialScreen,{...props,partyEventsReleased:true});await pause(30);assert.equal(eventTab(),undefined);assert.equal(legacyCalls,0);await unmount();
 const appSource=read('App.tsx');assert.ok(appSource.includes('notificationCounts.partyEventReleased===true'));assert.ok(appSource.includes('partySocial.accountId===auth.session?.user.id'));assert.ok(appSource.includes('partyEventsReleased={partyEventsReleased}'));assert.ok(appSource.includes("openLiveModes.includes('world_boss')")&&appSource.includes("openLiveModes.includes('player_market')"));
 console.log('PASS actual Party navigation and attention gate: unknown, denied, selected, lost access and missing dedicated service; zero legacy preview/polls; Market and World Boss recovered from same existing authoritative game-load routes');
})().catch(error=>{console.error(error);process.exitCode=1;});
