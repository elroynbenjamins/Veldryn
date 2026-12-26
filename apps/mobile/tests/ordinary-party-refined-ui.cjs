'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const base=path.resolve(__dirname,'../src'),cache=new Map();
let width=390,fontScale=1,inviteCalls=0,capability={available:true,partyId:'p'},friends=[{account_id:'friend',display_name:'Friend',class_id:'IRONWARDEN'}];
const copy=(key,params={})=>key.replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??name));
const native={View:'View',Text:'Text',Pressable:'Pressable',ScrollView:'ScrollView',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:x=>x,hairlineWidth:1},useWindowDimensions:()=>({width,height:844,fontScale})};
const mocks={
 '../i18n/social':{useSocialText:()=>copy,socialLabel:(_,s)=>s,socialExpiry:()=>({text:'15h left'})},
 '../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../i18n/content-text':{contentText:(_,value)=>value},'../i18n/game-error-text':{gameErrorText:(_,err)=>String(err.message??err)},
 '../i18n/party-progress-ui':{usePartyProgressUiText:()=>copy},'../i18n/party-surface-de':{germanPartySurfaceText:(_,s)=>s,partyMinimumLevelLabel:(_,n)=>'Lv. '+n+'+'},
 '../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{radii:{},spacing:{md:12,sm:8,lg:16,xl:24},typography:{}},
 '../core/feature-unlocks':{PARTY_UNLOCK_LEVEL:10},'./feature-unlocks':{PARTY_UNLOCK_LEVEL:10},
 '../online/social':{friends:async()=>friends,socialInviteCapabilities:async()=>({party:capability}),sendPartyInvitation:async()=>{inviteCalls++;return {status:'sent'}}},
};
const realFiles=new Set(['core/party-social.ts','core/social-management.ts','i18n/party-invitations-ui.ts','components/PartyHubPanel.tsx','components/PartyCreateSheet.tsx','components/PartyFriendInviteSheet.tsx','components/RecruitmentBoardPanel.tsx']);
const standIn=new Proxy({},{get:(_,key)=>typeof key==='string'&&/^[A-Z]/.test(key)?key:()=>undefined});
function load(file){
 if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('module','exports','require',code)(mod,mod.exports,name=>{
  if(name==='react-native')return native;
  if(mocks[name])return mocks[name];
  if(!name.startsWith('.'))return require(name);
  for(const ext of ['.ts','.tsx']){
   const target=path.resolve(path.dirname(file),name+ext);
   if(realFiles.has(path.relative(base,target)))return load(target);
  }
  return standIn;
 });
 return mod.exports;
}
const {PartyHubPanel}=load(path.join(base,'components/PartyHubPanel.tsx'));
const {PartyCreateSheet}=load(path.join(base,'components/PartyCreateSheet.tsx'));
const {PartyFriendInviteSheet}=load(path.join(base,'components/PartyFriendInviteSheet.tsx'));
const {RecruitmentBoardPanel}=load(path.join(base,'components/RecruitmentBoardPanel.tsx'));
const {EMPTY_RECRUITMENT_FILTERS}=load(path.join(base,'core/party-social.ts'));
const {partyInvitationCopy}=load(path.join(base,'i18n/party-invitations-ui.ts'));
const member=(accountId,isLeader=false)=>({accountId,characterId:accountId+'-char',characterName:accountId,className:'Ironwarden',role:'tank',isLeader});
const party={id:'p',shortName:'FROST',focus:'mixed',maxMembers:4,activityLevel:'active',language:'en',minimumLevel:10,members:[member('me',true),member('member')]};
const now=Date.now();
let view;
const mount=async(Component,props)=>{if(view)await act(async()=>view.unmount());await act(async()=>{view=create(React.createElement(Component,props))});};
const buttons=(title)=>view.root.findAllByType('GameButton').filter(x=>x.props.title===title);
const visibleDialogs=()=>view.root.findAllByType('GameModalSurface').filter(x=>x.props.visible===true);
const press=async(node)=>{await act(async()=>node.props.onPress());};
const text=()=>view.root.findAllByType('Text').map(node=>node.children.join('')).join('\n');
(async()=>{
 let opened=0,profile=0,transfer=0,remove=0,invites=0,recruit=0;
 const props={dedicated:true,activeView:'Overview',accountId:'me',party,contracts:[],recruitment:[],nowMs:now,receivedInvitationCount:1,sentInvitationCount:2,onOpenInvitations:()=>opened++,onOpenMemberProfile:()=>profile++,onRemoveMember:()=>remove++,onTransferLeadership:()=>transfer++,onInviteFriends:()=>invites++,onOpenRecruitment:()=>recruit++,onLeaveParty:()=>{},onDisbandParty:()=>{}};
 await mount(PartyHubPanel,props);
 assert.equal(buttons('Find members').length,1);assert.equal(buttons('Invite friends').length,1);
 assert.match(text(),/2 open slots/);assert.match(text(),/Received 1 · Sent 2/);
 await press(buttons('Find members')[0]);await press(buttons('Invite friends')[0]);assert.equal(invites,1);assert.equal(recruit,1);
 const received=view.root.findAllByType('Pressable').find(x=>x.props.onPress===props.onOpenInvitations);await press(received);assert.equal(opened,1);
 const managed=view.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel==='Manage member');await press(managed);
 assert.equal(visibleDialogs().length,1);assert.equal(visibleDialogs()[0].props.presentation,'dialog');
 await press(buttons('Player profile')[0]);assert.equal(profile,1);
 await press(view.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel==='Manage member'));await press(buttons('Transfer leadership')[0]);assert.equal(transfer,1);
 await press(view.root.findAllByType('Pressable').find(x=>x.props.accessibilityLabel==='Manage member'));await press(buttons('Remove member')[0]);assert.equal(remove,1);
 await mount(PartyHubPanel,{...props,accountId:'member'});assert.equal(buttons('Find members').length,0);assert.equal(buttons('Invite friends').length,0);assert.equal(view.root.findAllByType('Pressable').filter(x=>String(x.props.accessibilityLabel).startsWith('Manage ')).length,0);
 await mount(PartyHubPanel,{...props,party:{...party,members:[...party.members,member('x'),member('y')]}});assert.equal(buttons('Find members').length,0);assert.match(text(),/Full/);
 const levels=[],names=[],paces=[],languages=[];
 const form={visible:true,busy:false,activityLevel:'active',language:'en',minimumLevel:0,shortName:'FROST',onActivityLevel:v=>paces.push(v),onLanguage:v=>languages.push(v),onMinimumLevel:v=>levels.push(v),onShortName:v=>names.push(v),onClose(){},onCreate(){}};
 await mount(PartyCreateSheet,form);
 assert.equal(visibleDialogs()[0].props.presentation,'dialog');assert.equal(view.root.findAllByType('Pressable').filter(x=>x.props.accessibilityRole==='radio').length,3);
 await press(view.root.findAllByType('Pressable').find(x=>x.props.accessibilityRole==='checkbox'));assert.deepEqual(levels,[10]);
 const name=view.root.findAllByType('GameTextInput').find(x=>x.props.accessibilityLabel==='Party name');name.props.onChangeText('a!bcdef');assert.deepEqual(names,['ABCDE']);
 width=320;fontScale=1.6;await mount(PartyCreateSheet,{...form,minimumLevel:10});const level=view.root.findAllByType('GameTextInput').find(x=>x.props.accessibilityLabel==='Minimum combat level');level.props.onChangeText('12');assert.deepEqual(levels,[10,12]);
 width=390;fontScale=1;
 const board={area:'party',onAreaChange(){},cards:[],own:[],filters:EMPTY_RECRUITMENT_FILTERS,onFiltersChange(){},nowMs:now,busy:false,canRecruitGuild:false,inGuild:false,guildMembershipKnown:true,inParty:false,partyUnlocked:true,partyLeader:false,partyOpenSpots:0,onPost:type=>paces.push(type),onOpen(){},onRefresh(){},onClose(){},onOpenParty(){},onOpenGuild(){}};
 await mount(RecruitmentBoardPanel,board);await press(buttons('Looking for a Party')[0]);assert.equal(paces.at(-1),'looking_for_party');await press(buttons('My Posts')[0]);assert.equal(buttons('Browse').length,1);
 await mount(RecruitmentBoardPanel,{...board,inParty:true});assert.equal(buttons('Looking for a Party').length,0);assert.equal(buttons('Recruit for my Party').length,0);
 await mount(RecruitmentBoardPanel,{...board,inParty:true,partyLeader:true,partyOpenSpots:1});await press(buttons('Recruit for my Party')[0]);assert.equal(paces.at(-1),'party_recruiting');
 await mount(PartyFriendInviteSheet,{visible:true,partyId:'p',openSpots:1,onClose(){}});await press(buttons('Invite')[0]);assert.equal(inviteCalls,1);assert.equal(buttons('Invited')[0].props.disabled,true);
 capability={available:false,reason:'leader_required'};await mount(PartyFriendInviteSheet,{visible:true,partyId:'p',openSpots:1,onClose(){}});await press(buttons('Invite')[0]);assert.equal(inviteCalls,1);assert.match(text(),/Only the Party leader/);
 for(const locale of ['en','de','es','nl','it','fr','ru','tr','id','pt','zh'])assert.ok(partyInvitationCopy(locale).every(Boolean),locale);
 console.log('PASS mounted ordinary Party overview, member actions, role/full gates, creation/level, recruitment and private invite flows; 11 invitation locales');
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(async()=>{if(view)await act(async()=>view.unmount());});
