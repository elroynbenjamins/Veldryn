/** Hidden World Boss V109: gathering equipment resolves as an item without entering the live catalogue. */
import {strict as assert} from 'node:assert';
import {ITEMS,itemDef,worldBossGatheringItemDef} from '../src/content/items';
import {WORLD_BOSS_GATHERING_PIECES_V64} from '../src/content/world-boss-gathering-catalog-review';
import {gearStatsAtRank} from '../src/core/equipment-enhancement';
import {WORLD_BOSS_SEASON_FIXTURE_V108} from '../src/dev/world-boss-season-fixture-v108';

assert.equal(WORLD_BOSS_GATHERING_PIECES_V64.length,30);
// Nothing that enumerates the live catalogue (shops, loot, codex, market, crafting) can see the gear.
assert.equal(ITEMS.some(item=>item.id.startsWith('WB64_')),false);
for(const piece of WORLD_BOSS_GATHERING_PIECES_V64){
 const item=itemDef(piece.itemId);
 assert.equal(item.id,piece.itemId);assert.equal(item.name,piece.name);
 assert.equal(item.type,'gear');assert.equal(item.slot,piece.slot);
 assert.deepEqual([item.attack,item.defense,item.hp,item.value],[0,0,0,0]);
 // Rarity and set bonuses belong to the rolled copy and the gathering set, not to the definition.
 assert.equal(item.rarity,undefined);assert.equal(item.equipmentSetId,undefined);assert.equal(item.classRestriction,undefined);
 assert.equal(itemDef(piece.itemId),item,'definitions are stable objects');
 assert.deepEqual(gearStatsAtRank(piece.itemId,5),{hp:0,attack:0,defense:0});
}
// Only the 30 authored pieces resolve; a made-up World Boss ID is still an unknown item.
assert.equal(worldBossGatheringItemDef('WB64_ROOTBOUND_HARVESTER_SHIELD'),undefined);
assert.throws(()=>itemDef('WB64_ROOTBOUND_HARVESTER_SHIELD'),/Unknown item/);
assert.throws(()=>itemDef('WB64_'),/Unknown item/);
assert.equal(worldBossGatheringItemDef('IRON_SWORD'),undefined);
// Every equipment piece a preview chest can show is a resolvable item.
const receipts=Object.values(WORLD_BOSS_SEASON_FIXTURE_V108.chestReceipts) as {gear:null|{itemId?:string;name:string}}[];
const gear=receipts.filter(r=>r.gear).map(r=>r.gear!);
assert.ok(gear.length>=1);
for(const piece of gear){
 const match=WORLD_BOSS_GATHERING_PIECES_V64.find(p=>p.name===piece.name);
 assert.ok(match,'preview chest gear is an authored piece: '+piece.name);
 assert.equal(itemDef(piece.itemId??match.itemId).name,piece.name);
}
console.log('WORLD_BOSS_V109_ITEM_CATALOG: 30 gathering pieces resolve as zero-stat gear; none is listed in the live catalogue');
