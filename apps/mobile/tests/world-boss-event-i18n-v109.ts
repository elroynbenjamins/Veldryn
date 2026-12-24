/** Hidden World Boss V109: the event copy is complete in every supported language and the preview uses it. */
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
import {worldBossEventRows,worldBossEventText,type WorldBossEventKey} from '../src/i18n/world-boss-event';
import {worldBossPreviewCampBonusesV108} from '../src/core/world-boss-season-preview-v108';

const placeholders=(text:string)=>(text.match(/\{[a-zA-Z][a-zA-Z0-9_]*\}/g)??[]).sort().join(',');
const keys=Object.keys(worldBossEventRows) as WorldBossEventKey[];
assert.ok(keys.length>=80);
for(const key of keys){
 const row=worldBossEventRows[key] as readonly string[];
 assert.equal(row.length,SUPPORTED_LANGUAGES.length-4,'one column per translated language: '+key); // English, and the three languages that translate by the English text
 for(const language of ['id','pt','zh'] as const){assert.ok(worldBossEventText(language,key).trim(),language+' '+key);assert.equal(placeholders(worldBossEventText(language,key)),placeholders(key),language+' '+key);}
 row.forEach((text,i)=>{
  assert.ok(text.trim().length>0,`empty ${SUPPORTED_LANGUAGES[i+1]} text for "${key}"`);
  assert.equal(placeholders(text),placeholders(key),`placeholders differ in ${SUPPORTED_LANGUAGES[i+1]} for "${key}"`);
 });
}
assert.equal(worldBossEventText('en','Open chest'),'Open chest');
assert.equal(worldBossEventText('de','Open chest'),'Truhe öffnen');
assert.equal(worldBossEventText('tr','Buy · {price} Sigils',{price:120}),'Satın al · 120 mühür');
assert.equal(worldBossEventText('ru','+{count} Sigils',{count:10}),'+10 печатей');

// Every string the preview shows to a player goes through the catalogue with a key that exists.
const root=process.cwd().replace(/\\/g,'/');
const source=readFileSync(join(root,'src/components/WorldBossSeasonPreview.tsx'),'utf8');
const used=[...source.matchAll(/\bt\('((?:[^'\\]|\\.)+)'/g)].map(m=>m[1]);
assert.ok(used.length>=50,'the preview is localized');
for(const key of used)assert.ok(key in worldBossEventRows,'missing catalogue key: '+key);
// Keys held in lookup tables (chest names, roles, shop states, War Camp) are type-checked by `satisfies`/Record.
for(const key of ['War Camp Chest','Returns with its boss','Field Provisions','the Guard breaks 5% faster'] as const)assert.ok(key in worldBossEventRows);
// The recorded fights never reach a release bundle.
assert.match(source,/__DEV__\?require\('\.\.\/dev\/world-boss-season-fixture-v108'\)/);
assert.equal(/^import .*world-boss-season-fixture-v108/m.test(source),false);

// War Camp bonuses (V11 rules).
assert.deepEqual(worldBossPreviewCampBonusesV108({fortifications:0,fieldProvisions:0,siegecraft:0}),[]);
assert.deepEqual(worldBossPreviewCampBonusesV108({fortifications:1,fieldProvisions:1,siegecraft:0}),[
 {track:'fortifications',tier:1,effect:'boss_damage',percent:5},{track:'fieldProvisions',tier:1,effect:'starting_hp',percent:5}]);
assert.deepEqual(worldBossPreviewCampBonusesV108({fortifications:2,fieldProvisions:2,siegecraft:2}),[
 {track:'fortifications',tier:2,effect:'boss_damage',percent:10},{track:'fieldProvisions',tier:2,effect:'starting_hp_healing',percent:5},
 {track:'siegecraft',tier:2,effect:'guard_weak_points',percent:5}]);
assert.throws(()=>worldBossPreviewCampBonusesV108({fortifications:3 as 2,fieldProvisions:0,siegecraft:0}),/invalid_camp/);
console.log('WORLD_BOSS_V109_EVENT_I18N: '+keys.length+' keys in '+SUPPORTED_LANGUAGES.length+' languages; preview copy localized; fixture is debug-only');
