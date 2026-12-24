// Composed texts, joined parts and content names: everything a screen passes to contentText or gapText.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const Module=require('node:module'),load=Module._load;
Module._load=function(id,...rest){return id.endsWith('/GameLanguageProvider')?{useGameLanguage:()=>'en'}:load.call(this,id,...rest);};
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);
const {SUPPORTED_LANGUAGES}=require('../src/i18n/languages.ts');
const {contentText,knownText}=require('../src/i18n/content-text.ts');
const {gapText,joinedParts}=require('../src/i18n/gap-fill.ts');
const others=SUPPORTED_LANGUAGES.filter(language=>language!=='en');
const show=(language,text)=>contentText(language,text).replace(/ /g,' ');
for(const text of ['+3% Attack','+5% Armor and +3% Max HP','Grade IV Attack Gem','Moss Fiber','1,900 Gold','Unwritten sentence for nobody.'])assert.equal(contentText('en',text),text,'English stays the source');
for(const language of others){
 for(const text of ['+3% Attack','+5% Armor · +3% Max HP','Moss Fiber'])assert.notEqual(show(language,text),text,language+' has no translation: '+text);
 assert.equal(show(language,'Unwritten sentence for nobody.'),'Unwritten sentence for nobody.','an unknown text stays readable');
 assert.equal(knownText(language,'Unwritten sentence for nobody.'),undefined);
 // Row, screen catalog and content text agree on the same answer, however the text is reached.
 assert.equal(gapText(language,'+3% Attack'),knownText(language,'+3% Attack'));
}
assert.match(show('de','+3% Attack'),/^\+3 ?% Angriff$/);
assert.equal(show('tr','+3% Attack'),'+%3 Saldırı');
assert.equal(show('nl','+3% Attack'),'+3% Aanval');
assert.match(show('de','+2.5% Armor'),/^\+2,5 ?% Rüstung$/,'the decimal sign follows the language');
assert.deepEqual(joinedParts('Bondstone · Lv 8'),['Bondstone','Lv 8']);
assert.deepEqual(joinedParts('3× Iron Bar'),['Iron Bar']);
assert.deepEqual(joinedParts('Iron Bar ×3'),['Iron Bar']);
assert.equal(joinedParts('+3% normal material yield from this enemy family.'),undefined,'a sentence is not a number with a label');
assert.equal(show('de','Moss Fiber ×3'),show('de','Moss Fiber')+' ×3');
assert.equal(show('es','3× Moss Fiber'),'3× '+show('es','Moss Fiber'));
assert.equal(contentText('de',undefined),'','no text, nothing shown');
console.log('PASS: composed texts are translated for '+others.length+' languages');
