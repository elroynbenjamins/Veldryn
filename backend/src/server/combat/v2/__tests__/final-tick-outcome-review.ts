import {strict as assert} from 'node:assert';
import {simulateCombat} from '../../engine';
import type {CombatantDefinition,CombatInput,CombatResult} from '../../types';
import {projectFinalTickOutcomeReviewV2} from '../final-tick-outcome-review';

const actor=(team:'players'|'enemies',attack:number):CombatantDefinition=>({
 id:team==='players'?'P':'E',name:team,team,role:team==='players'?'damage':'enemy',
 level:1,stats:{maxHp:100,attackPower:attack,healingPower:0,defense:0,
 accuracy:1000000,evasion:0,critChance:0,critMultiplier:1.5,haste:0},
 basicAttackMs:100000,basicAttackCoeff:1,abilities:[],
});
function fixture(winner:'players'|'enemies'|'neither',maxDurationMs:number):CombatInput{
 return {seed:'FINAL_TICK_REVIEW',players:[actor('players',winner==='players'?100000:0)],
  enemies:[actor('enemies',winner==='enemies'?100000:0)],tickMs:100,maxDurationMs};
}
// Find a deterministic landed hit rather than relying on a particular
// hash result. The seed domain and iteration bound are fixed.
function landed(winner:'players'|'enemies',maxDurationMs:number):{input:CombatInput;raw:CombatResult}{
 for(let i=0;i<32;i++){
  const input={...fixture(winner,maxDurationMs),seed:'FINAL_TICK_REVIEW_'+i};
  const raw=simulateCombat(input);
  const target=winner==='players'?raw.enemies:raw.players;
  if(target.every(x=>!x.alive))return {input,raw};
 }
 throw Error('fixture_no_landed_hit');
}
for(const max of [0,50]){
 for(const winner of ['players','enemies'] as const){
  const {input,raw}=landed(winner,max);
  assert.equal(raw.reason,'timeout','legacy final-tick behavior remains unchanged');
  const before=JSON.stringify(raw);
  const projected=projectFinalTickOutcomeReviewV2(raw,input);
  assert.equal(projected.reason,winner==='players'?'victory':'wipe');
  assert.equal(projected.victory,winner==='players');
  assert.equal(projected.durationMs,0);
  assert.deepEqual(projected.events.slice(0,-1),raw.events.slice(0,-1));
  assert.deepEqual(projected.events.at(-1),{atMs:0,type:'combat_end',detail:projected.reason});
  assert.equal(projected.players,raw.players);assert.equal(projected.enemies,raw.enemies);
  assert.equal(JSON.stringify(raw),before);
  assert.deepEqual(projectFinalTickOutcomeReviewV2(simulateCombat(input),input),projected);
  assert.equal(projectFinalTickOutcomeReviewV2(projected,input),projected);
  const stale={...raw,events:raw.events.filter(e=>e.type!=='death'&&e.type!=='down')};
  assert.throws(()=>projectFinalTickOutcomeReviewV2(stale,input),/missing_elimination_evidence/);
  const nonfinal={...raw,events:[...raw.events.slice(0,-1),{...raw.events.at(-1)!,atMs:max+1}]};
  assert.throws(()=>projectFinalTickOutcomeReviewV2(nonfinal,input),/invalid_terminal_event/);
  const earlier=simulateCombat({...input,maxDurationMs:100});
  assert.equal(earlier.reason,projected.reason);
  assert.equal(projectFinalTickOutcomeReviewV2(earlier,{...input,maxDurationMs:100}),earlier);
 }
}
const live=fixture('neither',100),timeout=simulateCombat(live);
assert.equal(timeout.reason,'timeout');
assert.equal(projectFinalTickOutcomeReviewV2(timeout,live),timeout);
assert.throws(()=>projectFinalTickOutcomeReviewV2(timeout,{...live,tickMs:0}),/invalid_timeout/);
console.log('PASS: versioned private final-tick victory/wipe, non-aligned deadline, deterministic replay, unchanged legacy and genuine timeout, forged terminal evidence rejected');
