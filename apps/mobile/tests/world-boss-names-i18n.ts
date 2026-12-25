/** World Boss names sent by the server in English have a translation in every language. */
import assert from 'node:assert/strict';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
import {WORLD_BOSS_GEAR_NAME_PARTS,worldBossBonusStatRows,worldBossBonusText,worldBossGearName,worldBossShopName,worldBossShopNameRows} from '../src/i18n/world-boss-names';
import {WORLD_SIGIL_COLLECTIBLES_V108,WORLD_SIGIL_UTILITY_SHELF_V108} from '../../../backend/src/server/combat/v2/world-boss-sigil-shop-v108';
import {WORLD_BOSS_GATHERING_PIECES_V64} from '../src/content/world-boss-gathering-catalog-review';

// Chinese has no column: it reads its pack, which the checks below go through.
const columns=SUPPORTED_LANGUAGES.length-2;
for(const rows of [worldBossShopNameRows,worldBossBonusStatRows,WORLD_BOSS_GEAR_NAME_PARTS.owners,WORLD_BOSS_GEAR_NAME_PARTS.slots])
 for(const [key,row] of Object.entries(rows)){assert.equal(row.length,columns,key);assert.ok(row.every(text=>text.trim()),key);}
// Every item the shop can show has a name row, and every bonus a stat row.
for(const item of [...WORLD_SIGIL_COLLECTIBLES_V108,...WORLD_SIGIL_UTILITY_SHELF_V108]){
 assert.ok(worldBossShopNameRows[item.name],'shop name: '+item.name);
 if('activeBonus' in item&&item.activeBonus)for(const language of SUPPORTED_LANGUAGES.slice(1))
  assert.notEqual(worldBossBonusText(language,item.activeBonus),item.activeBonus,language+' bonus: '+item.activeBonus);
}
// Every chest equipment piece gets a composed name in every language; English keeps the server name.
for(const piece of WORLD_BOSS_GATHERING_PIECES_V64){
 assert.equal(worldBossGearName('en',piece.itemId,piece.name),piece.name);
 for(const language of SUPPORTED_LANGUAGES.slice(1))assert.notEqual(worldBossGearName(language,piece.itemId,piece.name),piece.name,language+' '+piece.itemId);
}
assert.equal(worldBossShopName('en','Rooted'),'Rooted');
assert.equal(worldBossShopName('de','Rooted'),'Verwurzelt');
assert.equal(worldBossShopName('de','Something new'),'Something new','unknown names pass through');
assert.equal(worldBossBonusText('de','+2% Herbalism Speed'),'+2 % Kräutertempo');
assert.equal(worldBossBonusText('nl','+3% Attack'),'+3% aanval');
assert.equal(worldBossBonusText('de','Something else'),'Something else');
assert.equal(worldBossGearName('de','WB64_ROOTBOUND_HARVESTER_HELMET','Rootbound Crown'),'Krone des Ernters');
assert.equal(worldBossGearName('tr','WB64_RIMEBOUND_ANGLER_RING','Rimebound Band'),'Balıkçı Yüzüğü');
console.log('WORLD_BOSS_NAMES_I18N: '+Object.keys(worldBossShopNameRows).length+' shop names, '+Object.keys(worldBossBonusStatRows).length+' bonuses, '+WORLD_BOSS_GATHERING_PIECES_V64.length+' equipment names in '+SUPPORTED_LANGUAGES.length+' languages');
