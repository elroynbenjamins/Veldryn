/** Every text the live World Boss screen can show exists in all ten languages, and the texts other screens show about World Boss rewards do too. */
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
import {indonesianText} from '../src/i18n/indonesian';
import {PT_BR_ROWS} from '../src/i18n/pt-br';
import {WORLD_BOSS_ABILITY_IDS_TRANSLATED,worldBossAbilityName,worldBossBattleRows,worldBossBattleText,type WorldBossBattleKey} from '../src/i18n/world-boss-battle';
import {worldBossEventRows,worldBossEventText,type WorldBossEventKey} from '../src/i18n/world-boss-event';
import {WORLD_BOSS_LIVE_ROWS,worldBossLiveText,worldBossRegionName,worldBossRollLineText,type WorldBossLiveKey} from '../src/i18n/world-boss-live';
import {worldBossShopNameRows} from '../src/i18n/world-boss-names';
import {itemDetailContent} from '../src/i18n/item-details';
import {profileSourceText} from '../src/i18n/profile';
import {worldBossGatheringRollLines} from '../src/core/world-boss-gathering-gear';
import {WORLD_BOSS_PHASE_MARKS} from '../src/core/world-boss-live';
import {WORLD_BOSS_PRESENTATION} from '../src/core/world-boss-presentation';

const OTHERS=SUPPORTED_LANGUAGES.filter(language=>language!=='en');
assert.equal(SUPPORTED_LANGUAGES.length,10);
const placeholders=(text:string)=>(text.match(/\{[a-zA-Z][a-zA-Z0-9_]*\}/g)??[]).sort().join(',');
const source=readFileSync(join(process.cwd(),'src/screens/WorldBossScreen.tsx'),'utf8');

/** True when a text has an entry of its own for this language, even if it reads like the English one. */
const hasOwnTranslation=(language:typeof OTHERS[number],key:string)=>language==='id'?indonesianText(key)!==undefined:language==='pt'?Object.prototype.hasOwnProperty.call(PT_BR_ROWS,key):key in worldBossEventRows||key in worldBossBattleRows;

// 1. The keys: every literal handed to a text helper, and every literal of a lookup table that is a catalogue key.
const literals=new Set([...source.matchAll(/'((?:[^'\\\n]|\\.)+)'/g)].map(m=>m[1].replace(/\\'/g,"'")));
const called=(name:string)=>[...source.matchAll(new RegExp('\\b'+name+"\\((?:language,)?'((?:[^'\\\\]|\\\\.)+)'",'g'))].map(m=>m[1].replace(/\\'/g,"'"));
for(const key of called('t'))assert.ok(key in worldBossEventRows,'no event text: '+key);
for(const key of called('live'))assert.ok(key in WORLD_BOSS_LIVE_ROWS,'no live text: '+key);
for(const key of called('worldBossBattleText'))assert.ok(key in worldBossBattleRows,'no battle text: '+key);
// The boss mottos reach the screen through the boss definition.
for(const boss of Object.values(WORLD_BOSS_PRESENTATION))literals.add(boss.motif);
const event=[...literals].filter((key):key is WorldBossEventKey=>key in worldBossEventRows);
const live=[...literals].filter((key):key is WorldBossLiveKey=>key in WORLD_BOSS_LIVE_ROWS);
const battle=[...literals].filter((key):key is WorldBossBattleKey=>key in worldBossBattleRows);
assert.ok(event.length>=120,'keys of the screen: '+event.length);assert.ok(live.length>=12,'live keys: '+live.length);assert.ok(battle.length>=3);

// 2. Each one has a text of its own in every language, with the same placeholders.
// Words that are written the same in another language are listed, so a forgotten translation still shows up.
const SAME=new Set(['Tank','Battle','Shop','Cosmetic only']);
const check=(key:string,text:(language:typeof OTHERS[number])=>string)=>{
 for(const language of OTHERS){
  const got=text(language);
  assert.ok(got.trim().length>0,language+' is empty: '+key);
  assert.equal(placeholders(got),placeholders(key),language+' placeholders: '+key);
  if(got===key)assert.ok(SAME.has(key)||hasOwnTranslation(language,key),language+' has no text for: '+key);
 }
};
for(const key of event)check(key,language=>worldBossEventText(language,key));
for(const key of battle)check(key,language=>worldBossBattleText(language,key));
for(const key of Object.keys(WORLD_BOSS_LIVE_ROWS) as WorldBossLiveKey[])check(key,language=>worldBossLiveText(language,key));
for(const [key,row] of Object.entries(worldBossShopNameRows)){assert.equal(row.length,9,key);assert.ok(row.every(text=>text.trim()),key);}

// 3. The roll lines of a gathering piece in item details.
const lines=worldBossGatheringRollLines({rollVersion:96,skill:'mining',gatheringSpeedBasisPoints:1234,bonusStats:[
 {stat:'gathering_speed',skill:'mining',bonusBasisPoints:80},{stat:'gathering_rarity_chance',skill:'mining',bonusBasisPoints:250},{stat:'skill_xp',skill:'mining',bonusBasisPoints:120}]});
assert.equal(lines.length,4);
for(const language of SUPPORTED_LANGUAGES){
 const shown=lines.map(line=>itemDetailContent(language,line,value=>value));
 shown.forEach((text,i)=>{assert.equal(text,worldBossRollLineText(language,lines[i]));if(language!=='en')assert.notEqual(text,lines[i],language);});
}
assert.equal(worldBossRollLineText('de',lines[0]),'Sammeltempo +12,34 % (Bergbau)');
assert.equal(worldBossRollLineText('en',lines[3]),'Skill XP +1.2% (Mining)');
for(const other of ['Equipment roll · ATK +3','Restores 20 HP',''])assert.equal(worldBossRollLineText('de',other),null);

// 4. Where a profile reward comes from, and the region above the boss name.
assert.equal(profileSourceText('en','World Sigil Shop'),'World Sigil Shop');
for(const language of OTHERS){
 assert.notEqual(profileSourceText(language,'World Sigil Shop'),'World Sigil Shop',language);
 assert.ok(!profileSourceText(language,'Sunscar · Permanent World Sigils reward').includes('Permanent World Sigils'),language);
}
assert.equal(worldBossRegionName('ru','Sunscar'),'Sunscar','regions keep their name');assert.equal(worldBossRegionName('de','Sunscar'),'Sunscar');
assert.doesNotMatch(source,/accessibilityLabel=\{f\.classId/,'a class is spoken by its name');

// 5. The bosses' moves during the fight, read from the fights themselves, and the phase marks at the server's own thresholds.
const authored=readFileSync(join(process.cwd(),'../../backend/src/server/combat/v2/world-boss-authored-review.ts'),'utf8');
const moves=[...new Set([...authored.matchAll(/cast\('([A-Z_]+)','([^']+)'/g)].map(m=>m[1]+'|'+m[2]))];
assert.equal(moves.length,17);assert.equal(WORLD_BOSS_ABILITY_IDS_TRANSLATED.length,17);
for(const move of moves){
 const [id,name]=move.split('|');assert.equal(worldBossAbilityName('en',id),name);
 for(const language of OTHERS){assert.ok(WORLD_BOSS_ABILITY_IDS_TRANSLATED.includes(id));if(language!=='nl')assert.notEqual(worldBossAbilityName(language,id),name,language+' '+id);}
}
assert.deepEqual(WORLD_BOSS_PHASE_MARKS,{exposed:70,enraged:30});assert.doesNotMatch(source,/60%/);
console.log('world-boss-screen-copy-v112: ok ('+event.length+' event, '+battle.length+' battle and '+Object.keys(WORLD_BOSS_LIVE_ROWS).length+' live texts in '+SUPPORTED_LANGUAGES.length+' languages)');
