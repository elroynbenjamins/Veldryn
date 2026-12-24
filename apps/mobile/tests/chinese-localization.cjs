'use strict';
// Simplified Chinese lives in one pack keyed by the English text: placeholders, order of numbers and names,
// time units, second meanings, and the language choice on client and server.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {src}=require('../../../tools/lib/app-source.cjs');
const {ZH_ROWS}=src('i18n/zh.ts'),{packText,isPackLanguage}=src('i18n/keyed-pack.ts'),{contentText}=src('i18n/content-text.ts');
const placeholders=text=>[...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(match=>match[1]).sort();
const han=/[\u4e00-\u9fff]/;

const entries=Object.entries(ZH_ROWS);
assert.ok(entries.length>=17500,'Chinese pack shrank: '+entries.length);
for(const [english,translated] of entries){
 assert.ok(translated.trim(),'empty: '+english);
 assert.deepEqual(placeholders(translated),placeholders(english),'placeholders: '+english);
}
// Every key stands in one file only; a later file would silently win.
const folder=path.resolve(__dirname,'../src/i18n/zh');
const files=fs.readdirSync(folder).filter(file=>/^rows-\d+\.ts$/.test(file));
const size=files.reduce((sum,file)=>sum+Object.keys(Object.values(src('i18n/zh/'+file))[0]).length,0);
assert.equal(size,entries.length,'a key stands in two files');

assert.equal(isPackLanguage('zh'),true);
assert.equal(packText('zh','Unknown player text'),'Unknown player text');
assert.equal(packText('zh','constructor'),'constructor','prototype names are not entries');

// The number follows the stat, there is no plural and no space around a level.
assert.equal(contentText('zh','+3% ATK'),'攻击+3%');
assert.equal(contentText('zh','+5 Bondstones'),'+5羁绊石');
assert.equal(contentText('zh','+1 Bondstone'),'+1羁绊石');
assert.equal(contentText('zh','+50 XP'),'+50 XP');
assert.equal(src('i18n/unit-labels.ts').levelLabel('zh',28),'Lv.28');
assert.equal(src('i18n/dungeon-shop.ts').dungeonShopOfferSummary('zh','+ 1.5% defense equipped; +0.5% owned').includes('+1.5%（'),true);

// Times that a screen has already put together get Chinese units, also inside a sentence; names do not.
const {timeUnits,localizedCompactDuration}=src('i18n/duration-format.ts'),{interpolateTranslation}=src('i18n/translator.ts');
assert.equal(timeUnits('zh','5h 3m'),'5小时3分');assert.equal(timeUnits('zh','1.5s'),'1.5秒');assert.equal(timeUnits('zh','~2d 4h'),'~2天4小时');
assert.equal(timeUnits('zh','—'),'—');assert.equal(timeUnits('nl','5h 3m'),'5h 3m');assert.equal(localizedCompactDuration('zh','45m 2s'),'45分2秒');
assert.equal(interpolateTranslation('剩余{time}',{time:'5h 3m'}),'剩余5小时3分');
assert.equal(interpolateTranslation('{name}已加入',{name:'12h'}),'12h已加入');
assert.equal(interpolateTranslation('需要：{items}',{items:'3× 铁锭, 2× 皮革'}),'需要：3× 铁锭、2× 皮革');
assert.equal(interpolateTranslation('Noch {time}',{time:'5h 3m'}),'Noch 5h 3m');
assert.equal(src('core/timed-consumable-presentation.ts').consumableDurationLabel(5400,'zh'),'1小时30分钟');

// One English word, two Chinese words.
const {contextText,placeText}=src('i18n/context-text.ts');
assert.equal(contentText('zh','Clear'),'清除');assert.equal(contentText('zh','CLEAR'),'无待办');
assert.equal(contextText('zh','bossCleared','无待办'),'通关');assert.equal(contextText('de','bossCleared','ABSCHLUSS'),'ABSCHLUSS');
assert.equal(contentText('zh','Down'),'倒下');assert.equal(contextText('zh','moveDown','倒下'),'下移');
assert.equal(placeText('zh','段位',3),'第3名');assert.equal(placeText('en','Rank',3),'Rank 3');
// Words around numbers: Chinese puts the word in front, every other language keeps "5 remaining", "Chapter IV" and "Resets 2026-12-28 UTC".
const {countText,ordinalText,timedText}=src('i18n/context-text.ts'),{statPair}=src('i18n/unit-labels.ts');
assert.deepEqual([countText('zh','3/10','已装备'),countText('de',5,'übrig')],['已装备3/10','5 übrig']);
assert.deepEqual([ordinalText('zh','chapter','章节','IV'),ordinalText('zh','act','幕','II'),ordinalText('zh','tier','阶级','3'),ordinalText('en','chapter','Chapter','IV')],['第4章','第2幕','3阶','Chapter IV']);
assert.deepEqual([timedText('zh','重置','2026-12-28 UTC'),timedText('en','Resets','2026-12-28 UTC')],['2026-12-28 UTC重置','Resets 2026-12-28 UTC']);
assert.deepEqual([statPair('zh','ATK',130),statPair('en','ATK',130)],['攻\u2060130','ATK 130']);
// Names of monsters and places inside the sentences of quests and weekly orders.
const {questUnlockText}=src('i18n/quest-unlock-copy.ts'),{weeklyOrderText}=src('i18n/weekly-order-copy.ts'),{companionUnlockRequirement}=src('i18n/companions.ts'),{progressionTravelReason}=src('i18n/progression.ts');
assert.ok(questUnlockText('zh','Defeat {monster} in the story first.',{monster:'Moss Rat'}).includes('苔藓鼠'));
assert.ok(weeklyOrderText('zh','Bring down {name} for the posted hunt.',{name:'Moss Rat'}).includes('苔藓鼠'));
// A text with a row of its own is never put together from word patterns.
assert.equal(companionUnlockRequirement('zh','Train a skill'),'训练技能');assert.equal(contentText('zh','Greenwood Tree · 6 min'),'绿木树 · 6分钟');
assert.ok(han.test(progressionTravelReason('zh',"Complete Old Mines scouting to discover the route to King's Road")));

// Capitals of XP and HP survive a label in sentence case, and long Chinese text wraps instead of shrinking to nothing.
const {labelCaseV2}=src('ui/label-case.ts'),{wordFitSize}=src('theme/word-fit.ts');
assert.equal(labelCaseV2('XP加成','zh'),'XP加成');
assert.equal(wordFitSize('公会仓库',12,12),12);assert.ok(wordFitSize('选择一座建筑并资助已开放的升级',12,12)>=11);

// Names can be searched in Chinese and still in English.
const {matchesName}=src('i18n/name-search.ts'),ore=src('content/items.ts').ITEMS.find(item=>han.test(contentText('zh',item.name)));
assert.ok(matchesName('zh',ore.name,contentText('zh',ore.name).slice(0,2)));assert.ok(matchesName('zh',ore.name,ore.name.toLowerCase()));

// Choice: the settings command, the saved game and the Party search accept every language the app offers.
const {SUPPORTED_LANGUAGES,LANGUAGE_NAMES}=src('i18n/languages.ts'),{validateSettingsPatch}=src('core/game-commands.ts'),{PARTY_LANGUAGES}=src('core/party-social.ts');
assert.equal(LANGUAGE_NAMES.zh,'简体中文');
for(const language of SUPPORTED_LANGUAGES)assert.deepEqual(validateSettingsPatch({language}),{language});
assert.throws(()=>validateSettingsPatch({language:'xx'}),/invalid_setting_language/);
assert.deepEqual(PARTY_LANGUAGES.map(row=>row.id).sort(),['any',...SUPPORTED_LANGUAGES].sort());
const migrations=path.resolve(__dirname,'../../../backend/supabase/migrations');
const newest=fs.readdirSync(migrations).sort().filter(file=>fs.readFileSync(path.join(migrations,file),'utf8').includes('add constraint parties_language_valid_v1')).at(-1);
const lists=[...fs.readFileSync(path.join(migrations,newest),'utf8').matchAll(/language (?:not )?in \(([^)]*)\)/g)].map(match=>match[1].replace(/'/g,'').split(',').sort());
assert.equal(lists.length,3,'constraint and two functions');
for(const list of lists)assert.deepEqual(list,['any',...SUPPORTED_LANGUAGES].sort(),newest);
// A server that does not know the language yet refuses it; the player reads why and keeps the old language.
const {playerFacingGameplayError}=src('core/feature-unlocks.ts');
const refused=contentText('zh',playerFacingGameplayError('invalid_setting_language','settings_patch'));
assert.ok(han.test(refused)&&!/invalid_/.test(refused),refused);
console.log('PASS: '+entries.length+' Chinese texts, word order, time units, second meanings and language choice');
