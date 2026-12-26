/** Actual mounted Training Grounds screen with native adapters; no mutation or
 * server connection. The real server calculation is tested separately. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const render=(name,mods={},globals={})=>{const exports={};const source=fs.readFileSync(path.join(__dirname,'../src',name),'utf8');const compiled=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;vm.runInNewContext(compiled,{exports,require:id=>{if(id.endsWith('.webp'))return 'actual-dummy-art';assert.ok(Object.hasOwn(mods,id),'Unexpected '+id);return mods[id]},...globals});return exports;};
const core=render('core/training-grounds.ts'),i18n=render('i18n/training-grounds.ts');
const disabled=render('core/feature-hub-routes.ts',{}, {__DEV__:false,process:{env:{EXPO_PUBLIC_TRAINING_GROUNDS_PREVIEW:'true'}}});
const noOptIn=render('core/feature-hub-routes.ts',{}, {__DEV__:true,process:{env:{}}});
const dev=render('core/feature-hub-routes.ts',{}, {__DEV__:true,process:{env:{EXPO_PUBLIC_TRAINING_GROUNDS_PREVIEW:'true'}}});
assert.equal(disabled.isFeatureHubPreviewRoute('TrainingGroundsPreview'),false);assert.equal(noOptIn.isFeatureHubPreviewRoute('TrainingGroundsPreview'),false);assert.equal(dev.isFeatureHubPreviewRoute('TrainingGroundsPreview'),true);
const native={View:'View',Text:'Text',Pressable:'Pressable',Image:'Image',ScrollView:'ScrollView',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:x=>x}};
const {TrainingGroundsScreen}=render('screens/TrainingGroundsScreen.tsx',{'react':React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,
 '../core/training-grounds':core,'../i18n/training-grounds':i18n,'../theme/character-assets':{classArtwork:{HEXWEAVER:'hero-art'}},'../theme/ThemeContext':{useGameTheme:()=>({})},
 '../components/GameUiV2':{ScreenHeadingV2:'ScreenHeadingV2',FilterChipV2:'FilterChipV2',TabsV2:'TabsV2',ProgressLineV2:'ProgressLineV2',StatStripV2:'StatStripV2'},
 '../online/training-grounds-client':{trainingPreviewBase:()=>undefined,runTrainingPreview:()=>{throw Error('network not allowed')}},
 '../i18n/starter-item-names':{localizedItemName:(_l,id)=>id},'../i18n/class-codex':{classCodexText:(_l,s)=>s}});
const state={character:{id:'hero',name:'Hero',classId:'HEXWEAVER'},settings:{language:'en'},inventory:{stacks:[]},bank:{stacks:[{itemId:'VIGOR_TONIC',quantity:1}]}};
const before=JSON.stringify(state);let screen,requests=0;
function result(config,id='hero'){return {version:'training-grounds-v1',characterId:id,characterName:'Hero',classId:'HEXWEAVER',revision:7,skillMode:'selected',skills:['One','Two','Three'],companionId:null,config,durationMs:60000,reason:'timeout',damage:600,dps:10,damageTaken:0,shieldAbsorbed:0,healing:0,playerHp:100,playerMaxHp:100,dummyHp:99400,dummyMaxHp:100000,breakdown:[{abilityId:'BASIC',label:'Basic',amount:600}]};}
const run=async(id,c)=>{requests++;return result(c,id)};
const textNode=(node,v)=>node.findAllByType('Text').some(t=>t.props.children===v);
const button=label=>screen.root.findAllByType('Pressable').find(p=>textNode(p,label));
(async()=>{
 await act(async()=>{screen=create(React.createElement(TrainingGroundsScreen,{state,onClose:()=>{},configured:false,run}));});
 const arena=screen.root.findByProps({testID:'training-arena'});assert.equal(arena.findAllByType('Image')[0].props.source,'actual-dummy-art');assert.equal(arena.findAllByType('Image')[1].props.source,'hero-art');
 assert.equal(button('Start test').props.disabled,true);assert.equal(requests,0);
 await act(async()=>screen.update(React.createElement(TrainingGroundsScreen,{state,onClose:()=>{},configured:true,run})));
 assert.equal(screen.root.findByType('TabsV2').props.options.find(x=>x.id==='support').disabled,true);
 await act(async()=>button('Start test').props.onPress());assert.equal(requests,1);assert.ok(screen.root.findByProps({testID:'training-result'}));assert.ok(textNode(screen.root,'Basic attack'));
 await act(async()=>button('Keep as test A').props.onPress());
 const tonic=screen.root.findAllByType('FilterChipV2').find(x=>x.props.label==='VIGOR_TONIC');assert.ok(tonic);await act(async()=>tonic.props.onPress());await act(async()=>button('Start test').props.onPress());assert.equal(requests,2);assert.ok(screen.root.findAllByType('Text').some(x=>String(x.props.children).includes('Compare with A')));
 assert.equal(JSON.stringify(state),before);await act(async()=>screen.unmount());console.log('PASS mounted Training Grounds: explicit development opt-in, dummy top hero bottom, disabled support, current owned tonic request, actual result and comparison, no save mutation');
})().catch(e=>{console.error(e);process.exitCode=1;});
