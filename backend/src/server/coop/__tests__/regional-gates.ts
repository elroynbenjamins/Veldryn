/** A published dungeon must be scaled, and the Asterfall correction must not
 * have moved the runs that already divide it back out.
 *
 * This suite used to run clear-rate batches against EXP_005-EXP_008 unscaled.
 * That is no longer what any player meets: publishedRegularDungeon admits only
 * the dungeons with a DUNGEON_REQUIREMENTS entry, every one of those now has a
 * row in REGIONAL_DUNGEON_BALANCE, and their clear rates are measured by
 * coop-published-balance and frostmarch-dungeon-calibration against real
 * rosters and real gear. Re-simulating them here with launch-kit parties would
 * only add a second, weaker answer to a question already asked properly.
 *
 * What is left is the invariant those suites assume: a dungeon cannot be
 * published without a calibration, because an unscaled one fights its authored
 * level-70 definitions at a level-45 entry gate. EXP_006 is the live example of
 * why this is worth asserting — a baseline party clears 0 of 100 seeded runs of
 * it today, and the only reason that harms nobody is that it is not published.
 */
import { strict as assert } from 'node:assert';
import { EXPEDITIONS } from '../../expeditions/content/launch-content';
import { REGIONAL_DUNGEON_BALANCE, regionalPowerMultipliers } from '../regional-power-balance';
import { publishedRegularDungeon } from '../dungeon-entry-policy';
import { ASTERFALL_COOP_CORRECTED, ROOTBOUND_COOP_BALANCE_V2 } from '../config';

const published=Object.values(EXPEDITIONS).filter(publishedRegularDungeon);
assert.ok(published.length>0,'no regular dungeon is published');
for(const expedition of published)
 assert.ok(expedition.id in REGIONAL_DUNGEON_BALANCE,
  `${expedition.id} is published with no row in REGIONAL_DUNGEON_BALANCE: it would fight its authored definitions unscaled`);

// The Bell-Warden now takes Asterfall's 2.9x correction in resolveCoopNode, so
// a scaled EXP_001 run must divide exactly that back out and land where it did.
// Exact arithmetic, so it is checked as arithmetic rather than re-simulated.
assert.ok(ASTERFALL_COOP_CORRECTED('BOSS_EXP_BELL'));
for(const tier of [1,2,3] as const){
 const bell=regionalPowerMultipliers('EXP_001',tier,true,'BOSS_EXP_BELL')!;
 const effective=bell.attack*ROOTBOUND_COOP_BALANCE_V2.enemyAttackMultiplier
  /REGIONAL_DUNGEON_BALANCE.EXP_001.attack[tier-1];
 const before=tier===3?1.025:tier===2?1.03:1;
 assert.ok(Math.abs(effective/before-1)<.001,
  `EXP_001 Bell-Warden tier ${tier} effective attack moved: ${effective.toFixed(4)} vs ${before}`);
}
console.log('regional gate tests passed',JSON.stringify({published:published.map(e=>e.id)}));
