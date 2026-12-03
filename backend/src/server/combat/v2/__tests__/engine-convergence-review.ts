/** Private integration gate. Until this passes, do not replace the shared engine. */
import {strict as assert} from 'node:assert';
import {simulateCombat as existingEngine} from '../../engine';
import {simulateCombat as privateEngine} from '../../engine-v2-review';
import {launchPlayer,rootboundHeartBoss} from '../../content/launch-combat';
import type {CombatInput} from '../../types';
let pairs=0;
for(const seed of ['boundary-0','boundary-1','boundary-2','boundary-3']){
 for(const qmode of [false,true]){
  const players=['Ironwarden','Wayfinder','Ravager','Dawnkeeper'].map(id=>launchPlayer(id,25));
  const input:CombatInput={seed,players,enemies:[rootboundHeartBoss()],maxDurationMs:30000,...(qmode?{enemyDamageProfile:'qmode-v1' as const}:{})};
  const original=JSON.stringify(input);
  const a=existingEngine(input),b=privateEngine(input),again=privateEngine(input);
  assert.deepEqual(b,again,'private replay must be deterministic');
  assert.deepEqual(b,a,'no-authority engine replay divergence: '+seed+' qmode='+qmode);
  assert.equal(JSON.stringify(input),original,'neither engine may mutate caller-owned input');
  pairs++;
 }
}
console.log('PASS '+pairs+' exact existing/private no-authority replay pairs, including Q-Mode');
