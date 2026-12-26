const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const mock=name=>props=>React.createElement(name,props,props.children);
const copy=(key,params={})=>key.replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??''));
const timber='GUILD_REINFORCED_TIMBER',wax='GUILD_SEAL_WAX',covered='GUILD_BANNERWEAVE',locked='GUILD_FORGED_RIVETS';
const player={account:{longTermAccountScopeId:'a'},character:{id:'c',gold:1000},settings:{lockedItemIds:[locked],reduceMotion:false},inventory:{stacks:[{itemId:timber,quantity:50},{itemId:timber,quantity:14,locked:true},{itemId:wax,quantity:20},{itemId:locked,quantity:40}]}};
const snapshot={guildLevel:5,constructionTemplates:[
 {id:'now',enabled:true,guildLevel:5,gold:100,materials:[{materialKey:timber,amount:80},{materialKey:covered,amount:10},{materialKey:locked,amount:8}]},
 {id:'later',enabled:true,guildLevel:6,gold:200,materials:[{materialKey:wax,amount:60},{materialKey:timber,amount:20}]},
 {id:'unused',enabled:false,guildLevel:5,gold:0,materials:[{materialKey:'unreleased',amount:100}]}
],construction:[],bank:{balances:[{resourceId:'gold',amount:40},{resourceId:timber,amount:48},{resourceId:covered,amount:10}],activity:[{kind:'deposit',mine:true,resourceId:timber,amount:10,createdAt:'2026-12-26T14:00:00Z'},{kind:'skill_upgrade',actorName:'Aster',resourceId:'gold',amount:5,createdAt:'2026-12-25T14:00:00Z'}]}};
let writes=[],pending=null,readError=false,failWrite=false,reloads=0,refreshes=0,focus=0;
const deps={react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{View:'View',Text:'Text',ScrollView:'ScrollView',Pressable:'Pressable',TextInput:'TextInput',Keyboard:{dismiss(){}},useWindowDimensions:()=>({height:640,width:320,fontScale:1.75}),StyleSheet:{create:x=>x,hairlineWidth:1}},
 '../i18n/guild-bank-ui':{guildBankResourceName:(_,id)=>id,guildBankResourceShortName:(_,id)=>id,useGuildBankUiText:()=>copy},
 '../i18n/game-error-text':{gameErrorText:(_,reason,fallback)=>reason?.message??fallback},
 '../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../theme/guild-upgrade-component-art':{guildUpgradeComponentName:id=>id},
 '../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/theme':{radii:{sm:8}},'../theme/gameplay-identity-v2':{gameplayAccentV2:()=> '#fff'},
 './GameModalSurface':{GameModalHeader:mock('GameModalHeader'),GameModalSurface:mock('GameModalSurface')},
 './GameUiV2':{ScreenTitleV2:mock('ScreenTitleV2'),SectionHeadingV2:mock('SectionHeadingV2'),TabsV2:mock('TabsV2')},'./GameButton':{GameButton:mock('GameButton')},
 './ItemIdentityV2':{ItemIdentityV2:mock('ItemIdentityV2')},'./ResourceArtwork':{ResourceArtwork:mock('ResourceArtwork')},'./GoldIcon':{GoldIcon:mock('GoldIcon')},
 '../online/guild-skills':{loadOnlineGuildSkills:async()=>({guildLevel:5,nodes:[{released:true,rank:0,maxRank:3,costs:[{rank:1,resourceId:timber,amount:10}]}]})},
 '../online/guild-bank':{pendingGuildBankDeposit:async()=>{if(readError)throw Error('Local receipt unavailable');return pending;},
 depositOnlineGuildBank:async input=>{writes.push(input);if(failWrite){pending={...input,requestKey:'guild-bank-old'};throw Error('Timed out');}return {...input,alreadyProcessed:!!pending};}},
 '../core/game-alerts':{gameAlert:{alert(){}}}};
const sandbox={exports:{},require:n=>deps[n]??{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/components/OnlineGuildBankPanel.tsx'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);
const Panel=sandbox.exports.OnlineGuildBankPanel,props={snapshot,playerState:player,onReload:async()=>reloads++,onRefreshInventory:async()=>refreshes++,onFocusHandled:()=>focus++};
const visible=(r,type)=>r.root.findAllByType(type).filter(n=>{for(let p=n.parent;p;p=p.parent)if(p.type==='GameModalSurface'&&!p.props.visible)return false;return true});
const button=(r,title)=>visible(r,'GameButton').find(n=>n.props.title===title||n.props.accessibilityLabel===title);
const press=async n=>act(async()=>n.props.onPress());
const names=r=>visible(r,'ItemIdentityV2').map(n=>n.props.name);
const text=r=>visible(r,'Text').map(n=>n.children.filter(x=>typeof x==='string').join('')).join(' ');
const render=async(overrides={})=>{let r;await act(async()=>{r=create(React.createElement(Panel,{...props,...overrides}))});return r};
(async()=>{
 let r=await render();
 assert.ok(text(r).includes('Needed now · 2'),'only positive material shortages counted; gold separate');
 assert.deepEqual(names(r),['gold',locked,timber]);
 assert.equal(visible(r,'GameButton').filter(n=>n.props.title==='Donate').length,2,'locked resource has no Donate action');
 assert.equal(visible(r,'TextInput').length,0,'no search bar');
 await press(visible(r,'Pressable').find(n=>n.props.accessibilityLabel==='Material filter'));
 await press(visible(r,'Pressable').find(n=>n.props.accessibilityState?.selected===false&&n.props.children[0].props.children==='All materials'));
 assert.ok(text(r).includes('All materials · 4'));assert.ok(!text(r).includes('unreleased'));
 const material=visible(r,'Pressable').find(n=>n.props.accessibilityLabel?.startsWith(timber+','));
 await press(material);assert.equal(r.root.findAllByType('GameModalSurface').find(n=>n.props.visible).props.presentation,'dialog');
 await press(button(r,'Max'));assert.equal(visible(r,'TextInput')[0].props.value,'50','current + upcoming + released rank cap, locked stock excluded');
 assert.ok(text(r).includes('48 → 98')&&text(r).includes('50 → 0'));
 assert.equal(writes.length,0,'editing must not commit');
 await act(async()=>visible(r,'TextInput')[0].props.onChangeText('51'));
 assert.ok(button(r,'Confirm donation').props.disabled);
 await press(button(r,'Max'));await press(button(r,'Confirm donation'));
 assert.equal(writes.length,1);assert.equal(writes[0].amount,50);assert.equal(refreshes,1);assert.equal(reloads,1);
 await act(async()=>r.root.findByType('TabsV2').props.onChange('activity'));
 assert.ok(names(r).includes('You donated')&&names(r).includes('Spent on Guild Skill'));
 await act(async()=>r.unmount());
 r=await render({focusResourceId:timber});assert.equal(focus,1);assert.equal(visible(r,'TextInput')[0].props.value,'10');
 failWrite=true;await press(button(r,'Confirm donation'));assert.ok(text(r).includes('Timed out'));assert.ok(!button(r,'Confirm donation'));
 await press(button(r,'Back'));failWrite=false;await press(button(r,'Retry saved deposit'));
 assert.equal(writes.length,3);assert.equal(writes[2].amount,writes[1].amount,'retry exact immutable amount');
 await act(async()=>r.unmount());
 pending=null;readError=true;r=await render();assert.ok(button(r,'Retry'));assert.ok(visible(r,'GameButton').filter(n=>n.props.title==='Donate').every(n=>n.props.disabled));
 await act(async()=>r.unmount());
 readError=false;r=await render({playerState:undefined});assert.equal(visible(r,'GameButton').filter(n=>n.props.title==='Donate').length,0,'unknown stock fail closed');
 await act(async()=>r.unmount());
 console.log('PASS actual mounted compact Guild Bank filter, gold/material segregation, capped preview, one explicit write, safe focus, ledger and receipt retry');
})().catch(err=>{console.error(err);process.exitCode=1;});
