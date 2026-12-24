const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('../node_modules/typescript');
require.extensions['.ts']=require.extensions['.tsx']=(module,filename)=>module._compile(
 ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);

const {PT_BR_ROWS,portuguese}=require('../src/i18n/pt-br.ts');
const {earlyLocaleText}=require('../src/i18n/early-locales.ts');
const {guildGuidePt}=require('../src/i18n/guild-guide-content-pt.ts');
const {guildGuideEs}=require('../src/i18n/guild-guide-content-es.ts');
const {recentScreenText}=require('../src/i18n/recent-screens.ts');
const {gemPouchText}=require('../src/i18n/gem-pouch-ui.ts');
const {guildBankUiText}=require('../src/i18n/guild-bank-ui.ts');

const placeholders=text=>[...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(match=>match[1]).sort();
const entries=Object.entries(PT_BR_ROWS);
assert.ok(entries.length>=11800,'Portuguese catalog shrank: '+entries.length);
for(const [english,translated] of entries){
 assert.ok(translated.trim(),'Empty Portuguese translation: '+english);
 assert.deepEqual(placeholders(translated),placeholders(english),'Placeholder mismatch: '+english);
}
assert.equal(portuguese('Unknown player text'),'Unknown player text','unknown text stays as written');
assert.equal(portuguese('constructor'),'constructor','prototype names are not catalog entries');
assert.equal(earlyLocaleText('pt','Unknown server detail'),undefined);
assert.notEqual(earlyLocaleText('pt','Combat Power'),undefined);
// Column-indexed tables have no Portuguese column; they must still resolve.
for(const [translator,key] of [[recentScreenText,'Continue'],[gemPouchText,Object.keys(PT_BR_ROWS).find(k=>k.startsWith('{count} selected gem'))],[guildBankUiText,'How Guild funding works']]){
 const result=translator('pt',key,{count:2});
 assert.equal(typeof result,'string');assert.notEqual(result,key,'Still English: '+key);
}
assert.deepEqual(Object.keys(guildGuidePt).sort(),Object.keys(guildGuideEs).sort());
for(const id of Object.keys(guildGuideEs))assert.equal(guildGuidePt[id][1].length,guildGuideEs[id][1].length,'guide topic count '+id);
console.log('PASS: '+entries.length+' Portuguese strings and '+Object.keys(guildGuidePt).length+' guild guide sections');
