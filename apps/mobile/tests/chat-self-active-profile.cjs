'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const ctx=React.createContext(null),calls=[],powerCalls=[],reports=[],blocks=[],cacheChanges=[],friendCalls=[],relationshipChanges=[],blockedCallbacks=[];let closed=0,reportFailure=false,viewer='self',deferFriend=false,resolveFriend,deferBlock=false,resolveBlock;
let failNext=false,resolveManual;
const row=(account,id)=>({accountId:account,displayName:account,accountCreatedDay:'2026-09-06',character:{id,name:id},characterChoices:[{id:'main'},{id:'alt'}],achievementShowcaseIds:[],recordShowcaseIds:[],collectionShowcase:[],equippedGear:[]});
const deps={
 react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{ActivityIndicator:'ActivityIndicator',Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',StyleSheet:{create:x=>x,hairlineWidth:1},useWindowDimensions:()=>({width:400,fontScale:1})},
 '../i18n/shared':{sharedText:(_,x)=>x},'../i18n/social':{useSocialText:()=>x=>x},'../i18n/content-text':{contentText:(_,x,p)=>(x??'').replace(/\{(\w+)\}/g,(m,k)=>p?.[k]??m)},'../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>(error instanceof Error?error.message:error)||fallback},'../i18n/GameLanguageProvider':{useGameLanguage:()=>'en'},'../i18n/profile':{profileT:(_,x)=>x},'../i18n/recent-screens':{recentScreenText:(_,x)=>x},'../theme/gameplay-identity-v2':{gameplayAccentV2:()=>'#3a8'},
 '../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{radii:{},spacing:{},typography:{}},
 '../online/AuthSessionProvider':{useAuthSession:()=>({session:viewer?{user:{id:viewer}}:null})},
 './ActiveProfileCharacterContext':{ActiveProfileCharacterContext:ctx},
 '../online/social-identity-client-gate':{ACCOUNT_SOCIAL_IDENTITY_RELEASED:true},
 '../core/combat-power':{combatPowerRating:s=>({total:s.character.id==='main'?1234:5678})},
 '../online/profile-extension-v43':{publicPlayerProfileV43:async(account,id)=>{
  calls.push([account,id]);if(failNext){failNext=false;throw Error('offline');}
  if(resolveManual===true&&id==='alt')return new Promise(resolve=>{resolveManual=()=>resolve(row(account,id));});
  return row(account,id??'alt');
 }},
 '../online/coop-client':{coopClient:{profilePower:async account=>{powerCalls.push(account);return {combatPower:99};}}},
 '../online/social':{friendRelationshipState:async()=>({relationship:'none'}),socialInviteCapabilities:async()=>null,sendFriendRequest:async id=>{friendCalls.push(id);if(deferFriend)return new Promise(resolve=>{resolveFriend=()=>resolve('sent')});return 'sent'},setPlayerBlocked:async(id,value)=>{blocks.push([id,value]);if(deferBlock)await new Promise(resolve=>{resolveBlock=resolve});},reportSocialPlayer:async(...args)=>{reports.push(args);if(reportFailure)throw Error('offline');return 'submitted'}},
 '../online/useChatFeed':{refreshChatFeedsAfterBlock:(...args)=>cacheChanges.push(args)},
 '../core/social-identity':{friendRelationshipActionPresentation:()=>({status:'none'})},
 '../core/profile-prestige':{profileRecordPrestige:()=>({})},
 './GameModalSurface':{GameModalSurface:'GameModalSurface',GameModalHeader:'GameModalHeader'},
};
for(const name of ['ProfileShowcaseSection','ProfileEquippedGearShowcase','ProfileFavoriteHighlights','GameButton','CompactPlayerIdentity','PublicProfileScene','ProfileCharacterSelector','ProfileAccountSince','EquipmentActionRow'])deps['./'+name]={[name]:name};
const source=fs.readFileSync(path.join(__dirname,'../src/components/ChatPlayerSheet.tsx'),'utf8');
const sandbox={exports:{},require:name=>deps[name]??{}};
vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);
const dateSource=fs.readFileSync(path.join(__dirname,'../src/components/ProfileAccountSince.tsx'),'utf8');
const dateSandbox={exports:{},require:name=>deps[name]??{}};
vm.runInNewContext(ts.transpileModule(dateSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,dateSandbox);
const {formatProfileAccountDay,accountCreationDayFromSession}=dateSandbox.exports;
assert.equal(accountCreationDayFromSession('2026-09-06T23:30:00-02:00'),'2026-09-07');
assert.equal(accountCreationDayFromSession('invalid'),null);
assert.equal(formatProfileAccountDay('2026-02-30','en'),null);
assert.equal(formatProfileAccountDay('2026-09-06T12:30:00Z','en'),null);
assert.equal(formatProfileAccountDay('2026-09-06','en'),new Date('2026-09-06T00:00:00Z').toLocaleDateString('en',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}));
for(const language of ['en','de','es','nl','it','fr','ru','tr'])assert.ok(formatProfileAccountDay('2026-09-06',language));
const Sheet=sandbox.exports.ChatPlayerSheet,noop=()=>{};
(async()=>{
 let renderer;
 const element=(account,id='main')=>React.createElement(ctx.Provider,{value:{id,stateRef:{current:{character:{id}}}}},React.createElement(Sheet,{message:account?{id:'message',account_id:account,sender_name:'old name',message_id:'chat-message'}:null,onClose:()=>closed++,onBlocked:id=>blockedCallbacks.push(id),onRelationshipChanged:(...args)=>relationshipChanges.push(args)}));
 const scene=()=>renderer.root.findByType('PublicProfileScene').props.profile;
 const select=()=>renderer.root.findByType('ProfileCharacterSelector').props;
 await act(async()=>{renderer=create(element('self'));});
 assert.deepEqual(calls.at(-1),['self','main']);assert.equal(scene().character.id,'main');assert.equal(scene().combatPower,1234);assert.equal(select().selectedId,'main');assert.equal(powerCalls.length,0);
 await act(async()=>{select().onSelect('alt');});
 assert.equal(scene().character.id,'alt');assert.equal(scene().combatPower,undefined);
 assert.equal(renderer.root.findByType('ProfileAccountSince').props.day,'2026-09-06','account date survives a hero switch');
 await act(async()=>renderer.update(element(null)));
 await act(async()=>renderer.update(element('self')));
 assert.equal(scene().character.id,'main','reopening resets manual selection to active gameplay hero');
 resolveManual=true;await act(async()=>{select().onSelect('alt');});
 await act(async()=>renderer.update(element(null)));
 await act(async()=>renderer.update(element('self')));
 await act(async()=>resolveManual());
 assert.equal(scene().character.id,'main','late manual response cannot override a reopened sheet');
 await act(async()=>renderer.update(element('self','alt')));
 assert.equal(scene().character.id,'alt');assert.equal(scene().combatPower,5678);
 await act(async()=>renderer.update(element('other','main')));
 assert.deepEqual(calls.at(-1),['other',undefined]);assert.equal(scene().character.id,'alt');assert.equal(scene().combatPower,99);assert.deepEqual(powerCalls,['other']);
 const button=title=>renderer.root.findAllByType('GameButton').find(x=>x.props.title===title);
 const glyph=name=>renderer.root.findByType('EquipmentActionRow').props.actions.find(x=>x.glyph===name);
 const action=async title=>{await act(async()=>glyph('more').onPress());await act(async()=>button(title).props.onPress());};
 await action('Block');
 assert.equal(renderer.root.findAllByType('GameModalSurface').length,1,'confirmation must remain in the existing native modal');
 await act(async()=>button('Cancel').props.onPress());assert.equal(blocks.length,0);
 await action('Report');
 const report=button('Harassment / spam').props.onPress;
 await act(async()=>{report();report();});
 assert.deepEqual(reports,[['other','harassment_spam','chat-message']],'double confirmation submits exactly once with chat evidence');
 assert.ok(button('OK'),'report feedback stays in the profile sheet');
 await act(async()=>button('OK').props.onPress());
 reportFailure=true;
 await action('Report');
 await act(async()=>button('Name / profile').props.onPress());
 assert.ok(renderer.root.findAllByType('Text').some(t=>t.props.children==='offline'),'report failure is visible');
 await act(async()=>button('OK').props.onPress());
 await action('Block');
 const block=button('Block').props.onPress;
 await act(async()=>{block();block();});
 assert.deepEqual(blocks,[['other',true]]);
 assert.deepEqual(cacheChanges,[['self','other',true]]);
 assert.equal(closed,1);
 await act(async()=>renderer.update(element(null)));
 failNext=true;await act(async()=>renderer.update(element('self')));
 const retry=renderer.root.findAllByType('GameButton').find(x=>x.props.title==='Retry profile');
 assert.ok(retry);await act(async()=>retry.props.onPress());
 assert.deepEqual(calls.at(-1),['self','main']);assert.equal(scene().character.id,'main');
 // A mutation may complete after a native sheet is replaced. Its old
 // callback must not close the new sheet, change its friendship or hold its lock.
 await act(async()=>renderer.update(element('other')));
 deferFriend=true;
 const add=glyph('friend').onPress;
 await act(async()=>{add();add();});
 assert.deepEqual(friendCalls,['other'],'two synchronous friend taps make one request');
 await act(async()=>renderer.update(element('next')));
 assert.ok(glyph('friend'));assert.equal(glyph('friend').disabled,false);
 await act(async()=>resolveFriend());
 assert.ok(!relationshipChanges.some(([id,next])=>id==='other'&&next==='outgoing_pending'),'old relationship result must not notify a replacement sheet');
 assert.ok(glyph('friend'));assert.equal(glyph('friend').disabled,false);
 deferFriend=false;deferBlock=true;
 await action('Block');
 await act(async()=>button('Block').props.onPress());
 const closedBefore=closed;
 await act(async()=>renderer.update(element('third')));
 await act(async()=>resolveBlock());
 assert.equal(closed,closedBefore,'late block completion cannot close another player');
 assert.deepEqual(blockedCallbacks,['other'],'only the completed visible block notifies the old parent');
 assert.deepEqual(cacheChanges.at(-1),['self','next',true],'acknowledged block still invalidates the correct account cache');
 assert.equal(glyph('friend').disabled,false);
 // An auth change must also unmount old dialog callbacks, even when the
 // inspected account and chat message happen to be identical.
 deferBlock=false;
 await action('Report');
 const oldConfirm=button('Harassment / spam').props.onPress;
 const reportsBefore=reports.length;
 viewer='different-viewer';
 await act(async()=>renderer.update(element('third')));
 await act(async()=>oldConfirm());
 assert.equal(reports.length,reportsBefore);
 assert.ok(!button('Harassment / spam'));
 await act(async()=>renderer.unmount());
 console.log('PASS: own active hero, stale profile and mutation responses, account switch, retry, duplicate tap locks and in-sheet social safety actions');

 // Exercise the real Friends screen too: a late account-A read cannot
 // restore account-A contacts into an authenticated account-B view.
 const friendRow=name=>({account_id:name,display_name:name,relationship:'friend'});
 const emptyOverview={friends:[],requests:[],blocked:[]};
 const overviewCalls=[],searchCalls=[];
 let deferOverview=true,finishOverview,finishSearch;
 deps['../online/supabase']={onlineConfigured:true,supabase:{auth:{getSession:async()=>({data:{session:viewer?{user:{id:viewer}}:null}})}}};
 deps['../online/social'].friendsOverview=async()=>{
  const account=viewer;overviewCalls.push(account);
  if(deferOverview)return new Promise(resolve=>{finishOverview=()=>resolve({...emptyOverview,friends:[friendRow('old-contact')]})});
  return {...emptyOverview,friends:[friendRow('new-contact')]};
 };
 deps['../online/social'].searchPlayers=async term=>{
  searchCalls.push(term);
  if(term==='al')return new Promise(resolve=>{finishSearch=()=>resolve([{...friendRow('old-search'),relationship:'none'}])});
  return [{...friendRow('new-search'),relationship:'none'}];
 };
 deps['../theme/theme'].equipmentTheme=()=>({});
 deps['../components/GameUiV2']={ScreenTitleV2:'ScreenTitleV2',SectionHeadingV2:'SectionHeadingV2',TabsV2:'TabsV2'};
 for(const name of ['CompactPlayerIdentity','SearchField','GameButton','Panel','ActionFeedback','EmptyState','LoadingState','ChatPlayerSheet'])deps['../components/'+name]={[name]:name};
 deps['../core/game-alerts']={gameAlert:{alert:noop}};
 const friendsSource=fs.readFileSync(path.join(__dirname,'../src/screens/FriendsScreen.tsx'),'utf8');
 const friendsSandbox={exports:{},require:name=>deps[name]??{}};
 vm.runInNewContext(ts.transpileModule(friendsSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,friendsSandbox);
 const Friends=friendsSandbox.exports.FriendsScreen;
 const friendsElement=()=>React.createElement(Friends,{});
 viewer='account-one';
 await act(async()=>{renderer=create(friendsElement());});
 assert.deepEqual(overviewCalls,['account-one']);
 deferOverview=false;viewer='account-two';
 await act(async()=>renderer.update(friendsElement()));
 await act(async()=>finishOverview());
 const visibleContact=name=>renderer.root.findAllByType('CompactPlayerIdentity').some(x=>x.props.name===name);
 assert.ok(visibleContact('new-contact'));assert.ok(!visibleContact('old-contact'));
 assert.deepEqual(overviewCalls,['account-one','account-two']);
 // Refresh is one request, not refresh() followed by another refresh().
 const refresh=renderer.root.findByType('ScreenTitleV2').props.trailing.props.onPress;
 await act(async()=>{refresh();refresh();});
 assert.deepEqual(overviewCalls,['account-one','account-two','account-two']);
 await act(async()=>renderer.root.findByType('TabsV2').props.onChange('Find'));
 await act(async()=>renderer.root.findByType('SearchField').props.onChangeText('al'));
 await act(async()=>button('Search').props.onPress());
 await act(async()=>renderer.root.findByType('SearchField').props.onChangeText('be'));
 await act(async()=>finishSearch());
 assert.ok(!visibleContact('old-search'));
 await act(async()=>button('Search').props.onPress());
 assert.deepEqual(searchCalls,['al','be']);assert.ok(visibleContact('new-search'));
 viewer='';await act(async()=>renderer.update(friendsElement()));
 assert.ok(!visibleContact('new-search'));assert.ok(!visibleContact('new-contact'));
 await act(async()=>renderer.unmount());
 console.log('PASS: Friends account isolation, single refresh and stale query rejection');

})().catch(error=>{console.error(error);process.exitCode=1});
