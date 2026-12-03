import {strict as assert} from 'node:assert';
import {CombatRng} from '../../deterministic-rng';
import {
 ACTION_STREAM_RNG_QA_V2,
 COMBAT_V2_RNG_RELEASE_CANDIDATE_V1,
 ActionStreamRngReview,
 FullRangeCombatRngReview,
} from '../action-stream-rng-review';

assert.equal(
 COMBAT_V2_RNG_RELEASE_CANDIDATE_V1,
 ACTION_STREAM_RNG_QA_V2,
 'Combat 2.0 candidate must remain the reviewed full-range action-stream policy',
);

const sample=(rng:ActionStreamRngReview,source:string,target:string,ability:string,kind:'damage'|'dot_tick'='damage')=>{
 const roll=rng.begin(source,target,ability,kind);
 return [roll('hit'),roll('crit'),roll('var')];
};

const a=new ActionStreamRngReview('paired-seed');
const b=new ActionStreamRngReview('paired-seed');
const first=sample(a,'A','B','BASIC');
sample(b,'OTHER','B','BASIC');
sample(b,'A','B','OTHER');
sample(b,'A','C','BASIC');
sample(b,'A','B','BASIC','dot_tick');
assert.deepEqual(sample(b,'A','B','BASIC'),first,'unrelated streams must not perturb the action stream');
const second=sample(a,'A','B','BASIC');
const extra=b.begin('OTHER','B','BASIC','damage');extra('hit');extra('crit');
assert.deepEqual(sample(b,'A','B','BASIC'),second);
assert.notDeepEqual(first,second);

const missed=new ActionStreamRngReview('paired-seed');
missed.begin('A','B','BASIC','damage')('hit');
assert.deepEqual(sample(missed,'A','B','BASIC'),second,'a miss attempt must still advance the action ordinal');

const changed=new ActionStreamRngReview('other-seed');
assert.notDeepEqual(sample(changed,'A','B','BASIC'),first);

const liveLegacy=new CombatRng('range-evidence');
const fullCursor=new FullRangeCombatRngReview('range-evidence');
const halfStream=new ActionStreamRngReview('range-evidence');
const fullStream=new ActionStreamRngReview('range-evidence',ACTION_STREAM_RNG_QA_V2);
const factor=0x1fffffffffffff/0x10000000000000;
const counts=new Array<number>(10).fill(0);
const cursorCounts=new Array<number>(10).fill(0);
let sum=0;
for(let i=0;i<4096;i++){
 const half=sample(halfStream,'A','B','BASIC');
 const full=sample(fullStream,'A','B','BASIC');
 for(let j=0;j<full.length;j++){
  assert.ok(full[j]>=0&&full[j]<1);
  assert.ok(Math.abs(full[j]-half[j]*factor)<1e-14,'QA v2 changes only normalization of identical digest bytes');
  counts[Math.floor(full[j]*10)]++;
  sum+=full[j];
 }
 const legacy=liveLegacy.next('target');
 const cursor=fullCursor.next('target');
 assert.ok(legacy>=0&&legacy<.5,'live 1.x CombatRng retains its historical half-range');
 assert.ok(cursor>=0&&cursor<1);
 assert.ok(Math.abs(cursor-legacy*factor)<1e-14,'full-range cursor review uses the same legacy digest bytes');
 cursorCounts[Math.floor(cursor*10)]++;
}
assert.ok(counts.every(n=>n>1000&&n<1450),'fixed full-range action-stream sample covers every decile');
assert.ok(cursorCounts.every(n=>n>300&&n<520),'fixed full-range cursor sample covers every decile');
assert.ok(sum/12288>.48&&sum/12288<.52,'full-range action-stream mean remains centered');

const picker=new FullRangeCombatRngReview('pick-evidence'),seen=new Set<string>();
for(let i=0;i<200;i++)seen.add(picker.pick(['A','B','C','D'],'pick'));
assert.equal(seen.size,4,'full-range cursor can select the complete candidate set');

console.log(JSON.stringify({
 kind:'COMBAT_V2_RNG_REVIEW_ONLY',
 policy:COMBAT_V2_RNG_RELEASE_CANDIDATE_V1,
 actionSamples:12288,
 actionDeciles:counts,
 cursorSamples:4096,
 cursorDeciles:cursorCounts,
 mean:sum/12288,
 liveLegacyUntouched:true,
}));
