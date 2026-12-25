// No server code, exception or database text may reach a player.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const Module=require('node:module'),load=Module._load;
Module._load=function(id,...rest){return id.endsWith('/GameLanguageProvider')?{useGameLanguage:()=>'en'}:load.call(this,id,...rest);};
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
const {SUPPORTED_LANGUAGES}=require('../src/i18n/languages.ts');
const {GAME_ERROR_CODES,gameErrorText,gameErrorSentence,playerSentence}=require('../src/i18n/game-error-text.ts');
const {contentText}=require('../src/i18n/content-text.ts');
const logged=[],warn=console.warn;console.warn=(...parts)=>logged.push(parts.join(' '));
const GENERIC='Action failed. Please try again.';
for(const [code,sentence] of Object.entries(GAME_ERROR_CODES)){
 assert.equal(code,code.toLowerCase(),'codes are compared in lower case: '+code);
 assert.ok(playerSentence(sentence),code+' must hold a sentence for players: '+sentence);
 assert.equal(gameErrorText('en',{message:code.toUpperCase()}),sentence);
}
const raw=['duplicate key value violates unique constraint "guilds_name_key"','TypeError: Cannot read properties of undefined (reading \'id\')','some_unknown_server_code','Unexpected token < in JSON at position 0','permission denied for table game_saves','Invalid combat snapshot','42P01'];
for(const language of SUPPORTED_LANGUAGES){
 const generic=contentText(language,GENERIC);
 if(language!=='en')assert.notEqual(generic,GENERIC,language+' needs the generic sentence');
 for(const error of raw){
  assert.equal(gameErrorText(language,new Error(error)),generic,language+' shows raw text: '+error);
  assert.equal(gameErrorSentence(error),undefined);
 }
 assert.equal(gameErrorText(language,undefined),generic);
 assert.equal(gameErrorText(language,{code:'missing_gold'}),contentText(language,'Not enough Gold.'));
 const once=gameErrorText(language,'missing_gold');
 assert.equal(gameErrorText(language,once),once,'a text that was already translated survives a second pass');
 assert.equal(gameErrorText(language,new TypeError('Failed to fetch')),gameErrorText(language,'network'));
 // An authored refusal without a translation yet is a clear generic sentence, never half English.
 assert.equal(gameErrorText(language,'Nobody has translated this refusal.'),language==='en'?'Nobody has translated this refusal.':generic);
}
for(const error of raw)assert.equal(logged.filter(line=>line.includes(error)).length,1,'the raw text is logged once: '+error);
console.warn=warn;
console.log('PASS: '+Object.keys(GAME_ERROR_CODES).length+' codes and every unknown error read as a sentence');
