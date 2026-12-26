/** Party Events in the ten languages: every text the screens can show has nine real translations that keep its
 * {placeholders}. The texts are read from the source, so a new sentence without a row fails here.
 * Runs with party-progress-localization.cjs. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
const root=path.resolve(__dirname,'..');
/** The rows are plain data at the top of the module: read them without loading React Native. */
const source=fs.readFileSync(path.join(root,'src/i18n/party-events.ts'),'utf8');
const data=ts.transpileModule(source.replace(/^import .*$/gm,'').replace(/^export function use[\s\S]*$/m,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const zh={};
for(const file of fs.readdirSync(path.join(root,'src/i18n/zh')).filter(file=>/^rows-\d+\.ts$/.test(file))){
 const rowData=ts.transpileModule(fs.readFileSync(path.join(root,'src/i18n/zh',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const rowModule={exports:{}};new Function('exports','module',rowData)(rowModule.exports,rowModule);
 for(const pack of Object.values(rowModule.exports))Object.assign(zh,pack);
}
const mod={exports:{}};new Function('exports','module','localizeGameplay','packRow',data)(mod.exports,mod,(_,value)=>value,(language,value)=>language==='zh'?zh[value]:undefined);
const {PARTY_EVENT_TRANSLATIONS:rows,PARTY_EVENT_TRANSLATION_LANGUAGES:languages,partyEventText}=mod.exports;
assert.deepEqual([...languages],['de','es','nl','it','fr','ru','tr','id','pt']);

const folder='src/components/party-event/';
const files=[...fs.readdirSync(path.join(root,folder)).filter(f=>/\.tsx?$/.test(f)).map(f=>folder+f),'src/content/party-event-content.ts','src/core/party-events-live.ts'];
const texts=new Map();
for(const file of files){
 const sf=ts.createSourceFile(file,fs.readFileSync(path.join(root,file),'utf8'),99,true,ts.ScriptKind.TSX);
 (function walk(node,shown){
  if(ts.isImportDeclaration(node)||ts.isTypeNode(node))return;
  const inside=shown||(ts.isPropertyAssignment(node)&&node.name.getText()==='unit')||(ts.isCallExpression(node)&&node.expression.getText()==='gl');
  if(ts.isStringLiteralLike(node)){
   const text=node.text,key=ts.isPropertyAssignment(node.parent)&&node.parent.name===node;
   /** In gl(a==='b'?…) the 'b' is a state, and in gl(of('b')) an argument: neither is shown. */
   const state=ts.isBinaryExpression(node.parent)||ts.isCallExpression(node.parent)&&node.parent.expression.getText()!=='gl';
   if(!key&&!(state&&/^[a-z_]+$/.test(text))&&text.trim()&&(inside||/[A-Z]|\s/.test(text))&&(inside||!/^[a-z_#%0-9.:/-]+$/.test(text))&&!/^#/.test(text)&&(inside||!/^[A-Z0-9_]+$/.test(text))&&/[A-Za-z]{2}/.test(text))texts.set(text,file);
  }
  ts.forEachChild(node,child=>walk(child,inside));
 })(sf,false);
}
/** In the code but never on the screen. */
const NOT_COPY=new Set(['finaleWord']);
const missing=[...texts].filter(([text])=>!rows[text]&&!NOT_COPY.has(text)).map(([text,file])=>file+': '+text);
assert.deepEqual(missing,[],'Party Event texts without translations');
assert.ok(texts.size>450,'The screens were read');

const fields=value=>[...value.matchAll(/\{(\w+)\}/g)].map(x=>x[1]).sort();
/** Words these languages really share with English. */
const same={};
for(const [text,row] of Object.entries(rows)){
 assert.equal(row.length,9,'Nine languages: '+text);
 row.forEach((value,at)=>{
  assert.ok(value.trim(),languages[at]+' is empty: '+text);
  assert.deepEqual(fields(value),fields(text),languages[at]+' placeholders: '+text);
  assert.ok(!/[—]/.test(value)||languages[at]==='ru',languages[at]+' uses an em dash: '+text);
  if(value===text&&text.split(' ').length>3)(same[languages[at]]??=[]).push(text);
  assert.equal(partyEventText(languages[at],text),value);
 });
 assert.equal(partyEventText('en',text),text);
}
assert.deepEqual(same,{},'Whole sentences left in English');
assert.equal(partyEventText('zh','Miss'),'未命中');
assert.equal(partyEventText('zh','View enemy details'),'查看敌人详情');
assert.equal(partyEventText('zh','Hide enemy details'),'隐藏敌人详情');
assert.equal(partyEventText('zh','Counter: {advice}'),'应对：{advice}');
assert.equal(partyEventText('zh','Selected by {name}'),'已由 {name} 选择');
assert.equal(partyEventText('zh','Refresh Party Event status before trying another test action.'),'请先刷新队伍活动状态，再尝试其他测试操作。');
assert.equal(zh['Party formation status changed. Refresh it.'],'队伍阵型状态已变化，请刷新。');
console.log(`party events localization: ok (${Object.keys(rows).length} texts, 9 translations each)`);

// The full gameplay fallback supplies transport errors from the canonical
// language packs. Do not count the coverage scanner alone as rendered proof.
const {src:loadSource}=require('../../../tools/lib/app-source.cjs');
const actual=loadSource('i18n/party-events.ts').partyEventText;
const transportMessages=[
 'Refresh Party Event status before trying another test action.',
 'Party formation status changed. Refresh it.',
 'Could not confirm Party formation action.',
];
for(const language of [...languages,'zh'])for(const sentence of transportMessages){
 const text=actual(language,sentence);
 assert.ok(text.trim()&&text!==sentence,language+' untranslated actual transport fallback '+sentence);
}
assert.equal(actual('zh','Counter: {advice}'),'应对：{advice}');
assert.equal(actual('zh','Selected by {name}').replace('{name}','Middy'),'已由 Middy 选择');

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
 console.log('PASS actual Party transport error fallback in all 10 languages and mounted localized Chinese/German/Dutch counter UI');
})().catch(error=>{console.error(error);process.exitCode=1;});
