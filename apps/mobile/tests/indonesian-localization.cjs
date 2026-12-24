const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);

const {SUPPORTED_LANGUAGES,LANGUAGE_NAMES}=require('../src/i18n/languages.ts');
const {indonesianText,idCopy}=require('../src/i18n/indonesian.ts');
const {earlyLocaleText}=require('../src/i18n/early-locales.ts');
const {createTranslator}=require('../src/i18n/translator.ts');

assert.ok(SUPPORTED_LANGUAGES.includes('id'));
assert.equal(LANGUAGE_NAMES.id,'Bahasa Indonesia');

const placeholders=text=>[...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(match=>match[1]).sort();
const i18n=path.resolve(__dirname,'../src/i18n');
const seen=new Set();
for(const file of fs.readdirSync(i18n).filter(name=>/^indonesian-rows-\d+\.ts$/.test(name))){
 for(const rows of Object.values(require(path.join(i18n,file)))){
  for(const [english,indonesian] of Object.entries(rows)){
   assert.ok(!seen.has(english),'Duplicate Indonesian key: '+english);seen.add(english);
   assert.ok(indonesian.trim(),'Empty Indonesian translation: '+english);
   assert.deepEqual(placeholders(indonesian),placeholders(english),'Placeholder mismatch: '+english);
  }
 }
}
assert.ok(seen.size>=8000,'Indonesian dictionary lost a large block of rows: '+seen.size);

assert.equal(earlyLocaleText('id','Combat Power'),'Kekuatan Tempur');
assert.equal(indonesianText('Unknown player or server text'),undefined);
assert.equal(createTranslator({en:{a:'Unknown {count}'}})('id','a',{count:2}),'Unknown 2','Unknown text falls back to English');
assert.deepEqual(idCopy({key:'STABLE_ID',list:['Combat Power']}),{key:'STABLE_ID',list:['Kekuatan Tempur']});
console.log('PASS: Indonesian localization ('+seen.size+' strings)');
