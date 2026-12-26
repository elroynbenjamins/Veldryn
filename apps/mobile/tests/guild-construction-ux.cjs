const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const mock=name=>props=>React.createElement(name,props,props.children);
const copy=(key,params={})=>key.replace(/\{(\w+)\}/g,(_,name)=>String(params[name]??''));
function load(file,deps={}){
 const sandbox={exports:{},require:name=>deps[name]??{}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,sandbox);
 return sandbox.exports;
}
const blueprints=load('content/guild-construction-blueprints.ts');
const progress=load('core/guild-construction-progress.ts');
const timber='GUILD_REINFORCED_TIMBER',cloth='GUILD_BANNERWEAVE';
const template=(id,guildLevel,enabled,materials)=>({id,guildLevel,enabled,materials:materials.map(([materialKey,amount])=>({materialKey,amount})),unlockId:id,gold:0,costMemberCount:4});
const snapshot={guildLevel:3,constructionTemplates:[
 template('construction_forge_1',2,true,[[timber,300],[cloth,140]]),
 template('construction_forge_2',5,true,[['GUILD_FORGED_RIVETS',220]]),
 template('construction_forge_3',10,false,[['GUILD_FORTIFICATION_HINGES',260]]),
 ],construction:[{templateId:'construction_forge_1',completed:false,resources:{[timber]:180,[cloth]:80}}],
 bank:{balances:[{resourceId:timber,amount:70},{resourceId:cloth,amount:60}],activity:[]}};
const playerState={stock:{[timber]:95,[cloth]:30}};
let allocation=[],alerts=[],reloads=0,inventoryRefreshes=0,pending=null;
const deps={
 react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{View:'View',Text:'Text',Image:'Image',Pressable:'Pressable',TextInput:'TextInput',useWindowDimensions:()=>({width:320,fontScale:1.75}),StyleSheet:{create:x=>x,hairlineWidth:1}},
 '../i18n/content-text':{contentText:(_,value)=>value},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},
 '../i18n/game-error-text':{gameErrorText:(_,error,fallback)=>error?.message??fallback},
 '../i18n/guild-construction-ui':{useGuildConstructionUiText:()=>copy},
 '../i18n/guild-bank-ui':{useGuildBankUiText:()=>copy},'../i18n/recent-screens':{recentScreenText:(_,value)=>value},
 './GuildContributionSheet':{GuildContributionSheet:mock('GuildContributionSheet'),guildContributionAvailable:(state,id)=>state?state.stock[id]??0:null},
 './GameButton':{GameButton:mock('GameButton')},'./ResourceArtwork':{ResourceArtwork:mock('ResourceArtwork')},
 '../theme/guild-upgrade-component-art':{guildUpgradeComponentArtwork:()=>null,guildUpgradeComponentName:key=>key},
 './StripeBar':{StripeBar:mock('StripeBar')},'./GameUiV2':{FilterChipV2:mock('FilterChipV2'),ProgressLineV2:mock('ProgressLineV2'),SectionHeadingV2:mock('SectionHeadingV2')},
 './ItemIdentityV2':{ItemIdentityV2:mock('ItemIdentityV2')},'../theme/gameplay-identity-v2':{gameplayAccentV2:()=>'#a80'},
 '../theme/ThemeContext':{useGameTheme:()=>({})},'../theme/guild-remaster-art':{guildFacilityArtwork:()=>null},
 '../content/guild-construction-blueprints':blueprints,'../core/guild-construction-progress':progress,
 '../core/game-alerts':{gameAlert:{alert:(title,body,buttons)=>alerts.push({title,body,buttons})}},
 '../online/guild-construction':{pendingGuildConstructionDonation:async()=>pending,donateOnlineGuildConstruction:async input=>{allocation.push(input);return {completed:false,alreadyProcessed:false}},discardPendingGuildConstructionDonation:async()=>{pending=null}},
};
const {OnlineGuildConstructionPanel:Panel}=load('components/OnlineGuildConstructionPanel.tsx',deps);
const props={snapshot,playerState,onReload:async()=>{reloads++},onRewardsChanged:async()=>{},onRefreshInventory:async()=>{inventoryRefreshes++}};
const buttons=renderer=>renderer.root.findAllByType('GameButton');
const button=(renderer,title)=>buttons(renderer).find(node=>node.props.title===title);
const sheet=renderer=>renderer.root.findByType('GuildContributionSheet');
async function render(overrides={}){let renderer;await act(async()=>{renderer=create(React.createElement(Panel,{...props,...overrides}))});return renderer}
(async()=>{
 let r=await render();
 assert.equal(r.root.findAllByType('Pressable').filter(node=>/^View .* upgrades$/.test(node.props.accessibilityLabel??'')).length,6,'all six facility cards remain discoverable');
 assert.equal(buttons(r).filter(node=>/^Allocate|^Donate/.test(node.props.title)).length,0,'catalog never spends resources');
 await act(async()=>r.root.findAllByType('Pressable').find(node=>node.props.accessibilityLabel==='View Forge upgrades').props.onPress());
 assert.equal(button(r,'Guild Forge I').props.selected,true,'next enabled unfinished tier opens');
 assert.ok(button(r,'Guild Forge II')&&button(r,'Guild Forge III'),'other and unreleased tiers remain selectable');
 assert.ok(button(r,'Donate 50')&&!button(r,'Donate 60'),'personal deposit capped by unallocated shortage after bank stock');
 assert.ok(button(r,'Allocate 70')&&button(r,'Allocate 60'),'existing guild stock is independently allocatable');
 await act(async()=>button(r,'Donate 50').props.onPress());
 assert.equal(sheet(r).props.resourceId,timber);assert.equal(sheet(r).props.required,300);assert.equal(sheet(r).props.allocated,180);assert.equal(sheet(r).props.bankAmount,70);
 assert.equal(allocation.length,0,'opening a personal deposit must not allocate');
 assert.equal(alerts.length,0);
 await act(async()=>sheet(r).props.onClose());
 assert.equal(sheet(r).props.resourceId,null);
 await act(async()=>button(r,'Allocate 70').props.onPress());
 assert.equal(allocation.length,0,'selecting allocation quantity does not allocate');
 assert.equal(r.root.findByType('TextInput').props.value,'70');
 await act(async()=>button(r,'Allocate').props.onPress());
 assert.equal(allocation.length,0,'allocation waits for explicit confirmation');
 assert.match(alerts[0].body,/cannot be reversed/);
 await act(async()=>alerts[0].buttons.find(option=>option.text==='Allocate').onPress());
 assert.equal(allocation.length,1);assert.equal(allocation[0].templateId,'construction_forge_1');assert.equal(allocation[0].resourceId,timber);assert.equal(allocation[0].amount,70);assert.equal(reloads,1);
 await act(async()=>button(r,'Guild Forge II').props.onPress());
 assert.equal(buttons(r).filter(node=>/^Allocate|^Donate/.test(node.props.title)).length,0,'level-locked tier cannot spend');
 await act(async()=>button(r,'Guild Forge III').props.onPress());
 assert.equal(buttons(r).filter(node=>/^Allocate|^Donate/.test(node.props.title)).length,0,'unreleased tier cannot spend');
 await act(async()=>button(r,'‹ Back').props.onPress());
 assert.equal(r.root.findAllByType('Pressable').filter(node=>/^View .* upgrades$/.test(node.props.accessibilityLabel??'')).length,6);
 await act(async()=>r.unmount());
 r=await render({initialBuilding:'forge',initialSelection:{templateId:'construction_forge_1',resourceId:timber}});
 assert.equal(r.root.findByType('TextInput').props.value,'70','returning from Bank preserves selected upgrade and resource');
 await act(async()=>r.unmount());
 r=await render({initialBuilding:'forge',snapshot:{...snapshot,unavailableSections:['constructionCosts']}});
 assert.equal(buttons(r).filter(node=>/^Allocate|^Donate/.test(node.props.title)).length,0,'unavailable authoritative costs cannot spend');
 await act(async()=>r.unmount());
 pending={templateId:'construction_forge_1',resourceId:timber,amount:20,requestId:'old'};
 r=await render({initialBuilding:'forge'});
 assert.ok(button(r,'Retry same receipt'),'unknown prior allocation is recoverable');
 assert.equal(buttons(r).filter(node=>/^Allocate|^Donate/.test(node.props.title)).length,0,'pending receipt blocks new funding');
 await act(async()=>r.unmount());
 assert.equal(inventoryRefreshes,0,'allocation never mutates personal inventory');
 console.log('PASS: Guild Construction catalog, exact target costs and separate/confirmed funding, tier gates, back/deep link and pending receipt');
})().catch(error=>{console.error(error);process.exitCode=1;});
