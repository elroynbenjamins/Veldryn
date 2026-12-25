'use strict';
// Every text the Player Market can show, in all ten languages.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const LANGUAGES=['de','es','nl','it','fr','ru','tr','id','pt'];
const loaded={exports:{}};
new Function('module','exports','require',ts.transpileModule(read('src/i18n/market-text.ts'),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(loaded,loaded.exports,name=>
 name==='./translator'?{interpolateTranslation:(text,params)=>text.replace(/\{(\w+)\}/g,(whole,key)=>params[key]===undefined?whole:String(params[key]))}
 :name==='./recent-screens'?{recentScreenText:(_language,source)=>'shared:'+source}:assert.fail('unexpected import '+name));
const {MARKET_TEXT_ROWS:rows,marketText}=loaded.exports;
const shared=fs.readdirSync(path.join(__dirname,'../src/i18n')).filter(name=>name.endsWith('.ts')&&name!=='market-text.ts').map(name=>read('src/i18n/'+name)).join('\n');
const screens=['MarketHubScreen','MarketScreen','MarketGearScreen','MarketInboxPanel','MarketBuyPopup'].map(name=>read('src/screens/'+name+'.tsx'));
const literal=/'((?:[^'\\\n]|\\.)*)'/g,clean=text=>text.replace(/\\'/g,"'");
const used=new Set();
for(const screen of screens){
 // Anything inside a(...) is shown to the player, both sides of a condition included.
 for(let at=screen.search(/\ba\(/);at>=0;){
  let depth=0,end=at+1,quote=false;
  for(;end<screen.length;end++){const c=screen[end];
   if(quote){if(c==='\\')end++;else if(c==="'")quote=false;continue;}
   if(c==="'")quote=true;else if('({['.includes(c))depth++;else if(')}]'.includes(c)&&--depth===0)break;else if(c===','&&depth===1)break;}
  // A word after === is compared with, not shown.
  for(const found of screen.slice(at,end).replace(/===\s*'[^']*'/g,'').matchAll(literal))used.add(clean(found[1]));
  const next=screen.slice(at+2).search(/\ba\(/);at=next<0?-1:at+2+next;
 }
 for(const label of screen.matchAll(/\b(?:label|shut|detail|note|reason|title):\s*'((?:[^'\\\n]|\\.)*)'/g))used.add(clean(label[1]));
}
const client=read('src/online/market.ts'),from=client.indexOf('MARKET_ERROR_COPY');
for(const found of client.slice(from,client.indexOf('};',from)).matchAll(/:\s*'((?:[^'\\\n]|\\.)*)'/g))used.add(clean(found[1]));
const slots=screens[2].match(/SLOT_LABEL[^{]*\{([^}]*)\}/)[1];
for(const found of slots.matchAll(literal))used.add(clean(found[1]));
for(const rarity of ['Common','Uncommon','Rare','Epic','Mythic','Legendary'])used.add(rarity);

test('every Market text and every server answer is translated',()=>{
 assert.ok(used.size>150,'the reader above still finds the texts: '+used.size);
 const words=[...used].filter(text=>/[A-Za-z]{3}/.test(text));
 assert.deepEqual(words.filter(text=>!Object.hasOwn(rows,text)&&!shared.includes(JSON.stringify(text)+':')&&!shared.includes("'"+text+"':")),[]);
});
test('each row has nine translations with the same values in them, and none is left in English',()=>{
 // Words that are the same in that language.
 const same={Slot:['nl','it','id'],'1 gem':['id'],Amulet:['nl','id'],Ring:['de','nl'],Cape:['nl','fr'],Rare:['fr'],Gold:['de','id'],Total:['es','fr','id','pt'],Simple:['es','fr'],'{gold} Gold':['de','id'],'{label}, {reason}':LANGUAGES};
 for(const [source,row] of Object.entries(rows)){
  assert.equal(row.length,LANGUAGES.length,source);
  row.forEach((text,index)=>{
   assert.ok(text.trim(),source+' '+LANGUAGES[index]);
   assert.deepEqual((text.match(/\{\w+\}/g)??[]).sort(),(source.match(/\{\w+\}/g)??[]).sort(),source+' '+LANGUAGES[index]);
   if(text===source)assert.ok(same[source]?.includes(LANGUAGES[index]),'left in English: '+source+' '+LANGUAGES[index]);
  });
 }
});
test('a text is filled in, falls back to the shared catalogs, and stays English in English',()=>{
 assert.equal(marketText('de','Buy {units} for {gold} Gold',{units:'5',gold:'1.000'}),'5 für 1.000 Gold kaufen');
 assert.equal(marketText('ru','Chest'),'Нагрудник');
 assert.equal(marketText('en','Chest'),'Chest');
 assert.equal(marketText('fr','Purchased'),'shared:Purchased');
 assert.equal(marketText('en','Sort'),'Sort');
 assert.equal(marketText('nl','Sort'),'Sorteren');
 assert.equal(marketText('zh','Slot'),'栏位');
 assert.equal(marketText('zh','Class'),'职业');
});

test('Market V27 quote amounts and V28 sort labels use typed localization coverage',()=>{
 for(const screen of [screens[2],screens[4]])assert.doesNotMatch(screen,/\{n\([^{}\n]+\)\}\s+Gold\b/);
 const central={exports:{}};
 new Function('module','exports',ts.transpileModule(read('src/i18n/zh/rows-6.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(central,central.exports);
 for(const key of ['Highest price','Highest rarity','Newest listings','Oldest listings','Update the app to trade with the current Market fees.']){
  assert.notEqual(marketText('zh',key),key);
  assert.equal(central.exports.ZH_ROWS_6[key],marketText('zh',key));
 }
});
