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
const mod={exports:{}};new Function('exports','module','localizeGameplay',data)(mod.exports,mod,(_,value)=>value);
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
console.log(`party events localization: ok (${Object.keys(rows).length} texts, 9 translations each)`);
