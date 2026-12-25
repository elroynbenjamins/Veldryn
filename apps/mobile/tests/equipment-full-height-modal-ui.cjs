const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const React=require('react');
const {act,create}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const src=relative=>fs.readFileSync(path.resolve(__dirname,'../src',relative),'utf8');
function load(relative,mocks){
 const module={exports:{}};
 const js=ts.transpileModule(src(relative),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{module,exports:module.exports,require:name=>{if(name in mocks)return mocks[name];throw Error('Unexpected import '+name);}});
 return module.exports;
}
test('Only opt-in equipment sheets fill safe-area height and retain scrollable controls',async()=>{
 const realSafeArea=load('components/modal-safe-area.ts',{});
 const native={View:'View',Text:'Text',Pressable:'Pressable',Modal:'Modal',KeyboardAvoidingView:'KeyboardAvoidingView',
  Dimensions:{get:()=>({height:840})},Keyboard:{metrics:()=>undefined,addListener:()=>({remove(){}})},
  Platform:{OS:'ios'},StyleSheet:{create:x=>x,absoluteFill:{}},useWindowDimensions:()=>({height:840,width:390,fontScale:1})};
 const {GameModalSurface}=load('components/GameModalSurface.tsx',{
  react:React,'react/jsx-runtime':require('react/jsx-runtime'),'react-native':native,
  'react-native-safe-area-context':{SafeAreaProvider:'SafeAreaProvider',useSafeAreaFrame:()=>({y:0,height:840}),useSafeAreaInsets:()=>({top:47,bottom:34})},
  '../theme/theme':{radii:{lg:14},spacing:{sm:8,md:12,lg:16},typography:{}},
  '../theme/ThemeContext':{useGameTheme:()=>({})},'../i18n/GameLanguageProvider':{useGameLanguage:()=> 'en'},
  '../i18n/shared':{sharedText:(_,value)=>value},'./ScreenTransition':{useSystemReduceMotion:()=>false},
  './modal-safe-area':realSafeArea,'../theme/gameplay-identity-v2':{gameplayAccentV2:()=> '#fff'},
 });
 let renderer,dismissed=0;
 const props={visible:true,onClose:()=>{},onDismiss:()=>dismissed++,surfaceStyle:{maxWidth:560,maxHeight:'88%'}};
 const render=async additional=>{await act(async()=>{const el=React.createElement(GameModalSurface,{...props,...additional},React.createElement('Text',null,'content'));if(renderer)renderer.update(el);else renderer=create(el);});};
 const flatten=style=>Object.assign({},...(Array.isArray(style)?style.filter(Boolean):[style]));
 const surface=()=>renderer.root.findAllByType('View').find(v=>v.props.accessibilityViewIsModal);
 const style=()=>flatten(surface().props.style);
 const backdrop=()=>renderer.root.findAllByType('View').map(v=>flatten(v.props.style)).find(s=>s.paddingTop===47&&s.paddingBottom!==undefined);
 try{
  await render({fillSafeArea:true});
  assert.equal(style().flex,1);assert.equal(style().maxHeight,'100%');assert.equal(style().minHeight,0);assert.equal(style().maxWidth,560,'Tablet width cap stays intact');
  assert.equal(backdrop().paddingBottom,34,'Home indicator clearance remains outside the sheet');
  assert.equal(renderer.root.findByType('KeyboardAvoidingView').props.behavior,'padding');
  assert.equal(renderer.root.findByType('KeyboardAvoidingView').props.keyboardVerticalOffset,47);
  assert.equal(renderer.root.findByType('Modal').props.transparent,true,'Keep native transparent sheet presentation');
  renderer.root.findByType('Modal').props.onDismiss();assert.equal(dismissed,1);
  assert.equal(renderer.root.findAllByType('View').some(v=>flatten(v.props.style).width===42),false,'Full height has no misleading drag handle');
  await render({});
  assert.equal(style().maxHeight,'88%');assert.notEqual(style().flex,1,'Ordinary sheets do not become full-height');
  assert.equal(renderer.root.findAllByType('View').some(v=>flatten(v.props.style).width===42),true,'Ordinary sheet keeps its handle');
  await render({presentation:'dialog',fillSafeArea:true});assert.notEqual(style().flex,1,'The opt-in does not modify dialogs');
  native.Platform.OS='android';native.Keyboard.metrics=()=>({screenY:500});
  await render({fillSafeArea:true,visible:false});await render({fillSafeArea:true,visible:true});
  assert.equal(backdrop().paddingBottom,340,'Android IME overlap is used instead of adding it to the native bottom inset');
 }finally{if(renderer)await act(async()=>renderer.unmount());}
});
test('Equipment entrypoints use safe-area height while non-gear and unrelated sheets retain compact sizing',()=>{
 const character=src('screens/CharacterScreen.tsx'),inspect=src('components/ItemQuickInspect.tsx'),compare=src('components/EquipmentPreview.tsx'),chooser=src('components/EquipmentSlotPicker.tsx');
 assert.equal((character.match(/fillSafeArea/g)||[]).length,1);
 assert.ok(character.includes('<GameModalSurface visible={showInspector} fillSafeArea')&&character.includes('onDismiss={finishInspectorHandoff}'));
 assert.ok(character.includes('inspectorScroll:{flex:1,minHeight:0}')&&character.includes('inspectorFooter:{flexShrink:0'));
 assert.ok(character.includes('{scrollInspectorActions?inspectorActions:null}')&&character.includes('</ScrollView>{!scrollInspectorActions?<View style={s.inspectorFooter}>{inspectorActions}</View>:null}'),'Actions stick to footer normally but scroll in constrained windows');
 assert.ok(character.includes('scrollInspectorActions=equipmentModalActionsNeedScroll('));
 assert.ok(inspect.includes("fullHeightGear=item.type==='gear'")&&inspect.includes('fillSafeArea={fullHeightGear}')&&inspect.includes('scrollWholeSheet=fullHeightGear?equipmentModalActionsNeedScroll(')&&inspect.includes('fullHeightGear&&s.fullHeightGearScroll'));
 assert.ok(inspect.includes("sheet:{maxHeight:'88%'")&&inspect.includes('scroll:{maxHeight:520')&&inspect.includes('{scrollWholeSheet?footer:null}')&&inspect.includes('{!scrollWholeSheet?footer:null}'),'Non-gear caps and all actions are retained');
 assert.ok(compare.includes('<GameModalSurface visible fillSafeArea onClose=')&&compare.includes('<GameModalSurface visible fillSafeArea reduceMotion=')&&!compare.includes('height*.89'));
 assert.ok(compare.includes('scrollWithActions=equipmentModalActionsNeedScroll(')&&compare.includes('scroll:{flex:1,minHeight:0}')&&compare.includes('{scrollWithActions?footer:null}')&&compare.includes('{!scrollWithActions?footer:null}'));
 assert.ok(chooser.includes('<GameModalSurface visible fillSafeArea onClose={close}')&&chooser.includes('scroll:{flex:1,minHeight:0}')&&!chooser.includes('height*.82'));
 for(const source of [inspect,compare,chooser])assert.ok(/maxWidth:5[36]0/.test(source),'Retain a bounded tablet modal width');
});
