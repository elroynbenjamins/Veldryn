/** Diagnostic-only deterministic random stream regression. No live engine,
 * network, equipment or database. Uses the existing real RNG implementation. */
import assert from 'node:assert/strict';
import {ActionStreamRngReview,CombatRng,ACTION_STREAM_RNG_QA_V1,ACTION_STREAM_RNG_QA_V2} from '../../deterministic-rng-v2-review';
const seed='mastery-matched-review-\u{1f6e1}';
const a=new ActionStreamRngReview(seed,ACTION_STREAM_RNG_QA_V2);
const b=new ActionStreamRngReview(seed,ACTION_STREAM_RNG_QA_V2);
const channels=['hit','crit','var','heavy'] as const;
for(let i=0;i<256;i++){
 // Extra attacks, periodic ticks and different targets must not consume
 // an ordinal from the matched actor/ability/target/event-kind stream.
 b.begin('other','enemy','BASIC','damage')('hit');
 b.begin('hero','enemy','extra','damage')('crit');
 b.begin('hero','other_enemy','BASIC','damage')('hit');
 b.begin('hero','enemy','BASIC','dot_tick')('var');
 const x=a.begin('hero','enemy','BASIC','damage'),y=b.begin('hero','enemy','BASIC','damage');
 for(const c of channels){assert.equal(x(c),y(c));assert.ok(x(c)>=0&&x(c)<1);}
 assert.equal(x('crit'),x('crit'),'channel reread is stable');
}
const v1=new ActionStreamRngReview(seed,ACTION_STREAM_RNG_QA_V1),v2=new ActionStreamRngReview(seed,ACTION_STREAM_RNG_QA_V2);
const old=new CombatRng(seed),full=new CombatRng(seed,true);
let aboveHalf=0,critical=0;
for(let i=0;i<2048;i++){
 const x=v1.begin('hero','enemy','BASIC','damage')('crit'),y=v2.begin('hero','enemy','BASIC','damage')('crit');
 assert.ok(Math.abs(y-x*0x1fffffffffffff/0x10000000000000)<1e-14);
 if(y>.5)aboveHalf++;
 if(y<.2)critical++;
 const ox=old.next('hit'),fy=full.next('hit');
 assert.ok(Math.abs(fy-ox*0x1fffffffffffff/0x10000000000000)<1e-14);
}
assert.ok(aboveHalf>850&&aboveHalf<1200,'full-range rolls cross 0.5');
assert.ok(critical>300&&critical<520,'nominal 20% roll under fixed deterministic sample');
console.log('PASS: matched stream isolation, channel reread, full-range normalization and unchanged legacy policy');
