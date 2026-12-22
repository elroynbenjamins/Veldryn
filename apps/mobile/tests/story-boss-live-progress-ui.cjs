const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const modal=fs.readFileSync(path.resolve(__dirname,'../src/components/StoryBossBattleModal.tsx'),'utf8');
const simulation=fs.readFileSync(path.resolve(__dirname,'../src/core/story-boss.ts'),'utf8');

assert.match(modal,/playbackEvents[.]filter\(event=>event[.]atMs<=playhead\)/,'Only elapsed events may contribute to displayed battle progress');
assert.match(modal,/potionsUsedSoFar=visible\.filter\(isPotionHeal\)\.length/,'Potion counter advances only when a potion event plays');
assert.match(modal,/isPotionHeal=\(event:StoryBossEvent\)=>event\.type==='heal'&&event\.label==='Healing potion'/,'Talent, gem and lifesteal heals are never counted as potions');
assert.match(modal,/potionsUsedSoFar>0\?/,'Potion usage stays hidden until the first potion actually plays');
assert.match(modal,/phasesReachedSoFar=Math\.min\(3,1\+visible\.filter\(event=>event\.type==='phase'\)\.length\)/,'Phase count advances only on played phase events');
assert.doesNotMatch(modal,/\{battle\.potionConsumed\}|\{battle\.phasesReached\.length\}/,'Live feed must not reveal final simulated totals');
// Boss fights allow no healing potions; the modal keeps the heal cue only for legacy replays.
assert.doesNotMatch(simulation,/Healing potion'|potionLeft|maybePotion|potionConsumed\+\+/,'Boss simulation never drinks healing potions');
assert.match(simulation,/potionConsumed:0,/,'potionConsumed stays an always-0 compatibility field');
assert.doesNotMatch(modal,/ACC\s*\{|battle\.(?:player\.(?:hitChance|critChance)|boss\.(?:accuracy|critChance))/, 'Live battle should not display accuracy or critical chance for either combatant');
assert.match(modal,/damageEvent\.critical/, 'Actual critical hits retain their combat feedback');
console.log('PASS story boss combat feed shows only elapsed phases and never boss potions');
