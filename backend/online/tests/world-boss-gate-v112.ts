import assert from 'node:assert/strict';
import {parseWorldBossGateV112 as parse,worldBossGateAllowsV112 as allows} from '../world-boss-gate-v112';

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const row=(value:unknown)=>[{current_value:value}];
// Open to everyone.
assert.equal(allows(parse(row({mode:'all'})),A),true);
// Testers only: the listed accounts enter, in any letter case and whether the value arrives as JSON or as text.
for(const value of [{mode:'accounts',accounts:[A.toUpperCase()]},JSON.stringify({mode:'accounts',accounts:[A]})]){
 const gate=parse(row(value));
 assert.equal(allows(gate,A),true);assert.equal(allows(gate,A.toUpperCase()),true);assert.equal(allows(gate,B),false);
}
// An empty tester list is a valid "nobody yet".
assert.equal(allows(parse(row({mode:'accounts',accounts:[]})),A),false);
// Anything else is closed for everyone, never open by mistake.
for(const bad of [null,'',' not json','{',{},{mode:'everyone'},{mode:'accounts'},{mode:'accounts',accounts:'all'},{mode:'accounts',accounts:[A,'IScaredMeAHat']},
 {mode:'accounts',accounts:[A,null]},{mode:'accounts',accounts:Array.from({length:501},()=>A)},{mode:'ALL'},[{mode:'all'}]]){
 const gate=parse(row(bad));
 assert.equal(allows(gate,A),false,JSON.stringify(bad)?.slice(0,60));
}
// No row, or more than one, is closed.
assert.equal(parse([]),null);assert.equal(parse([...row({mode:'all'}),...row({mode:'all'})]),null);
console.log('world-boss-gate-v112: ok');
