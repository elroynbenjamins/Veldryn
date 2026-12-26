import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(path.join(root,'package.json'));
const ts=require('typescript');
const cache=new Map();
function load(filename){
  filename=path.resolve(filename);
  if(cache.has(filename))return cache.get(filename).exports;
  const module={exports:{}};cache.set(filename,module);
  const source=fs.readFileSync(filename,'utf8');
  const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const localRequire=id=>{
    if(!id.startsWith('.'))return require(id);
    const base=path.resolve(path.dirname(filename),id);
    const target=[base,base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(candidate=>fs.existsSync(candidate)&&fs.statSync(candidate).isFile());
    assert.ok(target,'Missing import '+id);return load(target);
  };
  new Function('require','module','exports',output)(localRequire,module,module.exports);
  return module.exports;
}
// Item names inside sentences come from the catalogs that content-text.ts registers, so those rows are read with the app loader.
const {src:appSource}=require('../../tools/lib/app-source.cjs');appSource('i18n/content-text.ts');
const {gameplayCatalogs,gameplayDomains,gameplayTranslate,localizeGameplay,useGameplayText}=load(path.join(root,'src/i18n/gameplay.ts'));

// Exact-source Winter Hearth text must reach the German gameplay presentation path.
for(const [source,german] of [['GUILD CHRISTMAS MARKET','GILDENWEIHNACHTSMARKT'],['Retry saved donation','Gespeicherte Spende erneut senden'],['Both tracks must reach the next milestone.','Beide Spendenziele müssen den nächsten Meilenstein erreichen.'],['Confirm donation','Spende bestätigen']]){
 assert.equal(localizeGameplay('de',source),german);
 assert.equal(localizeGameplay('en',source),source);
}
// Event-shop preview and reward terminology must remain localized without changing English.
assert.equal(localizeGameplay('de','Preview only'),'Nur Vorschau');
assert.equal(localizeGameplay('en','Preview only'),'Preview only');
const {eventRewardText}=load(path.join(root,'src/i18n/event-rewards.ts'));
assert.equal(eventRewardText('de','Combat companion'),'Kampfgefährte');
assert.equal(eventRewardText('de','Companion Essence'),'Gefährtenessenz');
assert.equal(eventRewardText('en','Combat companion'),'Combat companion');
assert.equal(eventRewardText('de','{count} rewards ready',{count:3}),'3 Belohnungen abholbereit');
const languages=['en','de','es','nl','it','fr']; // Fully populated legacy rows; RU/TR use English fallback.

// Alchemy copy must reflect current potion effects, not hard-coded obsolete percentages or boss-only rules.
assert.equal(gameplayTranslate('en','Boss fights allow no food or healing potions. Dungeon runs use your selected Alchemy healing potion with their own limited charges.'),'Boss fights allow no food or healing potions. Dungeon runs use your selected Alchemy healing potion with their own limited charges.');
assert.equal(gameplayTranslate('nl','Restores {percent}% maximum HP between dungeon rooms.',{percent:35}),'Herstelt 35% maximale HP tussen kerkerkamers.');
assert.equal(gameplayTranslate('de','Deals {percent}% more damage for {count} ordinary encounters.',{percent:10,count:45}),'Verursacht 10 % mehr Schaden für 45 normale Kämpfe.');
assert.equal(gameplayTranslate('es','Takes {percent}% less damage for {count} ordinary encounters.',{percent:15,count:60}),'Recibe un 15 % menos de daño durante 60 encuentros normales.');
assert.equal(gameplayTranslate('fr','+{damage}% damage · +{strength}% healing and shielding for {count} ordinary encounters.',{damage:6,strength:15,count:60}),'+6 % de dégâts · +15 % de soins et de boucliers pendant 60 combats ordinaires.');
assert.equal(gameplayTranslate('de','+{damage}% damage · +{percent}% ability power: class skills hit, heal and shield harder for a full dungeon run or boss fight.',{damage:2,percent:10}),'+2 % Schaden · +10 % Fähigkeitsmacht: Klassenfertigkeiten treffen, heilen und schirmen stärker – für einen ganzen Dungeonlauf oder Bosskampf.');
assert.equal(gameplayTranslate('tr','+{damage}% damage · +{percent}% ability power: class skills hit, heal and shield harder for a full dungeon run or boss fight.',{damage:4,percent:20}),'Hasar +%4 · +%20 yetenek gücü: sınıf yetenekleri bir zindan seferi veya boss savaşı boyunca daha sert vurur, daha çok iyileştirir ve daha güçlü kalkan verir.');
assert.equal(gameplayTranslate('ru','Restores {percent}% maximum HP between dungeon rooms.',{percent:50}),'Восстанавливает 50% максимального здоровья между комнатами подземелья.');
assert.equal(gameplayTranslate('tr','Requires {skill} level {level}.',{skill:'Simya',level:25}),'Simya becerisi için seviye 25 gerekli.');
assert.equal(localizeGameplay('de','A heat-stable fixative for Sunscar equipment.'),'Hitzebeständiges Fixiermittel für Sunscar-Ausrüstung.');
const workshopSource=fs.readFileSync(path.join(root,'src/components/ConsumableWorkshop.tsx'),'utf8');
assert.ok(workshopSource.includes('Math.round(effect.maxHpFraction*100)')&&workshopSource.includes('Math.round(effect.damageReductionFraction*100)')&&workshopSource.includes('Math.round(effect.abilityPowerFraction*100)'),'Alchemy benefit labels must use the current potion magnitudes');
assert.ok(workshopSource.includes("gt('Healing potions work between dungeon rooms, where food is disabled. Boss fights allow no healing potions.")&&!workshopSource.includes("gt('Healing potions are for boss fights. Select one"),'Alchemy healing help must say potions heal in dungeons and never in boss fights');
assert.ok(workshopSource.includes("gt('Lv {level}'")&&workshopSource.includes("gt('Choose quantity')"),'Alchemy level badges and actionable hints must be localized');

assert.equal(gameplayTranslate('ru','DUNGEON HEALING POTIONS'),'ЛЕЧЕБНЫЕ ЗЕЛЬЯ ДЛЯ ПОДЗЕМЕЛИЙ');
assert.equal(gameplayTranslate('tr','Select for dungeons'),'Zindanlar için seç');
assert.equal(gameplayTranslate('ru','No healing potions carried. Brew them in Alchemy or withdraw from Bank.'),'При себе нет лечебных зелий. Создайте их в Алхимии или возьмите из банка.');
assert.equal(gameplayTranslate('tr','Health is full'),'Can dolu');
assert.equal(gameplayTranslate('ru','No recipes ready. Show locked to see requirements.'),'Нет доступных рецептов. Покажите закрытые, чтобы узнать требования.','Reviewed Russian recipe guidance must replace the obsolete English fallback');


// German equipment and class-skill presentation keeps exact roll precision.
const {germanPercentSpacing,equipmentBonusDisplayText,weaponBonusStatText}=load(path.join(root,'src/i18n/weapon-bonus-ux.ts'));
for(const [source,german] of [['+2.5%','+2,5 %'],['−1.0%','−1,0 %'],['0.05%','0,05 %'],['—','—'],['+8%','+8 %']]){
 assert.equal(germanPercentSpacing('de',source),german);
 for(const language of ['en','es','nl','it','fr','ru','tr'])assert.equal(germanPercentSpacing(language,source),source);
}
for(const stat of ['maxHp','armor','ward','tenacity','critRate','haste','penetration','accuracy','potency','evasion','critDamage','abilityDamage','healingPower']){
 assert.equal(equipmentBonusDisplayText('de',stat,250),'+2,5 % '+weaponBonusStatText('de',stat));
 for(const language of ['en','es','nl','it','fr','ru','tr','id','pt'])assert.equal(equipmentBonusDisplayText(language,stat,250),'+2.5% '+weaponBonusStatText(language,stat));
}
assert.equal(equipmentBonusDisplayText('ru','abilityDamage',50),'+0.5% Сила умений');
assert.equal(equipmentBonusDisplayText('ru','maxHp',60),'+0.6% Макс. ОЗ');
for(const [source,german] of [['Damage Warding','Schadensabwehr'],['Armor Penetration','Rüstungsdurchdringung'],['Hex Potency','Fluchstärke'],['Class Healing','Klassenheilung']]){
 assert.equal(localizeGameplay('de',source),german);
 assert.equal(localizeGameplay('en',source),source);
}
const equipmentCompareSource=fs.readFileSync(path.join(root,'src/components/EquipmentPreview.tsx'),'utf8');
assert.ok(equipmentCompareSource.includes('equipmentBonusDisplayText(language,roll.stat,roll.basisPoints)'));
// The English compact line may not come back into the sheets that list rolled bonuses.
for(const file of ['EquipmentPreview.tsx','ForgeClaimAllSummaryModal.tsx']){
 const source=fs.readFileSync(path.join(root,'src/components',file),'utf8');
 assert.ok(source.includes('equipmentBonusDisplayText(language,')&&!source.includes('BonusCompactLine'),file+' must show rolled bonuses in the player language');
}
assert.ok(equipmentCompareSource.includes('formatBonus(weaponBonusDisplayDelta(change.deltaBps))'));
const disciplineSource=fs.readFileSync(path.join(root,'src/screens/SkillsScreen.tsx'),'utf8');
assert.ok(disciplineSource.includes("classCodexText(language,'Class passives')"));
assert.ok(disciplineSource.includes("classCodexText(language,'One Combat skill improves these bonuses up to level 60.')"));
assert.ok(disciplineSource.includes('classCodexText(language,row.label)'));
assert.ok(disciplineSource.includes("germanPercentSpacing(language,'+'+row.percent+'%')"));
const {classCodexText}=appSource('i18n/class-codex.ts');
assert.equal(classCodexText('de','Class passives'),'Passive Klassenboni');
assert.equal(classCodexText('de','One Combat skill improves these bonuses up to level 60.'),'Eine Kampffertigkeit steigert diese Boni bis Stufe 60.');
assert.equal(classCodexText('ru','Hunt damage'),'Урон на охоте');
assert.equal(classCodexText('ru','Healing'),'Лечение');
assert.equal(appSource('i18n/weapon-bonus-ux.ts').germanPercentSpacing('de','+6%'),'+6 %');
const regionalReplaySource=fs.readFileSync(path.join(root,'src/components/RegionalCombatPanel.tsx'),'utf8');
assert.ok(regionalReplaySource.includes('cueText(cue,gl,language)')&&regionalReplaySource.includes("contentText(language,intel.remaining===1?'Guaranteed in ≤1 eligible victory':"));
assert.ok(fs.readFileSync(path.join(root,'src/i18n/gap-rows/de.ts'),'utf8').includes('"Guaranteed in ≤1 eligible victory":"Garantiert nach spätestens einem gewerteten Sieg"'));

// Spanish profession and resource guidance: preserve numbers, conditions and source interpolation.
assert.equal(gameplayTranslate('es','Pet chances are per completed gathering action.'),'La probabilidad de obtener una mascota se aplica a cada acción de recolección completada.');
assert.equal(gameplayTranslate('es','Rare finds: +{percent}% relative chance (eligible gathering drops only)',{percent:5}),'Hallazgos raros: +5 % de probabilidad relativa (solo hallazgos de recolección compatibles)');
assert.equal(gameplayTranslate('es','{name} can drop the {tool} Blueprint · {chance}% base chance.',{name:'Wolf',tool:'Pickaxe',chance:2}),'Wolf puede dejar como botín el plano de Pickaxe · 2 % de probabilidad base.');
assert.equal(gameplayTranslate('es','Only active copies count. Skill XP rolls stack additively within this skill, capped at +60%. Gathering speed is capped at 100%.'),'Solo cuentan las herramientas activas. Las bonificaciones aleatorias de EXP de esta habilidad se suman hasta un máximo de +60 %. La velocidad de recolección tiene un límite del 100 %.');
assert.equal(gameplayTranslate('es','Earn Forge XP when claiming crafted equipment. Smithing and Tailoring still earn profession XP. Speed and rarity bonuses are captured when a new job starts; older jobs are unaffected.'),'Ganas EXP de forja al reclamar el equipo fabricado. Herrería y sastrería siguen otorgando EXP de profesión. Las bonificaciones de velocidad y rareza se fijan al iniciar un trabajo nuevo y no afectan a los anteriores.');
assert.equal(gameplayTranslate('es','Have: {count} {resource} · {seconds}s',{count:4,resource:'Copper',seconds:10}),'Tienes: 4 Copper · 10 s');

// Exact-source Spanish fallback must work on gameplay screens and not leak into other locales.
assert.equal(localizeGameplay('es','Only Guild Officers and Leaders may allocate skill points.'),'Solo los oficiales y líderes del gremio pueden asignar puntos de habilidad.');
assert.equal(localizeGameplay('es','Sunscar regional boss. Verified victories can award Grade III Effect Gems, recipes and Regional Catalysts.'),'Jefe regional de Sunscar. Las victorias verificadas pueden otorgar gemas de efecto de grado III, recetas y catalizadores regionales.');
assert.equal(localizeGameplay('es','Victory recorded. No Gem reward was rolled on this clear.'),'Victoria registrada. No se realizó ninguna tirada de recompensa de gema en esta victoria.');
assert.equal(localizeGameplay('en','Only Guild Officers and Leaders may allocate skill points.'),'Only Guild Officers and Leaders may allocate skill points.');
assert.equal(localizeGameplay('es','Unknown custom source {player}'),'Unknown custom source {player}');
assert.notEqual(localizeGameplay('de','Only Guild Officers and Leaders may allocate skill points.'),'Solo los oficiales y líderes del gremio pueden asignar puntos de habilidad.');

const {itemDetailRows,itemDetailText,itemDetailContent}=load(path.join(root,'src/i18n/item-details.ts'));

const {equipmentSetBonusText}=load(path.join(root,'src/i18n/equipment-set-bonus-text.ts'));
// Older set text is reworded on screen only, and German still translates the result.
const {displaySetBonusText,displaySetFocus}=load(path.join(root,'src/core/stat-display.ts'));
assert.equal(displaySetBonusText('+4% Haste and +2% Power'),'+4% Speed and +2% Power');
assert.equal(displaySetBonusText('+1% Potency, +2% Tenacity, +3% Evasion'),'+1% Ability Power, +2% Armor, +3% Dodge chance');
assert.equal(displaySetFocus('Evasion / haste tempo'),'Speed tempo');
assert.equal(equipmentSetBonusText('de',displaySetBonusText('+4% Evasion'),value=>value),'+4 % Ausweichchance');
const setBonusCases=[
 ['+2% Max HP','+2 % Max. LP'],
 ['+2.50% Crit Rate, +3% Crit Damage','+2,50 % Krit.-Chance · +3 % Krit. Schaden'],
 ['+1% Armor and +2% Ward','+1 % Rüstung · +2 % Schutz'],
 ['+2% Power +4% Haste','+2 % Kraft · +4 % Tempo'],
 ['+2% Accuracy · +3% Penetration','+2 % Trefferchance · +3 % Durchdringung'],
 ['+1% Potency / +5% Evasion','+1 % Wirksamkeit · +5 % Ausweichen'],
 ['+1% Tenacity; +2% Attack','+1 % Zähigkeit · +2 % Angriff'],
 ['+3% Ability Damage, +4% Healing Power','+3 % Fähigkeitsschaden · +4 % Heilkraft'],
 ['After blocking, gain +4% Armor for 3 seconds.','After blocking, gain +4% Armor for 3 seconds.'],
 ['+3% Armor while shielded','+3% Armor while shielded'],
 ['+3% Armor, unknown text','+3% Armor, unknown text'],
];
for(const [source,german] of setBonusCases){
 assert.equal(equipmentSetBonusText('de',source,value=>value),german);
 assert.equal(equipmentSetBonusText('en',source,value=>value),source);
 for(const language of ['es','nl','it','fr','ru','tr','id','pt','zh'])(german===source?assert.equal:assert.notEqual)(equipmentSetBonusText(language,source,value=>value),source,language+': '+source);
}
assert.equal(equipmentSetBonusText('de','Unknown conditional hook',()=> 'Existing translation'),'Existing translation');
const noviceSource=fs.readFileSync(path.join(root,'src/content/novice-sets.ts'),'utf8');
const noviceThemes=[...noviceSource.matchAll(/identity:'([^']+)',material:'([^']+)'/g)];
assert.equal(noviceThemes.length,9);
for(const [,identity,material] of noviceThemes)for(const source of [identity,material]){
 assert.notEqual(localizeGameplay('de',source),source,'Missing German novice set theme: '+source);
 assert.equal(localizeGameplay('en',source),source);
}
const inspectorUI=fs.readFileSync(path.join(root,'src/components/ItemQuickInspect.tsx'),'utf8');
assert.ok(inspectorUI.includes('equipmentSetBonusText(language,displaySetBonusText(row.bonus),gl)')&&inspectorUI.includes('equipmentSetBonusText(language,displaySetBonusText(gearDecision.set.next.bonus),gl)'));


const {localizedCompactDuration,localizedXpUnit}=load(path.join(root,'src/i18n/duration-format.ts'));

const {codexLayout}=load(path.join(root,'src/i18n/codex-layout.ts'));
for(const [width,fontScale,textScale,columns,wrapHeader] of [[290,1,1,2,true],[320,1,1,3,true],[360,1,1,3,true],[390,1,1,3,false],[420,1,1,3,false],[430,1,1,4,false],[360,1.2,1,2,true],[430,1,1.5,2,true]]){
 const layout=codexLayout('de',width,fontScale,textScale);
 assert.equal(layout.columns,columns);
 assert.equal(layout.wrapHeader,wrapHeader);
 assert.equal(layout.titleLines,3);
 assert.ok(layout.tileHeight>=133);
 for(const language of ['en','es','nl','it','fr','ru','tr']){
  const legacy=fontScale>=1.5||textScale>=1.5?2:width<300||fontScale>=1.2||textScale>=1.2?3:4;
  assert.deepEqual(codexLayout(language,width,fontScale,textScale),{columns:legacy,titleLines:language==='en'?2:3,tileHeight:language==='en'?118:Math.ceil(118+15*Math.max(fontScale,textScale)),wrapHeader:false},'translated names get a third title line');
 }
}
for(const screen of ['ResourceCodexScreen.tsx','RecipeCodexPanel.tsx']){
 const ui=fs.readFileSync(path.join(root,'src/screens',screen),'utf8');
 assert.ok(ui.includes('codexLayout(language,width,fontScale,state.settings.textScale)'));
 assert.ok(ui.includes('numberOfLines={titleLines}'));
 assert.ok(ui.includes('height:tileHeight'));
 assert.ok(ui.includes("wrapHeader&&{flexWrap:'wrap'}"));
}

for(const [input,german] of [['0s','0 s'],['30s','30 s'],['15m','15 Min.'],['15m 20s','15 Min. 20 s'],['2h 35m','2 h 35 Min.'],['24h 0m','24 h 0 Min.'],['unknown text','unknown text'],['12ms','12ms']]){
 assert.equal(localizedCompactDuration('de',input),german);
 for(const language of ['en','es','nl','it','fr','ru','tr'])assert.equal(localizedCompactDuration(language,input),input);
}
assert.equal(localizedXpUnit('de'),'EP');
for(const language of ['en','es','nl','it','fr','ru','tr'])assert.equal(localizedXpUnit(language),'XP');

const {craftingDetailRows,craftingDetailText,craftingDetailContent}=load(path.join(root,'src/i18n/crafting-details.ts'));

// Dynamic Codex descriptions use authoritative values; German keeps its reviewed wording.
const {codexDetailContent}=load(path.join(root,'src/i18n/item-details.ts'));
const codexCases=[
 ['Copper Vein in Asterfall · 1–3/action.','Copper Vein in Asterfall · 1–3 pro Aktion.'],
 ['Cave Bat in Asterfall · 0.05% drop · 1–2 on hit.','Cave Bat in Asterfall · 0,05 % Beutechance · 1–2 bei erfolgreichem Fund.'],
 ['Copper Ingot · makes 1 per craft · Smithing Lv 10.','Copper Ingot · 1 pro Herstellung · Schmieden Stufe 10.'],
 ['Aurora Hollow · 10% boss reward chance.','Aurora Hollow · 10 % Chance auf eine Bossbelohnung.'],
 ['Forest Essence is a rare secondary find from Herbalism in Asterfall. Careful Harvest improves the chance.','Forest Essence ist ein seltener Nebenfund bei der Kräuterkunde in Asterfall. Sorgfältiges Ernten erhöht die Chance.'],
 ['Rare asterfall mineral essence from Mining at Copper Vein in Asterfall · 1% base chance per completed action.','Seltener Bergbaufund: Asterfall Mineral Essence bei Copper Vein in Asterfall · 1 % Grundchance pro abgeschlossener Aktion.'],
 ['Dismantle spare refined gems in Inventory → Gem Pouch to obtain Gem Dust (G1: 1 · G2: 2 Dust per gem). Socketed gems cannot be dismantled.','Zerlege überschüssige veredelte Edelsteine im Inventar → Edelsteinbeutel, um Edelsteinstaub zu erhalten (G1: 1 · G2: 2 Staub pro Edelstein). Eingesetzte Edelsteine können nicht zerlegt werden.'],
 ['Requires Level 25.','Benötigt Charakterstufe 25.'],
 ['Requires Mining 10.','Benötigt Bergbau Stufe 10.'],
 ['Travel to Sunscar first.','Reise zuerst nach Sunscar.'],
 ['Sunscar is still in development','Sunscar ist noch in Entwicklung'],
 ['Reach Level 25 to travel to Sunscar','Erreiche Charakterstufe 25, um nach Sunscar zu reisen'],
 ['Defeat the Fallen Knight to unlock Sunscar','Besiege den Gefallenen Ritter, um Sunscar freizuschalten'],
 ['Complete Asterfall scouting to discover the route to Sunscar','Schließe die Erkundung von Asterfall ab, um den Weg nach Sunscar zu entdecken'],
 ['Find the required blueprint first.','Finde zuerst den benötigten Bauplan.'],
 ['Only blade dancer characters can use this recipe.','Dieses Rezept ist nur für Charaktere der Klasse Blade Dancer verfügbar.'],
 ['Route A · Route B (rotation-dependent).','Route A · Route B (abhängig von der Rotation).'],
 ['Route A (chance-based).','Route A (zufallsabhängig).'],
 ['Ironwood Wolf ascensions','Aufstiege: Ironwood Wolf'],
 ['Ironwood Wolf Ascension 3','Aufstieg 3: Ironwood Wolf'],
 ['Ironwood Wolf Mastery','Meisterschaft: Ironwood Wolf'],
 ['Training Ground upgrade','Verbesserung: Training Ground'],
 ['Sanctuary Expedition provisions','Vorräte für Heiligtumsexpeditionen'],
 ['Ironwood Wolf Ascension 3 · Training Ground upgrade · +2 more','Aufstieg 3: Ironwood Wolf · Verbesserung: Training Ground · +2 weitere'],
];
for(const [source,german] of codexCases){
 assert.equal(codexDetailContent('de',source,value=>value),german,source);
 assert.equal(codexDetailContent('en',source,()=>{throw Error('English must not be localized');}),source);
 // Every other language uses the shared templates: numbers and proper names survive, and no placeholder leaks.
 for(const language of ['es','nl','it','fr','ru','tr','id','pt','zh']){
  const shown=codexDetailContent(language,source,value=>value),digits=text=>text.replace(/\D/g,'').split('').sort().join('');
  assert.equal(digits(shown),digits(source),language+': '+shown);assert.ok(!/\{\w+\}/.test(shown),shown);
  for(const name of ['Copper Vein','Cave Bat','Aurora Hollow','Sunscar','Ironwood Wolf','Route A'])assert.equal(shown.includes(name),source.includes(name),language+': '+shown);
 }
}
assert.equal(codexDetailContent('de','Requires Level 25.',value=>value),'Benötigt Charakterstufe 25.');
assert.equal(codexDetailContent('de','Copper Vein in Asterfall · 1/action.',value=>value==='Copper Vein'?'Kupferader':value),'Kupferader in Asterfall · 1 pro Aktion.');
assert.equal(codexDetailContent('de','Uncatalogued text {player}',value=>value),'Uncatalogued text {player}');
for(const screen of ['ResourceCodexScreen.tsx','RecipeCodexPanel.tsx'])assert.ok(fs.readFileSync(path.join(root,'src/screens',screen),'utf8').includes('codexDetailContent(language,value'),screen+' must use the dynamic Codex localization adapter');

for(const language of languages){
 const content=value=>itemDetailContent(language,value,text=>localizeGameplay(language,text));
 for(const [rows,translate] of [[itemDetailRows,itemDetailText],[craftingDetailRows,craftingDetailText]]){
  for(const key of Object.keys(rows)){
   const params=Object.fromEntries([...key.matchAll(/\{(\w+)\}/g)].map(match=>[match[1],'VALUE $& {untrusted}']));
   const result=translate(language,key,params);
   assert.ok(result.trim());
   for(const name of Object.keys(params))assert.ok(!result.includes('{'+name+'}'),key);
   if(Object.keys(params).length)assert.ok(result.includes('VALUE $& {untrusted}'),key);
   if(language!=='en'&&rows[key][languages.indexOf(language)-1]!==key)assert.notEqual(result,key,key);
  }
 }
 assert.ok(content('Mining Lv 10 · Asterfall').includes('Asterfall'));
 assert.ok(content('Asterfall · Lv 5 · 2.5% drop').includes('Asterfall'));
 assert.ok(content('Open Redwood Bow in Asterfall.').includes('Redwood Bow'));
 assert.ok(content('Stat Gem · +8% Attack when socketed').includes('8'));
 assert.equal(content('Uncatalogued passive {player}'),'Uncatalogued passive {player}');
 const dust={ru:'Закалочная пыль',tr:'Sertleştirme Tozu',de:'Härtungsstaub',es:'Polvo de templado',nl:'Hardingsstof',it:'Polvere da tempra',fr:'Poussière de trempe'}[language]??'Tempering Dust';
 assert.ok(appSource('i18n/item-details.ts').itemDetailContent(language,'Salvage: 2× Tempering Dust',value=>value).includes('2× '+dust));
 assert.ok(itemDetailText(language,'Next attempt · {gold} gold · {dust} × Tempering Dust',{gold:20,dust:3}).includes('3 × '+dust));
 assert.ok(craftingDetailText(language,'Craft {count}× {item}',{count:2,item:'Redwood Bow'}).includes('2× Redwood Bow'));
}
assert.equal(itemDetailContent('nl','Asterfall · Lv 5 · 2.5% drop',value=>localizeGameplay('nl',value)),'Asterfall · niv. 5 · 2.5% buitkans');
assert.equal(itemDetailContent('de','Stat Gem · +8% Attack when socketed',value=>localizeGameplay('de',value)),'Werteedelstein · +8% Angriff beim Einsetzen');
assert.equal(craftingDetailContent('de','+2% XP · +5% yield · +3% speed',value=>value),'+2% EP · +5% Ertrag · +3% Tempo');
assert.equal(craftingDetailContent('nl','+2% skill XP',value=>value),'+2% vaardigheids-XP');
assert.equal(craftingDetailContent('fr','Player text · +2% XP',value=>value),'Player text · +2% XP');
const placeholders=value=>[...value.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
for(const [domain,rows] of Object.entries(gameplayDomains)){
  for(const [key,row] of Object.entries(rows)){
    assert.equal(row.length,6,domain+': '+key);
    for(const value of row){assert.ok(value.trim(),domain+': '+key);assert.deepEqual(placeholders(value),placeholders(row[0]),domain+': '+key);}
  }
}
for(const language of languages){
  assert.deepEqual(Object.keys(gameplayCatalogs[language]),Object.keys(gameplayCatalogs.en));
  const params={name:'Marksmanship {untrusted}',kind:'Tracking',level:42};
  const result=gameplayTranslate(language,'{name}, {kind}, level {level}',params);
  assert.ok(result.includes(params.name));assert.ok(result.includes(params.kind));assert.ok(result.includes('42'));
  assert.equal(localizeGameplay(language,'My loadout {name}'),'My loadout {name}');
  assert.equal(localizeGameplay(language,'Marksmanship'),{en:'Marksmanship',de:'Schießkunst',es:'Puntería',nl:'Scherpschutterskunst',it:'Arte del tiro',fr:'Art du tir',ru:'Меткая стрельба',tr:'Nişancılık',id:'Keahlian Menembak',pt:'Pontaria'}[language]);
  const blocked=localizeGameplay(language,'Requires mining level 42 in Asterfall.');
  assert.ok(blocked.includes('42'));assert.ok(blocked.includes('Asterfall'));
  assert.ok(!blocked.includes('{level}'));
}
assert.equal(localizeGameplay('nl','combat skill'),'Gevechtsvaardigheid');
assert.equal(localizeGameplay('nl','sanctuary progression'),'Heiligdomvoortgang');
assert.ok(!gameplayTranslate('nl','In {levels} skill levels · {count} unlocks at Lv {level} · current level {percent}% complete',{levels:1,count:1,level:2,percent:40}).includes('1 niveaus'));
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {GameLanguageProvider}=load(path.join(root,'src/i18n/GameLanguageProvider.tsx'));
function Probe(){const {gt}=useGameplayText();return React.createElement('span',null,gt('Queue activity'));}
for(const language of languages){
  const rendered=renderToStaticMarkup(React.createElement(GameLanguageProvider,{language},React.createElement(Probe)));
  assert.ok(rendered.includes(gameplayCatalogs[language]['Queue activity']));
}
const owned=["screens/SkillsScreen.tsx","screens/CombatScreen.tsx","screens/InventoryScreen.tsx","components/ActivityQueuePlanner.tsx","components/HomeQueueComposer.tsx","components/QueueActivitySheet.tsx","components/QueueHoursInput.tsx","components/QueueAutoTravelToggle.tsx","components/ActionQueuePanel.tsx","components/ActivityQueueResults.tsx","components/RewardPopup.tsx","components/CombatXpSplit.tsx","components/CraftingRecipeBrowser.tsx","components/EnchantingRefineryPanel.tsx","components/EquipmentCraftQueuePanel.tsx","components/EquipmentEnhancementModal.tsx","components/EquipmentPreview.tsx","components/EquipmentSetProgressPanel.tsx","components/FaithPanel.tsx","components/ForgeResultFeedback.tsx","components/GatheringActivityList.tsx","components/GemCodexModal.tsx","components/HerbalismMethodPanel.tsx","components/InventoryCraftingPanel.tsx","components/ItemQuickInspect.tsx","components/RecipeCard.tsx","components/RegionalCombatPanel.tsx","components/SavedLoadoutsPanel.tsx","components/SkillDashboard.tsx","components/SkillMilestoneStrip.tsx","components/ProfessionMasteryPanel.tsx","components/StoryBossBattleModal.tsx","components/ActiveActivityBar.tsx","components/ActivityCard.tsx","components/IngredientList.tsx","components/ItemCard.tsx","components/EquipmentSlot.tsx","i18n/gameplay.ts"];
for(const relative of owned){
  const filename=path.join(root,'src',relative),source=ts.createSourceFile(filename,fs.readFileSync(filename,'utf8'),ts.ScriptTarget.Latest,true,relative.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  assert.equal(source.parseDiagnostics.length,0,relative+' must parse');
  function visit(node){
    if(ts.isJsxAttribute(node)&&['id','icon','name','mode','pointerEvents','animationType','accessibilityRole'].includes(node.name.getText(source))&&node.initializer){
      // Human-facing name properties are not used on these owned JSX surfaces.
      assert.ok(!/\b(?:gt|gl)\(/.test(node.initializer.getText(source)),relative+': translated technical prop '+node.name.getText(source));
    }
    if(ts.isAsExpression(node)&&node.type.getText(source)==='const')assert.ok(!/^gt\(/.test(node.expression.getText(source)),relative+': translated const identifier');
    if(ts.isPropertyAssignment(node)&&['id','skillId','mode','direction','icon'].includes(node.name.getText(source)))assert.ok(!/\b(?:gt|gl)\(/.test(node.initializer.getText(source)),relative+': translated command identifier '+node.name.getText(source));
    ts.forEachChild(node,visit);
  }
  visit(source);
}
const queueSource=fs.readFileSync(path.join(root,'src/components/ActionQueuePanel.tsx'),'utf8');
assert.ok(queueSource.includes("gl(problem)||gt('Blocked')"),'Queue readiness blockers must be localized before fallback');
const loadoutSource=fs.readFileSync(path.join(root,'src/components/SavedLoadoutsPanel.tsx'),'utf8');
assert.ok(loadoutSource.includes('value={name}'),'Player-authored loadout names must remain untouched');
if(process.argv.includes('--typecheck')){
  const config=ts.readConfigFile(path.join(root,'tsconfig.json'),ts.sys.readFile);
  const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,root);
  const program=ts.createProgram(parsed.fileNames,parsed.options),ownedPaths=new Set(owned.map(file=>path.resolve(root,'src',file))),diagnostics=[];
  for(const file of program.getSourceFiles())if(ownedPaths.has(path.resolve(file.fileName)))diagnostics.push(...program.getSyntacticDiagnostics(file),...program.getSemanticDiagnostics(file));
  if(diagnostics.length)console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics,{getCanonicalFileName:file=>file,getCurrentDirectory:()=>root,getNewLine:()=> '\n'}));
  assert.equal(diagnostics.length,0,'Owned gameplay files must typecheck');
}
console.log('Gameplay localization: '+Object.keys(gameplayCatalogs.en).length+' messages, six languages, placeholders, provider rendering, and technical identifier guards passed.');
