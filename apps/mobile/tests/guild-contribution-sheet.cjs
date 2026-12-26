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
const threshold=load('core/guild-progression-v1.ts'),model=load('core/guild-contributions.ts',{'./guild-progression-v1':threshold});
const timber='GUILD_REINFORCED_TIMBER',player={account:{longTermAccountScopeId:'a'},character:{id:'c',gold:1000},
 settings:{lockedItemIds:['COPPER_ORE'],reduceMotion:false},inventory:{stacks:[{itemId:timber,quantity:95},{itemId:timber,quantity:20,locked:true},{itemId:'COPPER_ORE',quantity:100}]}};
assert.equal(model.guildContributionAvailable(player,timber),95,'locked stacks are excluded');
assert.equal(model.guildContributionAvailable(player,'COPPER_ORE'),0,'account locked material is excluded');
assert.equal(model.guildContributionAvailable(player,'gold'),1000);
assert.equal(model.guildContributionAvailable(undefined,timber),null);
const offer=model.guildContributionOffer(300,180,70,95);
assert.equal(offer.remaining,120);assert.equal(offer.missing,50);assert.equal(offer.maxDeposit,50);assert.equal(offer.maxAllocate,70);
assert.equal(model.guildContributionOffer(300,180,140,95).maxDeposit,0,'bank stock is pooled but satisfies the visible target requirement');
assert.equal(model.guildContributionOffer(300,180,70,null).maxDeposit,0,'unknown stock cannot spend');
assert.equal(model.guildContributionOffer(Number.NaN,180,70,95).maxDeposit,0,'invalid server price fails closed');
const xp=model.guildLevelProgress(6,22000);
assert.equal(xp.current,5000);assert.equal(xp.total,7500);assert.equal(xp.ratio,2/3);
assert.equal(model.guildLevelProgress(6,null),null,'unknown server XP must not be presented as zero');
assert.equal(model.guildLevelProgress(10,56000).atCap,true);
assert.equal(model.guildLevelProgress(7,22000).current,0,'clamp within level when server snapshot is inconsistent');
let writes=[],pending=null,readError=false,reloads=0,refreshes=0,closed=0;
const deps={
 react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{View:'View',Text:'Text',ScrollView:'ScrollView',TextInput:'TextInput',Keyboard:{dismiss(){}},useWindowDimensions:()=>({height:640,width:320,fontScale:1.75}),StyleSheet:{create:x=>x}},
 '../core/guild-contributions':model,'../i18n/guild-bank-ui':{guildBankResourceName:(_,id)=>id,useGuildBankUiText:()=>copy},
 '../i18n/starter-item-names':{localizedItemName:(_,id)=>id},'../i18n/game-error-text':{gameErrorText:(_,reason,fallback)=>reason?.message??fallback},
 '../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},'../theme/guild-upgrade-component-art':{guildUpgradeComponentName:id=>id},
 '../theme/ThemeContext':{useGameTheme:()=>({})},'./GameModalSurface':{GameModalHeader:mock('GameModalHeader'),GameModalSurface:mock('GameModalSurface')},
 './GameUiV2':{FilterChipV2:mock('FilterChipV2'),StatStripV2:mock('StatStripV2')},'./GameButton':{GameButton:mock('GameButton')},
 './ResourceArtwork':{ResourceArtwork:mock('ResourceArtwork')},'./GoldIcon':{GoldIcon:mock('GoldIcon')},
 '../online/guild-bank':{pendingGuildBankDeposit:async()=>{if(readError)throw Error('Local receipt unavailable');return pending;},
 depositOnlineGuildBank:async input=>{writes.push(input);return {...input,alreadyProcessed:!!pending};}},
};
const {GuildContributionSheet:Sheet}=load('components/GuildContributionSheet.tsx',deps);
const props={targetName:'Guild Forge I',resourceId:timber,required:300,allocated:180,bankAmount:70,playerState:player,
 onClose:()=>closed++,onReload:async()=>reloads++,onRefreshInventory:async()=>refreshes++};
const buttons=(renderer,title)=>renderer.root.findAllByType('GameButton').find(node=>node.props.title===title);
async function render(overrides={}){let renderer;await act(async()=>{renderer=create(React.createElement(Sheet,{...props,...overrides}))});return renderer}
(async()=>{
 let r=await render();
 assert.ok(buttons(r,'Review donation'));
 await act(async()=>r.root.findAllByType('FilterChipV2').find(node=>node.props.label==='Max').props.onPress());
 assert.equal(r.root.findByType('TextInput').props.value,'50');
 await act(async()=>buttons(r,'Review donation').props.onPress());
 assert.equal(writes.length,0,'review does not donate');
 await act(async()=>buttons(r,'Confirm donation').props.onPress());
 assert.equal(writes.length,1);assert.equal(writes[0].resourceId,timber);assert.equal(writes[0].amount,50);
 assert.equal(refreshes,1);assert.equal(reloads,1);assert.ok(!buttons(r,'Confirm donation'),'confirmed receipt cannot be repeated');
 assert.equal(closed,0,'remain in context until explicit Back');
 await act(async()=>buttons(r,'Back').props.onPress()); assert.equal(closed,1);
 await act(async()=>r.unmount());
 pending={resourceId:timber,amount:20,requestKey:'guild-bank-old'};
 r=await render({bankAmount:120});
 assert.ok(buttons(r,'Retry saved deposit')&&!buttons(r,'Review donation'),'pending receipt blocks new deposit even when target is already supplied');
 await act(async()=>buttons(r,'Retry saved deposit').props.onPress());
 assert.equal(writes.length,2);assert.equal(writes[1].amount,20,'retry exact saved amount, never current shortage');
 await act(async()=>r.unmount());
 pending=null;readError=true;
 r=await render();
 assert.ok(buttons(r,'Retry')&&!buttons(r,'Review donation'),'unreadable receipt fails closed');
 assert.equal(writes.length,2);
 await act(async()=>r.unmount());
 console.log('PASS Guild direct contribution, exact shared-bank shortage, confirmation/receipt safety and authoritative XP');
})().catch(error=>{console.error(error);process.exitCode=1;});
