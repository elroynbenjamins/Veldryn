'use strict';
// Short labels beside numbers exist in every language, and long words shrink to fit their tab or tile.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('../node_modules/typescript');
const root=path.resolve(__dirname,'../src');
function load(file){const m=new Module(file,module);m.filename=file;m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const {unitLabel,levelLabel,levelBadge}=load(path.join(root,'i18n/unit-labels.ts')),{SUPPORTED_LANGUAGES}=load(path.join(root,'i18n/languages.ts')),{wordFitSize}=load(path.join(root,'theme/word-fit.ts'));
for(const language of SUPPORTED_LANGUAGES)for(const unit of ['XP','HP','ATK','DEF','perHour','xpPerHour','hours','level'])assert.ok(unitLabel(language,unit)?.trim(),language+' '+unit);
assert.equal(levelLabel('en',28),'Lv 28');assert.equal(levelBadge('en',7),'LV 7');
assert.equal(levelLabel('de',28),'St. 28');assert.equal(levelBadge('ru',7),'УР. 7');
assert.equal(unitLabel('de','XP'),'EP');assert.equal(unitLabel('de','HP'),'LP');
assert.equal(wordFitSize('Challenges',12,14),12,'short words keep the design size');
assert.ok(wordFitSize('Herausforderungen',12,14)<12,'a long word shrinks');
assert.ok(wordFitSize('Инвентарь',14,9)<wordFitSize('Inventory',14,9),'Cyrillic letters are wider');
assert.equal(wordFitSize('x'.repeat(90),12,8),8,'never below the readable minimum');
const raw=fs.readFileSync(path.join(root,'components/RegionEncounterList.tsx'),'utf8');
assert.ok(!/>L[Vv] \{/.test(raw)&&!/· (HP|ATK|DEF) \{/.test(raw),'enemy cards translate level and stat abbreviations');
console.log('unit labels and word fitting ok');
