const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(
 fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}
).outputText,file);
const {gemPouchUiRows,gemPouchText}=require('../src/i18n/gem-pouch-ui.ts');
const {SUPPORTED_LANGUAGES:ALL_LANGUAGES}=require('../src/i18n/languages.ts'),SUPPORTED_LANGUAGES=ALL_LANGUAGES.filter(l=>l!=='id'); // dictionary locale: indonesian-localization.cjs
const languages=['en','de','es','nl','it','fr','ru','tr'];
assert.deepEqual(SUPPORTED_LANGUAGES.filter(l=>l!=='pt'&&l!=='zh'),languages);
const keys=Object.keys(gemPouchUiRows);
assert.ok(keys.length>=67,'original Gem Pouch templates and the complete gem-roll glossary must remain available');
for(const key of [
 'POSSIBLE SOCKET ROLL','AFTER REFINING','Maximum roll','Reroll unavailable','Roll quality',
 'One of nine equally likely rolls. Higher rolls give stronger bonuses.',
 'One duplicate gem is consumed; the higher roll is kept.',
 'The old gem returns to storage without its socket roll.',
 'Returned to Gem Pouch or available storage.',
]){
 assert.ok(Object.hasOwn(gemPouchUiRows,key),'missing localized grindstone mechanic: '+key);
}
const placeholders=s=>[...s.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g)].map(m=>m[1]).sort();
for(const key of keys){
 const row=gemPouchUiRows[key];
 assert.equal(row.length,7,key+' must have DE/ES/NL/IT/FR/RU/TR');
 assert.equal(gemPouchText('en',key),key,'English remains canonical');
 for(const [i,language] of languages.slice(1).entries()){
  assert.ok(row[i].trim(),key+' missing '+language);
  assert.deepEqual(placeholders(row[i]),placeholders(key),key+' mismatched interpolations '+language);
  const values={used:4,capacity:30,name:'OPAQUE',count:3,level:7,gold:'123',grade:2,materials:'OPAQUE',xp:350,result:'OPAQUE',gems:6,jobs:2,dust:40,before:30,after:28,protected:1,owned:9,from:1,to:2,chance:70};
  const expected=row[i].replace(/\{(\w+)\}/g,(_,name)=>String(values[name]));
  assert.equal(gemPouchText(language,key,values),expected,key+' translation '+language);
 }
}
// Every caption of the batch quantity controls must be authored, not fall back to English.
for(const key of ['Refine','Refine ×{count}','Refine · G{grade}','Merge','Merge ×{count}','{gems} gems · {jobs} jobs','Merge gems ×{count}?','Start {count} merges','Sell','Sell ×{count} · {gold} Gold','each','Dismantle ×{count}','Dismantle {count} gems?','Dismantle {count}','Convert {count}× {name} into Gem Dust? This cannot be undone.','Unrefined — refine before socketing.','Enchanting Lv {level} required','Unfavorite and unlock first.']){
 assert.ok(Object.hasOwn(gemPouchUiRows,key),'missing localized batch control: '+key);
}
// No caption in the panel may be missing from the table: every p('…') literal must be authored.
const panel=fs.readFileSync(path.join(__dirname,'../src/components/GemPouchPanel.tsx'),'utf8');
for(const m of panel.matchAll(/\bp\(\s*(?:[^'"`()]*\?\s*)?'((?:[^'\\]|\\.)*)'(?:\s*:\s*'((?:[^'\\]|\\.)*)')?/g))for(const key of [m[1],m[2]])if(key)assert.ok(Object.hasOwn(gemPouchUiRows,key.replace(/\\'/g,"'")),'Gem Pouch caption without translations: '+key);
assert.equal(gemPouchText('tr','Unknown online gem message'),'Unknown online gem message','unknown server text unchanged');
const source=fs.readFileSync(path.join(__dirname,'../src/components/GemPouchPanel.tsx'),'utf8');
const anchors=[
 "gemPouchText(language,source,params)",
 "p('Gem Pouch')",
 "p('Tap a gem to inspect or manage it. Shared across characters; socketing and Enchanting use stored gems automatically.')",
 "p('Next: {count} slots'",
 "p('GEM POUCH · ACCOUNT STORAGE')",
 "p('★ Protected: remove Favorite and Lock before selling or dismantling.')",
 "p('Requires Lv {level} · {gold} Gold · {materials}'",
 "p('Sell gems from Gem Pouch?')",
 "p('Convert 1× {name} into Gem Dust? This cannot be undone.'",
 "p('Dismantle this gem?')",
 "localizedItemName(language,pendingSell.itemId)",
 "localizedItemName(language,pendingDismantle.itemId)",
];
for(const marker of anchors)assert.ok(source.includes(marker),'Gem Pouch UI missing '+marker);
for(const command of ["type:'gem_pouch_sell'","type:'gem_refine'","type:'gem_dismantle'"]){
 assert.ok(source.includes(command),'server-authoritative gem command must be preserved '+command);
}
assert.ok(source.includes('protectedGem||selectedItem.value<=0'),'protected gems must still block selling');
assert.ok(source.includes('onFavorite={onFavorite?()=>onFavorite(selectedStack.itemId):undefined}')&&source.includes('onLock={onLock?()=>onLock(selectedStack.itemId):undefined}'),'identity updates remain item-ID based through shared item header controls');
const parsed=ts.createSourceFile('GemPouchPanel.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
assert.equal(parsed.parseDiagnostics.length,0,'Gem Pouch JSX must parse');
console.log('PASS: '+keys.length+' Gem Pouch templates × 7 translations, including rolled-gem safety; preserved commands and fallback');
