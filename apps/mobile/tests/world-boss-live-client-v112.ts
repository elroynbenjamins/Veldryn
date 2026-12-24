/** How the World Boss screen reads the server: refusals, request IDs after a failure, overlapping reads and the party taps. */
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {worldBossAfterFailure as after,worldBossLiveErrorKind as kind,worldBossOrder,worldBossPartyToggle} from '../src/core/world-boss-live';

for(const [code,expected] of Object.entries({feature_disabled:'hidden',world_boss_v110_no_event:'no_event',world_boss_v109_unknown_event:'no_event',world_boss_v109_no_attempts_left:'no_attempts',
 world_boss_v109_event_closed:'closed',world_boss_v109_attempt_released:'released',world_boss_v112_tonic_not_carried:'tonic',world_boss_v112_supplies_missing:'supplies',
 world_sigil_shop_v108_insufficient_sigils:'sigils',world_boss_v112_character_busy:'in_dungeon',world_boss_unavailable:'offline',network:'offline',
 // The four codes the screen used to answer with "Unavailable", and the refused save write.
 world_boss_v110_busy:'crowded',world_boss_v109_attempt_in_progress:'pending',world_boss_v109_two_characters_required:'two_characters',world_boss_v112_character_required:'character',
 world_boss_v112_save_refused:'save',something_new:'other'}))assert.equal(kind(code),expected,code);

// The ID survives only while the outcome is unknown; every refusal ends it, and a 409 also reloads the screen.
assert.deepEqual(after(409,'world_boss_v109_event_closed'),{keepId:false,reload:true});
assert.deepEqual(after(400,'invalid_json'),{keepId:false,reload:false});
for(const [status,code] of [[0,'network'],[503,'world_boss_unavailable'],[500,'x'],[504,'x'],[429,'x'],[408,'x'],[401,'auth_required']] as const)
 assert.deepEqual(after(status,code),{keepId:true,reload:false},status+' '+code);

// Two reads that overtake each other: the late answer of the older one is not shown.
{
 const order=worldBossOrder(),first=order.next(),second=order.next();
 assert.equal(order.accept(second),true);assert.equal(order.accept(first),false);
 const read=order.next(),command=order.next();
 assert.equal(order.accept(command),true,'the answer of a command is newer than any read sent before it arrived');
 assert.equal(order.accept(read),false);assert.equal(order.accept(order.next()),true);
}
// Quick taps build on each other.
let party:readonly string[]=['a','b','c'];
for(const id of ['c','d','a'])party=worldBossPartyToggle(party,id);
assert.deepEqual(party,['b','d']);

// The screen: one request per action, and a render of the app never reloads it.
const source=readFileSync(join(process.cwd(),'src/screens/WorldBossScreen.tsx'),'utf8');
assert.match(source,/app\.current=\{onHidden,onSaveChanged\}/);
assert.equal((source.match(/==='hidden'\)\{app\.current\.onHidden\(\);return;\}/g)??[]).length,2,'a mode closed by the server leaves through onHidden, from a read and from a command');
assert.doesNotMatch(source,/\[on(Close|Hidden|SaveChanged)/,'no effect or callback depends on the function the app passes');
for(const command of ['api.attack','api.donate','api.buy'])assert.ok(source.includes('requestId=>'+command+'('),command+' is sent under a kept request ID');
assert.equal((source.match(/await load\(\)/g)??[]).length,2,'commands bring their own refreshed screen; reading again is for refusals and replies without one');
// Hooks come before the first early return of the component.
const body=source.slice(source.indexOf('export function WorldBossScreen('),source.indexOf('const styles='));
const firstReturn=body.indexOf("if(status!=='ready'||!overview)return");
assert.ok(firstReturn>0);assert.doesNotMatch(body.slice(firstReturn),/\buse(State|Effect|Ref|Memo|Callback)\(/);
// A tester without an attempt limit: the server says so, the screen never works it out, and the count is not the length of the bounded list.
assert.match(source,/const unlimited=overview\.unlimitedAttempts===true;/);assert.match(source,/overview\.attemptsUsed\?\?overview\.attempts\.length/);
assert.match(source,/unlimited\?live\('Unlimited test attempts'\)/);assert.match(source,/overview\.attempts\.slice\(-3\)/);
assert.doesNotMatch(source,/overview\.attempts\[used-1\]/);
console.log('world-boss-live-client-v112: ok');
