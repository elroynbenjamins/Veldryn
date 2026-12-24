const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);

const i18n=path.resolve(__dirname,'../src/i18n');
const placeholders=text=>[...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(match=>match[1]).sort();
let count=0;
for(const file of fs.readdirSync(i18n).filter(name=>/^screen-copy-.+\.ts$/.test(name))){
 for(const [name,rows] of Object.entries(require(path.join(i18n,file)))){
  if(typeof rows!=='object')continue;
  for(const [english,row] of Object.entries(rows)){
   assert.equal(row.length,9,file+' '+name+': expected nine translations for '+english);
   for(const translated of row){
    assert.ok(typeof translated==='string'&&translated.trim(),file+': empty translation for '+english);
    assert.deepEqual(placeholders(translated),placeholders(english),file+': placeholder mismatch for '+english);
   }
   count++;
  }
 }
}
const {createScreenCopy}=require('../src/i18n/screen-copy.ts');
const text=createScreenCopy({'Gap {count}':['de {count}','es {count}','nl {count}','it {count}','fr {count}','ru {count}','tr {count}','id {count}','pt {count}']});
assert.equal(text('en','Gap {count}',{count:2}),'Gap 2');
assert.equal(text('de','Gap {count}',{count:2}),'de 2');
assert.equal(text('pt','Gap {count}',{count:2}),'pt 2');
assert.equal(text('fr','Unknown server text'),'Unknown server text');
console.log('PASS: '+count+' screen copy rows in nine languages');
const {RUSSIAN_GAP_ROWS}=require('../src/i18n/russian-gap-rows.ts');
for(const [english,russian] of Object.entries(RUSSIAN_GAP_ROWS)){
 assert.ok(russian.trim(),'Empty Russian gap translation: '+english);
 assert.deepEqual(placeholders(russian),placeholders(english),'Russian gap placeholder mismatch: '+english);
}
console.log('PASS: '+Object.keys(RUSSIAN_GAP_ROWS).length+' Russian gap rows');
