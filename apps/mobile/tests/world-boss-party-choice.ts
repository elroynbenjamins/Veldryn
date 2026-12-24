import assert from 'node:assert/strict';
import {worldBossPartyChoice,worldBossPartyToggle} from '../src/core/world-boss-live';
// A member leaves only while two remain; a newcomer joins only while there is room; no change returns the same array.
const three=['a','b','c'],two=['a','b'];
assert.deepEqual(worldBossPartyToggle(three,'b'),['a','c']);
assert.equal(worldBossPartyToggle(two,'a'),two);
assert.deepEqual(worldBossPartyToggle(two,'d'),['a','b','d']);
assert.equal(worldBossPartyToggle(three,'d'),three);
// A remembered choice counts only for an offered roster it still fits.
const roster=['a','b','c','d'].map(characterId=>({characterId}));
assert.deepEqual(worldBossPartyChoice(['d','a'],roster),['d','a']);
for(const bad of [null,'x',['a'],['a','a'],['a','b','c','d'],['a','z'],['a',1]])assert.equal(worldBossPartyChoice(bad,roster),null);
assert.equal(worldBossPartyChoice(['a','b'],undefined),null,'no roster offered: three characters or fewer, no choice');
console.log('world-boss-party-choice: ok');
// The World Bosses loadout assignment is offered only once the server released the mode to this account.
import {setWorldBossReleasedToAccount,worldBossLoadoutOffered} from '../src/core/world-boss-live';
const twoCharacters={otherCharacters:[{}]};
assert.equal(worldBossLoadoutOffered(twoCharacters),false,'not released: a tester-only period hides it from everyone else');
setWorldBossReleasedToAccount(true);
assert.equal(worldBossLoadoutOffered(twoCharacters),true);
assert.equal(worldBossLoadoutOffered({otherCharacters:[]}),false,'one character cannot enter');
setWorldBossReleasedToAccount(false);
console.log('world-boss-loadout-offered: ok');
