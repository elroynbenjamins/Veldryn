/** Standalone mounted localization test: avoid concurrent React act() calls in the shared Party test wrapper. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ts=require('../node_modules/typescript'),root=path.resolve(__dirname,'..');
const {src:loadSource}=require('../../../tools/lib/app-source.cjs');
const actual=loadSource('i18n/party-events.ts').partyEventText;
// Mount the real counter UI at representative Chinese/German/NL locales.
// A synthetic discovered enemy gives deterministic hint choices; the actual
// localization resolver, interpolation, accessible labels and rendered text
// are used, not translation mocks.
const React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const counterFile=path.join(root,'src/components/party-event/PartyEventCounterHints.tsx');
const counterCode=ts.transpileModule(fs.readFileSync(counterFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const counterModule={exports:{}};
new Function('exports','module','require',counterCode)(counterModule.exports,counterModule,name=>{
 if(name==='react-native')return {Text:'Text',View:'View'};
 if(name==='react/jsx-runtime')return require(name);
 if(name.endsWith('party-event-counter-hints'))return {partyEventGuardCounterHint:()=>({advice:'Focus healers and interrupt their restoration casts.',characterName:'Synthetic',choices:[{type:'skill',name:'Interrupt',kind:'interrupt',state:'saved'},{type:'companion',name:'Lantern Wisp',kind:'interrupt',state:'unlocked'}]})};
 if(name.endsWith('PartyEventCombatCards'))return {partyEventCompanionName:x=>x};
 return {};
});
(async()=>{
 for(const language of ['zh','de','nl']){
  let surface;
  const gl=v=>actual(language,v);
  await act(async()=>{surface=create(React.createElement(counterModule.exports.PartyEventCounterHints,{enemy:{},members:[],details:true,s:{},gl,n:String}));});
  const words=surface.root.findAllByType('Text').map(node=>node.children.join('')).join('\n');
  const expected=gl('Counter: {advice}').replace('{advice}',gl('Focus healers and interrupt their restoration casts.'));
  assert.ok(words.includes(expected)&&words.includes(gl('In your saved setup'))&&words.includes(gl('Unlocked alternative')),language+' real counter hint copy');
  assert.ok(!words.includes('{advice}'),language+' unresolved interpolation');
  const labels=surface.root.findAllByType('View').map(node=>node.props.accessibilityLabel).filter(Boolean);
  assert.ok(labels.some(label=>label.includes(gl('In your saved setup'))),language+' accessible translated saved option');
  await act(async()=>surface.unmount());
 }
 console.log('PASS mounted localized Chinese/German/Dutch counter UI');
})().catch(error=>{console.error(error);process.exitCode=1;});
