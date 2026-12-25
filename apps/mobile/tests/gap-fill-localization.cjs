// The gap rows only step in where a screen's own catalog has no translation.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
const {SUPPORTED_LANGUAGES}=require('../src/i18n/languages.ts');
const {gapText}=require('../src/i18n/gap-fill.ts');
const {createTranslator,fillGap}=require('../src/i18n/translator.ts');
const placeholders=text=>[...text.matchAll(/\{\w+\}/g)].map(match=>match[0]).sort().join();
let rows=0;
for(const language of SUPPORTED_LANGUAGES.filter(code=>code!=='en')){
 // Chinese keeps its whole pack in one place: src/i18n/zh.ts.
 const catalog=language==='zh'?require('../src/i18n/zh.ts').ZH_ROWS:require(path.join(__dirname,'../src/i18n/gap-rows',language+'.ts'))[language.toUpperCase()+'_GAP_ROWS'];
 for(const [source,translated] of Object.entries(catalog)){
  rows++;
  assert.ok(translated.trim(),language+' is empty: '+source);
  assert.equal(placeholders(translated),placeholders(source),language+' placeholders: '+source);
  assert.equal(gapText(language,source),translated);
 }
}
assert.equal(gapText('en','Transfer leadership'),undefined);
assert.equal(gapText('nl','toString'),undefined);
const own=createTranslator({en:{a:'Transfer leadership',b:'Transfer leadership'},nl:{a:'Eigen tekst'}});
assert.equal(own('nl','a'),'Eigen tekst','a catalog translation wins');
assert.equal(own('nl','b'),gapText('nl','Transfer leadership'));
assert.notEqual(own('nl','b'),'Transfer leadership');
assert.equal(own('en','b'),'Transfer leadership');
assert.equal(fillGap('nl','Transfer leadership','Eigen tekst'),'Eigen tekst');
console.log('PASS: '+rows+' gap translations keep placeholders and never override a screen catalog');
