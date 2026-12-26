const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('../node_modules/typescript');
const root=path.resolve(__dirname,'../src');
const cache=new Map();
function load(relative){
 const filename=path.resolve(root,relative);
 if(cache.has(filename))return cache.get(filename);
 const source=fs.readFileSync(filename,'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};cache.set(filename,exports);
 const localRequire=id=>load(path.relative(root,path.resolve(path.dirname(filename),id+'.ts')));
 vm.runInNewContext('(function(exports,require){'+code+'\n})',{console})(exports,localRequire);
 return exports;
}
const {accountCatalogs,accountTranslationRows,accountT,accountText,accountError,accountDuration}=load('i18n/account.ts');
const {recentScreenTranslationRows,recentScreenText}=load('i18n/recent-screens.ts');
const {earlyLocaleText}=load('i18n/early-locales.ts');
const languages=['en','de','es','nl','it','fr'];
const placeholders=text=>Array.from(text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g),m=>m[1]).sort();
const keys=Object.keys(accountTranslationRows);
for(const language of languages){
 assert.deepEqual(Object.keys(accountCatalogs[language]).sort(),keys.slice().sort(),language+' keys');
 for(const [key,row] of Object.entries(accountTranslationRows)){
  assert.equal(row.length,6,key+' row');
  assert.equal(row[0],key,key+' English source');
  assert.ok(accountCatalogs[language][key].trim(),language+' empty '+key);
  assert.deepEqual(placeholders(accountCatalogs[language][key]),placeholders(key),language+' placeholders '+key);
  const params=Object.fromEntries(placeholders(key).map(name=>[name,'VALUE_'+name]));
  const output=accountT(language,key,params);
  for(const value of Object.values(params))assert.ok(output.includes(value),language+' interpolation '+key);
 }
 const name='Home <&> {count} $1';
 assert.ok(accountT(language,'Signed in as {identity}.',{identity:name}).includes(name));
 assert.ok(accountT(language,'Type {confirmation} to unlock the delete actions.',{confirmation:'DELETE '+name}).includes('DELETE '+name));
 assert.equal(accountText(language,'Fallen Knight'),'Fallen Knight');
 assert.equal(accountText(language,'VIP + VIP+'),'VIP + VIP+');
 assert.equal(accountText(language,'9,99 EUR'),'9,99 EUR');
 assert.equal(accountText(language,'Unknown {name} has {count} charges',{name:'Novus',count:2}),'Unknown Novus has 2 charges',language+' uncatalogued placeholders');
 assert.equal(accountText(language,'Unknown {name} has {count} charges'),'Unknown {name} has {count} charges',language+' no invented values');
}
for(const text of [
 '+1 saved loadout','+2 hours offline reserve',
 '+2h · +10% Gathering Yield','+10% Crafting / Processing Output',
 'Collection · Maximum HP','Equipment Forge · Unlock character slot #2',
 '1 reward stack is waiting. Move them before the 72-hour hold expires.',
 'Only 1 carried food portion remains. Withdraw cooked food before a long hunt; auto-eat only uses Inventory.',
 'Reach character level 25 · 1 level remaining. Keep collecting combat rewards and improving your gear.',
 'Complete First Blood, First Skill.','Reach Level 20 and complete Place Among Guilds.',
 'Step 1/3','Gather 4× Copper Ore',
]){
 assert.notEqual(accountText('es',text),text,'runtime source untranslated: '+text);
}
assert.ok(accountText('de','Banked +2h Gathering Yield on Home.').endsWith('Home gespeichert.'));
assert.equal(accountError('de','unknown backend detail'),accountT('de','The request could not be completed. Please try again.'));
assert.equal(accountError('de','Enter a valid email address.'),accountT('de','Enter a valid email address.'));
assert.equal(accountDuration('de',3661),'1 Std. 1 Min.');
assert.equal(accountDuration('nl',-1),'0 s');
for(const language of ['de','es','nl','it','fr','ru','tr'])for(const english of ['Memberships','New purchases are not available in this iOS test build. Your existing account benefits remain active.']){
 assert.notEqual(accountText(language,english),english,language+' untranslated iOS membership message');
}
const guides=load('core/onboarding.ts').GAME_GUIDE;
for(const guide of guides)for(const field of ['title','summary','unlockHint'])assert.notEqual(accountText('es',guide[field]),guide[field],guide.id+' '+field);
// Revised guide summaries/hints share the seven-locale contextual guide catalogs.
for(const language of ['de','es','nl','it','fr','ru','tr']){
 for(const source of ["Reach Level 10 to explore Solo/NPC dungeons; Combat Power is advisory in Solo.",'Recover Holy Water, train Faith and choose one active blessing per category.','Find a Guild, follow weekly Quests and Projects in Activities, and review shared upgrades in Progression.'])assert.notEqual(accountText(language,source),source,language+' untranslated revised guide copy');
 assert.equal(accountText(language,"Reach Level 10 to explore Solo/NPC dungeons; Combat Power is advisory in Solo."),load('i18n/dungeon-home-guide.ts').dungeonGuideText(language,"Reach Level 10 to explore Solo/NPC dungeons; Combat Power is advisory in Solo."));
}
const records=load('core/personal-records-v43.ts').PERSONAL_RECORDS_V43;
for(const record of records)for(const field of ['label','description'])assert.notEqual(accountText('es',record[field]),record[field],record.id+' '+field);
const bonuses=load('content/commerce-products.ts').COMMERCE_PRODUCT_BONUSES;
for(const value of Object.values(bonuses))for(const text of [value.note,...value.items])assert.notEqual(accountText('es',text),text,'commerce '+text);
const {germanCommerceRows,commerceDisplayText}=load('i18n/commerce-display-de.ts');
const {gapText}=load('i18n/gap-fill.ts');
for(const [source,translated] of Object.entries(germanCommerceRows)){
 assert.ok(translated.trim(),source+' German shop text');
 assert.deepEqual(placeholders(translated),placeholders(source),source+' shop placeholders');
 for(const language of ['en','es','nl','it','fr','ru','tr'])assert.equal(commerceDisplayText(language,source),gapText(language,source)??source,language+' commerce copy parity');
}
for(const product of load('content/commerce-products.ts').COMMERCE_PRODUCTS){
 assert.notEqual(commerceDisplayText('de',product.description),product.description,product.id+' German description');
 assert.equal(commerceDisplayText('de',product.name),product.name,product.id+' canonical product name');
}
assert.equal(commerceDisplayText('de','9,99 EUR'),'9,99 EUR');
assert.equal(commerceDisplayText('de','View {name} benefits',{name:'VIP+'}),'VIP+-Vorteile ansehen');
assert.equal(commerceDisplayText('de','{count} benefits',{count:6}),'6 Vorteile');
assert.equal(accountText('de','Restored {count} Google Play purchases.',{count:3}),'Google-Play-Käufe wiederhergestellt: 3.');
const files=["components/PlayerBadgeSettings.tsx","screens/DailySuppliesScreen.tsx","screens/HomeScreen.tsx","screens/AccountBonusesScreen.tsx","screens/SettingsScreen.tsx","components/CommerceProductRow.tsx","screens/MoreScreen.tsx","components/CommerceCatalog.tsx","screens/ActivityOverviewScreen.tsx","components/SaveTransferPanel.tsx","components/OnlineAccountPanel.tsx","components/AccountWelcomeScreen.tsx","components/DailySuppliesSummary.tsx","components/NewUnlocksPanel.tsx","components/SettingToggle.tsx","components/HomeSessionOverview.tsx","components/GuideTopicModal.tsx","components/PersonalRecordsPanel.tsx","components/GooglePlayCommercePanel.tsx","components/GameGuidePanel.tsx"];
let displayCalls=0;
const technical=new Set(['source','productId','kind','mode','type','tone','name','accessibilityRole','keyboardType','autoComplete','autoCapitalize','presentation']);
for(const relative of files){
 const source=fs.readFileSync(path.join(root,relative),'utf8');
 const tree=ts.createSourceFile(relative,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(tree.parseDiagnostics.length,0,relative+' parses');
 function visit(node){
  if(ts.isCallExpression(node)&&node.expression.getText(tree)==='a'){
   displayCalls++;
   if(ts.isStringLiteral(node.arguments[0]))assert.ok(Object.hasOwn(accountTranslationRows,node.arguments[0].text)||Object.hasOwn(recentScreenTranslationRows,node.arguments[0].text),relative+' missing '+node.arguments[0].text);
  }
  if(ts.isJsxAttribute(node)&&technical.has(node.name.getText(tree)))assert.ok(!/\ba\(/.test(node.initializer?.getText(tree)||''),relative+' translated technical '+node.name.getText(tree));
  ts.forEachChild(node,visit);
 }
 visit(tree);
}
const more=fs.readFileSync(path.join(root,'screens/MoreScreen.tsx'),'utf8');
const attentionOrderMatch=more.match(/const attentionPriority:MoreDestination\[\]=\[([^\]]+)\];/);
assert.ok(attentionOrderMatch,'More screen must define the attention navigation order');
const attentionOrder=[...attentionOrderMatch[1].matchAll(/'([^']+)'/g)].map(match=>match[1]);
assert.equal(new Set(attentionOrder).size,attentionOrder.length,'Attention navigation cannot repeat a destination');
for(const destination of ['NewUnlocks','Quests','DailySupplies','Companions','Party','Friends','Guild']){
 assert.ok(attentionOrder.includes(destination),'Account attention order must include '+destination);
}

// Russian/Turkish coverage for the frequently used dashboard, roster and bonuses.
// Scan actual call sites so future copy edits cannot silently revert to English.
let earlyScreenKeys=0;
for(const relative of ['screens/HomeScreen.tsx','screens/ActivityOverviewScreen.tsx','screens/AccountBonusesScreen.tsx','components/HomeSessionOverview.tsx','components/HomeAdventureHeader.tsx']){
 const source=fs.readFileSync(path.join(root,relative),'utf8');
 const tree=ts.createSourceFile(relative,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(tree.parseDiagnostics.length,0,relative+' parses');
 function visit(node){
  if(ts.isCallExpression(node)&&node.expression.getText(tree)==='a'&&ts.isStringLiteral(node.arguments[0])){
   const english=node.arguments[0].text;
   const params=Object.fromEntries(placeholders(english).map(name=>[name,'VALUE_'+name]));
   for(const language of ['ru','tr']){
    const recent=Object.hasOwn(recentScreenTranslationRows,english)
      ?recentScreenTranslationRows[english][language==='ru'?5:6]:undefined;
    const reviewed=recent??earlyLocaleText(language,english);
    assert.ok(reviewed&&reviewed.trim(),relative+' missing '+language+' for '+english);
    assert.deepEqual(placeholders(reviewed),placeholders(english),relative+' placeholders '+language+' '+english);
    const recentScreen=relative==='screens/HomeScreen.tsx'||relative==='components/HomeSessionOverview.tsx'||relative==='components/HomeAdventureHeader.tsx';
    const output=recentScreen?recentScreenText(language,english,params):accountText(language,english,params);
    assert.ok(output&&output.trim(),relative+' output '+language+' '+english);
    for(const value of Object.values(params))assert.ok(output.includes(value),relative+' interpolation '+language+' '+english);
   }
   earlyScreenKeys++;
  }
  ts.forEachChild(node,visit);
 }
 visit(tree);
}
assert.ok(earlyScreenKeys>=90,'dashboard/roster/bonus/home-card coverage');
assert.equal(accountText('de','Browse dungeons, prepare Echoes and join expeditions'),'Dungeons erkunden, Echos vorbereiten und Expeditionen beitreten');
assert.equal(accountText('ru','New update available'),'Доступно новое обновление');
assert.equal(accountText('tr','Codex'),'Rehber');
assert.ok(accountText('de','{count} Party updates',{count:3}).includes('3'),'More Party badge placeholders must survive translation');
assert.equal(accountText('de','Start main screen tour'),'Tour des Hauptbildschirms starten');
assert.equal(accountText('ru','Start main screen tour'),'Начать обзор главного экрана');
assert.equal(accountText('tr','Start main screen tour'),'Ana ekran turunu başlat');
assert.equal(accountText('ru','Delete character only'),'Только удалить персонажа');
assert.equal(accountText('tr','ACCOUNT SKILL'),'HESAP BEC.');
assert.equal(recentScreenText('ru','ACTIVITY QUEUE'),'ОЧЕРЕДЬ ЗАНЯТИЙ');
assert.equal(recentScreenText('tr','Your adventure'),'Maceran');
assert.equal(recentScreenText('ru','READY NOW'),'ГОТОВО СЕЙЧАС');
assert.equal(earlyLocaleText('ru','READY NOW'),'ГОТОВО К ИЗГОТОВЛЕНИЮ',
 'Crafting may retain the generic early Russian translation when it does not use the Home screen catalog');
assert.equal(recentScreenText('tr','READY NOW'),'ŞİMDİ HAZIR',
 'The Home screen must prefer its reviewed Turkish translation over a shared fallback');
console.log('RU/TR account screen coverage: '+earlyScreenKeys+' authored display calls.');

console.log('Account localization passed: '+keys.length+' keys x 6 languages; '+guides.length+' guides; '+records.length+' records; '+files.length+' owned files; '+displayCalls+' display calls.');

for(const key of ['Adventure','Social','Rewards & bonuses','Character & collection','Knowledge & account']){
 for(const language of ['ru','tr'])assert.notEqual(accountText(language,key),key,language+' module label '+key);
}
