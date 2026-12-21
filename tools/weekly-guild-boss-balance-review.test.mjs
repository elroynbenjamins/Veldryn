import assert from 'node:assert/strict';
import {target,caps,capacity,rewards} from './weekly-guild-boss-balance-review.mjs';
for(let n=1;n<=20;n++){
 const rows=Array.from({length:n},()=>({hit:15000,focus:.82}));
 const hp=target(rows);
 assert.ok(hp>100);assert.ok(capacity(rows,hp)>=hp);
 assert.ok(hp<=3*15000*n);
}
const rows=Array.from({length:11},()=>({hit:183434/11,focus:1}));
assert.equal(target(rows),410000);
const weak=Array.from({length:5},()=>({hit:4000,focus:1})),strong=weak.map(r=>({...r,hit:16000}));
assert.ok(target(strong)>target(weak));
const skew=[{hit:100000,focus:1},...Array.from({length:4},()=>({hit:3000,focus:.82}))];
assert.ok(capacity(skew,target(skew))>=target(skew));
assert.equal(rewards.reduce((n,r)=>n+r.gold,0),2000);
assert.equal(rewards.reduce((n,r)=>n+r.tokens,0),30);
assert.deepEqual(caps(1,.82),[.34,1]);
assert.equal(target([{hit:15000,focus:.82}]),34000);
assert.ok(target(skew)>100);
console.log('PASS weekly scaling review: sizes 1–20, strongest-roster calibration, skew and reward totals');

// Adaptive HP: guilds that clear without spending their attempts face more HP.
import {difficulty,pressure} from './weekly-guild-boss-balance-review.mjs';
const week=(spent,raiders,defeated=true)=>({defeated,spent,raiders,attemptCap:3});
const thrice=w=>[w,w,w];
assert.equal(pressure([week(10,5)]),null,'one week is not evidence');
assert.equal(pressure([week(10,5),week(10,5,false)]),null,'a failed week cancels the increase');
assert.equal(difficulty(thrice(week(15,5))),1,'a guild that needs every attempt keeps standard HP');
assert.equal(difficulty(thrice(week(10,5))),1.25);
assert.equal(difficulty(thrice(week(10,10))),1.75,'the increase is capped at 1.75x');
assert.equal(difficulty(thrice(week(1,20))),1.75);
assert.equal(difficulty([]),1);
assert.equal(difficulty(thrice(week(12,5))),1.05,'small headroom, small step');
// Only the three most recent weeks count, and a raise never exceeds measured slack.
assert.equal(difficulty([week(15,5),week(15,5),week(15,5),week(1,20)]),1);
for(const [spent,raiders] of [[10,5],[10,10],[12,5],[20,10],[9,4]]){
 const d=difficulty(thrice(week(spent,raiders)));
 assert.ok(d===1.75||d<=raiders*3/spent,'scaling stays inside the attempts those raiders had');
}
console.log('PASS adaptive weekly HP review: evidence gates, .05 steps, 1.75x cap');
