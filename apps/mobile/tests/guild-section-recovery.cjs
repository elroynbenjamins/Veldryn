const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const source=fs.readFileSync(path.join(__dirname,'../src/components/GuildErrorBoundary.tsx'),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const native={Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',View:'View',StyleSheet:{create:x=>x}};
const sandbox={exports:{},__DEV__:false,require:name=>name==='react'?React:name==='react-native'?native:name==='../i18n/GameLanguageProvider'?{useGameLanguage:()=>'en'}:name==='../i18n/screen-copy-b'?{textB:(_language,source)=>source}:require(name)};
vm.runInNewContext(code,sandbox);
const Boundary=sandbox.exports.GuildErrorBoundary;
(async()=>{
 let broken=true,home=0,tree;
 function Child(){if(broken)throw Error('test failure');return React.createElement('Text',null,'Raid content')}
 const render=key=>React.createElement(React.Fragment,null,React.createElement('Text',null,'Navigation'),React.createElement(Boundary,{inline:true,key,onHome:()=>home++},React.createElement(Child)));
 const log=console.error;console.error=()=>{};
 try{
  await act(async()=>{tree=create(render('raid'))});
  const visible=()=>tree.root.findAllByType('Text').map(node=>node.children.join(' '));
  assert.ok(visible().includes('Navigation'));assert.ok(visible().includes('Guild section could not load'));
  assert.equal(tree.root.findAllByType('ScrollView').length,0,'Inline error does not nest a scroll view');
  const press=label=>tree.root.findAllByType('Pressable').find(node=>node.findByType('Text').children.join(' ')===label).props.onPress;
  await act(async()=>press('Guild Home')());assert.equal(home,1);
  broken=false;await act(async()=>press('Retry')());assert.ok(visible().includes('Raid content'));
  broken=true;await act(async()=>tree.update(render('bank')));assert.ok(visible().includes('Guild section could not load'));
  broken=false;await act(async()=>tree.update(render('home')));assert.ok(visible().includes('Raid content'),'New section resets boundary failure');
  console.log('PASS guild section recovery, retained navigation and retry');
 }finally{if(tree)await act(async()=>tree.unmount());console.error=log}
})().catch(error=>{console.error(error);process.exitCode=1});
